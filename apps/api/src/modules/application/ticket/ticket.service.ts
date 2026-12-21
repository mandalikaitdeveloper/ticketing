import { Prisma } from "@prisma/client";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { scopeCovers, ticketScope } from "@ticketing/shared/rbac/scope";
import prisma from "../../../config/prisma.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../../lib/errors.js";
import { decideReplay } from "../../../lib/idempotency.js";
import { isPrismaUniqueErrorOn } from "../../../lib/prisma-errors.js";
import { MAX_PG_INT, assertFitsPgInt, fitsPgInt } from "../../../lib/pg-int.js";
import { GetPagination } from "../../../lib/utils/pagination.js";
import { businessNow } from "../../../lib/clock.js";
import { logger } from "../../../lib/logger.js";
import { proposeTarget, workingDayPredicate, type WorkingDayPredicate } from "../../../lib/working-time.js";
import { TICKET_OPEN_STATUSES, type TicketPriorityDTO, type TicketTypeDTO } from "@ticketing/shared/enums";
import type {
    ParsedTicketAssignDTO, ParsedTicketChangePriorityDTO, ParsedTicketChangeTypeDTO, ParsedTicketReassignDTO, ParsedTicketRejectDTO,
    QueryTicketAssignmentDTO, QueryTicketChangeDTO, QueryTicketDTO, QueryTicketTargetSuggestionDTO, RequestTicketCancelDTO,
    RequestTicketCreateDTO, RequestTicketEditDTO, ResponseTicketAssigneeListDTO, ResponseTicketAssignmentListDTO, ResponseTicketCategoryListDTO,
    ResponseTicketChangeListDTO, ResponseTicketTargetSuggestionDTO,
    ResponseTicketCreateDTO, ResponseTicketDTO, ResponseTicketListDTO,
} from "./ticket.schema.js";
import {
    ATTACHMENT_SELECT, assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, toAttachmentItem, type UploadedFile,
} from "./internal/attachment.shared.js";
import { notifyHelperChanges, notifyTicketEvent } from "./notification/notification.service.js";
import { loadHolidayDates } from "./internal/holiday-window.shared.js";
import { holdersOf } from "../../../lib/persons-holding.js";
import {
    allowedActions, closeOpenFlags, createRequestHash, dropPairFrom, grantsOf, targetMark, transition,
    type DropPair, type SessionActor, type TicketState,
} from "./ticket.utils.js";

export const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * One select for the detail answer: every field is a plain read of a column or a relation, in one query (D09).
 * Nothing of `idempotency_key`, `request_hash`, or `requester_id` is selected here (H04).
 */
export const DETAIL_SELECT = {
    number: true,
    title: true,
    description: true,
    status: true,
    type: true,
    category: { select: { id: true, name: true, is_active: true } },
    department: { select: { slug: true, display_name: true } },
    requester: { select: { id: true, name: true } },
    assignee: { select: { id: true, name: true } },
    // The helpers of the ticket (ADR 0025), joined to `persons` in the same query. The mapper sorts them by name.
    helpers: { select: { person: { select: { id: true, name: true } } } },
    priority: true,
    target_at: true,
    planned_start_at: true,
    first_responded_at: true,
    resolved_at: true,
    close_allowed_at: true,
    next_priority_drop_at: true,
    no_response_close_at: true,
    version: true,
    // The files of the create request: no reply, at most 3 rows, in the order of the post (D09, D10). Never `object_key` (H04).
    attachments: {
        where: { reply_id: null },
        select: ATTACHMENT_SELECT,
        orderBy: { position: "asc" },
    },
    created_at: true,
    updated_at: true,
    // The latest `rejected` or `closed_no_response` history row: the source of `reject_reason` and `close_reason` (data.md → Normalization).
    // A ticket never has both: a reject needs `new`, the close without a response needs `waiting_requester`. One row, in the same query.
    changes: { where: { type: { in: ["rejected", "closed_no_response"] } }, orderBy: { version: "desc" }, take: 1, select: { type: true, after: true } },
    // The count of `reclassified` rows: above 0 locks type and category for the Requester edit (BR33). Same query, no extra read.
    _count: { select: { changes: { where: { type: "reclassified" } } } },
    // The latest `solution` entry (S6 BR16): one row, in the same query. It shows only while the status is `resolved` or `closed`.
    replies: {
        where: { kind: "solution" },
        orderBy: { version: "desc" },
        take: 1,
        select: { body: true, created_at: true, sender: { select: { name: true } } },
    },
} satisfies Prisma.TicketSelect;

type TicketDetailRow = Prisma.TicketGetPayload<{ select: typeof DETAIL_SELECT }>;

/** The reason that the latest reason row of `type` holds, as typed. Null when that row is not the latest reason row. */
function reasonOf(row: TicketDetailRow, type: "rejected" | "closed_no_response"): string | null {
    const change = row.changes[0];
    if (change?.type !== type) return null;
    const after = change.after;
    const reason = typeof after === "object" && after !== null && !Array.isArray(after) ? after["reason"] : undefined;
    return typeof reason === "string" ? reason : null;
}

/** The reason of a reject, as typed (BR20). Null unless the status is `rejected` (the answer schema rule). */
const rejectReason = (row: TicketDetailRow): string | null => (row.status === "rejected" ? reasonOf(row, "rejected") : null);

/** The reason of a close without a response (S10 BR14). Null unless the status is `closed` and the row exists. */
const closeReason = (row: TicketDetailRow): string | null => (row.status === "closed" ? reasonOf(row, "closed_no_response") : null);

/**
 * The solution block (S6 BR16, A4, C4): the latest `solution` entry while the status is `resolved` or `closed` and the ticket holds a
 * resolution (`resolved_at` set), else null. Reopen clears `resolved_at`, and a close without response follows a reopen, so that
 * close never shows the refused solution. A normal close keeps `resolved_at`, so it still shows it.
 */
function solutionOf(row: TicketDetailRow): ResponseTicketDTO["solution"] {
    const entry = row.replies[0];
    if ((row.status !== "resolved" && row.status !== "closed") || row.resolved_at === null || entry === undefined || entry.body === null) return null;
    return { body: entry.body, sender: { name: entry.sender.name }, created_at: entry.created_at };
}

/**
 * The detail answer of one ticket, mapped field by field from the row (H04). `grants` filters `allowed_actions`: the granted keys of
 * the caller on this ticket (`viewerGrants`). `viewerId` is the person of the session: it decides `viewer_relation`.
 * `now` is read once by the caller (BR23).
 */
export function toTicketDetail(row: TicketDetailRow, grants: ReadonlySet<string>, viewerId: string, now: Date = businessNow()): ResponseTicketDTO {
    const state = { status: row.status, assigned: row.assignee !== null };
    const actions = allowedActions(state, grants);
    return {
        number: row.number,
        title: row.title,
        description: row.description,
        status: row.status,
        type: row.type,
        category: row.category,
        department: row.department,
        requester: row.requester,
        assignee: row.assignee,
        helpers: helpersOf(row),
        viewer_relation: viewerRelationOf(row, viewerId),
        reject_reason: rejectReason(row),
        priority: row.priority,
        target_at: row.target_at,
        planned_start_at: row.planned_start_at,
        target_mark: targetMark({ ...state, target_at: row.target_at, resolved_at: row.resolved_at }, now),
        first_responded_at: row.first_responded_at,
        resolved_at: row.resolved_at,
        close_allowed_at: row.close_allowed_at,
        priority_drop_at: row.next_priority_drop_at,
        no_response_close_at: row.no_response_close_at,
        ...closeOpenFlags(row, now),
        close_reason: closeReason(row),
        solution: solutionOf(row),
        version: row.version,
        // The S2, S3, and S5 actions of the viewer role. Later slices add the actions of their endpoints.
        allowed_actions: actions,
        type_category_locked: row._count.changes > 0,
        // The files of the create request, in the order of the post. A live file is removable while the validator allows
        // `remove` to the viewer for this state (S3 BR25, BR27): only the Requester of the ticket, never the IT Admin.
        attachments: row.attachments.map((item) => toAttachmentItem(item, item.deleted_at === null && actions.includes("remove"))),
        created_at: row.created_at,
        updated_at: row.updated_at,
    };
}

/** The order of every helper list: by name, then by id so a tie never changes the order (L140). */
export const byNameThenId = (left: { id: string; name: string }, right: { id: string; name: string }): number =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : left.id < right.id ? -1 : left.id > right.id ? 1 : 0;

