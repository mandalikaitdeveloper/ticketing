import type { TicketPriorityDTO, TicketReplyKindDTO, TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import { isTicketLate } from "@ticketing/shared/ticket/ticket-late";
import type { TicketTargetMarkEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { ConflictError } from "../../../lib/errors.js";
import { requestHash, type FileHashPart } from "../../../lib/idempotency.js";
import { addWorkingDays, type WorkingDayPredicate } from "../../../lib/working-time.js";

/**
 * The status validator of the ticket (ADR 0013 decision 1, ADR 0015 decisions 6 to 8, flow.md → Validator).
 * One table. The key is the pair `(status, assigned)`: `assigned` is true when `assignee_id` is not null.
 * The S2 rows (create, edit, cancel), the S3 rows (reply, remove), the S5 rows, and the S6 rows (start, request_info, resolve,
 * reopen, close) are here. Later slices add the rows of their own endpoints, with their tests. The row order is the order of
 * `allowed_actions`. Pure: no Prisma, no class. The web never copies this table; it reads `allowed_actions` from the detail.
 *
 * The actor kinds (ADR 0016, flow.md → Validator): `requester` is the Requester of the ticket, `worker` is the assignee who
 * holds a real IT Staff key, `it_admin` is the IT Admin role. One person can hold two kinds (an IT Admin who is the worker).
 */
export type TransitionAction =
    | "create" | "edit" | "cancel" | "reply" | "remove"
    | "assign" | "reject" | "reassign" | "change_type" | "change_priority" | "change_target"
    | "start" | "request_info" | "resolve" | "reopen" | "close" | "close_without_response";

/** The S6 actions and the S10 close without a response. A call that names one of them must pass the actor kinds of the caller. */
export type WorkAction = "start" | "request_info" | "resolve" | "reopen" | "close" | "close_without_response";

/** What the validator reads of a ticket. The service reads `assigned` from `assignee_id` under the row lock. */
export type TicketState = { status: TicketStatusDTO; assigned: boolean };

type Assignment = "none" | "assigned" | "any";
export type ActorKind = "requester" | "worker" | "it_admin";

type TransitionRow = {
    action: TransitionAction;
    /** `null` means the action starts from no ticket. */
    from: readonly TicketStatusDTO[] | null;
    assignment: Assignment;
    /** `null` keeps the status of the ticket. */
    to: TicketStatusDTO | null;
    /** The kinds that may run the action: one match is enough. */
    actors: readonly ActorKind[];
};

const LIVE: readonly TicketStatusDTO[] = ["new", "in_progress", "waiting_requester"];

const TRANSITIONS: readonly TransitionRow[] = [
    { action: "create", from: null, assignment: "none", to: "new", actors: ["requester"] },
    { action: "edit", from: ["new"], assignment: "none", to: "new", actors: ["requester"] },
    { action: "cancel", from: ["new"], assignment: "none", to: "cancelled", actors: ["requester"] },
    // S3 BR4, BR5 and S6 BR12, BR14: a reply keeps the status in the three live statuses, for the Requester, the worker, and the
    // IT Admin. The answer of the Requester on `waiting_requester` moves the status in the reply service (T10 of the plan, flow.md → Answer).
    { action: "reply", from: LIVE, assignment: "any", to: null, actors: ["requester", "worker", "it_admin"] },
    // S3 BR25: one row for a reply and a file. It leaves the status as it is.
    { action: "remove", from: LIVE, assignment: "any", to: null, actors: ["requester"] },
    { action: "assign", from: ["new"], assignment: "none", to: "new", actors: ["it_admin"] },
    { action: "reject", from: ["new"], assignment: "any", to: "rejected", actors: ["it_admin"] },
    { action: "reassign", from: LIVE, assignment: "assigned", to: null, actors: ["it_admin"] },
    { action: "change_type", from: ["new"], assignment: "none", to: null, actors: ["it_admin"] },
    { action: "change_priority", from: LIVE, assignment: "assigned", to: null, actors: ["it_admin"] },
    { action: "change_target", from: ["new", "in_progress"], assignment: "assigned", to: null, actors: ["it_admin"] },
    { action: "start", from: ["new"], assignment: "assigned", to: "in_progress", actors: ["worker"] },
    { action: "request_info", from: ["in_progress"], assignment: "assigned", to: "waiting_requester", actors: ["worker"] },
    { action: "resolve", from: ["in_progress"], assignment: "assigned", to: "resolved", actors: ["worker"] },
    { action: "reopen", from: ["resolved"], assignment: "assigned", to: "in_progress", actors: ["requester"] },
    { action: "close", from: ["resolved"], assignment: "assigned", to: "closed", actors: ["worker", "it_admin"] },
    // S10 BR1: the worker or the IT Admin closes a silent ticket. The time guard (`no_response_close_at`) is not here: the service checks it.
    { action: "close_without_response", from: ["waiting_requester"], assignment: "assigned", to: "closed", actors: ["worker", "it_admin"] },
];

const INVALID_TRANSITION = "INVALID_STATUS_TRANSITION";

const assignmentMatches = (rule: Assignment, assigned: boolean): boolean =>
    rule === "any" || (rule === "assigned") === assigned;

const startsFrom = (row: TransitionRow, state: TicketState): boolean =>
    row.from !== null && row.from.includes(state.status) && assignmentMatches(row.assignment, state.assigned);

const actedBy = (row: TransitionRow, kinds: readonly ActorKind[]): boolean => row.actors.some((kind) => kinds.includes(kind));

const refused = () => new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", INVALID_TRANSITION);

/**
 * Return the end status, or throw 409 INVALID_STATUS_TRANSITION (BR21, BR22). `state` is `null` for a create.
 * An S6 action needs the `kinds` of the caller. An older action takes none: its service has checked the role at the gate
 * (S2, S3, S5), so the old calls keep their answers. A kind outside the row gives the same 409, as a last guard. The
 * 403 for a worker action of a person who is not the worker is the service step 2 (flow.md → Order of checks).
 */
export function transition(action: WorkAction, state: TicketState | null, kinds: readonly ActorKind[]): TicketStatusDTO;
export function transition(action: TransitionAction, state: TicketState | null, kinds?: readonly ActorKind[]): TicketStatusDTO;
export function transition(action: TransitionAction, state: TicketState | null, kinds?: readonly ActorKind[]): TicketStatusDTO {
    const row = TRANSITIONS.find((item) => item.action === action);
    const allowed = row !== undefined && (row.from === null ? state === null : state !== null && startsFrom(row, state));
    if (!row || !allowed || (kinds !== undefined && !actedBy(row, kinds))) throw refused();
    // `to: null` is a self-loop: the status stays (S3 reply and remove, S5 reassign and the change actions).
    return row.to ?? state!.status;
}

/** What a write service reads of the session beyond the person: the derived role and the real IT Staff key (N5). */
export type SessionActor = { role: TicketingRole | null; holdsItStaffKey: boolean };

/** What `actorKindsOf` reads of the caller and of the ticket. */
export type ActorKindInput = {
    role: TicketingRole | null;
    personId: string;
    /** The Requester of the ticket. Left out where the reader is never a Requester (the IT Admin queue). */
    requesterId?: string;
    assigneeId: string | null;
    /** True when the session holds the IT Staff key as a real key (`holdsItStaffKey`). The IT Staff role implies it. */
    holdsItStaffKey: boolean;
};

/**
 * The actor kinds of the caller on one ticket (flow.md → Validator). The Requester kind needs the role Requester and the own
 * ticket. The worker kind needs the assignment and a real IT Staff key: the IT Staff role, or an IT Admin who holds the key (Q2).
 * The IT Admin kind needs the role. One person can hold two kinds.
 */
export function actorKindsOf(input: ActorKindInput): ActorKind[] {
    const kinds: ActorKind[] = [];
    if (input.role === "requester" && input.requesterId === input.personId) kinds.push("requester");
    const worker = input.assigneeId === input.personId && (input.role === "it_staff" || (input.role === "it_admin" && input.holdsItStaffKey));
    if (worker) kinds.push("worker");
    if (input.role === "it_admin") kinds.push("it_admin");
    return kinds;
}

/** The kinds that a role alone gives. An IT Staff is a worker only by the assignment, so the role gives none (S6 BR4). */
const KINDS_OF_ROLE: Record<TicketingRole, readonly ActorKind[]> = { requester: ["requester"], it_staff: [], it_admin: ["it_admin"] };

/**
 * The actions of the table that start from `state` and belong to the viewer, in table order, once each. The viewer is the
 * list of actor kinds, or a role for the callers that know only the role. A UX hint: the server checks again at each write (AC34).
 */
export function allowedActions(state: TicketState, viewer: readonly ActorKind[] | TicketingRole | null): Exclude<TransitionAction, "create">[] {
    const kinds = viewer === null ? [] : typeof viewer === "string" ? KINDS_OF_ROLE[viewer] : viewer;
    return TRANSITIONS.flatMap((row) => (row.action !== "create" && actedBy(row, kinds) && startsFrom(row, state) ? [row.action] : []));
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
