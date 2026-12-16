import type { Prisma } from "@prisma/client";
import type { TicketStatusDTO } from "@ticketing/shared/enums";
import prisma from "../../../../config/prisma.js";
import { ConflictError } from "../../../../lib/errors.js";
import { decideReplay } from "../../../../lib/idempotency.js";
import { isPrismaUniqueErrorOn } from "../../../../lib/prisma-errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import {
    ATTACHMENT_SELECT, assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, toAttachmentItem,
    type UploadedFile,
} from "../internal/attachment.shared.js";
import { TX_OPTIONS, requirePerson, staleVersion, ticketNotFound } from "../ticket.service.js";
import { allowedActions, replyRequestHash, transition } from "../ticket.utils.js";
import type {
    QueryTicketReplyDTO, RequestTicketReplyDTO, ResponseTicketReplyCreateDTO, ResponseTicketReplyDTO, ResponseTicketReplyListDTO,
} from "./reply.schema.js";

/**
 * The reply and its files (S3, flow.md). Every write is one `$transaction` of the S2 shape (ADR 0013 decision 2, N10):
 * a `FOR UPDATE` on the ticket row scoped by the requester, then in this order the scope, the replay lookup, the version,
 * the validator, and the write. No storage call runs inside a transaction (D03).
 */

const REPLY_SELECT = {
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

type ReplyRow = Prisma.TicketReplyGetPayload<{ select: typeof REPLY_SELECT }>;

/**
 * One reply item, mapped from the row (H04). `removable` is true for a live item of the viewer while the validator allows
 * `remove` for the ticket status (BR25, BR27). The web shows "Hapus" from it and copies no rule (FA01).
 */
export function toReplyItem(row: ReplyRow, viewerId: string, status: TicketStatusDTO): ResponseTicketReplyDTO {
    const mine = row.sender_id === viewerId && allowedActions(status).includes("remove");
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

const idempotencyConflict = () => new ConflictError("Kunci idempotensi sudah dipakai untuk permintaan lain", "IDEMPOTENCY_CONFLICT");

type StoredReply = { request_hash: string; ticket_number: number } & ReplyRow;

/** The reply of this person with this key, on any ticket. The caller decides with the replay rule (flow.md → Replay rule). */
const findReplyByKey = (db: Prisma.TransactionClient | typeof prisma, senderId: string, key: string): Promise<StoredReply | null> =>
    db.ticketReply.findUnique({
        where: { sender_id_idempotency_key: { sender_id: senderId, idempotency_key: key } },
        select: { ...REPLY_SELECT, request_hash: true, ticket_number: true },
    });

type Replayed = { replay: ResponseTicketReplyCreateDTO } | null;

/** Apply the replay rule to a stored reply. A replay gives the answer, a conflict throws 409, no reply gives `null`. */
function applyReplayRule(stored: StoredReply | null, hash: string, number: number, personId: string, status: TicketStatusDTO): Replayed {
    const decision = decideReplay(stored, hash, number);
    if (decision === "conflict") throw idempotencyConflict();
    if (decision === "none" || stored === null) return null;
    return { replay: { ...toReplyItem(stored, personId, status), replayed: true } };
}

/** The ticket row of the caller, locked for the write. No row, or a ticket of another person: 404 (D04, D14). */
async function lockOwnTicket(tx: Prisma.TransactionClient, number: number, requesterId: string): Promise<{ version: number; status: TicketStatusDTO }> {
    const [locked] = await tx.$queryRaw<{ version: number; status: TicketStatusDTO }[]>`
        SELECT version, status::text AS status FROM tickets WHERE number = ${number} AND requester_id = ${requesterId} FOR UPDATE`;
    if (!locked) throw ticketNotFound();
    return locked;
}

/**
 * The thread of one own ticket, oldest first by the version of the post, 20 a page by default (flow.md, api.md → Query).
 * The files of the page come with the replies in one more query (D09). A ticket of another person and a missing ticket
 * give the same 404.
 */
export async function listReplies(sub: string, number: number, query: QueryTicketReplyDTO): Promise<ResponseTicketReplyListDTO> {
    const person = await requirePerson(sub);
    const ticket = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { status: true } });
    if (!ticket) throw ticketNotFound();
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticketReply.findMany({ where: { ticket_number: number }, select: REPLY_SELECT, orderBy: { version: "asc" }, skip, take }),
        prisma.ticketReply.count({ where: { ticket_number: number } }),
    ]);
    return { items: rows.map((row) => toReplyItem(row, person.id, ticket.status)), total, page: query.page, take, query };
}