/** The helpers of a detail row as `{ id, name }`, sorted by name. */
const helpersOf = (row: TicketDetailRow): { id: string; name: string }[] => row.helpers.map((helper) => helper.person).sort(byNameThenId);

/** How the viewer relates to the ticket: the Requester, the PIC, a helper, or none (ADR 0025 decision 4). */
function viewerRelationOf(row: TicketDetailRow, viewerId: string): ResponseTicketDTO["viewer_relation"] {
    if (row.requester.id === viewerId) return "requester";
    if (row.assignee?.id === viewerId) return "pic";
    return row.helpers.some((helper) => helper.person.id === viewerId) ? "helper" : "none";
}

/** The detail answer for the session person: `toTicketDetail` with the grants of the person on this ticket. */
export const detailOf = (row: TicketDetailRow, session: SessionActor, personId: string, now?: Date): ResponseTicketDTO =>
    toTicketDetail(row, viewerGrants(row, session, personId), personId, now);

/** The granted keys of the session person on the ticket of a detail row. The source of `allowed_actions` (BR11). */
export const viewerGrants = (row: TicketDetailRow, session: SessionActor, personId: string): ReadonlySet<string> =>
    grantsOf(session.keys, personId, {
        requester_id: row.requester.id, assignee_id: row.assignee?.id ?? null, helper_ids: row.helpers.map((helper) => helper.person.id),
    });

const categoryRefused = () =>
    new ValidationError("Validasi gagal", [{ code: "custom", path: ["category_id"], message: "Kategori tidak valid" }]);

/** The person row of the session `sub` (flow.md → Access gate, step 6). No row: 403, the person logs in again. */
export async function requirePerson(sub: string) {
    const person = await prisma.person.findUnique({ where: { sub }, select: { id: true, department_id: true } });
    if (!person) throw new ForbiddenError("Profil pengguna belum tersedia. Masuk ulang untuk melanjutkan.");
    return person;
}

/**
 * Read a ticket of this person by its idempotency key. The same hash is a replay: the ticket as it is now (S11).
 * Another hash is a conflict (A2). No ticket gives `null`. A replay skips the category check (BR4, BR26).
 */
async function findReplay(requesterId: string, key: string, hash: string, session: SessionActor): Promise<ResponseTicketCreateDTO | null> {
    const found = await prisma.ticket.findUnique({
        where: { requester_id_idempotency_key: { requester_id: requesterId, idempotency_key: key } },
        select: { ...DETAIL_SELECT, request_hash: true },
    });
    const decision = decideReplay(found, hash);
    if (!found || decision === "none") return null;
    if (decision === "conflict") {
        throw new ConflictError("Kunci idempotensi sudah dipakai untuk permintaan lain", "IDEMPOTENCY_CONFLICT");
    }
    return { ...toTicketDetail(found, viewerGrants(found, session, requesterId), requesterId), replayed: true };
}

export const ticketNotFound = () => new NotFoundError("Tiket tidak ditemukan", "TICKET_NOT_FOUND");

/**
 * A number above the Postgres `integer` maximum of `tickets.number` names no ticket: it answers like a missing one (BR12, AC22).
 * Every service that loads a ticket by the path number calls this before its first query. `notFound` is the 404 of the route.
 */
export const assertTicketNumber = (number: number, notFound: () => Error = ticketNotFound): void => assertFitsPgInt(number, notFound);

/**
 * The search filter of the list (N11, A3). Trim, then drop an optional leading `TKT-` (any case).
 * Match the title (contains, case-insensitive) OR, when the rest is digits only, the number.
 * Prisma `contains` does NOT escape `%`, `_`, or `\` (AC28 showed it: the plan N11 guess was wrong). The text goes into
 * an ILIKE pattern, so `escapeLike` puts a backslash (the Postgres default escape) before each of them.
 * The own list adds `requester_id` (S22). The IT Admin queue adds its view and filters (S5, N9).
 */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, (character) => `\\${character}`);

export function searchFilter(search: string | undefined): Prisma.TicketWhereInput {
    const trimmed = (search ?? "").trim();
    if (trimmed === "") return {};
    const withoutPrefix = trimmed.replace(/^tkt-/i, "");
    const text = withoutPrefix === "" ? trimmed : withoutPrefix;
    const or: Prisma.TicketWhereInput[] = [{ title: { contains: escapeLike(text), mode: "insensitive" } }];
    if (/^\d+$/.test(text) && Number(text) <= MAX_PG_INT) or.push({ number: Number(text) });
    return { OR: or };
}

/** One row of "Tiket Saya": the columns of the item, and the three that `targetMark` reads. */
const LIST_SELECT = {
    number: true, title: true, status: true, type: true, priority: true, target_at: true, updated_at: true,
    assignee_id: true, resolved_at: true,
} satisfies Prisma.TicketSelect;

/**
 * List the own tickets, paged (BR14). Order (S6 BR29, AC68): the tickets that wait for the Requester first, then the S2 order:
 * `updated_at` descending, then `number` descending (D10). Prisma cannot order by an expression, so the page is cut from two
 * groups with the same filter: the waiting group, then the rest. The count of the waiting group decides which group the page
 * starts in (flow.md → Lists, the two-query form). `now` is one value for the whole page (BR23).
 */
