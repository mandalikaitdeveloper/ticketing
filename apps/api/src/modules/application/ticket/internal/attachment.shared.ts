import type { Prisma, StorageCleanupReason } from "@prisma/client";
import {
    TICKET_ATTACHMENT_KIND_MAP, TICKET_ATTACHMENT_MAX_BYTES, TICKET_ATTACHMENT_MAX_FILES, type ResponseTicketAttachmentDTO,
} from "@ticketing/shared/ticket/ticket.schema";
import prisma from "../../../../config/prisma.js";
import { baseFileName, checkDocumentFile, generateObjectKey, type DocumentKind } from "../../../../lib/document-file.js";
import { PayloadTooLargeError, StorageError, ValidationError } from "../../../../lib/errors.js";
import { fileHashPart, type FileHashPart } from "../../../../lib/idempotency.js";
import { logger } from "../../../../lib/logger.js";
import * as s3 from "../../../../lib/s3.js";

/**
 * The file steps that the create and the reply share (N8, flow.md → Post). Only a service calls them (A03).
 * Order inside a service: count, hash, replay, checks, `checkFiles`, `storeFiles`, transaction, `discardObjects` on any failure.
 * No step runs inside a `$transaction` callback (D03). A log line holds an object key, never a name or content (BR21).
 */

/** One part of the multipart body, read by the controller: the name the client sent and the bytes. */
export type UploadedFile = { name: string; bytes: Uint8Array };
export type CheckedFile = { kind: DocumentKind; size: number; name: string; bytes: Uint8Array };
export type StoredFile = CheckedFile & { object_key: string };

const filesIssue = (path: (string | number)[], message: string) =>
    new ValidationError("Validasi gagal", [{ code: "custom", path, message }]);

/** More than 3 files: 422 with the reason on `files` (BR14, AC25). The controller checks it first; this is the service guard. */
export function assertFileCount(files: readonly UploadedFile[]): void {
    if (files.length > TICKET_ATTACHMENT_MAX_FILES) throw filesIssue(["files"], `Maksimal ${TICKET_ATTACHMENT_MAX_FILES} file`);
}

/** The file part of the request hash: the cleaned name, the size, and the SHA-256 of the content, in order (BR10). */
export function fileHashParts(files: readonly UploadedFile[]): FileHashPart[] {
    return files.map((file) => fileHashPart(baseFileName(file.name), file.bytes));
}

/**
 * Check each file in order: not empty, not over 5 MiB, kind from the bytes (BR13, BR15). The first refused file stops the call.
 * A refused file is a field rule: 422 with the index in `details`, or 413 for size. It runs before any object is put (AC31).
 * The message names the position, never the file name.
 */
export function checkFiles(files: readonly UploadedFile[]): CheckedFile[] {
    return files.map((file, index) => {
        const checked = checkDocumentFile(file.bytes, file.name, TICKET_ATTACHMENT_MAX_BYTES);
        if (checked.ok) return { kind: checked.kind, size: checked.size, name: checked.name, bytes: file.bytes };
        if (checked.reason === "too_large") throw new PayloadTooLargeError("Ukuran file melebihi 5 MB");
        if (checked.reason === "empty") throw filesIssue(["files", index], `File ke-${index + 1} kosong`);
        throw filesIssue(["files", index], `File ke-${index + 1} bukan PDF, JPG, PNG, atau TXT`);
    });
}

/**
 * Put each file under a random key, at most 3 at a time (C05). When one put fails, every key of this call is deleted
 * (also the key of a failed put, which may have landed) and the call ends with 502 `STORAGE_ERROR`. No row exists yet (BR12).
 */
export async function storeFiles(files: readonly CheckedFile[]): Promise<StoredFile[]> {
    const stored = files.map((file) => ({ ...file, object_key: generateObjectKey(file.kind) }));
    const settled = await Promise.allSettled(
        stored.map((file) => s3.putObject(file.object_key, file.bytes, TICKET_ATTACHMENT_KIND_MAP[file.kind].content_type)),
    );
    if (settled.some((outcome) => outcome.status === "rejected")) {
        await discardObjects(stored.map((file) => file.object_key));
        throw new StorageError("Penyimpanan berkas gagal");
    }
    return stored;
}

/** Add one cleanup row for a key. The key is unique, so a second row for it is skipped. */
async function recordCleanupRow(objectKey: string, reason: StorageCleanupReason): Promise<void> {
    await prisma.storageCleanup.createMany({ data: [{ object_key: objectKey, reason }], skipDuplicates: true });
}

/**
 * Delete objects after a failed or lost write, or after the commit of a delete. A delete that fails leaves one
 * `storage_cleanup` row with the key only, so the cleanup job removes the object later (BR12, A14). It never throws:
 * the caller reports its own error, or the answer is 200 (AB21).
 */
export async function discardObjects(keys: readonly string[], reason: StorageCleanupReason = "orphan_upload"): Promise<void> {
    await Promise.all(keys.map(async (objectKey) => {
        try {
            await s3.deleteObject(objectKey);
        } catch {
            logger.warn("Storage delete failed, a cleanup row keeps the key", { object_key: objectKey, reason });
            try {
                await recordCleanupRow(objectKey, reason);
            } catch (rowError) {
                logger.error("Storage cleanup row failed", { object_key: objectKey, error: rowError instanceof Error ? rowError.name : "UnknownError" });
            }
        }
    }));
}

/** The columns of one file item on the wire. Never `object_key` (H04). */
export const ATTACHMENT_SELECT = {
    id: true, kind: true, original_name: true, size_bytes: true, created_at: true, deleted_at: true,
} satisfies Prisma.TicketAttachmentSelect;

export type AttachmentRow = Prisma.TicketAttachmentGetPayload<{ select: typeof ATTACHMENT_SELECT }>;

/** One file item. `removable` comes from the caller: it needs the status, the item state, and the owner (flow.md → Validator). */
export function toAttachmentItem(row: AttachmentRow, removable: boolean): ResponseTicketAttachmentDTO {
    return {
        id: row.id,
        kind: row.kind,
        original_name: row.original_name,
        size_bytes: row.size_bytes,
        created_at: row.created_at,
        deleted_at: row.deleted_at,
        removable,
    };
}

/** The `ticket_attachments` rows of one post: positions 1 to 3 in the order of the files (data.md → Data rules). The uploader sends the post (BR31). */
export function attachmentRows(
    ticketNumber: number, replyId: string | null, uploaderId: string, files: readonly StoredFile[],
): Prisma.TicketAttachmentCreateManyInput[] {
    return files.map((file, index) => ({
        uploader_id: uploaderId,
        ticket_number: ticketNumber,
        reply_id: replyId,
        position: index + 1,
        object_key: file.object_key,
        kind: file.kind,
        original_name: file.name,
        size_bytes: file.size,
    }));
}
