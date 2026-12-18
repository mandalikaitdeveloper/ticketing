import type { TicketPriorityDTO, TicketReplyKindDTO, TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import { PERMISSIONS, type PermissionKey } from "@ticketing/shared/rbac/permissions";
import { isTicketLate } from "@ticketing/shared/ticket/ticket-late";
import type { TicketTargetMarkEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { ConflictError } from "../../../lib/errors.js";
import { requestHash, type FileHashPart } from "../../../lib/idempotency.js";
import { addWorkingDays, type WorkingDayPredicate } from "../../../lib/working-time.js";

/**
 * The status validator of the ticket (ADR 0013 decision 1, ADR 0015 decisions 6 to 8, flow.md → Validator).
 * One table. The key is the pair `(status, assigned)`: `assigned` is true when `assignee_id` is not null.
 * The S2 rows (create, edit, cancel), the S3 rows (reply, remove), the S5 rows (and change_start, ADR 0024), and the S6 rows (start, request_info, resolve,
 * reopen, close) are here. The row order is the order of `allowed_actions`. Pure: no Prisma, no class. The web never copies this
 * table; it reads `allowed_actions` from the detail.
 *
 * Who may run a row (rbac flow.md → Allowed actions): each row names grants, a key and a relation to the ticket. No role exists.
 */
export type TransitionAction =
    | "create" | "edit" | "cancel" | "reply" | "remove"
    | "assign" | "reject" | "reassign" | "change_type" | "change_priority" | "change_target" | "change_start" | "change_helpers"
    | "start" | "request_info" | "resolve" | "reopen" | "close" | "close_without_response";

/** The S6 actions and the S10 close without a response. A call that names one of them must pass the grants of the caller. */
export type WorkAction = "start" | "request_info" | "resolve" | "reopen" | "close" | "close_without_response";

/** What the validator reads of a ticket. The service reads `assigned` from `assignee_id` under the row lock. */
export type TicketState = { status: TicketStatusDTO; assigned: boolean };

type Assignment = "none" | "assigned" | "any";
/**
 * How the person must relate to the ticket for the key to count (rbac flow.md → Allowed actions). `assigned` is the PIC only.
 * `team` is the PIC or a helper (ADR 0025): the reply family uses it, the work and close families keep `assigned`.
 */
type Relation = "own" | "assigned" | "team" | "all" | "none";
export type Grant = { key: PermissionKey; relation: Relation };

type TransitionRow = {
    action: TransitionAction;
    /** `null` means the action starts from no ticket. */
    from: readonly TicketStatusDTO[] | null;
    assignment: Assignment;
    /** `null` keeps the status of the ticket. */
    to: TicketStatusDTO | null;
    /** One granted key is enough. */
    grants: readonly Grant[];
};

const LIVE: readonly TicketStatusDTO[] = ["new", "in_progress", "waiting_requester"];

const own = (key: PermissionKey): Grant => ({ key, relation: "own" });
const assigned = (key: PermissionKey): Grant => ({ key, relation: "assigned" });
const team = (key: PermissionKey): Grant => ({ key, relation: "team" });
const all = (key: PermissionKey): Grant => ({ key, relation: "all" });
const K = PERMISSIONS.ticketing;
const REPLY_GRANTS = [own(K.ticketReplyOwn), team(K.ticketReplyAssigned), all(K.ticketReplyAll)] as const;
const CLOSE_GRANTS = [assigned(K.ticketCloseAssigned), all(K.ticketCloseAll)] as const;

const TRANSITIONS: readonly TransitionRow[] = [
    { action: "create", from: null, assignment: "none", to: "new", grants: [{ key: K.ticketCreate, relation: "none" }] },
    { action: "edit", from: ["new"], assignment: "none", to: "new", grants: [own(K.ticketUpdateOwn)] },
    { action: "cancel", from: ["new"], assignment: "none", to: "cancelled", grants: [own(K.ticketCancelOwn)] },
    // S3 BR4, BR5 and S6 BR12, BR14: a reply keeps the status in the three live statuses. The grant is the reply key of the scope
    // that covers the ticket. The answer of the Requester on `waiting_requester` moves the status in the reply service.
    { action: "reply", from: LIVE, assignment: "any", to: null, grants: REPLY_GRANTS },
    // S3 BR25: one row for a reply and a file. It leaves the status as it is.
    { action: "remove", from: LIVE, assignment: "any", to: null, grants: [own(K.ticketReplyOwn)] },
    { action: "assign", from: ["new"], assignment: "none", to: "new", grants: [all(K.ticketAssign)] },
    { action: "reject", from: ["new"], assignment: "any", to: "rejected", grants: [all(K.ticketReject)] },
    { action: "reassign", from: LIVE, assignment: "assigned", to: null, grants: [all(K.ticketAssign)] },
    { action: "change_type", from: ["new"], assignment: "none", to: null, grants: [all(K.ticketReclassify)] },
    { action: "change_priority", from: LIVE, assignment: "assigned", to: null, grants: [all(K.ticketAssign)] },
    { action: "change_target", from: ["new", "in_progress"], assignment: "assigned", to: null, grants: [all(K.ticketAssign)] },
    // ADR 0024 decision 3: the planned start changes only while work has not begun. No transition returns to `new`, so a reopen
    // never unlocks it, and a reject (a `rejected` status) locks it too. A request with a start is checked as this action (BR30).
    { action: "change_start", from: ["new"], assignment: "assigned", to: null, grants: [all(K.ticketAssign)] },
    // ADR 0025 decision 5: the helpers change while the ticket is live and has a PIC. A request with `helper_ids` is checked as this action,
    // also when the list does not differ.
    { action: "change_helpers", from: LIVE, assignment: "assigned", to: null, grants: [all(K.ticketAssign)] },
    { action: "start", from: ["new"], assignment: "assigned", to: "in_progress", grants: [assigned(K.ticketWork)] },
    { action: "request_info", from: ["in_progress"], assignment: "assigned", to: "waiting_requester", grants: [assigned(K.ticketWork)] },
    { action: "resolve", from: ["in_progress"], assignment: "assigned", to: "resolved", grants: [assigned(K.ticketWork)] },
    { action: "reopen", from: ["resolved"], assignment: "assigned", to: "in_progress", grants: [own(K.ticketReopenOwn)] },
    { action: "close", from: ["resolved"], assignment: "assigned", to: "closed", grants: CLOSE_GRANTS },
    // S10 BR1: the worker or the IT Admin closes a silent ticket. The time guard (`no_response_close_at`) is not here: the service checks it.
    { action: "close_without_response", from: ["waiting_requester"], assignment: "assigned", to: "closed", grants: CLOSE_GRANTS },
];

const INVALID_TRANSITION = "INVALID_STATUS_TRANSITION";

const assignmentMatches = (rule: Assignment, assigned: boolean): boolean =>
    rule === "any" || (rule === "assigned") === assigned;

const startsFrom = (row: TransitionRow, state: TicketState): boolean =>
    row.from !== null && row.from.includes(state.status) && assignmentMatches(row.assignment, state.assigned);

const grantedBy = (row: TransitionRow, grants: ReadonlySet<string>): boolean => row.grants.some((grant) => grants.has(grant.key));

const refused = () => new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", INVALID_TRANSITION);

/**
 * The granted keys of a person on one ticket (flow.md → Allowed actions). A grant holds when the effective keys hold the key and
 * the relation holds: `own` = the person is the Requester, `assigned` = the person is the PIC, `team` = the PIC or a helper,
 * `all` and `none` need nothing more. `ticket` is `null` for an action that starts from no ticket (create).
 */
export type TicketRelationInput = { requester_id: string; assignee_id: string | null; helper_ids: readonly string[] };

export function grantsOf(
    effectiveKeys: readonly string[],
    personId: string,
    ticket: TicketRelationInput | null,
): ReadonlySet<string> {
    const held = new Set(effectiveKeys);
    const granted = new Set<string>();
    for (const row of TRANSITIONS) {
        for (const grant of row.grants) {
            if (!held.has(grant.key)) continue;
            if (relationHolds(grant.relation, personId, ticket)) granted.add(grant.key);
        }
    }
    return granted;
}

function relationHolds(relation: Relation, personId: string, ticket: TicketRelationInput | null): boolean {
    if (relation === "all" || relation === "none") return true;
    if (ticket === null) return false;
    if (relation === "own") return ticket.requester_id === personId;
    if (relation === "team") return ticket.assignee_id === personId || ticket.helper_ids.includes(personId);
    return ticket.assignee_id === personId;
}

/**
 * Return the end status, or throw 409 INVALID_STATUS_TRANSITION (BR21, BR22). `state` is `null` for a create.
 * A call that passes `grants` also needs one row grant in the set, as a last guard. A call without `grants` checks the status only:
 * its service has checked the key at the gate and the scope in the row lock. The 403 for a worker action of a person who is not
 * the worker is the service step 2 (flow.md → Order of checks).
 */
export function transition(action: WorkAction, state: TicketState | null, grants: ReadonlySet<string>): TicketStatusDTO;
export function transition(action: TransitionAction, state: TicketState | null, grants?: ReadonlySet<string>): TicketStatusDTO;
export function transition(action: TransitionAction, state: TicketState | null, grants?: ReadonlySet<string>): TicketStatusDTO {
    const row = TRANSITIONS.find((item) => item.action === action);
    const allowed = row !== undefined && (row.from === null ? state === null : state !== null && startsFrom(row, state));
    if (!row || !allowed || (grants !== undefined && !grantedBy(row, grants))) throw refused();
    // `to: null` is a self-loop: the status stays (S3 reply and remove, S5 reassign and the change actions).
    if (row.to !== null) return row.to;
    // A self-loop has a status to keep. A create row has no state and always names its end status.
    if (state === null) throw refused();
    return state.status;
}

/** What a service reads of the session: the effective keys (`effectiveKeys`, README BR8). A body never names a key. */
export type SessionActor = { keys: readonly string[] };

/**
 * The actions of the table that start from `state` and are granted, in table order, once each. A UX hint: the server checks
 * again at each write (AC34).
 */
export function allowedActions(state: TicketState, grants: ReadonlySet<string>): Exclude<TransitionAction, "create">[] {
    return TRANSITIONS.flatMap((row) => (row.action !== "create" && grantedBy(row, grants) && startsFrom(row, state) ? [row.action] : []));
}

/** True when one grant of the action row is in the set. The status is not checked. A last guard for a service that locked the row. */
export function canAct(action: TransitionAction, grants: ReadonlySet<string>): boolean {
    const row = TRANSITIONS.find((item) => item.action === action);
    return row !== undefined && grantedBy(row, grants);
}

/** The label that a thread row stores for its sender (`ticket_replies.sender_role`, CHECK `ticket_replies_kind_sender`). Not a permission. */
export type SenderRole = "requester" | "it_staff" | "it_admin";

/**
 * The thread label of a reply sender, from the key that granted the reply: the own key gives `requester`, the all key gives
 * `it_admin`, the assigned key gives `it_staff`. A work action (question, solution) is always `it_staff`: the assignee.
 */
export function replySenderRole(grants: ReadonlySet<string>): SenderRole {
    if (grants.has(PERMISSIONS.ticketing.ticketReplyOwn)) return "requester";
    return grants.has(PERMISSIONS.ticketing.ticketReplyAll) ? "it_admin" : "it_staff";
}

/** What `targetMark` reads of a ticket: the state, the target, and the time of the resolve. */
export type TargetMarkInput = { status: TicketStatusDTO; assigned: boolean; target_at: Date | null; resolved_at: Date | null };

/**
 * The lateness mark of a ticket at `now` (flow.md → Lateness mark, BR23, BR24). Computed at each read: no column, no job.
 * A live ticket is `overdue` once `now` is later than the target. A ticket that was resolved compares the resolve time with the
 * target and keeps the answer after the close. A ticket with no target, a waiting ticket, and a ticket that nobody resolved have none.
 */
export function targetMark(ticket: TargetMarkInput, now: Date): TicketTargetMarkEnumDTO | null {
    const { status, target_at: target, resolved_at: resolvedAt } = ticket;
    if (target === null) return null;
    if (status === "in_progress" || (status === "new" && ticket.assigned)) return isTicketLate(status, target, now) ? "overdue" : null;
    if ((status === "resolved" || status === "closed") && resolvedAt !== null) return resolvedAt.getTime() <= target.getTime() ? "on_time" : "overdue";
    return null;
}

/** The reminder moment and the drop moment of a wait. Both are set, or both are null (the CHECK `tickets_drop_pair`). */
export type DropPair = { priority_reminder_at: Date | null; next_priority_drop_at: Date | null };

/**
 * The reminder and the drop moments counted from `from` (S10 BR2, BR3, BR11): 4 and 5 working days for `high` and `medium`;
 * none for `low` (the CHECK `tickets_drop_priority`) and for a ticket without a priority. The one place of this rule (N4).
 */
export function dropPairFrom(priority: TicketPriorityDTO | null, from: Date, isWorkingDay: WorkingDayPredicate): DropPair {
    if (priority !== "high" && priority !== "medium") return { priority_reminder_at: null, next_priority_drop_at: null };
    return { priority_reminder_at: addWorkingDays(from, 4, isWorkingDay), next_priority_drop_at: addWorkingDays(from, 5, isWorkingDay) };
}

/** The whole schedule of a new wait (BR13): the pair of `dropPairFrom` and the close moment 5 working days after `now`. */
export function waitScheduleFrom(priority: TicketPriorityDTO | null, now: Date, isWorkingDay: WorkingDayPredicate): DropPair & { no_response_close_at: Date } {
    return { ...dropPairFrom(priority, now, isWorkingDay), no_response_close_at: addWorkingDays(now, 5, isWorkingDay) };
}

/** What `closeOpenFlags` reads of a ticket. */
export type CloseOpenInput = { status: TicketStatusDTO; no_response_close_at: Date | null; close_allowed_at: Date | null };

/**
 * The two open flags of an answer (S10 BR24, ADR 0021 decision 5), both from one `now`. The web compares no time.
 * `no_response_close_open`: a waiting ticket whose close moment has come. `close_open`: a resolved ticket whose grace period has ended.
 */
export function closeOpenFlags(ticket: CloseOpenInput, now: Date): { no_response_close_open: boolean; close_open: boolean } {
    const reached = (moment: Date | null): boolean => moment !== null && now.getTime() >= moment.getTime();
    return {
        no_response_close_open: ticket.status === "waiting_requester" && reached(ticket.no_response_close_at),
        close_open: ticket.status === "resolved" && reached(ticket.close_allowed_at),
    };
}

/**
 * SHA-256 of a reply request: the ticket number of the URL, the text after trim, and the file list in order (flow.md → Post, step 2).
 * The ticket number is part of the hash, so the same key and text on another ticket never replays (AC66, AB27).
 */
export function replyRequestHash(ticketNumber: number, body: string, files: readonly FileHashPart[], kind: TicketReplyKindDTO = "reply"): string {
    // A plain reply keeps the S3 digest. Another kind adds one part, so the same key and text under another kind conflicts (S6 flow.md → Idempotency).
    return requestHash(kind === "reply" ? [ticketNumber, body.trim(), files] : [ticketNumber, body.trim(), files, kind]);
}

export type CreateHashFields = {
    title: string;
    type: TicketTypeDTO;
    category_id: string;
    description: string;
};

/**
 * SHA-256 of the four fields of a create request after trim, in a fixed order (BR26, A2), and the file list in order
 * (ADR 0013 decision 4, N2). The idempotency key is not part of the hash. The generic part lives in `lib/idempotency.ts`.
 * A create with no file adds no part, so its digest is the S2 digest.
 */
export function createRequestHash(fields: CreateHashFields, files: readonly FileHashPart[] = []): string {
    const parts: unknown[] = [fields.title.trim(), fields.type, fields.category_id.toLowerCase(), fields.description.trim()];
    if (files.length > 0) parts.push(files);
    return requestHash(parts);
}