export async function listTickets(sub: string, query: QueryTicketDTO, now: Date = businessNow()): Promise<ResponseTicketListDTO> {
    const person = await requirePerson(sub);
    const where: Prisma.TicketWhereInput = {
        requester_id: person.id,
        ...(query.status ? { status: query.status } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...searchFilter(query.search),
    };
    const waitingWhere: Prisma.TicketWhereInput = { AND: [where, { status: "waiting_requester" }] };
    const restWhere: Prisma.TicketWhereInput = { AND: [where, { NOT: { status: "waiting_requester" } }] };
    const { skip, take } = GetPagination(query.page, query.take);
    const [total, waitingTotal] = await Promise.all([prisma.ticket.count({ where }), prisma.ticket.count({ where: waitingWhere })]);

    const order = [{ updated_at: "desc" }, { number: "desc" }] satisfies Prisma.TicketOrderByWithRelationInput[];
    const waitingTake = Math.max(0, Math.min(take, waitingTotal - skip));
    const waitingRows = waitingTake > 0
        ? await prisma.ticket.findMany({ where: waitingWhere, select: LIST_SELECT, orderBy: order, skip, take: waitingTake })
        : [];
    const restTake = take - waitingRows.length;
    const restRows = restTake > 0
        ? await prisma.ticket.findMany({ where: restWhere, select: LIST_SELECT, orderBy: order, skip: Math.max(0, skip - waitingTotal), take: restTake })
        : [];

    const items = [...waitingRows, ...restRows].map((row) => ({
        number: row.number,
        title: row.title,
        status: row.status,
        type: row.type,
        priority: row.priority,
        target_at: row.target_at,
        target_mark: targetMark({ status: row.status, assigned: row.assignee_id !== null, target_at: row.target_at, resolved_at: row.resolved_at }, now),
        updated_at: row.updated_at,
    }));
    return { items, total, page: query.page, take, query };
}

/** One queue row: plain column reads and three relation reads in the one page query (D09). No description, no requester id (H04). */
const QUEUE_SELECT = {
    number: true,
    title: true,
    status: true,
    type: true,
    priority: true,
    target_at: true,
    planned_start_at: true,
    close_allowed_at: true,
    resolved_at: true,
    no_response_close_at: true,
    version: true,
    created_at: true,
    updated_at: true,
    requester_id: true,
    assignee: { select: { id: true, name: true } },
    requester: { select: { name: true } },
    department: { select: { slug: true, display_name: true } },
} satisfies Prisma.TicketSelect;

/**
 * The helpers of a page of tickets, by ticket number, in one statement that joins `persons` (D09, L132: the numbers go in as one array
 * parameter). Prisma would add a second query for the names. The lists are not sorted here: the caller sorts by name.
 */
async function helpersOfTickets(numbers: readonly number[]): Promise<Map<number, { id: string; name: string }[]>> {
    const byTicket = new Map<number, { id: string; name: string }[]>();
    if (numbers.length === 0) return byTicket;
    const rows = await prisma.$queryRaw<{ ticket_number: number; id: string; name: string }[]>`
        SELECT h.ticket_number, p.id, p.name
        FROM ticket_helpers h JOIN persons p ON p.id = h.person_id
        WHERE h.ticket_number = ANY(${[...numbers]}::int[])`;
    for (const row of rows) byTicket.set(row.ticket_number, [...(byTicket.get(row.ticket_number) ?? []), { id: row.id, name: row.name }]);
    return byTicket;
}

/** What a read needs beyond the session: one clock value for the page (BR23). */
export type ReadContext = { now?: Date };

/**
 * The assignment queue (BR1 to BR3, api.md → List query). The key gate (`ticket:read-all`) runs in the route; the scope is all rows (BR2).
 * View `unassigned`: no assignee, status `new` unless the filter names another one, oldest number first (A5).
 * View `assigned`: an assignee, any status, `updated_at` then `number` descending. The person row of the session must exist (AB15).
 */
export async function listAssignmentQueue(
    sub: string,
    query: QueryTicketAssignmentDTO,
    session: SessionActor,
    context: ReadContext = {},
): Promise<ResponseTicketAssignmentListDTO> {
    const person = await requirePerson(sub);
    const now = context.now ?? businessNow();
    const unassigned = query.view === "unassigned";
    // L049: each filter is added only when it has a value, so an absent value never drops a condition by accident.
    const where: Prisma.TicketWhereInput = {
        ...(unassigned
            ? { assignee_id: null, status: query.status ?? "new" }
            : {
                  assignee_id: { not: null },
                  ...(query.status ? { status: query.status } : {}),
                  ...(query.priority ? { priority: query.priority } : {}),
              }),
        ...(query.type ? { type: query.type } : {}),
        ...searchFilter(query.search),
        // AC106: the staff filter matches the PIC or a helper. It sits in `AND`, because `searchFilter` owns the top-level `OR`.
        ...(!unassigned && query.assignee_id !== undefined
            ? { AND: [{ OR: [{ assignee_id: query.assignee_id }, { helpers: { some: { person_id: query.assignee_id } } }] }] }
            : {}),
    };
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticket.findMany({
            where,
            select: QUEUE_SELECT,
            orderBy: unassigned ? [{ number: "asc" }] : [{ updated_at: "desc" }, { number: "desc" }],
            skip,
            take,
        }),
        prisma.ticket.count({ where }),
    ]);
    // The helpers of the page, in one batched read (D09, AC106). An unassigned ticket has no helper, so that view skips the read.
    const helpersOfRow = unassigned ? new Map<number, { id: string; name: string }[]>() : await helpersOfTickets(rows.map((row) => row.number));
    const items = rows.map((row) => ({
        number: row.number,
        title: row.title,
        status: row.status,
        type: row.type,
        priority: row.priority,
        target_at: row.target_at,
        planned_start_at: row.planned_start_at,
        target_mark: targetMark({ status: row.status, assigned: row.assignee !== null, target_at: row.target_at, resolved_at: row.resolved_at }, now),
        close_allowed_at: row.close_allowed_at,
        no_response_close_at: row.no_response_close_at,
        ...closeOpenFlags(row, now),
        assignee: row.assignee,
        helpers: [...(helpersOfRow.get(row.number) ?? [])].sort(byNameThenId),
        requester: row.requester,
        department: row.department,
        version: row.version,
        allowed_actions: allowedActions(
            { status: row.status, assigned: row.assignee !== null },
            grantsOf(session.keys, person.id, {
                requester_id: row.requester_id, assignee_id: row.assignee?.id ?? null,
                helper_ids: (helpersOfRow.get(row.number) ?? []).map((helper) => helper.id),
            }),
        ),
        created_at: row.created_at,
        updated_at: row.updated_at,
    }));
    return { items, total, page: query.page, take, query };
}

/** The row scopes of the three families, from the effective keys (rbac flow.md → Data scope). */
export type ScopeFamily = "read" | "reply" | "close";

/**
 * The rows that the keys of one family cover, as a Prisma filter (rbac BR4, S05, AB4). A union of own rows, assigned rows, or
 * all rows. No key of the family covers no row: `OR: []` matches nothing (deny by default). The assignment is read now, so a
 * reassign ends the access at once (AB3).
 */
export function scopeWhere(session: SessionActor, family: ScopeFamily, personId: string): Prisma.TicketWhereInput {
    const scope = ticketScope(session.keys)[family];
    if (scope.all) return {};
    // `team` is the PIC or a helper (ADR 0025 decision 3): the helper test is a relation filter. This read takes no row lock.
    return {
        OR: [
            ...(scope.own ? [{ requester_id: personId }] : []),
            ...(scope.assigned ? [{ assignee_id: personId }] : []),
            ...(scope.team ? [{ assignee_id: personId }, { helpers: { some: { person_id: personId } } }] : []),
        ],
    };
}

/**
 * The same scope as a tagged SQL fragment for a locked read. It starts with `AND`, so it follows a `WHERE number = ...` condition.
 * It covers `own`, `assigned` (the PIC), and `all`. It never names helpers: use `lockScopeSql` for a family that holds `team`.
 */
export function scopeSql(session: SessionActor, family: ScopeFamily, personId: string): Prisma.Sql {
    const scope = ticketScope(session.keys)[family];
    if (scope.all) return Prisma.empty;
    const parts = [
        ...(scope.own ? [Prisma.sql`requester_id = ${personId}`] : []),
        ...(scope.assigned ? [Prisma.sql`assignee_id = ${personId}`] : []),
    ];
    return parts.length === 0 ? Prisma.sql`AND FALSE` : Prisma.sql`AND (${Prisma.join(parts, " OR ")})`;
}

/**
 * The row condition of a locking read of the read or reply family (flow.md → Lock, then read helpers). The helper test never goes into
 * the locking statement: a family that holds `team` locks by number alone, and `requireScopeAfterLock` decides after the helper read.
 * A family without `team` keeps its own condition, so a Requester never locks the ticket of another person.
 */
export function lockScopeSql(session: SessionActor, family: ScopeFamily, personId: string): Prisma.Sql {
    const scope = ticketScope(session.keys)[family];
    return scope.all || scope.team ? Prisma.empty : scopeSql(session, family, personId);
}

/** The helper ids of a ticket, read in a query of its own. Call it after the lock of the ticket row (flow.md → Lock, then read helpers). */
export async function readHelperIds(tx: Pick<Prisma.TransactionClient, "ticketHelper">, number: number): Promise<string[]> {
    return (await tx.ticketHelper.findMany({ where: { ticket_number: number }, select: { person_id: true } })).map((row) => row.person_id);
}

/**
 * The scope check after the ticket lock (ADR 0025 decision 3, AB25). It reads the helper rows when the family holds `team`, so a helper
 * removed while this call waited for the lock is refused. It throws `notFound` when the family does not cover the ticket, and returns the
 * helper ids for the grants of the caller. The ticket row is the locked one: the caller read `requester_id` and `assignee_id` after the lock.
 */
export async function requireScopeAfterLock(
    tx: Pick<Prisma.TransactionClient, "ticketHelper">,
    session: SessionActor,
    family: ScopeFamily,
    personId: string,
    ticket: { number: number; requester_id: string; assignee_id: string | null },
    notFound: () => Error = ticketNotFound,
): Promise<string[]> {
    const scope = ticketScope(session.keys)[family];
    const helperIds = scope.team ? await readHelperIds(tx, ticket.number) : [];
    if (!scopeCovers(scope, personId, { requester_id: ticket.requester_id, assignee_id: ticket.assignee_id, helper_ids: helperIds })) throw notFound();
    return helperIds;
}

/** The read scope as a filter (S6 BR2 to BR4). */
export const readerScope = (session: SessionActor, personId: string): Prisma.TicketWhereInput => scopeWhere(session, "read", personId);

/** One ticket row against the read scope of the session. A missing number and a ticket out of scope give the same 404. */
const canRead = (session: SessionActor, personId: string, ticket: { requester_id: string; assignee_id: string | null; helper_ids: readonly string[] }): boolean =>
    scopeCovers(ticketScope(session.keys).read, personId, ticket);

/**
 * One ticket. A ticket out of the read scope of the keys and a missing number give the same 404 (BR5, AB4, AB10).
 * `allowed_actions` follows the granted keys of the viewer on this ticket (BR11).
 */
export async function getTicket(
    sub: string,
    number: number,
    session: SessionActor,
    context: ReadContext = {},
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    const row = await prisma.ticket.findUnique({ where: { number }, select: DETAIL_SELECT });
    // One scope function decides (rbac flow.md → Data scope): a missing number and a ticket out of scope give the same 404.
    if (!row || !canRead(session, person.id, {
        requester_id: row.requester.id, assignee_id: row.assignee?.id ?? null, helper_ids: row.helpers.map((helper) => helper.person.id),
    })) {
        throw ticketNotFound();
    }
    return toTicketDetail(row, viewerGrants(row, session, person.id), person.id, context.now);
}

