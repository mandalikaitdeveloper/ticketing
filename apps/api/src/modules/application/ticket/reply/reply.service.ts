import { Prisma } from "@prisma/client";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import { TICKET_ATTACHMENT_KIND_MAP, type ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { env } from "../../../../config/env.js";
import prisma from "../../../../config/prisma.js";
import * as s3 from "../../../../lib/s3.js";
import { ConflictError, NotFoundError } from "../../../../lib/errors.js";
import { decideReplay } from "../../../../lib/idempotency.js";
import { isPrismaUniqueErrorOn } from "../../../../lib/prisma-errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import {
    ATTACHMENT_SELECT, assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, toAttachmentItem,
    type UploadedFile,
} from "../internal/attachment.shared.js";
import { TX_OPTIONS, readerScope, requirePerson, staleVersion, ticketNotFound } from "../ticket.service.js";
import { allowedActions, replyRequestHash, transition, type TicketState } from "../ticket.utils.js";
import type {
    QueryTicketReplyDTO, RequestTicketAttachmentDeleteDTO, RequestTicketReplyDeleteDTO, RequestTicketReplyDTO,
    ResponseTicketAttachmentLinkDTO, ResponseTicketReplyCreateDTO, ResponseTicketReplyDTO, ResponseTicketReplyListDTO,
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
function applyReplayRule(stored: StoredReply | null, hash: string, number: number, personId: string, state: TicketState): Replayed {
    const decision = decideReplay(stored, hash, number);
    if (decision === "conflict") throw idempotencyConflict();
    if (decision === "none" || stored === null) return null;
    return { replay: { ...toReplyItem(stored, personId, state), replayed: true } };
}

/** The state that the validator reads, from a ticket row: the status and whether an assignee exists (S5, ADR 0015). */
const stateOfRow = (row: { status: TicketState["status"]; assignee_id: string | null }): TicketState => ({ status: row.status, assigned: row.assignee_id !== null });

/**
 * The ticket row of the caller, locked for the write. No row, or a ticket of another person: 404 (D04, D14).
 * A route that names an item gives the 404 code of the item, so the body never says which cause holds (flow.md → Access).
 */
async function lockOwnTicket(
    tx: Prisma.TransactionClient, number: number, requesterId: string, notFound: () => NotFoundError = ticketNotFound,
): Promise<TicketState & { version: number }> {
    const [locked] = await tx.$queryRaw<{ version: number; status: TicketState["status"]; assigned: boolean }[]>`
        SELECT version, status::text AS status, (assignee_id IS NOT NULL) AS assigned
        FROM tickets WHERE number = ${number} AND requester_id = ${requesterId} FOR UPDATE`;
    if (!locked) throw notFound();
    return locked;
}

const replyNotFound = () => new NotFoundError("Balasan tidak ditemukan", "REPLY_NOT_FOUND");
const attachmentNotFound = () => new NotFoundError("Lampiran tidak ditemukan", "ATTACHMENT_NOT_FOUND");

type DeleteOutcome<T> = { item: T; keys: string[]; changed: boolean };

/**
 * Delete an own reply and its live files (flow.md → Delete, BR26, BR28). One transaction with the ticket row locked.
 * Order: scope and ownership (404 `REPLY_NOT_FOUND` for every cause), the version, the validator, then the write.
 * A reply that is already deleted gives 200 and no write (A12). The mark is one guarded update (`deleted_at IS NULL`).
 * The objects go after the commit. `changed` tells the controller to write the activity log.
 */
export async function deleteReply(
    sub: string, number: number, replyId: string, body: RequestTicketReplyDeleteDTO,
): Promise<{ reply: ResponseTicketReplyDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const outcome = await prisma.$transaction(async (tx): Promise<DeleteOutcome<ResponseTicketReplyDTO>> => {
        const locked = await lockOwnTicket(tx, number, person.id, replyNotFound);
        const reply = await tx.ticketReply.findFirst({ where: { id: replyId, ticket_number: number, sender_id: person.id }, select: { id: true, deleted_at: true } });
        if (!reply) throw replyNotFound();
        if (locked.version !== body.version) throw staleVersion();
        transition("remove", locked);

        const keys: string[] = [];
        if (reply.deleted_at === null) {
            const now = new Date();
            const files = await tx.ticketAttachment.findMany({ where: { reply_id: reply.id, deleted_at: null }, select: { id: true, object_key: true } });
            await tx.ticketReply.updateMany({ where: { id: reply.id, deleted_at: null }, data: { body: null, deleted_at: now } });
            if (files.length > 0) {
                await tx.ticketAttachment.updateMany({ where: { id: { in: files.map((file) => file.id) }, deleted_at: null }, data: { original_name: null, deleted_at: now } });
            }
            keys.push(...files.map((file) => file.object_key));
            await bumpVersionWithChange(tx, {
                number, version: locked.version + 1, actorId: person.id, type: "reply_deleted", after: { reply_id: reply.id, attachments: files.length },
            });
        }
        const row = await tx.ticketReply.findUniqueOrThrow({ where: { id: reply.id }, select: REPLY_SELECT });
        return { item: toReplyItem(row, person.id, locked), keys, changed: reply.deleted_at === null };
    }, TX_OPTIONS);

    // After the commit (D03). A failed delete leaves a cleanup row with the key only, and the answer stays 200 (AB21).
    await discardObjects(outcome.keys, "deleted_item");
    return { reply: outcome.item, changed: outcome.changed };
}

/** Delete one own file, of a reply or of the create request (BR26, BR28). Same shape as `deleteReply`; the 404 code is `ATTACHMENT_NOT_FOUND`. */
export async function deleteAttachment(
    sub: string, number: number, attachmentId: string, body: RequestTicketAttachmentDeleteDTO,
): Promise<{ attachment: ResponseTicketAttachmentDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const outcome = await prisma.$transaction(async (tx): Promise<DeleteOutcome<ResponseTicketAttachmentDTO>> => {
        const locked = await lockOwnTicket(tx, number, person.id, attachmentNotFound);
        // The uploader is the sender of the reply, or the requester of the ticket for a create file. The ticket is the caller's already.
        const file = await tx.ticketAttachment.findFirst({
            where: { id: attachmentId, ticket_number: number, OR: [{ reply_id: null }, { reply: { sender_id: person.id } }] },
            select: { id: true, object_key: true, reply_id: true, deleted_at: true },
        });
        if (!file) throw attachmentNotFound();
        if (locked.version !== body.version) throw staleVersion();
        transition("remove", locked);

        const keys: string[] = [];
        if (file.deleted_at === null) {
            await tx.ticketAttachment.updateMany({ where: { id: file.id, deleted_at: null }, data: { original_name: null, deleted_at: new Date() } });
            keys.push(file.object_key);
            await bumpVersionWithChange(tx, {
                number, version: locked.version + 1, actorId: person.id, type: "attachment_deleted", after: { attachment_id: file.id, reply_id: file.reply_id },
            });
        }
        const row = await tx.ticketAttachment.findUniqueOrThrow({ where: { id: file.id }, select: ATTACHMENT_SELECT });
        return { item: toAttachmentItem(row, false), keys, changed: file.deleted_at === null };
    }, TX_OPTIONS);

    await discardObjects(outcome.keys, "deleted_item");
    return { attachment: outcome.item, changed: outcome.changed };
}

/**
 * Issue a presigned link for one live file of an own ticket (flow.md → Link, ADR 0014 decisions 5 and 6).
 * One short transaction: `FOR SHARE` on the ticket row (a delete holds `FOR UPDATE`, so the two never overlap), the re-check
 * that the file is live, and the link row (BR30). The link is made after the commit. A missing ticket, another person's
 * ticket, a missing file, and a deleted file give the same 404 and no row (BR18, BR29). The type and the disposition come
 * from the stored kind, never from a request value (BR19, AC58). The row holds no link; no log line holds it (BR21).
 */
export async function issueAttachmentLink(
    sub: string, number: number, attachmentId: string, role: TicketingRole = "requester",
): Promise<ResponseTicketAttachmentLinkDTO> {
    const person = await requirePerson(sub);
    const ttlSec = env.S3_PRESIGNED_TTL_SEC;
    // The scope of the reader role (S6 BR2 to BR4): the same rule as `readerScope`, as a tagged fragment for the locked read.
    const scope = role === "it_admin" ? Prisma.empty : role === "it_staff" ? Prisma.sql`AND assignee_id = ${person.id}` : Prisma.sql`AND requester_id = ${person.id}`;
    const file = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ number: number }[]>`
            SELECT number FROM tickets WHERE number = ${number} ${scope} FOR SHARE`;
        if (locked.length === 0) throw attachmentNotFound();
        const found = await tx.ticketAttachment.findFirst({
            where: { id: attachmentId, ticket_number: number, deleted_at: null },
            select: { id: true, kind: true, original_name: true, object_key: true },
        });
        if (!found || found.original_name === null) throw attachmentNotFound();
        await tx.ticketAttachmentLink.create({
            data: { attachment_id: found.id, person_id: person.id, expires_at: new Date(Date.now() + ttlSec * 1000) },
            select: { id: true },
        });
        return { kind: found.kind, name: found.original_name, objectKey: found.object_key };
    }, TX_OPTIONS);

    const map = TICKET_ATTACHMENT_KIND_MAP[file.kind];
    const { url, expires_at } = await s3.presignGetUrl({
        key: file.objectKey, contentType: map.content_type, disposition: map.disposition, filename: file.name, ttlSec,
    });
    return { url, expires_at };
}

