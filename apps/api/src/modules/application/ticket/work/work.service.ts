import { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { ticketScope } from "@ticketing/shared/rbac/scope";
import prisma from "../../../../config/prisma.js";
import { businessNow } from "../../../../lib/clock.js";
import { ConflictError, ForbiddenError } from "../../../../lib/errors.js";
import { isPrismaUniqueErrorOn } from "../../../../lib/prisma-errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import { addWorkingDays, workingDayPredicate } from "../../../../lib/working-time.js";
import {
    assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, type UploadedFile,
} from "../internal/attachment.shared.js";
import { loadHolidayDates } from "../internal/holiday-window.shared.js";
import { decideStored, findReplyByKey } from "../internal/reply-record.shared.js";
import { notifyTicketEvent } from "../notification/notification.service.js";
import type { RequestTicketReplyDTO } from "../reply/reply.schema.js";
import { DETAIL_SELECT, TX_OPTIONS, assertTicketNumber, requirePerson, scopeSql, scopeWhere, searchFilter, staleVersion, ticketNotFound, viewerGrants, toTicketDetail } from "../ticket.service.js";
import { allowedActions, canAct, closeOpenFlags, grantsOf, replyRequestHash, targetMark, transition, waitScheduleFrom, type SessionActor, type SenderRole, type WorkAction } from "../ticket.utils.js";
import type { ResponseTicketDTO } from "../ticket.schema.js";
import type {
    QueryTicketWorklistDTO, RequestTicketCloseDTO, RequestTicketCloseNoResponseDTO, RequestTicketStartDTO, ResponseTicketWorklistDTO, ResponseTicketWorkResultDTO,
} from "./work.schema.js";

/**
 * The work of the assignee on own tickets (S6, flow.md): the worklist "Antrean Saya" and the actions of the worker.
 * The keys come from the session snapshot of the request (rbac BR8), never from a request value. Each action has its own row
 * scope: `ticket:work` covers the assigned rows, `ticket:reopen-own` the own rows, the close keys their own families (rbac BR3).
 */

/** What the service reads of the session: the effective keys. */
export type WorkSession = SessionActor;

/** The tab statuses (BR1). `status` of the query narrows the tab, and the schema already refused a status outside it (D3). */
const TAB_STATUSES: Record<QueryTicketWorklistDTO["tab"], readonly TicketStatusDTO[]> = {
    active: ["new", "in_progress", "waiting_requester"],
    to_close: ["resolved"],
    history: ["closed", "rejected", "cancelled"],
};

const noWorklistKey = () => new ForbiddenError("Akses antrean kerja memerlukan izin melihat tiket yang ditugaskan");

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
    requester_id: true,
    assignee_id: true,
    requester: { select: { name: true } },
    department: { select: { slug: true, display_name: true } },
} satisfies Prisma.TicketSelect;

/** Order per tab (api.md → List query): Aktif by the nearest target; the others by the latest change. The number breaks a tie (D10). */
const orderOf = (tab: QueryTicketWorklistDTO["tab"]): Prisma.TicketOrderByWithRelationInput[] =>
    tab === "active" ? [{ target_at: "asc" }, { number: "asc" }] : [{ updated_at: "desc" }, { number: "desc" }];

/**
 * The tickets assigned to the person, one tab, paged (BR1, BR2). The gate of the service is the assigned read scope of the keys:
 * `ticket:read-assigned` is an actor key, so the `is_system` bypass never gives it (AC3). The scope is `assignee_id` = the person,
 * so an unassigned ticket shows in no tab (AC2). One page query, one count, and no query per row (D09, T09). `now` is one value for the page (BR23).
 */