/**
 * The target proposal of one priority for one ticket (api.md → Target proposal, BR8, BR9). A read: it ignores the status.
 * The default hours come from the table at each call, so a change shows at once (BR10). A `project` or `procurement` ticket gets no time
 * (AC21; ticket BR40, AC71).
 * The anchor of the proposal is `start_at`, or `now` when the query has none (ADR 0024 decision 5, BR28). The read never refuses a
 * past anchor: the write checks the start (BR30). The answer echoes the anchor, so the web can drop an answer for another start (BR31).
 * `now` is an argument so a test passes a fixed value (N7). A missing default row is a server error, never an invented value.
 */
export async function suggestTarget(
    sub: string,
    number: number,
    query: QueryTicketTargetSuggestionDTO,
    now: Date = businessNow(),
): Promise<ResponseTicketTargetSuggestionDTO> {
    await requirePerson(sub);
    assertTicketNumber(number);
    const anchor = query.start_at ?? now;
    const [ticket, defaults] = await Promise.all([
        prisma.ticket.findUnique({ where: { number }, select: { type: true } }),
        prisma.ticketTargetDefault.findUnique({ where: { priority: query.priority }, select: { resolution_hours: true } }),
    ]);
    if (!ticket) throw ticketNotFound();
    // A data fault, not a client error: a plain Error reaches the unhandled path of errorHandler, which logs it and answers a generic 500 (E04).
    if (!defaults) throw new Error(`ticket_target_defaults row is missing for priority ${query.priority}`);
    const hours = defaults.resolution_hours;
    if (!anchorFitsContract(anchor)) throw fieldRefused("start_at", "Waktu mulai tidak valid");
    if (MANUAL_TARGET_TYPES.has(ticket.type)) return { priority: query.priority, hours, start_at: anchor, suggested_at: null };
    // S8 (flow.md → Target proposal 4a, ADR 0024): one read of the holiday dates from the Jakarta day of the anchor for 400 days.
    // A future start needs the window from its own day, not from today (AC83).
    const holidayDates = await loadHolidayDates(anchor);
    return { priority: query.priority, hours, start_at: anchor, suggested_at: proposeWithHolidays(anchor, hours, workingDayPredicate(holidayDates)) };
}

/**
 * Every answer value (the echo and `suggested_at`: at most 720 hours plus 366 guard steps after the anchor) must serialize as a 4-digit
 * year, which `zDate` accepts. One rule for every type: the anchor plus 400 days stays in year 9999 (CODE review r2 F1, F2).
 */
const LAST_CONTRACT_INSTANT_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
const ANCHOR_MARGIN_MS = 400 * 86_400_000;
function anchorFitsContract(anchor: Date): boolean {
    return anchor.getTime() + ANCHOR_MARGIN_MS <= LAST_CONTRACT_INSTANT_MS;
}

/** The types whose target the IT Admin types by hand: no proposal (assignment BR8, ticket BR40). */
const MANUAL_TARGET_TYPES: ReadonlySet<TicketTypeDTO> = new Set<TicketTypeDTO>(["project", "procurement"]);

/**
 * `proposeTarget` with the holiday predicate. When the guard of ADR 0015 decision 2 stops the search (no working day in 366 days),
 * the answer is `null` and a warning is logged: a data state never gives a server error on a read (ADR 0017 decision 4).
 * A `RangeError` is a wrong input, not a data state, so it stays an error.
 */
function proposeWithHolidays(now: Date, hours: number, isWorkingDay: ReturnType<typeof workingDayPredicate>): Date | null {
    try {
        return proposeTarget(now, hours, isWorkingDay);
    } catch (error) {
        if (error instanceof RangeError || !(error instanceof Error)) throw error;
        logger.warn("Target proposal: no working day found in the guard window", { from: now.toISOString(), hours });
        return null;
    }
}

/** A JSON column holds an object for the rows of S2. Anything else reads as no value. */
const asRecord = (value: Prisma.JsonValue | null): Record<string, unknown> | null =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** The id of a `{ id, name }` reference, or `null`. */
const referenceIdOf = (reference: unknown): string | null => (isRecord(reference) && typeof reference["id"] === "string" ? reference["id"] : null);

/** The person ids that a before or after object names: the `assignee` reference and each entry of `helpers` (ADR 0025 decision 6). */
function personIdsOf(values: Record<string, unknown> | null): string[] {
    const helpers = values?.["helpers"];
    const ids = [referenceIdOf(values?.["assignee"]), ...(Array.isArray(helpers) ? helpers.map(referenceIdOf) : [])];
    return ids.filter((id): id is string => id !== null);
}

/**
 * Put the current name into the `assignee` reference and into each `helpers` entry, in the stored order. The stored name stays
 * when the person row is not in `names` (S1 A6, BR16).
 */
function withCurrentNames(values: Record<string, unknown> | null, names: ReadonlyMap<string, string>): Record<string, unknown> | null {
    if (values === null) return values;
    const renamed = (reference: unknown): unknown => {
        const id = referenceIdOf(reference);
        const current = id === null ? undefined : names.get(id);
        return id !== null && current !== undefined ? { id, name: current } : reference;
    };
    const helpers = values["helpers"];
    return {
        ...values,
        ...(values["assignee"] !== undefined ? { assignee: renamed(values["assignee"]) } : {}),
        ...(Array.isArray(helpers) ? { helpers: helpers.map(renamed) } : {}),
    };
}

/**
 * The history of one ticket in the scope of the role, oldest first (flow.md → History rows). The actor name and the names of
 * the assignees are the current ones (S1 A6, AC53). One batched person read serves the whole page (D09).
 */
export async function listTicketChanges(
    sub: string,
    number: number,
    query: QueryTicketChangeDTO,
    session: SessionActor,
): Promise<ResponseTicketChangeListDTO> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    // Fast path: no lock. A caller outside the scope gets 404 before it can take a lock on the row (S22, D14).
    const visible = await prisma.ticket.findFirst({ where: { number, ...scopeWhere(session, "read", person.id) }, select: { number: true } });
    if (!visible) throw ticketNotFound();
    // Lock by number (a short `FOR SHARE`), then read the helpers in a second query: a helper removed while this call waits is refused
    // (flow.md → Lock, then read helpers). The page reads below need no lock.
    await prisma.$transaction(async (tx) => {
        const [locked] = await tx.$queryRaw<{ requester_id: string; assignee_id: string | null }[]>`
            SELECT requester_id, assignee_id FROM tickets WHERE number = ${number} ${lockScopeSql(session, "read", person.id)} FOR SHARE`;
        if (!locked) throw ticketNotFound();
        await requireScopeAfterLock(tx, session, "read", person.id, { number, ...locked });
    }, TX_OPTIONS);
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticketChange.findMany({
            where: { ticket_number: number },
            select: { type: true, version: true, before: true, after: true, created_at: true, actor: { select: { name: true } } },
            orderBy: { version: "asc" },
            skip,
            take,
        }),
        prisma.ticketChange.count({ where: { ticket_number: number } }),
    ]);
    const parsed = rows.map((row) => ({ row, before: asRecord(row.before), after: asRecord(row.after) ?? {} }));
    // Every PIC and helper of the page, in one read (D09).
    const personIds = [...new Set(parsed.flatMap(({ before, after }) => [...personIdsOf(before), ...personIdsOf(after)]))];
    const people = personIds.length === 0
        ? []
        : await prisma.person.findMany({ where: { id: { in: personIds } }, select: { id: true, name: true } });
    const names = new Map(people.map((item) => [item.id, item.name]));
    const items = parsed.map(({ row, before, after }) => ({
        type: row.type,
        version: row.version,
        actor: row.actor,
        before: withCurrentNames(before, names),
        after: withCurrentNames(after, names) ?? {},
        created_at: row.created_at,
    }));
    return { items, total, page: query.page, take, query };
}

/** The active categories for the form fields: a bounded options read of at most 100 rows, no paging (api.md). */
export async function listCategories(sub: string): Promise<ResponseTicketCategoryListDTO> {
    await requirePerson(sub);
    const items = await prisma.category.findMany({
        where: { is_active: true },
        select: { id: true, name: true },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
        take: 100,
    });
    return { items };
}

export const staleVersion = () => new ConflictError("Tiket sudah berubah. Muat ulang data.", "STALE_VERSION");