/** Raise the ticket version by 1 and write the history row of a delete, inside the open transaction (D08). */
async function bumpVersionWithChange(
    tx: Prisma.TransactionClient,
    input: { number: number; version: number; actorId: string; type: "reply_deleted" | "attachment_deleted"; after: Prisma.InputJsonObject },
): Promise<void> {
    await tx.ticket.update({ where: { number: input.number }, data: { version: { increment: 1 } }, select: { number: true } });
    await tx.ticketChange.create({
        data: { ticket_number: input.number, type: input.type, version: input.version, actor_id: input.actorId, after: input.after },
    });
}

/**
 * The thread of one own ticket, oldest first by the version of the post, 20 a page by default (flow.md, api.md → Query).
 * The files of the page come with the replies in one more query (D09). A ticket of another person and a missing ticket
 * give the same 404.
 */
export async function listReplies(
    sub: string, number: number, query: QueryTicketReplyDTO, role: TicketingRole = "requester",
): Promise<ResponseTicketReplyListDTO> {
    const person = await requirePerson(sub);
    const ticket = await prisma.ticket.findFirst({ where: { number, ...readerScope(role, person.id) }, select: { status: true, assignee_id: true } });
    if (!ticket) throw ticketNotFound();
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticketReply.findMany({ where: { ticket_number: number }, select: REPLY_SELECT, orderBy: { version: "asc" }, skip, take }),
        prisma.ticketReply.count({ where: { ticket_number: number } }),
    ]);
    return { items: rows.map((row) => toReplyItem(row, person.id, stateOfRow(ticket), role)), total, page: query.page, take, query };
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
    const ticket = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { version: true, status: true, assignee_id: true } });
    if (!ticket) throw ticketNotFound();
    const early = applyReplayRule(await findReplyByKey(prisma, person.id, key), hash, number, person.id, stateOfRow(ticket));
    if (early) return early.replay;
    if (ticket.version !== version) throw staleVersion();
    transition("reply", stateOfRow(ticket));

    const uploaded = await storeFiles(checkFiles(files));
    const objectKeys = uploaded.map((file) => file.object_key);

    let outcome: ResponseTicketReplyCreateDTO;
    try {
        outcome = await prisma.$transaction(async (tx) => {
            const locked = await lockOwnTicket(tx, number, person.id);
            const inLock = applyReplayRule(await findReplyByKey(tx, person.id, key), hash, number, person.id, locked);
            if (inLock) return inLock.replay;
            if (locked.version !== version) throw staleVersion();
            transition("reply", locked);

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
            return { ...toReplyItem(row, person.id, locked), replayed: false };
        }, TX_OPTIONS);
    } catch (error) {
        await discardObjects(objectKeys);
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it: read the winner and apply the same replay rule (E03).
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const current = await prisma.ticket.findFirst({ where: { number, requester_id: person.id }, select: { status: true, assignee_id: true } });
        if (!current) throw ticketNotFound();
        const late = applyReplayRule(await findReplyByKey(prisma, person.id, key), hash, number, person.id, stateOfRow(current));
        if (!late) throw error;
        return late.replay;
    }
    // The transaction ended on a replay found under the lock: no row was written, so this request's objects go.
    if (outcome.replayed) await discardObjects(objectKeys);
    return outcome;
}
