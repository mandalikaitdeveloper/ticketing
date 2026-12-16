import type { TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import { ConflictError } from "../../../lib/errors.js";
import { requestHash, type FileHashPart } from "../../../lib/idempotency.js";

/**
 * The status validator of the ticket (ADR 0013 decision 1, ADR 0015 decisions 6 to 8, flow.md → Validator).
 * One table. The key is the pair `(status, assigned)`: `assigned` is true when `assignee_id` is not null.
 * The S2 rows (create, edit, cancel), the S3 rows (reply, remove), and the S5 rows are here. Later slices add the rows of
 * their own endpoints, with their tests. The row order is the order of `allowed_actions`.
 * Pure: no Prisma, no class. The web never copies this table; it reads `allowed_actions` from the detail.
 */
export type TransitionAction =
    | "create" | "edit" | "cancel" | "reply" | "remove"
    | "assign" | "reject" | "reassign" | "change_type" | "change_priority" | "change_target";

/** What the validator reads of a ticket. The service reads `assigned` from `assignee_id` under the row lock. */
export type TicketState = { status: TicketStatusDTO; assigned: boolean };

type Assignment = "none" | "assigned" | "any";
type ActorKind = "requester" | "it_admin";

type TransitionRow = {
    action: TransitionAction;
    /** `null` means the action starts from no ticket. */
    from: readonly TicketStatusDTO[] | null;
    assignment: Assignment;
    /** `null` keeps the status of the ticket. */
    to: TicketStatusDTO | null;
    actor: ActorKind;
};

const TRANSITIONS: readonly TransitionRow[] = [
    { action: "create", from: null, assignment: "none", to: "new", actor: "requester" },
    { action: "edit", from: ["new"], assignment: "none", to: "new", actor: "requester" },
    { action: "cancel", from: ["new"], assignment: "none", to: "cancelled", actor: "requester" },
    // S3 BR4, BR5: a reply never changes the status, and the Requester may reply after an assignment (S5 BR17 locks only
    // edit and cancel). S6 adds the rows for the work statuses.
    { action: "reply", from: ["new"], assignment: "any", to: null, actor: "requester" },
    // S3 BR25: one row for a reply and a file. It leaves the status as it is.
    { action: "remove", from: ["new", "in_progress", "waiting_requester"], assignment: "any", to: null, actor: "requester" },
    { action: "assign", from: ["new"], assignment: "none", to: "new", actor: "it_admin" },
    { action: "reject", from: ["new"], assignment: "any", to: "rejected", actor: "it_admin" },
    { action: "reassign", from: ["new", "in_progress", "waiting_requester"], assignment: "assigned", to: null, actor: "it_admin" },
    { action: "change_type", from: ["new"], assignment: "none", to: null, actor: "it_admin" },
    { action: "change_priority", from: ["new", "in_progress", "waiting_requester"], assignment: "assigned", to: null, actor: "it_admin" },
    { action: "change_target", from: ["new", "in_progress"], assignment: "assigned", to: null, actor: "it_admin" },
];

const INVALID_TRANSITION = "INVALID_STATUS_TRANSITION";

const assignmentMatches = (rule: Assignment, assigned: boolean): boolean =>
    rule === "any" || (rule === "assigned") === assigned;

const startsFrom = (row: TransitionRow, state: TicketState): boolean =>
    row.from !== null && row.from.includes(state.status) && assignmentMatches(row.assignment, state.assigned);

/** Return the end status, or throw 409 INVALID_STATUS_TRANSITION (BR21, BR22). `state` is `null` for a create. */
export function transition(action: TransitionAction, state: TicketState | null): TicketStatusDTO {
    const row = TRANSITIONS.find((item) => item.action === action);
    const allowed = row !== undefined && (row.from === null ? state === null : state !== null && startsFrom(row, state));
    if (!row || !allowed) {
        throw new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", INVALID_TRANSITION);
    }
    // `to: null` is a self-loop: the status stays (S3 reply and remove, S5 reassign and the change actions).
    return row.to ?? state!.status;
}

/** The actions of the table that start from `state` and belong to the viewer role. A UX hint: the server checks again at each write (AC34). */
export function allowedActions(state: TicketState, role: TicketingRole | null): Exclude<TransitionAction, "create">[] {
    if (role !== "requester" && role !== "it_admin") return [];
    return TRANSITIONS.flatMap((row) => (row.action !== "create" && row.actor === role && startsFrom(row, state) ? [row.action] : []));
}

/**
 * SHA-256 of a reply request: the ticket number of the URL, the text after trim, and the file list in order (flow.md → Post, step 2).
 * The ticket number is part of the hash, so the same key and text on another ticket never replays (AC66, AB27).
 */
export function replyRequestHash(ticketNumber: number, body: string, files: readonly FileHashPart[]): string {
    return requestHash([ticketNumber, body.trim(), files]);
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