/** 409, not 422: the body is valid, and the refusal depends on the history of the ticket, like `STALE_VERSION` (BR33). */
const typeCategoryLocked = () =>
    new ConflictError("Jenis dan kategori sudah ditetapkan oleh Admin IT dan tidak dapat diubah.", "TYPE_CATEGORY_LOCKED");

/**
 * Lock the own ticket row and read what the checks need (N4, flow.md → Edit and cancel). Runs inside the transaction.
 * The tagged `FOR UPDATE` selects the number only (D04, D14). No row, or a ticket of another person: 404.
 * After the wait for a lock, the read below sees the version that the other writer committed.
 */
async function lockOwnTicket(tx: Prisma.TransactionClient, number: number, requesterId: string) {
    assertTicketNumber(number);
    const locked = await tx.$queryRaw<{ number: number }[]>`
        SELECT number FROM tickets WHERE number = ${number} AND requester_id = ${requesterId} FOR UPDATE`;
    if (locked.length === 0) throw ticketNotFound();
    return tx.ticket.findUniqueOrThrow({
        where: { number },
        select: {
            version: true, status: true, assignee_id: true, title: true, description: true, type: true,
            category: { select: { id: true, name: true } },
        },
    });
}

/**
 * Edit the four fields of an own `new` ticket (BR28, BR29). One transaction with the row locked.
 * Order of checks: 404, version (409), validator (409), category (422), then the write. A request that changes
 * no value answers with the unchanged ticket and writes nothing (A1). `changed` tells the controller to log.
 */
export async function editTicket(
    sub: string,
    number: number,
    body: RequestTicketEditDTO,
    session: SessionActor,
): Promise<{ ticket: ResponseTicketDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const next = {
        title: body.title.trim(),
        type: body.type,
        category_id: body.category_id.toLowerCase(),
        description: body.description.trim(),
    };

    return prisma.$transaction(async (tx) => {
        const current = await lockOwnTicket(tx, number, person.id);
        if (current.version !== body.version) throw staleVersion();
        transition("edit", { status: current.status, assigned: current.assignee_id !== null });

        // After an IT Admin reclassified the ticket, the Requester keeps title and description only (BR33). A request that
        // sends the stored type and category passes, so a form can send all four fields. The lock is read only for a change.
        const categoryChanged = next.category_id !== current.category.id;
        if (categoryChanged || next.type !== current.type) {
            const reclassified = await tx.ticketChange.findFirst({ where: { ticket_number: number, type: "reclassified" }, select: { id: true } });
            if (reclassified) throw typeCategoryLocked();
        }

        // The category may stay as it is, also when it is inactive now (A7). Another category must be active.
        const category = categoryChanged
            ? await tx.category.findFirst({ where: { id: next.category_id, is_active: true }, select: { id: true, name: true } })
            : current.category;
        if (!category) throw categoryRefused();

        const before: Record<string, Prisma.InputJsonValue> = {};
        const after: Record<string, Prisma.InputJsonValue> = {};
        if (next.title !== current.title) { before["title"] = current.title; after["title"] = next.title; }
        if (next.description !== current.description) { before["description"] = current.description; after["description"] = next.description; }
        if (next.type !== current.type) { before["type"] = current.type; after["type"] = next.type; }
        if (categoryChanged) {
            before["category"] = { id: current.category.id, name: current.category.name };
            after["category"] = { id: category.id, name: category.name };
        }

        if (Object.keys(after).length === 0) {
            const unchanged = await tx.ticket.findUniqueOrThrow({ where: { number }, select: DETAIL_SELECT });
            return { ticket: detailOf(unchanged, session, person.id), changed: false };
        }

        const updated = await tx.ticket.update({
            where: { number },
            data: {
                title: next.title,
                description: next.description,
                type: next.type,
                category_id: category.id,
                version: { increment: 1 },
            },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: { created_at: businessNow(), ticket_number: number, type: "edited", version: updated.version, actor_id: person.id, before, after },
        });
        return { ticket: detailOf(updated, session, person.id), changed: true };
    }, TX_OPTIONS);
}

/** Cancel an own `new` ticket (BR19, BR20). No reason. One transaction with the row locked, one history row. */
export async function cancelTicket(sub: string, number: number, body: RequestTicketCancelDTO, session: SessionActor): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockOwnTicket(tx, number, person.id);
        if (current.version !== body.version) throw staleVersion();
        const status = transition("cancel", { status: current.status, assigned: current.assignee_id !== null });

        const updated = await tx.ticket.update({
            where: { number },
            data: { status, version: { increment: 1 } },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: {
                created_at: businessNow(), ticket_number: number, type: "cancelled", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        await notifyTicketEvent(tx, {
            type: "ticket_cancelled", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: "requester",
            requester_id: person.id, assignee_id: current.assignee_id,
        });
        return detailOf(updated, session, person.id);
    }, TX_OPTIONS);
}

// ---- S5: the IT Admin actions. One locked transaction each (N7, flow.md → Write shape). ----

const fieldRefused = (field: string, message: string) =>
    new ValidationError("Validasi gagal", [{ code: "custom", path: [field], message }]);

/** What the S5 checks read of a locked ticket. */
const ADMIN_LOCK_SELECT = {
    requester_id: true,
    version: true,
    status: true,
    type: true,
    priority: true,
    target_at: true,
    planned_start_at: true,
    assignee: { select: { id: true, name: true } },
    category: { select: { id: true, name: true } },
} satisfies Prisma.TicketSelect;

type LockedTicket = Prisma.TicketGetPayload<{ select: typeof ADMIN_LOCK_SELECT }>;

/**
 * Lock any ticket row for the IT Admin (D14). The tagged `FOR UPDATE` selects the number only (D04) and has no `requester_id`
 * condition (BR2). After the wait for a lock, the read below sees the version that the other writer committed (AC47).
 */
async function lockTicketForAdmin(tx: Prisma.TransactionClient, number: number): Promise<LockedTicket> {
    assertTicketNumber(number);
    const locked = await tx.$queryRaw<{ number: number }[]>`SELECT number FROM tickets WHERE number = ${number} FOR UPDATE`;
    if (locked.length === 0) throw ticketNotFound();
    return tx.ticket.findUniqueOrThrow({ where: { number }, select: ADMIN_LOCK_SELECT });
}

const stateOf = (ticket: LockedTicket): TicketState => ({ status: ticket.status, assigned: ticket.assignee !== null });

