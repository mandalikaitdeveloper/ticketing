import type { Prisma } from "@prisma/client";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import prisma from "../../../../config/prisma.js";
import { ConflictError } from "../../../../lib/errors.js";
import { decideReplay } from "../../../../lib/idempotency.js";
import { allowedActions, type TicketState } from "../ticket.utils.js";
import type { ResponseTicketReplyCreateDTO, ResponseTicketReplyDTO } from "../reply/reply.schema.js";
import { ATTACHMENT_SELECT, toAttachmentItem } from "./attachment.shared.js";

/**
 * The reply record steps that the reply post (S3) and the three text actions of the worker (S6 N4) share: the select, the item
 * mapper, the replay lookup, and the replay rule. They moved here from `reply.service.ts` at the second use (A08).
 * Only a service calls them (A03). No step runs a write.
 */

export const REPLY_SELECT = {
    id: true,
    sender_id: true,
    sender: { select: { name: true } },
    sender_role: true,
    kind: true,
    body: true,
    created_at: true,
    deleted_at: true,
    attachments: { orderBy: { position: "asc" }, select: ATTACHMENT_SELECT },
} satisfies Prisma.TicketReplySelect;

export type ReplyRow = Prisma.TicketReplyGetPayload<{ select: typeof REPLY_SELECT }>;

/**
 * One reply item, mapped from the row (H04). `removable` is true for a live item of the viewer while the validator allows
 * `remove` to the Requester for the ticket state (BR25, BR27). The web shows "Hapus" from it and copies no rule (FA01).
 * Only a plain Requester `reply` is removable (S6 BR17): a question, a solution, an explanation, and an IT reply never are.
 * `role` is the role of the viewer; the write routes of S3 are Requester routes, so it defaults to the Requester.
 */
export function toReplyItem(row: ReplyRow, viewerId: string, state: TicketState, role: TicketingRole = "requester"): ResponseTicketReplyDTO {
    const mine = row.sender_id === viewerId && row.kind === "reply" && row.sender_role === "requester"
        && allowedActions(state, role).includes("remove");
    return {
        id: row.id,
        sender: { name: row.sender.name },
        sender_role: row.sender_role,
        kind: row.kind,
        body: row.body,
        created_at: row.created_at,
        deleted_at: row.deleted_at,
        removable: mine && row.deleted_at === null,
        attachments: row.attachments.map((item) => toAttachmentItem(item, mine && item.deleted_at === null)),
    };
}

export const idempotencyConflict = () => new ConflictError("Kunci idempotensi sudah dipakai untuk permintaan lain", "IDEMPOTENCY_CONFLICT");

export type StoredReply = { request_hash: string; ticket_number: number } & ReplyRow;

/** The reply of this person with this key, on any ticket. The caller decides with the replay rule (flow.md → Replay rule). */
export const findReplyByKey = (db: Prisma.TransactionClient | typeof prisma, senderId: string, key: string): Promise<StoredReply | null> =>
    db.ticketReply.findUnique({
        where: { sender_id_idempotency_key: { sender_id: senderId, idempotency_key: key } },
        select: { ...REPLY_SELECT, request_hash: true, ticket_number: true },
    });

/** The decision of the replay rule: a stored reply that is a replay, or `null` when the request is new. A conflict throws 409. */
export function decideStored(stored: StoredReply | null, hash: string, number: number): StoredReply | null {
    const decision = decideReplay(stored, hash, number);
    if (decision === "conflict") throw idempotencyConflict();
    return decision === "replay" ? stored : null;
}

export type Replayed = { replay: ResponseTicketReplyCreateDTO } | null;

/** Apply the replay rule to a stored reply. A replay gives the answer, a conflict throws 409, no reply gives `null`. */
export function applyReplayRule(
    stored: StoredReply | null, hash: string, number: number, personId: string, state: TicketState, role: TicketingRole = "requester",
): Replayed {
    const found = decideStored(stored, hash, number);
    return found === null ? null : { replay: { ...toReplyItem(found, personId, state, role), replayed: true } };
}

/** The state that the validator reads, from a ticket row: the status and whether an assignee exists (S5, ADR 0015). */
export const stateOfRow = (row: { status: TicketState["status"]; assignee_id: string | null }): TicketState => ({ status: row.status, assigned: row.assignee_id !== null });
