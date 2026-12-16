import { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import prisma from "../../../../config/prisma.js";
import { ConflictError, ForbiddenError } from "../../../../lib/errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import { DETAIL_SELECT, TX_OPTIONS, requirePerson, searchFilter, staleVersion, ticketNotFound, toTicketDetail } from "../ticket.service.js";
import { actorKindsOf, allowedActions, targetMark, transition, type ActorKind } from "../ticket.utils.js";
import type { ResponseTicketDTO } from "../ticket.schema.js";
import type { QueryTicketWorklistDTO, RequestTicketCloseDTO, RequestTicketStartDTO, ResponseTicketWorklistDTO } from "./work.schema.js";

/**
 * The work of the assignee on own tickets (S6, flow.md): the worklist "Antrean Saya" and the actions of the worker.
 * The role and the real-key check come from the session snapshot of the request (N5), never from a request value.
 */

/** What the service reads of the session beyond the person: the derived role and the real IT Staff key (`holdsItStaffKey`). */
export type WorkSession = { role: TicketingRole | null; holdsItStaffKey: boolean };

/** The tab statuses (BR1). `status` of the query narrows the tab, and the schema already refused a status outside it (D3). */
const TAB_STATUSES: Record<QueryTicketWorklistDTO["tab"], readonly TicketStatusDTO[]> = {
    active: ["new", "in_progress", "waiting_requester"],
    to_close: ["resolved"],
    history: ["closed", "rejected", "cancelled"],
};

const noItStaffKey = () => new ForbiddenError("Akses antrean kerja memerlukan peran Staf IT");

/** One worklist row: plain columns and two relation reads in the one page query (D09). No description, no ids (H04). */
const WORKLIST_SELECT = {
    number: true,
    title: true,
    status: true,
    priority: true,
    target_at: true,
    resolved_at: true,
    close_allowed_at: true,
    no_response_close_at: true,
    version: true,
    created_at: true,
    updated_at: true,
    requester: { select: { name: true } },
    department: { select: { slug: true, display_name: true } },
} satisfies Prisma.TicketSelect;

/** Order per tab (api.md → List query): Aktif by the nearest target; the others by the latest change. The number breaks a tie (D10). */
const orderOf = (tab: QueryTicketWorklistDTO["tab"]): Prisma.TicketOrderByWithRelationInput[] =>
    tab === "active" ? [{ target_at: "asc" }, { number: "asc" }] : [{ updated_at: "desc" }, { number: "desc" }];

/**
 * The tickets assigned to the person, one tab, paged (BR1, BR2). The gate of the service is the real IT Staff key: the
 * `is_system` bypass of the route is not a key (AC3). The scope is `assignee_id` = the person, so an unassigned ticket
 * shows in no tab (AC2). One page query, one count, and no query per row (D09, T09). `now` is one value for the page (BR23).
 */
export async function listWorklist(
    sub: string,
    query: QueryTicketWorklistDTO,
    session: WorkSession,
    now: Date = new Date(),
): Promise<ResponseTicketWorklistDTO> {
    if (!session.holdsItStaffKey) throw noItStaffKey();
    const person = await requirePerson(sub);
    const where: Prisma.TicketWhereInput = {
        assignee_id: person.id,
        status: query.status !== undefined ? query.status : { in: [...TAB_STATUSES[query.tab]] },
        ...(query.priority ? { priority: query.priority } : {}),
        ...searchFilter(query.search),
    };
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticket.findMany({ where, select: WORKLIST_SELECT, orderBy: orderOf(query.tab), skip, take }),
        prisma.ticket.count({ where }),
    ]);
    const kinds = actorKindsOf({ role: session.role, personId: person.id, assigneeId: person.id, holdsItStaffKey: session.holdsItStaffKey });
    const items = rows.map((row) => {
        // The CHECK `tickets_assignment_complete` gives every assigned ticket a priority and a target. Null here is a data fault.
        if (row.priority === null || row.target_at === null) throw new Error(`ticket ${row.number} is assigned without a priority or a target`);
        return {
            number: row.number,
            title: row.title,
            status: row.status,
            priority: row.priority,
            target_at: row.target_at,
            target_mark: targetMark({ status: row.status, assigned: true, target_at: row.target_at, resolved_at: row.resolved_at }, now),
            requester: row.requester,
            department: row.department,
            version: row.version,
            allowed_actions: allowedActions({ status: row.status, assigned: true }, kinds),
            close_allowed_at: row.close_allowed_at,
            no_response_close_at: row.no_response_close_at,
            // S10 BR24 computes both open flags with the business clock.
            no_response_close_open: false,
            close_open: false,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    });
    return { items, total, page: query.page, take, query };
}

// ---- The worker actions. One locked transaction each (N6, flow.md → Write shape). ----

const notWorker = () => new ForbiddenError("Hanya penanggung jawab tiket yang dapat melakukan aksi ini");

/** The roles of the worker gate and the close gate (N5). The route chain checks the same; the service never trusts it alone. */
const isItRole = (role: TicketingRole | null): role is "it_staff" | "it_admin" => role === "it_staff" || role === "it_admin";