/** The assignment picker needs eligibility and workload without access to the person directory. */
export async function listAssignees(sub: string): Promise<ResponseTicketAssigneeListDTO> {
    await requirePerson(sub);
    const rows = await prisma.person.findMany({
        where: holdersOf(PERMISSIONS.ticketing.ticketWork),
        select: {
            id: true,
            name: true,
            position: true,
            department: { select: { display_name: true, slug: true } },
            _count: {
                select: {
                    assigned_tickets: { where: { status: { in: [...TICKET_OPEN_STATUSES] } } },
                    helper_tickets: { where: { ticket: { status: { in: [...TICKET_OPEN_STATUSES] } } } },
                },
            },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: 100,
    });
    // Disclose a job title only for namesakes, and a department only if the title is insufficient.
    const names = new Map<string, number>();
    const titles = new Map<string, number>();
    const keyed = rows.map((row) => {
        const nameKey = row.name.trim().toLowerCase();
        const position = row.position?.trim();
        const titleKey = JSON.stringify([nameKey, position?.toLowerCase() || ""]);
        names.set(nameKey, (names.get(nameKey) ?? 0) + 1);
        titles.set(titleKey, (titles.get(titleKey) ?? 0) + 1);
        return { row, nameKey, position, titleKey };
    });
    const items = keyed.map(({ row, nameKey, position, titleKey }) => {
        const item = { id: row.id, name: row.name, open_tickets: row._count.assigned_tickets + row._count.helper_tickets };
        if (names.get(nameKey) === 1) return item;
        const department = !position || titles.get(titleKey) !== 1
            ? row.department?.display_name?.trim() || row.department?.slug : undefined;
        const hint = [position, department].filter(Boolean).join(" · ");
        return hint ? { ...item, staff_hint: hint } : item;
    });
    return { items };
}

/** The assignee holds the work key at the last login (BR5, rbac BR10, the predicate of the S1 list). A table read, no import of S1 (A02). */
async function requireEligibleStaff(tx: Prisma.TransactionClient, id: string) {
    const staff = await tx.person.findFirst({ where: { id, ...holdersOf(PERMISSIONS.ticketing.ticketWork) }, select: { id: true, name: true } });
    if (!staff) throw fieldRefused("assignee_id", "Staf IT tidak valid");
    return staff;
}

type HelperPerson = { id: string; name: string };

/** What a save does to the helpers of a ticket: the sets before and after (by name) and the people added and removed. */
type HelperPlan = { before: HelperPerson[]; next: HelperPerson[]; added: HelperPerson[]; removed: HelperPerson[]; changed: boolean };

const helperRefused = () => fieldRefused("helper_ids", "Pendamping tidak valid");

/**
 * The helper rows of a locked ticket, by name. Read after the lock, in a query of its own (flow.md → Lock, then read helpers):
 * a helper removed while this call waited for the lock is not in the answer.
 */
async function readHelpers(tx: Prisma.TransactionClient, number: number): Promise<HelperPerson[]> {
    const rows = await tx.ticketHelper.findMany({ where: { ticket_number: number }, select: { person: { select: { id: true, name: true } } } });
    return rows.map((row) => row.person).sort(byNameThenId);
}

/**
 * The helpers after a request (flow.md → Write shape, ADR 0025 decision 4). `requested` is `helper_ids` of the body. When it is absent,
 * `keepWhenAbsent` keeps the current set (reassign, change priority) or starts from none (assign); the new PIC always leaves the set.
 * A sent list needs: no repeated id, no PIC, and the IT Staff key for each id that is new on this ticket (A16: a person who
 * lost the key stays). Any other case is 422 on `helper_ids`, before any write (AC94, AB24).
 */
async function planHelpers(
    tx: Prisma.TransactionClient,
    input: { current: readonly HelperPerson[]; requested: readonly string[] | undefined; pic_id: string; keepWhenAbsent: boolean },
): Promise<HelperPlan> {
    const { current, requested, pic_id: picId } = input;
    const currentIds = new Set(current.map((person) => person.id));
    const nextIds = requested ?? (input.keepWhenAbsent ? current.map((person) => person.id).filter((id) => id !== picId) : []);
    if (new Set(nextIds).size !== nextIds.length || nextIds.includes(picId)) throw helperRefused();
    const addedIds = nextIds.filter((id) => !currentIds.has(id));
    // One read for every new id (D09). A missing row, a person without the work key, and an id in another letter case give a short list.
    const staff = addedIds.length === 0
        ? []
        : await tx.person.findMany({ where: { id: { in: addedIds }, ...holdersOf(PERMISSIONS.ticketing.ticketWork) }, select: { id: true, name: true } });
    if (staff.length !== addedIds.length) throw helperRefused();

    const keptIds = new Set(nextIds);
    const next = [...current.filter((person) => keptIds.has(person.id)), ...staff].sort(byNameThenId);
    const removed = current.filter((person) => !keptIds.has(person.id));
    return { before: [...current], next, added: [...staff].sort(byNameThenId), removed, changed: staff.length > 0 || removed.length > 0 };
}

/** Delete the removed rows and insert the added rows: two statements at most (D09). Call it before the ticket update, so the answer reads the new set. */
async function writeHelpers(tx: Prisma.TransactionClient, number: number, plan: HelperPlan): Promise<void> {
    if (plan.removed.length > 0) {
        await tx.ticketHelper.deleteMany({ where: { ticket_number: number, person_id: { in: plan.removed.map((person) => person.id) } } });
    }
    if (plan.added.length > 0) {
        await tx.ticketHelper.createMany({ data: plan.added.map((person) => ({ ticket_number: number, person_id: person.id })) });
    }
}

/** The `helpers` entry of a history row (old and new lists as `{ id, name }`, by name) when the set changed (ADR 0025 decision 6). */
function recordHelpers(before: Record<string, Prisma.InputJsonValue | null>, after: Record<string, Prisma.InputJsonValue | null>, plan: HelperPlan): void {
    if (!plan.changed) return;
    before["helpers"] = plan.before.map((person) => ({ id: person.id, name: person.name }));
    after["helpers"] = plan.next.map((person) => ({ id: person.id, name: person.name }));
}

/** BR7: the target is later than the time of the request. `now` is read once by the caller (N7). */
function requireTargetAfter(target: Date, now: Date): void {
    if (target.getTime() <= now.getTime()) throw fieldRefused("target_at", "Target harus lebih dari waktu sekarang.");
}

/** The start fields of a request after `validate(...)`. The shared schema pairs them (api.md → Start inputs). */
type StartInput = { start_mode?: "now" | "scheduled" | undefined; planned_start_at?: Date | undefined };

/**
 * The planned start after the request (flow.md → Planned start and finish, steps 4b-1 and 4b-2, BR26, BR30). Without a mode the stored
 * start stays. `now` stores the request time and always counts as a change. `scheduled` compares the instant with the stored one: an
 * unchanged value, even a past one, passes. A changed value must be later than `now`. `now` is read once by the caller (N7).
 */
function resolveStart(input: StartInput, stored: Date | null, now: Date): { next: Date | null; changed: boolean } {
    if (input.start_mode === undefined) return { next: stored, changed: false };
    if (input.start_mode === "now") return { next: now, changed: true };
    const scheduledAt = input.planned_start_at;
    if (scheduledAt === undefined) throw fieldRefused("planned_start_at", "Waktu mulai wajib diisi");
    const changed = scheduledAt.getTime() !== stored?.getTime();
    if (changed && scheduledAt.getTime() <= now.getTime()) throw fieldRefused("planned_start_at", "Pilih waktu mulai setelah waktu sekarang.");
    return { next: scheduledAt, changed };
}

/**
 * Step 4b-4 and the CHECK `tickets_planned_start_order` (ADR 0024 decision 4, Q10): while the status is `new` and a start exists, the
 * finish is later than the start. After work begins the rule ends, so a finish may precede the planned start.
 */
function requireFinishAfterStart(status: LockedTicket["status"], start: Date | null, finish: Date | null): void {
    if (status === "new" && start !== null && finish !== null && finish.getTime() <= start.getTime()) {
        throw fieldRefused("target_at", "Target selesai harus setelah target mulai.");
    }
}

/**
 * The schedule fields of a reassign or a change of priority (steps 4b-1 to 4b-4). A value equal to the stored one is no change.
 * The order check runs when the start or the finish changed, also when only the start moved (AC88).
 */
function resolveSchedule(current: LockedTicket, input: StartInput & { target_at?: Date | undefined }, now: Date) {
    const start = resolveStart(input, current.planned_start_at, now);
    const nextTarget = input.target_at;
    const targetChanged = nextTarget !== undefined && nextTarget.getTime() !== current.target_at?.getTime();
    if (nextTarget !== undefined && targetChanged) requireTargetAfter(nextTarget, now);
    if (start.changed || targetChanged) requireFinishAfterStart(current.status, start.next, nextTarget ?? current.target_at);
    return { start: start.next, startChanged: start.changed, target: nextTarget, targetChanged };
}

/**
 * The holiday predicate for a rise from `low` inside a wait (S10 BR11), read once before the lock (ADR 0017). Null when the
 * request cannot be that rise, so no holiday read happens. The locked state decides again: a race falls back to a read in the lock.
 */
async function holidaysForRise(number: number, next: TicketPriorityDTO | undefined, now: Date): Promise<WorkingDayPredicate | null> {
    if ((next !== "high" && next !== "medium") || !fitsPgInt(number)) return null;
    const row = await prisma.ticket.findUnique({ where: { number }, select: { status: true, priority: true } });
    return row?.status === "waiting_requester" && row.priority === "low" ? workingDayPredicate(await loadHolidayDates(now)) : null;
}

/**
 * The moments that a priority change sets inside a wait (S10 BR11). A new `low` clears the reminder and the drop moments (the CHECK
 * `tickets_drop_priority`). A rise from `low` sets them from `now`. Any other change keeps them. The close moment and the flag never change here.
 */
async function waitSchedulePatch(
    tx: Prisma.TransactionClient, current: LockedTicket, next: TicketPriorityDTO, now: Date, preloaded: WorkingDayPredicate | null,
): Promise<Partial<DropPair>> {
    if (current.status !== "waiting_requester") return {};
    if (next === "low") return { priority_reminder_at: null, next_priority_drop_at: null };
    if (current.priority !== "low") return {};
    return dropPairFrom(next, now, preloaded ?? workingDayPredicate(await loadHolidayDates(now, tx)));
}

/**
 * Assign a `new` ticket with no assignee (BR4, T6). The staff, the priority, and the target go together (the CHECK
 * `tickets_assignment_complete`). The server stores the target that the IT Admin sends and never computes it (BR8).
 * Order of checks: 404, version (409), validator (409), staff (422), target (422), then the write (flow.md).
 */
export async function assignTicket(
    sub: string,
    number: number,
    body: ParsedTicketAssignDTO,
    session: SessionActor,
    now: Date = businessNow(),
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockTicketForAdmin(tx, number);
        if (current.version !== body.version) throw staleVersion();
        transition("assign", stateOf(current));
        const staff = await requireEligibleStaff(tx, body.assignee_id);
        // 4b-1 and 4b-2: `now` stores the request time, `scheduled` must be later than `now`. The ticket is `new`, so 4b-4 always applies.
        const start = resolveStart(body, null, now);
        requireTargetAfter(body.target_at, now);
        requireFinishAfterStart("new", start.next, body.target_at);
        // An unassigned ticket has no helper (the trigger `tickets_pic_not_helper`), so the set starts empty.
        const helpers = await planHelpers(tx, { current: [], requested: body.helper_ids, pic_id: staff.id, keepWhenAbsent: false });

        await writeHelpers(tx, number, helpers);
        const updated = await tx.ticket.update({
            where: { number },
            data: { assignee_id: staff.id, priority: body.priority, target_at: body.target_at, planned_start_at: start.next, version: { increment: 1 } },
            select: DETAIL_SELECT,
        });
        const before: Record<string, Prisma.InputJsonValue | null> = { assignee: null, priority: null, target_at: null, planned_start_at: null };
        const after: Record<string, Prisma.InputJsonValue | null> = {
            assignee: { id: staff.id, name: staff.name }, priority: body.priority, target_at: body.target_at.toISOString(),
            planned_start_at: start.next?.toISOString() ?? null,
        };
        recordHelpers(before, after, helpers);
        await tx.ticketChange.create({
            data: { created_at: now, ticket_number: number, type: "assigned", version: updated.version, actor_id: person.id, before, after },
        });
        await notifyTicketEvent(tx, {
            type: "ticket_assigned", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: "it_admin",
            requester_id: current.requester_id, assignee_id: staff.id,
        });
        await notifyHelperChanges(tx, {
            ticket_number: number, version: updated.version, actor_id: person.id, pic_id: staff.id,
            added_ids: helpers.added.map((item) => item.id), removed_ids: helpers.removed.map((item) => item.id),
        });
        return detailOf(updated, session, person.id, now);
    }, TX_OPTIONS);
}