export async function listWorklist(
    sub: string,
    query: QueryTicketWorklistDTO,
    session: WorkSession,
    now: Date = businessNow(),
): Promise<ResponseTicketWorklistDTO> {
    if (!ticketScope(session.keys).read.team) throw noWorklistKey();
    const person = await requirePerson(sub);
    // ADR 0025 decision 8: the active and history tabs list the tickets where the person is the PIC or a helper. Perlu Ditutup stays PIC-only.
    // The condition sits in `AND`, because `searchFilter` owns the top-level `OR`.
    const mine: Prisma.TicketWhereInput = query.tab === "to_close"
        ? { assignee_id: person.id }
        : { OR: [{ assignee_id: person.id }, { helpers: { some: { person_id: person.id } } }] };
    const where: Prisma.TicketWhereInput = {
        AND: [mine],
        status: query.status !== undefined ? query.status : { in: [...TAB_STATUSES[query.tab]] },
        ...(query.priority ? { priority: query.priority } : {}),
        ...searchFilter(query.search),
    };
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticket.findMany({ where, select: WORKLIST_SELECT, orderBy: orderOf(query.tab), skip, take }),
        prisma.ticket.count({ where }),
    ]);
    const items = rows.map((row) => {
        // The CHECK `tickets_assignment_complete` gives every assigned ticket a priority and a target. Null here is a data fault.
        if (row.priority === null || row.target_at === null) throw new Error(`ticket ${row.number} is assigned without a priority or a target`);
        // The where clause matched the PIC or a helper row of the person: no read per row is needed to tell them apart (D09).
        const role = row.assignee_id === person.id ? "pic" as const : "helper" as const;
        return {
            number: row.number,
            title: row.title,
            status: row.status,
            priority: row.priority,
            target_at: row.target_at,
            target_mark: targetMark({ status: row.status, assigned: true, target_at: row.target_at, resolved_at: row.resolved_at }, now),
            role,
            requester: row.requester,
            department: row.department,
            version: row.version,
            allowed_actions: allowedActions(
                { status: row.status, assigned: true },
                grantsOf(session.keys, person.id, { requester_id: row.requester_id, assignee_id: row.assignee_id, helper_ids: role === "helper" ? [person.id] : [] }),
            ),
            close_allowed_at: row.close_allowed_at,
            no_response_close_at: row.no_response_close_at,
            ...closeOpenFlags(row, now),
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    });
    return { items, total, page: query.page, take, query };
}

// ---- The worker actions. One locked transaction each (N6, flow.md → Write shape). ----

const notWorker = () => new ForbiddenError("Hanya penanggung jawab tiket yang dapat melakukan aksi ini");

const K = PERMISSIONS.ticketing;

/** The rows that one action may touch, as a Prisma filter and as a tagged SQL fragment (starts with `AND`). */
type ActionScope = { where: Prisma.TicketWhereInput; sql: Prisma.Sql };

/**
 * The row scope of an action from the keys (rbac BR3, BR5). `start`, `request_info`, and `resolve` need `ticket:work` and the
 * assigned rows. `reopen` needs `ticket:reopen-own` and the own rows. The close actions use the union of the close keys.
 * A row outside the scope gives 404, the same as a missing number, and no lock is taken on it.
 */
function actionScope(action: WorkAction, session: WorkSession, personId: string): ActionScope {
    const held = new Set(session.keys);
    // A session without any key of the action gets 403 before any row is read: a missing key is not a missing row (README BR3).
    if (action === "start" || action === "request_info" || action === "resolve") {
        if (!held.has(K.ticketWork)) throw notWorker();
        return { where: { assignee_id: personId }, sql: Prisma.sql`AND assignee_id = ${personId}` };
    }
    if (action === "reopen") {
        if (!held.has(K.ticketReopenOwn)) throw notWorker();
        return { where: { requester_id: personId }, sql: Prisma.sql`AND requester_id = ${personId}` };
    }
    if (!held.has(K.ticketCloseAssigned) && !held.has(K.ticketCloseAll)) throw notWorker();
    return { where: scopeWhere(session, "close", personId), sql: scopeSql(session, "close", personId) };
}