/**
 * Post a reply with up to 3 files (flow.md → Post). Returns the reply item and `replayed`.
 * Order: the person (403), the scope (404), the replay (200 or 409), the version (409), the validator (409), the file checks
 * (422 or 413), the puts, then the transaction that repeats scope, replay, version, and validator under the lock.
 * Any end without a new row deletes the objects of this request, with the `storage_cleanup` fallback (AB12, AB5).
 */
export async function postReply(sub: string, number: number, body: RequestTicketReplyDTO, files: readonly UploadedFile[]): Promise<ResponseTicketReplyCreateDTO> {
    const person = await requirePerson(sub);
    assertFileCount(files);
    const text = body.body.trim();
    const version = Number(body.version);
    const key = body.idempotency_key.toLowerCase();
    const hash = replyRequestHash(number, text, fileHashParts(files));

    // Fast path: no write and no lock. The transaction below decides.
    const ticket = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { version: true, status: true } });
    if (!ticket) throw ticketNotFound();
    const early = applyReplayRule(await findReplyByKey(prisma, person.id, key), hash, number, person.id, ticket.status);
    if (early) return early.replay;
    if (ticket.version !== version) throw staleVersion();
    transition("reply", ticket.status);

    const uploaded = await storeFiles(checkFiles(files));
    const objectKeys = uploaded.map((file) => file.object_key);

    let outcome: ResponseTicketReplyCreateDTO;
    try {
        outcome = await prisma.$transaction(async (tx) => {
            const locked = await lockOwnTicket(tx, number, person.id);
            const inLock = applyReplayRule(await findReplyByKey(tx, person.id, key), hash, number, person.id, locked.status);
            if (inLock) return inLock.replay;
            if (locked.version !== version) throw staleVersion();
            transition("reply", locked.status);

            const nextVersion = locked.version + 1;
            const created = await tx.ticketReply.create({
                data: {
                    ticket_number: number,
                    sender_id: person.id,
                    sender_role: "requester",
                    body: text,
                    version: nextVersion,
                    idempotency_key: key,
                    request_hash: hash,
                },
                select: { id: true },
            });
            if (uploaded.length > 0) await tx.ticketAttachment.createMany({ data: attachmentRows(number, created.id, uploaded) });
            await tx.ticket.update({ where: { number }, data: { version: { increment: 1 } }, select: { number: true } });
            await tx.ticketChange.create({
                data: {
                    ticket_number: number, type: "replied", version: nextVersion, actor_id: person.id,
                    after: { reply_id: created.id, attachments: uploaded.length },
                },
            });
            const row = await tx.ticketReply.findUniqueOrThrow({ where: { id: created.id }, select: REPLY_SELECT });
            return { ...toReplyItem(row, person.id, locked.status), replayed: false };
        }, TX_OPTIONS);
    } catch (error) {
        await discardObjects(objectKeys);
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it: read the winner and apply the same replay rule (E03).
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const current = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { status: true } });
        if (!current) throw ticketNotFound();
        const late = applyReplayRule(await findReplyByKey(prisma, person.id, key), hash, number, person.id, current.status);
        if (!late) throw error;
        return late.replay;
    }
    // The transaction ended on a replay found under the lock: no row was written, so this request's objects go.
    if (outcome.replayed) await discardObjects(objectKeys);
    return outcome;
}