/**
 * Move an assigned ticket to another IT Staff (BR12, T8). The status stays. A priority or a target in the request is checked
 * as its own action too (ADR 0015 decision 8): a target on a `waiting_requester` ticket gives 409 (AC71). A value equal
 * to the stored one is no change: it is not recorded, and a target equal to the stored one skips the later-than-now check (BR7).
 */
export async function reassignTicket(
    sub: string,
    number: number,
    body: ParsedTicketReassignDTO,
    session: SessionActor,
    now: Date = businessNow(),
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);
    const holidays = await holidaysForRise(number, body.priority, now);

    return prisma.$transaction(async (tx) => {
        const current = await lockTicketForAdmin(tx, number);
        if (current.version !== body.version) throw staleVersion();
        const state = stateOf(current);
        transition("reassign", state);
        if (body.priority !== undefined) transition("change_priority", state);
        if (body.target_at !== undefined) transition("change_target", state);
        // ADR 0024 decision 3: a request with a start is checked as `change_start`, so work that began gives 409 before any field rule (AC87).
        if (body.start_mode !== undefined) transition("change_start", state);
        if (body.helper_ids !== undefined) transition("change_helpers", state);

        const staff = await requireEligibleStaff(tx, body.assignee_id);
        if (staff.id === current.assignee?.id) throw fieldRefused("assignee_id", "Staf IT sama dengan penanggung jawab saat ini");
        const schedule = resolveSchedule(current, body, now);
        const nextTarget = schedule.target;
        const priorityChanged = body.priority !== undefined && body.priority !== current.priority;
        // BR41: the old PIC leaves the ticket and is not a helper. An absent list keeps the helpers minus the new PIC.
        const helpers = await planHelpers(tx, { current: await readHelpers(tx, number), requested: body.helper_ids, pic_id: staff.id, keepWhenAbsent: true });

        const before: Record<string, Prisma.InputJsonValue | null> = { assignee: current.assignee ? { id: current.assignee.id, name: current.assignee.name } : null };
        const after: Record<string, Prisma.InputJsonValue | null> = { assignee: { id: staff.id, name: staff.name } };
        if (priorityChanged) { before["priority"] = current.priority; after["priority"] = body.priority ?? null; }
        if (schedule.targetChanged && nextTarget !== undefined) { before["target_at"] = current.target_at?.toISOString() ?? null; after["target_at"] = nextTarget.toISOString(); }
        if (schedule.startChanged) { before["planned_start_at"] = current.planned_start_at?.toISOString() ?? null; after["planned_start_at"] = schedule.start?.toISOString() ?? null; }
        recordHelpers(before, after, helpers);

        await writeHelpers(tx, number, helpers);
        const updated = await tx.ticket.update({
            where: { number },
            data: {
                assignee_id: staff.id,
                ...(priorityChanged && body.priority !== undefined ? { priority: body.priority, ...(await waitSchedulePatch(tx, current, body.priority, now, holidays)) } : {}),
                ...(schedule.targetChanged ? { target_at: nextTarget } : {}),
                ...(schedule.startChanged ? { planned_start_at: schedule.start } : {}),
                version: { increment: 1 },
            },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: { created_at: now, ticket_number: number, type: "reassigned", version: updated.version, actor_id: person.id, before, after },
        });
        await notifyTicketEvent(tx, {
            type: "ticket_reassigned", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: "it_admin",
            requester_id: current.requester_id, assignee_id: staff.id, previous_assignee_id: current.assignee?.id ?? null,
        });
        await notifyHelperChanges(tx, {
            ticket_number: number, version: updated.version, actor_id: person.id, pic_id: staff.id,
            added_ids: helpers.added.map((item) => item.id), removed_ids: helpers.removed.map((item) => item.id),
        });
        return detailOf(updated, session, person.id, now);
    }, TX_OPTIONS);
}

/**
 * Reject a `new` ticket, with or without an assignee (BR11, T5). The reason is plain text, stored as typed (BR20).
 * An assigned ticket keeps its assignee, priority, and target (A9). Nobody changes a `rejected` ticket afterwards.
 */
export async function rejectTicket(sub: string, number: number, body: ParsedTicketRejectDTO, session: SessionActor): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockTicketForAdmin(tx, number);
        if (current.version !== body.version) throw staleVersion();
        const status = transition("reject", stateOf(current));

        const updated = await tx.ticket.update({
            where: { number },
            data: { status, version: { increment: 1 } },
            select: { version: true },
        });
        await tx.ticketChange.create({
            data: {
                created_at: businessNow(), ticket_number: number, type: "rejected", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status, reason: body.reason },
            },
        });
        await notifyTicketEvent(tx, {
            type: "ticket_rejected", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: "it_admin",
            requester_id: current.requester_id, assignee_id: current.assignee?.id ?? null,
        });
        // Read the ticket after the history row exists: the answer holds `reject_reason` from that row.
        return detailOf(await tx.ticket.findUniqueOrThrow({ where: { number }, select: DETAIL_SELECT }), session, person.id);
    }, TX_OPTIONS);
}

/** The unchanged ticket as the viewer reads it, inside the transaction. A request that changes no value writes nothing (A1 of S2). */
async function unchangedDetail(
    tx: Prisma.TransactionClient, number: number, session: SessionActor, personId: string, now?: Date,
): Promise<{ ticket: ResponseTicketDTO; changed: false }> {
    const row = await tx.ticket.findUniqueOrThrow({ where: { number }, select: DETAIL_SELECT });
    return { ticket: detailOf(row, session, personId, now), changed: false };
}

/**
 * Change the type and the category of a `new` ticket with no assignee (BR14, F-13, A3). The category is the current one
 * (also when inactive now, S2 A7) or an active one. A request with no new value answers 200, keeps the version, and writes
 * nothing. `changed` tells the controller to log.
 */