/**
 * Lock the ticket row for a worker or close action and read what the checks need (D04, D14, flow.md → Order of checks, step 1).
 * The IT Staff role locks only a ticket assigned to that person: another ticket gives 404, the same as a missing number (BR3),
 * and no lock is taken on it. The IT Admin role locks any ticket. After the wait for a lock, the read sees the committed version.
 */
async function lockForWork(tx: Prisma.TransactionClient, number: number, personId: string, role: "it_staff" | "it_admin") {
    const scope = role === "it_staff" ? Prisma.sql`AND assignee_id = ${personId}` : Prisma.empty;
    const locked = await tx.$queryRaw<{ number: number }[]>`SELECT number FROM tickets WHERE number = ${number} ${scope} FOR UPDATE`;
    if (locked.length === 0) throw ticketNotFound();
    return tx.ticket.findUniqueOrThrow({
        where: { number },
        select: { status: true, version: true, assignee_id: true, close_allowed_at: true },
    });
}

/** The answer of a write: the detail with the actions of the caller on the new state. */
function answerOf(
    updated: Prisma.TicketGetPayload<{ select: typeof DETAIL_SELECT }>,
    personId: string,
    session: WorkSession,
    now: Date,
): ResponseTicketDTO {
    const kinds = actorKindsOf({
        role: session.role, personId, requesterId: updated.requester.id, assigneeId: updated.assignee?.id ?? null, holdsItStaffKey: session.holdsItStaffKey,
    });
    return toTicketDetail(updated, kinds, now);
}

const stateOf = (row: { status: TicketStatusDTO; assignee_id: string | null }) => ({ status: row.status, assigned: row.assignee_id !== null });

/**
 * Start an assigned `new` ticket (BR4, BR5, T7). The gate of the service is the real IT Staff key (AC14, AB17). Order of checks:
 * the key (403), the scope (404), the worker kind (403), the version (409), the validator (409), then the write.
 * No text, no file, no idempotency key: a replay carries the old version and gets 409 `STALE_VERSION` (S5 rule).
 */
export async function startTicket(
    sub: string,
    number: number,
    body: RequestTicketStartDTO,
    session: WorkSession,
    now: Date = new Date(),
): Promise<ResponseTicketDTO> {
    if (!isItRole(session.role) || !session.holdsItStaffKey) throw noItStaffKey();
    const role = session.role;
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockForWork(tx, number, person.id, role);
        const kinds: ActorKind[] = actorKindsOf({ role, personId: person.id, assigneeId: current.assignee_id, holdsItStaffKey: session.holdsItStaffKey });
        if (!kinds.includes("worker")) throw notWorker();
        if (current.version !== body.version) throw staleVersion();
        const status = transition("start", stateOf(current), kinds);

        const updated = await tx.ticket.update({ where: { number }, data: { status, version: { increment: 1 } }, select: DETAIL_SELECT });
        await tx.ticketChange.create({
            data: {
                ticket_number: number, type: "started", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        return answerOf(updated, person.id, session, now);
    }, TX_OPTIONS);
}

const gracePeriodActive = (closeAllowedAt: Date) =>
    new ConflictError("Tiket belum dapat ditutup", "GRACE_PERIOD_ACTIVE", { close_allowed_at: closeAllowedAt.toISOString() });

/**
 * Close a `resolved` ticket after the grace period (BR20, BR21, T14). The worker and the IT Admin close; no reason is needed.
 * Order of checks: the scope (404), the kind (403), the version (409), the validator (409), the grace period (409), then the write.
 * `now` is an argument, so a test freezes the clock (N6). The grace time is the stored `close_allowed_at`: a later change of the
 * holiday list never moves it (BR22).
 */
export async function closeTicket(
    sub: string,
    number: number,
    body: RequestTicketCloseDTO,
    session: WorkSession,
    now: Date = new Date(),
): Promise<ResponseTicketDTO> {
    if (!isItRole(session.role)) throw notWorker();
    const role = session.role;
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockForWork(tx, number, person.id, role);
        const kinds = actorKindsOf({ role, personId: person.id, assigneeId: current.assignee_id, holdsItStaffKey: session.holdsItStaffKey });
        if (kinds.length === 0) throw notWorker();
        if (current.version !== body.version) throw staleVersion();
        const status = transition("close", stateOf(current), kinds);
        // A `resolved` ticket always has the time (the CHECK `tickets_resolved_pair`). Null here is a data fault, never a free close.
        if (current.close_allowed_at === null) throw new Error(`ticket ${number} is resolved without close_allowed_at`);
        if (now.getTime() < current.close_allowed_at.getTime()) throw gracePeriodActive(current.close_allowed_at);

        const updated = await tx.ticket.update({ where: { number }, data: { status, version: { increment: 1 } }, select: DETAIL_SELECT });
        await tx.ticketChange.create({
            data: {
                ticket_number: number, type: "closed", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        return answerOf(updated, person.id, session, now);
    }, TX_OPTIONS);
}