/** The thread and notification label of a close: the all key gives `it_admin`, else `it_staff` (the assignee). */
const closeRoleOf = (grants: ReadonlySet<string>): SenderRole => (grants.has(K.ticketCloseAll) ? "it_admin" : "it_staff");

/**
 * Lock the ticket row for a worker or close action and read what the checks need (D04, D14, flow.md → Order of checks, step 1).
 * `scope` is the row scope of the action: another row gives 404, the same as a missing number (BR3), and no lock is taken on it.
 * After the wait for a lock, the read sees the committed version.
 */
async function lockForWork(tx: Prisma.TransactionClient, number: number, scope: Prisma.Sql) {
    assertTicketNumber(number);
    const locked = await tx.$queryRaw<{ number: number }[]>`SELECT number FROM tickets WHERE number = ${number} ${scope} FOR UPDATE`;
    if (locked.length === 0) throw ticketNotFound();
    return tx.ticket.findUniqueOrThrow({
        where: { number },
        select: {
            status: true, version: true, priority: true, assignee_id: true, requester_id: true, close_allowed_at: true,
            no_response_close_at: true, first_responded_at: true,
        },
    });
}

/** The answer of a write: the detail with the actions of the caller on the new state. */
function answerOf(
    updated: Prisma.TicketGetPayload<{ select: typeof DETAIL_SELECT }>,
    personId: string,
    session: WorkSession,
    now: Date,
): ResponseTicketDTO {
    return toTicketDetail(updated, viewerGrants(updated, session, personId), personId, now);
}

const stateOf = (row: { status: TicketStatusDTO; assignee_id: string | null }) => ({ status: row.status, assigned: row.assignee_id !== null });

/**
 * Start an assigned `new` ticket (BR4, BR5, T7). The gate of the service is the work key (AC3, AB17). Order of checks:
 * the key and the scope (404), the grant (403), the version (409), the validator (409), then the write.
 * No text, no file, no idempotency key: a replay carries the old version and gets 409 `STALE_VERSION` (S5 rule).
 */
