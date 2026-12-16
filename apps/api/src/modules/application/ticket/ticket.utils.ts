import { createHash } from "node:crypto";
import type { TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import { ConflictError } from "../../../lib/errors.js";

/**
 * The status validator of the ticket (ADR 0013 decision 1, ADR 0015 decisions 6 to 8, flow.md → Validator).
 * One table. The key is the pair `(status, assigned)`: `assigned` is true when `assignee_id` is not null.
 * The S2 and S5 rows are here: later slices add the rows of their own endpoints, with their tests.
 * Pure: no Prisma, no class. The web never copies this table; it reads `allowed_actions` from the detail.
 */
export type TransitionAction =
    | "create" | "edit" | "cancel"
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
    return row.to ?? state!.status;
}

/** The actions of the table that start from `state` and belong to the viewer role. A UX hint: the server checks again at each write (AC34). */
export function allowedActions(state: TicketState, role: TicketingRole | null): Exclude<TransitionAction, "create">[] {
    if (role !== "requester" && role !== "it_admin") return [];
    return TRANSITIONS.flatMap((row) => (row.action !== "create" && row.actor === role && startsFrom(row, state) ? [row.action] : []));
}

export type CreateHashFields = {
    title: string;
    type: TicketTypeDTO;
    category_id: string;
    description: string;
};

/**
 * SHA-256 of the four fields of a create request after trim, in a fixed key order (BR26, A2).
 * The idempotency key is not part of the hash. JSON keeps the boundary between two fields unambiguous.
 */
export function createRequestHash(fields: CreateHashFields): string {
    const canonical = JSON.stringify([fields.title.trim(), fields.type, fields.category_id.toLowerCase(), fields.description.trim()]);
    return createHash("sha256").update(canonical).digest("hex");
}