export async function changeTicketType(
    sub: string,
    number: number,
    body: ParsedTicketChangeTypeDTO,
    session: SessionActor,
): Promise<{ ticket: ResponseTicketDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const nextCategoryId = body.category_id.toLowerCase();

    return prisma.$transaction(async (tx) => {
        const current = await lockTicketForAdmin(tx, number);
        if (current.version !== body.version) throw staleVersion();
        transition("change_type", stateOf(current));

        const categoryChanged = nextCategoryId !== current.category.id;
        const category = categoryChanged
            ? await tx.category.findFirst({ where: { id: nextCategoryId, is_active: true }, select: { id: true, name: true } })
            : current.category;
        if (!category) throw categoryRefused();

        const before: Record<string, Prisma.InputJsonValue> = {};
        const after: Record<string, Prisma.InputJsonValue> = {};
        if (body.type !== current.type) { before["type"] = current.type; after["type"] = body.type; }
        if (categoryChanged) {
            before["category"] = { id: current.category.id, name: current.category.name };
            after["category"] = { id: category.id, name: category.name };
        }
        if (Object.keys(after).length === 0) return unchangedDetail(tx, number, session, person.id);

        const updated = await tx.ticket.update({
            where: { number },
            data: { type: body.type, category_id: category.id, version: { increment: 1 } },
            select: { version: true },
        });
        await tx.ticketChange.create({
            data: { created_at: businessNow(), ticket_number: number, type: "reclassified", version: updated.version, actor_id: person.id, before, after },
        });
        // Read the ticket after the history row exists: the answer holds `type_category_locked` from that row (BR33).
        return { ticket: detailOf(await tx.ticket.findUniqueOrThrow({ where: { number }, select: DETAIL_SELECT }), session, person.id), changed: true };
    }, TX_OPTIONS);
}

/**
 * Change the priority, the target, or both of an assigned ticket (BR13, F-14). A priority is checked as `change_priority`
 * and a target as `change_target` (ADR 0015 decision 8), so a target in `waiting_requester` gives 409 (AC41). A target that
 * differs from the stored one must be later than `now` (BR7). A request with no new value writes nothing.
 */
export async function changeTicketPriority(
    sub: string,
    number: number,
    body: ParsedTicketChangePriorityDTO,
    session: SessionActor,
    now: Date = businessNow(),
): Promise<{ ticket: ResponseTicketDTO; changed: boolean; priorityChanged?: boolean; scheduleChanged?: boolean; helpersChanged?: boolean }> {
    const person = await requirePerson(sub);
    const holidays = await holidaysForRise(number, body.priority, now);

    return prisma.$transaction(async (tx) => {
        const current = await lockTicketForAdmin(tx, number);
        if (current.version !== body.version) throw staleVersion();
        const state = stateOf(current);
        if (body.priority !== undefined) transition("change_priority", state);
        if (body.target_at !== undefined) transition("change_target", state);
        if (body.start_mode !== undefined) transition("change_start", state);
        // ADR 0025 decision 5: a request with `helper_ids` is checked as `change_helpers`, also when the list does not differ.
        if (body.helper_ids !== undefined) transition("change_helpers", state);

        const nextPriority = body.priority;
        const schedule = resolveSchedule(current, body, now);
        const nextTarget = schedule.target;
        const priorityChanged = nextPriority !== undefined && nextPriority !== current.priority;
        const picId = current.assignee?.id;
        // The transition above needs a PIC for `change_helpers`; `picId` is read for the type only.
        const helpers = body.helper_ids !== undefined && picId !== undefined
            ? await planHelpers(tx, { current: await readHelpers(tx, number), requested: body.helper_ids, pic_id: picId, keepWhenAbsent: true })
            : null;
        const helpersChanged = helpers?.changed === true;
        if (!priorityChanged && !schedule.targetChanged && !schedule.startChanged && !helpersChanged) return unchangedDetail(tx, number, session, person.id, now);

        const before: Record<string, Prisma.InputJsonValue | null> = {};
        const after: Record<string, Prisma.InputJsonValue | null> = {};
        if (priorityChanged) { before["priority"] = current.priority; after["priority"] = nextPriority; }
        if (schedule.targetChanged && nextTarget !== undefined) { before["target_at"] = current.target_at?.toISOString() ?? null; after["target_at"] = nextTarget.toISOString(); }
        if (schedule.startChanged) { before["planned_start_at"] = current.planned_start_at?.toISOString() ?? null; after["planned_start_at"] = schedule.start?.toISOString() ?? null; }
        if (helpers !== null) recordHelpers(before, after, helpers);

        if (helpers !== null) await writeHelpers(tx, number, helpers);
        const updated = await tx.ticket.update({
            where: { number },
            data: {
                ...(priorityChanged && nextPriority !== undefined ? { priority: nextPriority, ...(await waitSchedulePatch(tx, current, nextPriority, now, holidays)) } : {}),
                ...(schedule.targetChanged ? { target_at: nextTarget } : {}),
                ...(schedule.startChanged ? { planned_start_at: schedule.start } : {}),
                version: { increment: 1 },
            },
            select: DETAIL_SELECT,
        });
        await tx.ticketChange.create({
            data: { created_at: now, ticket_number: number, type: "reprioritized", version: updated.version, actor_id: person.id, before, after },
        });
        if (helpers !== null && picId !== undefined) {
            await notifyHelperChanges(tx, {
                ticket_number: number, version: updated.version, actor_id: person.id, pic_id: picId,
                added_ids: helpers.added.map((item) => item.id), removed_ids: helpers.removed.map((item) => item.id),
            });
        }
        return {
            ticket: detailOf(updated, session, person.id, now),
            changed: true,
            priorityChanged,
            scheduleChanged: schedule.targetChanged || schedule.startChanged,
            helpersChanged,
        };
    }, TX_OPTIONS);
}

/**
 * Create a ticket for the person of the session (N3, flow.md → Create). The server sets the number, the requester,
 * the department, the status, the version, and the times (S10). The ticket row is the idempotency record (S11).
 * Up to 3 files (S3, flow.md → Post): the replay and the category come first, then the file checks, then the puts,
 * then one transaction. A refused file puts no object (AC31). Any failure after the first put deletes the objects (AB12).
 */
export async function createTicket(
    sub: string,
    body: RequestTicketCreateDTO,
    session: SessionActor,
    files: readonly UploadedFile[] = [],
): Promise<ResponseTicketCreateDTO> {
    const person = await requirePerson(sub);
    assertFileCount(files);
    const fields = {
        title: body.title.trim(),
        type: body.type,
        category_id: body.category_id.toLowerCase(),
        description: body.description.trim(),
    };
    const key = body.idempotency_key.toLowerCase();
    const hash = createRequestHash(fields, fileHashParts(files));

    // The read is the fast path of a replay. The unique index is the guard (D13).
    const replay = await findReplay(person.id, key, hash, session);
    if (replay) return replay;

    const category = await prisma.category.findFirst({ where: { id: fields.category_id, is_active: true }, select: { id: true } });
    if (!category) throw categoryRefused();

    const checked = checkFiles(files);
    const stored = await storeFiles(checked);

    try {
        const created = await prisma.$transaction(async (tx) => {
            const ticket = await tx.ticket.create({
                data: {
                    requester_id: person.id,
                    department_id: person.department_id,
                    category_id: fields.category_id,
                    type: fields.type,
                    title: fields.title,
                    description: fields.description,
                    status: transition("create", null),
                    idempotency_key: key,
                    request_hash: hash,
                },
                select: { number: true, version: true, status: true },
            });
            await tx.ticketChange.create({
                data: { created_at: businessNow(), ticket_number: ticket.number, type: "created", version: ticket.version, actor_id: person.id, after: { status: ticket.status } },
            });
            await notifyTicketEvent(tx, {
                type: "ticket_created", ticket_number: ticket.number, version: ticket.version, actor_id: person.id, actor_role: "requester",
                requester_id: person.id, assignee_id: null,
            });
            if (stored.length > 0) await tx.ticketAttachment.createMany({ data: attachmentRows(ticket.number, null, person.id, stored) });
            // One read after the writes, so the answer lists the files of this request (D09).
            return tx.ticket.findUniqueOrThrow({ where: { number: ticket.number }, select: DETAIL_SELECT });
        }, TX_OPTIONS);
        return { ...detailOf(created, session, person.id), replayed: false };
    } catch (error) {
        // The write did not commit: the objects of this request must go, whatever the cause (AB12, AB5).
        await discardObjects(stored.map((file) => file.object_key));
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it. Read the winner, compare the hash, and answer 200 or 409 as in the fast path.
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const winner = await findReplay(person.id, key, hash, session);
        if (!winner) throw error;
        return winner;
    }
}
