import { createHash } from "node:crypto";
import type { TicketStatusDTO, TicketTypeDTO } from "@ticketing/shared/enums";
import { ConflictError } from "../../../lib/errors.js";

/**
 * The status validator of the ticket (ADR 0013 decision 1, flow.md → Validator).
 * One table. The S2 rows only: later slices add the rows of their own endpoints, with their tests.
 * Pure: no Prisma, no class. The web never copies this table; it reads `allowed_actions` from the detail.
 */
type TransitionAction = "create" | "edit" | "cancel";

type TransitionRow = {
    action: TransitionAction;
    /** `null` means the action starts from no ticket. */
    from: readonly TicketStatusDTO[] | null;
    to: TicketStatusDTO;
};

const TRANSITIONS: readonly TransitionRow[] = [
    { action: "create", from: null, to: "new" },
    { action: "edit", from: ["new"], to: "new" },
    { action: "cancel", from: ["new"], to: "cancelled" },
];

const INVALID_TRANSITION = "INVALID_STATUS_TRANSITION";

/** Return the end status, or throw 409 INVALID_STATUS_TRANSITION (BR21, BR22). `from` is `null` for a create. */
export function transition(action: TransitionAction, from: TicketStatusDTO | null): TicketStatusDTO {
    const row = TRANSITIONS.find((item) => item.action === action);
    const allowed = row !== undefined && (row.from === null ? from === null : from !== null && row.from.includes(from));
    if (!row || !allowed) {
        throw new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", INVALID_TRANSITION);
    }
    return row.to;
}

/** The actions of the table that start from `status`. A UX hint: the server checks again at each write (AC34). */
export function allowedActions(status: TicketStatusDTO): Exclude<TransitionAction, "create">[] {
    return TRANSITIONS.flatMap((row) => (row.action !== "create" && row.from?.includes(status) ? [row.action] : []));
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
