import type { Prisma } from "@prisma/client";
import { ticketScope } from "@ticketing/shared/rbac/scope";
import { TICKET_ATTACHMENT_KIND_MAP, type ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { env } from "../../../../config/env.js";
import prisma from "../../../../config/prisma.js";
import * as s3 from "../../../../lib/s3.js";
import { businessNow } from "../../../../lib/clock.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../../lib/errors.js";
import { isPrismaUniqueErrorOn } from "../../../../lib/prisma-errors.js";
import { GetPagination } from "../../../../lib/utils/pagination.js";
import { shiftTarget, workingDayPredicate } from "../../../../lib/working-time.js";
import {
    ATTACHMENT_SELECT, assertFileCount, attachmentRows, checkFiles, discardObjects, fileHashParts, storeFiles, toAttachmentItem,
    type UploadedFile,
} from "../internal/attachment.shared.js";
import { loadHolidayDates } from "../internal/holiday-window.shared.js";
import { REPLY_SELECT, applyReplayRule, findReplyByKey, stateOfRow, toReplyItem } from "../internal/reply-record.shared.js";
import { notifyTicketEvent } from "../notification/notification.service.js";
import { TX_OPTIONS, assertTicketNumber, lockScopeSql, requirePerson, requireScopeAfterLock, scopeWhere, staleVersion, ticketNotFound } from "../ticket.service.js";
import { canAct, grantsOf, replyRequestHash, replySenderRole, transition, type SessionActor, type TicketState } from "../ticket.utils.js";
import type {
    QueryTicketReplyDTO, RequestTicketAttachmentDeleteDTO, RequestTicketReplyDeleteDTO, RequestTicketReplyDTO,
    ResponseTicketAttachmentLinkDTO, ResponseTicketReplyCreateDTO, ResponseTicketReplyDTO, ResponseTicketReplyListDTO,
} from "./reply.schema.js";

/**
 * The reply and its files (S3, flow.md). Every write is one `$transaction` of the S2 shape (ADR 0013 decision 2, N10):
 * a `FOR UPDATE` on the ticket row scoped by the requester, then in this order the scope, the replay lookup, the version,
 * the validator, and the write. No storage call runs inside a transaction (D03).
 */

/**
 * The ticket row of the caller, locked for the write. No row, or a ticket of another person: 404 (D04, D14).
 * A route that names an item gives the 404 code of the item, so the body never says which cause holds (flow.md → Access).
 */
async function lockOwnTicket(
    tx: Prisma.TransactionClient, number: number, requesterId: string, notFound: () => NotFoundError = ticketNotFound,
): Promise<TicketState & { version: number }> {
    assertTicketNumber(number, notFound);
    const [locked] = await tx.$queryRaw<{ version: number; status: TicketState["status"]; assigned: boolean }[]>`
        SELECT version, status::text AS status, (assignee_id IS NOT NULL) AS assigned
        FROM tickets WHERE number = ${number} AND requester_id = ${requesterId} FOR UPDATE`;
    if (!locked) throw notFound();
    return locked;
}

/** The session that a reply post reads: the effective keys (rbac BR8). */
export type ReplySession = SessionActor;

/** The granted keys of a person on an own ticket (`lockOwnTicket` filtered by the requester). The delete routes use it for `removable`. */
const ownGrants = (session: SessionActor, personId: string): ReadonlySet<string> =>
    grantsOf(session.keys, personId, { requester_id: personId, assignee_id: null, helper_ids: [] });

/** The exact time that the ticket waited for the Requester, never negative (a clock step back counts as no wait). */
const waitOf = (waitingSince: Date, now: Date): number => Math.max(0, now.getTime() - waitingSince.getTime());

/**
 * Lock the ticket row of the caller for a reply post and read what the checks need (D04, D14). The scope is the union of the
 * reply keys (rbac BR4); it never reads a read key (BR3). No row, or a ticket out of scope: 404 `TICKET_NOT_FOUND`.
 */
async function lockForReply(tx: Prisma.TransactionClient, number: number, personId: string, session: SessionActor) {
    assertTicketNumber(number);
    const scope = lockScopeSql(session, "reply", personId);
    const [locked] = await tx.$queryRaw<{
        version: number; status: TicketState["status"]; assignee_id: string | null; requester_id: string;
        target_at: Date | null; waiting_since: Date | null; first_responded_at: Date | null; wait_priority_dropped: boolean;
    }[]>`
        SELECT version, status::text AS status, assignee_id, requester_id, target_at, waiting_since, first_responded_at, wait_priority_dropped
        FROM tickets WHERE number = ${number} ${scope} FOR UPDATE`;
    if (!locked) throw ticketNotFound();
    // ADR 0025 decision 3: the helpers are read after the lock, so a helper removed while this call waited is refused (AB25).
    const helper_ids = await requireScopeAfterLock(tx, session, "reply", personId, { number, ...locked });
    return { ...locked, helper_ids };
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
    sub: string, number: number, replyId: string, body: RequestTicketReplyDeleteDTO, session: SessionActor,
): Promise<{ reply: ResponseTicketReplyDTO; changed: boolean }> {
    const person = await requirePerson(sub);
    const outcome = await prisma.$transaction(async (tx): Promise<DeleteOutcome<ResponseTicketReplyDTO>> => {
        const locked = await lockOwnTicket(tx, number, person.id, replyNotFound);
        const reply = await tx.ticketReply.findFirst({ where: { id: replyId, ticket_number: number, sender_id: person.id }, select: { id: true, kind: true, deleted_at: true } });
        if (!reply) throw replyNotFound();
        if (locked.version !== body.version) throw staleVersion();
        transition("remove", locked);
        // S6 BR17: only a plain reply can be deleted. An own explanation is kept (the CHECK `ticket_replies_delete_scope` holds it too).
        if (reply.kind !== "reply") throw new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", "INVALID_STATUS_TRANSITION");

        const keys: string[] = [];
        if (reply.deleted_at === null) {
            // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): an audit mark beside `created_at`, compared with nothing.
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
        return { item: toReplyItem(row, person.id, locked, ownGrants(session, person.id)), keys, changed: reply.deleted_at === null };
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
        // The stored uploader must be the caller (BR31). The ticket is the caller's already.
        const file = await tx.ticketAttachment.findFirst({
            where: { id: attachmentId, ticket_number: number, uploader_id: person.id },
            select: { id: true, object_key: true, reply_id: true, deleted_at: true },
        });
        if (!file) throw attachmentNotFound();
        if (locked.version !== body.version) throw staleVersion();
        transition("remove", locked);
        // Work BR17: only the files of a plain reply and of the create request are removable. A file of an own explanation stays
        // (the same 409 as `deleteReply`). The reply is read in this transaction, under the ticket lock.
        if (file.reply_id !== null) {
            const holder = await tx.ticketReply.findUniqueOrThrow({ where: { id: file.reply_id }, select: { kind: true } });
            if (holder.kind !== "reply") throw new ConflictError("Aksi tidak dapat dilakukan pada status tiket ini", "INVALID_STATUS_TRANSITION");
        }

        const keys: string[] = [];
        if (file.deleted_at === null) {
            // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): an audit mark beside `created_at`, compared with nothing.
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
    sub: string, number: number, attachmentId: string, session: SessionActor,
): Promise<ResponseTicketAttachmentLinkDTO> {
    const person = await requirePerson(sub);
    const ttlSec = env.S3_PRESIGNED_TTL_SEC;
    // The read scope of the keys (rbac BR4). A family with `team` locks by number alone and checks the helpers after the lock (AB25).
    const scope = lockScopeSql(session, "read", person.id);
    assertTicketNumber(number, attachmentNotFound);
    // Fast path: no lock. A caller outside the scope gets 404 before it can take a lock on the row (S22, D14).
    const visible = await prisma.ticket.findFirst({ where: { number, ...scopeWhere(session, "read", person.id) }, select: { number: true } });
    if (!visible) throw attachmentNotFound();
    const file = await prisma.$transaction(async (tx) => {
        const [locked] = await tx.$queryRaw<{ number: number; requester_id: string; assignee_id: string | null }[]>`
            SELECT number, requester_id, assignee_id FROM tickets WHERE number = ${number} ${scope} FOR SHARE`;
        if (!locked) throw attachmentNotFound();
        await requireScopeAfterLock(tx, session, "read", person.id, locked, attachmentNotFound);
        const found = await tx.ticketAttachment.findFirst({
            where: { id: attachmentId, ticket_number: number, deleted_at: null },
            select: { id: true, kind: true, original_name: true, object_key: true },
        });
        if (!found || found.original_name === null) throw attachmentNotFound();
        // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): the S3 signature of the link counts real time.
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
        data: { created_at: businessNow(), ticket_number: input.number, type: input.type, version: input.version, actor_id: input.actorId, after: input.after },
    });
}

/**
 * The thread of one own ticket, oldest first by the version of the post, 20 a page by default (flow.md, api.md → Query).
 * The files of the page come with the replies in one more query (D09). A ticket of another person and a missing ticket
 * give the same 404.
 */
export async function listReplies(
    sub: string, number: number, query: QueryTicketReplyDTO, session: SessionActor,
): Promise<ResponseTicketReplyListDTO> {
    const person = await requirePerson(sub);
    assertTicketNumber(number);
    const ticket = await prisma.ticket.findFirst({
        where: { number, ...scopeWhere(session, "read", person.id) },
        select: { status: true, assignee_id: true, requester_id: true, helpers: { select: { person_id: true } } },
    });
    if (!ticket) throw ticketNotFound();
    const grants = grantsOf(session.keys, person.id, { ...ticket, helper_ids: ticket.helpers.map((helper) => helper.person_id) });
    const { skip, take } = GetPagination(query.page, query.take);
    const [rows, total] = await Promise.all([
        prisma.ticketReply.findMany({ where: { ticket_number: number }, select: REPLY_SELECT, orderBy: { version: "asc" }, skip, take }),
        prisma.ticketReply.count({ where: { ticket_number: number } }),
    ]);
    return { items: rows.map((row) => toReplyItem(row, person.id, stateOfRow(ticket), grants)), total, page: query.page, take, query };
}

/**
 * Post a reply with up to 3 files (flow.md → Post). Returns the reply item and `replayed`.
 * Order: the person (403), the scope (404), the replay (200 or 409), the version (409), the validator (409), the file checks
 * (422 or 413), the puts, then the transaction that repeats scope, replay, version, and validator under the lock.
 * Any end without a new row deletes the objects of this request, with the `storage_cleanup` fallback (AB12, AB5).
 */
export async function postReply(
    sub: string,
    number: number,
    body: RequestTicketReplyDTO,
    files: readonly UploadedFile[],
    session: ReplySession,
    now: Date = businessNow(),
): Promise<ResponseTicketReplyCreateDTO> {
    const person = await requirePerson(sub);
    // A session without any reply key gets 403 before any row is read: a missing key is not a missing row (README BR3).
    const replyScope = ticketScope(session.keys).reply;
    if (!replyScope.all && !replyScope.own && !replyScope.team) throw new ForbiddenError("Tidak dapat membalas tiket ini");
    assertFileCount(files);
    const text = body.body.trim();
    const version = Number(body.version);
    const key = body.idempotency_key.toLowerCase();
    const hash = replyRequestHash(number, text, fileHashParts(files));
    const grantsFor = (row: { requester_id: string; assignee_id: string | null }, helperIds: readonly string[]) =>
        grantsOf(session.keys, person.id, { ...row, helper_ids: helperIds });

    // Fast path: no write and no lock. The transaction below decides. The scope is the union of the reply keys (rbac BR4):
    // a ticket outside it answers 404 (BR5), also when the person can read it.
    assertTicketNumber(number);
    const ticket = await prisma.ticket.findFirst({
        where: { number, ...scopeWhere(session, "reply", person.id) },
        select: {
            version: true, status: true, assignee_id: true, requester_id: true, target_at: true, waiting_since: true,
            helpers: { select: { person_id: true } },
        },
    });
    if (!ticket) throw ticketNotFound();
    const fastGrants = grantsFor(ticket, ticket.helpers.map((helper) => helper.person_id));
    if (!canAct("reply", fastGrants)) throw new ForbiddenError("Tidak dapat membalas tiket ini");
    const early = applyReplayRule(await findReplyByKey(prisma, person.id, key), hash, number, person.id, stateOfRow(ticket), fastGrants);
    if (early) return early.replay;
    if (ticket.version !== version) throw staleVersion();
    transition("reply", stateOfRow(ticket), fastGrants);
    const role = replySenderRole(fastGrants);

    // The answer moves the target by the wait (BR13). The holiday dates of a 400-day window from the raw result are read once, before the lock.
    const { waiting_since: waitStart, target_at: waitTarget } = ticket;
    const isWorkingDay = role === "requester" && ticket.status === "waiting_requester" && waitStart !== null && waitTarget !== null
        ? workingDayPredicate(await loadHolidayDates(new Date(waitTarget.getTime() + waitOf(waitStart, now))))
        : null;

    const uploaded = await storeFiles(checkFiles(files));
    const objectKeys = uploaded.map((file) => file.object_key);

    let outcome: ResponseTicketReplyCreateDTO;
    try {
        outcome = await prisma.$transaction(async (tx) => {
            const locked = await lockForReply(tx, number, person.id, session);
            const state = stateOfRow(locked);
            const grants = grantsFor(locked, locked.helper_ids);
            if (!canAct("reply", grants)) throw new ForbiddenError("Tidak dapat membalas tiket ini");
            const inLock = applyReplayRule(await findReplyByKey(tx, person.id, key), hash, number, person.id, state, grants);
            if (inLock) return inLock.replay;
            if (locked.version !== version) throw staleVersion();
            transition("reply", state, grants);

            const nextVersion = locked.version + 1;
            const created = await tx.ticketReply.create({
                data: {
                    ticket_number: number,
                    sender_id: person.id,
                    sender_role: role,
                    body: text,
                    version: nextVersion,
                    idempotency_key: key,
                    request_hash: hash,
                },
                select: { id: true },
            });
            if (uploaded.length > 0) await tx.ticketAttachment.createMany({ data: attachmentRows(number, created.id, person.id, uploaded) });

            const answer = role === "requester" && locked.status === "waiting_requester";
            // The status is `waiting_requester`, so the CHECKs give a wait start and a target. Null is a data fault.
            if (answer && (locked.waiting_since === null || locked.target_at === null || isWorkingDay === null)) {
                throw new Error(`ticket ${number} waits without a wait start, a target, or a holiday window`);
            }
            // Non-null by the throw above: `answer` implies a wait start, a target, and a holiday window. TypeScript cannot follow the flag.
            const target = answer ? shiftTarget(locked.target_at!, waitOf(locked.waiting_since!, now), isWorkingDay!) : null;
            // An IT reply is the first response when none exists (BR18). The row is locked, so a read and a write cannot race.
            const itSender = role !== "requester";
            await tx.ticket.update({
                where: { number },
                data: {
                    version: { increment: 1 },
                    // S10 BR9: the answer ends the wait and its schedule. The flag was read under the lock above (T14 notifies on it).
                    ...(answer
                        ? {
                            status: "in_progress", target_at: target, waiting_since: null,
                            priority_reminder_at: null, next_priority_drop_at: null, no_response_close_at: null, wait_priority_dropped: false,
                        }
                        : {}),
                    ...(itSender && locked.first_responded_at === null ? { first_responded_at: now } : {}),
                },
                select: { number: true },
            });
            await tx.ticketChange.create({
                data: answer
                    // `locked.target_at` and `target` are non-null here: the same `answer` flag and the throw above.
                    ? {
                        created_at: now, ticket_number: number, type: "answered", version: nextVersion, actor_id: person.id,
                        before: { status: locked.status, target_at: locked.target_at!.toISOString() },
                        after: { status: "in_progress", target_at: target!.toISOString(), reply_id: created.id, attachments: uploaded.length },
                    }
                    : {
                        created_at: now, ticket_number: number, type: "replied", version: nextVersion, actor_id: person.id,
                        after: { reply_id: created.id, attachments: uploaded.length },
                    },
            });
            // S9: a Requester reply notifies the assignee, or every IT Admin when none is set (BR22). An IT reply notifies the Requester,
            // and the assignee when the IT Admin writes it.
            await notifyTicketEvent(tx, {
                type: role === "requester" ? "requester_replied" : "it_replied", ticket_number: number, version: nextVersion,
                actor_id: person.id, actor_role: role, requester_id: locked.requester_id, assignee_id: locked.assignee_id,
                // S10 BR12: the flag was read under the lock, before the update cleared it.
                priority_dropped_in_wait: answer && locked.wait_priority_dropped,
            });
            const row = await tx.ticketReply.findUniqueOrThrow({ where: { id: created.id }, select: REPLY_SELECT });
            return { ...toReplyItem(row, person.id, answer ? { ...state, status: "in_progress" } : state, grants), replayed: false };
        }, TX_OPTIONS);
    } catch (error) {
        await discardObjects(objectKeys);
        // A parallel request with the same key won. Postgres cannot continue a transaction after P2002, so the
        // catch runs outside it: read the winner and apply the same replay rule (E03).
        if (!isPrismaUniqueErrorOn(error, "idempotency_key")) throw error;
        const current = await prisma.ticket.findFirst({
            where: { number, ...scopeWhere(session, "reply", person.id) },
            select: { status: true, assignee_id: true, requester_id: true, helpers: { select: { person_id: true } } },
        });
        if (!current) throw ticketNotFound();
        const late = applyReplayRule(
            await findReplyByKey(prisma, person.id, key), hash, number, person.id, stateOfRow(current),
            grantsFor(current, current.helpers.map((helper) => helper.person_id)),
        );
        if (!late) throw error;
        return late.replay;
    }
    // The transaction ended on a replay found under the lock: no row was written, so this request's objects go.
    if (outcome.replayed) await discardObjects(objectKeys);
    return outcome;
}