export async function startTicket(
    sub: string,
    number: number,
    body: RequestTicketStartDTO,
    session: WorkSession,
    now: Date = businessNow(),
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockForWork(tx, number, actionScope("start", session, person.id).sql);
        const grants = grantsOf(session.keys, person.id, { requester_id: current.requester_id, assignee_id: current.assignee_id, helper_ids: [] });
        if (!canAct("start", grants)) throw notWorker();
        if (current.version !== body.version) throw staleVersion();
        const status = transition("start", stateOf(current), grants);

        const updated = await tx.ticket.update({ where: { number }, data: { status, version: { increment: 1 } }, select: DETAIL_SELECT });
        await tx.ticketChange.create({
            data: {
                created_at: now, ticket_number: number, type: "started", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        await notifyTicketEvent(tx, {
            type: "work_started", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: "it_staff",
            requester_id: current.requester_id, assignee_id: current.assignee_id,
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
    now: Date = businessNow(),
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockForWork(tx, number, actionScope("close", session, person.id).sql);
        const grants = grantsOf(session.keys, person.id, { requester_id: current.requester_id, assignee_id: current.assignee_id, helper_ids: [] });
        if (!canAct("close", grants)) throw notWorker();
        const role = closeRoleOf(grants);
        if (current.version !== body.version) throw staleVersion();
        const status = transition("close", stateOf(current), grants);
        // A `resolved` ticket always has the time (the CHECK `tickets_resolved_pair`). Null here is a data fault, never a free close.
        if (current.close_allowed_at === null) throw new Error(`ticket ${number} is resolved without close_allowed_at`);
        if (now.getTime() < current.close_allowed_at.getTime()) throw gracePeriodActive(current.close_allowed_at);

        const updated = await tx.ticket.update({ where: { number }, data: { status, version: { increment: 1 } }, select: DETAIL_SELECT });
        await tx.ticketChange.create({
            data: {
                created_at: now, ticket_number: number, type: "closed", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status },
            },
        });
        await notifyTicketEvent(tx, {
            type: "ticket_closed", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: role,
            requester_id: current.requester_id, assignee_id: current.assignee_id,
        });
        return answerOf(updated, person.id, session, now);
    }, TX_OPTIONS);
}

const responseWaitActive = (closeAt: Date | null) =>
    new ConflictError("Tiket belum dapat ditutup tanpa tanggapan", "RESPONSE_WAIT_ACTIVE", closeAt === null ? undefined : { no_response_close_at: closeAt.toISOString() });

/**
 * Close a `waiting_requester` ticket that got no answer, with a reason (S10 T15, BR13 to BR15). The worker and the IT Admin close.
 * Order of checks (flow.md): the scope (404), the kind (403), the version (409), the validator (409), the close moment (409),
 * then the write. All of them run under the row lock. A ticket that waits without a close moment is not open yet (BR21).
 * The reason lives in the `closed_no_response` history row, as typed (BR14). `now` is an argument so a test freezes the clock (N6).
 */
export async function closeWithoutResponse(
    sub: string,
    number: number,
    body: RequestTicketCloseNoResponseDTO,
    session: WorkSession,
    now: Date = businessNow(),
): Promise<ResponseTicketDTO> {
    const person = await requirePerson(sub);

    return prisma.$transaction(async (tx) => {
        const current = await lockForWork(tx, number, actionScope("close_without_response", session, person.id).sql);
        const grants = grantsOf(session.keys, person.id, { requester_id: current.requester_id, assignee_id: current.assignee_id, helper_ids: [] });
        if (!canAct("close_without_response", grants)) throw notWorker();
        const role = closeRoleOf(grants);
        if (current.version !== body.version) throw staleVersion();
        const status = transition("close_without_response", stateOf(current), grants);
        if (current.no_response_close_at === null || now.getTime() < current.no_response_close_at.getTime()) {
            throw responseWaitActive(current.no_response_close_at);
        }

        const updated = await tx.ticket.update({
            where: { number },
            data: {
                status, waiting_since: null, priority_reminder_at: null, next_priority_drop_at: null, no_response_close_at: null,
                wait_priority_dropped: false, version: { increment: 1 },
            },
            select: DETAIL_SELECT,
        });
        // The reason is stored as typed (BR14). The row is read back with the detail: `close_reason` comes from this row.
        const change = await tx.ticketChange.create({
            data: {
                created_at: now, ticket_number: number, type: "closed_no_response", version: updated.version, actor_id: person.id,
                before: { status: current.status }, after: { status, reason: body.reason },
            },
            select: { type: true, after: true },
        });
        // BR16: the Requester, and the assignee when an IT Admin closes. The actor never gets a notice (S9 BR2).
        await notifyTicketEvent(tx, {
            type: "ticket_closed_no_response", ticket_number: number, version: updated.version, actor_id: person.id, actor_role: role,
            requester_id: current.requester_id, assignee_id: current.assignee_id,
        });
        return answerOf({ ...updated, changes: [change] }, person.id, session, now);
    }, TX_OPTIONS);
}

// ---- The three text actions: request info, resolve, reopen. They post one thread entry through the S3 steps (N4). ----

/** What one text action changes. The rest of the flow is the same for the three (flow.md → Write shape). */
type TextActionSpec = {
    action: Extract<WorkAction, "request_info" | "resolve" | "reopen">;
    /** The thread kind of the entry. */
    kind: "question" | "solution" | "explanation";
    /** The history type. */
    change: "info_requested" | "resolved" | "reopened";
    /** The notification type of the event (flow.md → Writers). */
    event: "info_requested" | "ticket_resolved" | "ticket_reopened";
    /** The thread label of the sender (`ticket_replies.sender_role`, the CHECK `ticket_replies_kind_sender`). */
    role: SenderRole;
};

const REQUEST_INFO: TextActionSpec = { action: "request_info", kind: "question", change: "info_requested", event: "info_requested", role: "it_staff" };
const RESOLVE: TextActionSpec = { action: "resolve", kind: "solution", change: "resolved", event: "ticket_resolved", role: "it_staff" };
const REOPEN: TextActionSpec = { action: "reopen", kind: "explanation", change: "reopened", event: "ticket_reopened", role: "requester" };

/** The answer of a replay or a new post: the detail of the ticket as it is now, with the flag. */
const withFlag = (detail: ResponseTicketDTO, replayed: boolean): ResponseTicketWorkResultDTO => ({ ...detail, replayed });

/**
 * Post a question, a solution, or an explanation, and move the ticket (flow.md → Order of checks). Order: the session gate,
 * the scope (404), the actor kind (403), the replay (200 or 409), the version (409), the validator (409), the file checks
 * (422 or 413), the puts, then one transaction that repeats the checks from the scope to the validator under the row lock.
 * Any end without a new row deletes the objects of this request (AB12). The holiday read is one bounded query before the lock.
 */
async function postTextAction(
    spec: TextActionSpec,
    sub: string,
    number: number,
    body: RequestTicketReplyDTO,
    files: readonly UploadedFile[],
    session: WorkSession,
    now: Date,
): Promise<ResponseTicketWorkResultDTO> {
    const role = spec.role;
    const person = await requirePerson(sub);
    assertFileCount(files);
    const text = body.body.trim();
    const version = Number(body.version);
    const key = body.idempotency_key.toLowerCase();
    const hash = replyRequestHash(number, text, fileHashParts(files), spec.kind);
    const scope = actionScope(spec.action, session, person.id);
    // The work scope is the PIC (`actionScope`), so a helper never reaches this grant check.
    const grantsFor = (row: { requester_id: string; assignee_id: string | null }) => grantsOf(session.keys, person.id, { ...row, helper_ids: [] });

    /** A replay answers with the ticket as it is now. `null` means the request is new. A conflict throws 409. */
    const replayOf = async (db: Prisma.TransactionClient | typeof prisma): Promise<ResponseTicketWorkResultDTO | null> => {
        const found = decideStored(await findReplyByKey(db, person.id, key), hash, number);
        if (found === null) return null;
        const row = await db.ticket.findFirstOrThrow({ where: { number, ...scope.where }, select: DETAIL_SELECT });
        return withFlag(answerOf(row, person.id, session, now), true);
    };

    // Fast path: no write and no lock. The transaction below decides.
    assertTicketNumber(number);
    const ticket = await prisma.ticket.findFirst({
        where: { number, ...scope.where }, select: { version: true, status: true, assignee_id: true, requester_id: true },
    });
    if (!ticket) throw ticketNotFound();
    const fastGrants = grantsFor(ticket);
    if (!canAct(spec.action, fastGrants)) throw notWorker();
    const early = await replayOf(prisma);
    if (early) return early;
    if (ticket.version !== version) throw staleVersion();
    transition(spec.action, stateOf(ticket), fastGrants);

    // Resolve counts the grace period and request info counts the wait schedule (S10 BR13): one bounded holiday read before the lock.
    const holidays = spec.action === "resolve" || spec.action === "request_info" ? workingDayPredicate(await loadHolidayDates(now)) : null;
    const uploaded = await storeFiles(checkFiles(files));
    const objectKeys = uploaded.map((file) => file.object_key);

    let outcome: ResponseTicketWorkResultDTO;
    try {
        outcome = await prisma.$transaction(async (tx) => {
            const current = await lockForWork(tx, number, scope.sql);
            const grants = grantsFor(current);
            if (!canAct(spec.action, grants)) throw notWorker();
            const replay = await replayOf(tx);
            if (replay) return replay;
            if (current.version !== version) throw staleVersion();
            const status = transition(spec.action, stateOf(current), grants);

            const nextVersion = current.version + 1;
            const created = await tx.ticketReply.create({
                data: {
                    ticket_number: number, sender_id: person.id, sender_role: role, kind: spec.kind, body: text,
                    version: nextVersion, idempotency_key: key, request_hash: hash,
                },
                select: { id: true },
            });
            if (uploaded.length > 0) await tx.ticketAttachment.createMany({ data: attachmentRows(number, created.id, person.id, uploaded) });

            // `first_responded_at` is set by the first IT entry only. The row is locked, so a read and a write cannot race (flow.md → Write shape).
            const firstResponse = current.first_responded_at ?? now;
            const closeAllowedAt = holidays === null || spec.action !== "resolve" ? null : addWorkingDays(now, 5, holidays);
            // S10 BR2, BR3, BR13: a new wait starts with its schedule. The priority is the locked one: it is never null for an assigned ticket.
            const waitSchedule = holidays === null || spec.action !== "request_info" ? {} : { ...waitScheduleFrom(current.priority, now, holidays), wait_priority_dropped: false };
            const updated = await tx.ticket.update({
                where: { number },
                data: {
                    status,
                    version: { increment: 1 },
                    ...(spec.action === "request_info" ? { waiting_since: now, first_responded_at: firstResponse, ...waitSchedule } : {}),
                    ...(spec.action === "resolve" ? { resolved_at: now, close_allowed_at: closeAllowedAt, first_responded_at: firstResponse } : {}),
                    ...(spec.action === "reopen" ? { resolved_at: null, close_allowed_at: null } : {}),
                },
                select: DETAIL_SELECT,
            });
            await tx.ticketChange.create({
                data: {
                    created_at: now, ticket_number: number, type: spec.change, version: nextVersion, actor_id: person.id,
                    before: { status: current.status },
                    after: {
                        status, reply_id: created.id, attachments: uploaded.length,
                        ...(closeAllowedAt === null ? {} : { close_allowed_at: closeAllowedAt.toISOString() }),
                    },
                },
            });
            // One event for each action (A4): request info writes `info_requested` only, never also `it_replied`.
            await notifyTicketEvent(tx, {
                type: spec.event, ticket_number: number, version: nextVersion, actor_id: person.id, actor_role: role,
                requester_id: current.requester_id, assignee_id: current.assignee_id,
            });
            return withFlag(answerOf(updated, person.id, session, now), false);
        }, TX_OPTIONS);
    } catch (error) {
        await discardObjects(objectKeys);
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the catch runs
        // outside it: apply the same replay rule to the winner (E03).
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const late = await replayOf(prisma);
        if (!late) throw error;
        return late;
    }
    // The transaction ended on a replay found under the lock: no row was written, so this request's objects go.
    if (outcome.replayed) await discardObjects(objectKeys);
    return outcome;
}

/** Ask the Requester a question and wait for the answer (BR6, T9). */
export const requestInfo = (
    sub: string, number: number, body: RequestTicketReplyDTO, files: readonly UploadedFile[], session: WorkSession, now: Date = businessNow(),
) => postTextAction(REQUEST_INFO, sub, number, body, files, session, now);

/** Resolve with a solution and open the grace period of 5 working days (BR7, BR21, T12). */
export const resolveTicket = (
    sub: string, number: number, body: RequestTicketReplyDTO, files: readonly UploadedFile[], session: WorkSession, now: Date = businessNow(),
) => postTextAction(RESOLVE, sub, number, body, files, session, now);

/** "Masih bermasalah": the Requester sends an explanation and the ticket goes back to the worker (BR8, T13). */
export const reopenTicket = (
    sub: string, number: number, body: RequestTicketReplyDTO, files: readonly UploadedFile[], session: WorkSession, now: Date = businessNow(),
) => postTextAction(REOPEN, sub, number, body, files, session, now);
