import prisma from "../../../../config/prisma.js";
import { forEachChunk } from "../../../../lib/chunk.js";
import { ATTACHMENT_KEY_PREFIX } from "../../../../lib/document-file.js";
import { logger } from "../../../../lib/logger.js";
import * as s3 from "../../../../lib/s3.js";

/**
 * The work of the attachment cleanup queue (flow.md → Cleanup job). Two runs, both idempotent (J03):
 * the retry run deletes the objects of `storage_cleanup` rows, and the sweep adds a row for an object that nothing points to.
 * A row holds a key only: no name, no text, no link (BR21).
 */

export const CLEANUP_BATCH = 100;
export const CLEANUP_CONCURRENCY = 5;
export const CLEANUP_MAX_ATTEMPTS = 10;
export const SWEEP_PAGE_SIZE = 1000;
export const SWEEP_PAGES_PER_JOB = 10;
const MIN_AGE_MS = 86_400_000;
const LAST_ERROR_MAX = 500;

export type CleanupRetryResult = { processed: number; deleted: number; failed: number; exhausted: number };

/**
 * Read up to 100 rows with attempts below 10, oldest first, and delete each object, at most 5 at a time (C05).
 * A deleted object removes its row. A failure adds 1 to `attempts` and sets `last_error`. At 10 attempts the run logs
 * an error with the key and keeps the row for ops (J10). A row at 10 is not read again.
 */
export async function runCleanupRetry(): Promise<CleanupRetryResult> {
    const rows = await prisma.storageCleanup.findMany({
        where: { attempts: { lt: CLEANUP_MAX_ATTEMPTS } },
        orderBy: { created_at: "asc" },
        take: CLEANUP_BATCH,
        select: { id: true, object_key: true },
    });
    const result: CleanupRetryResult = { processed: rows.length, deleted: 0, failed: 0, exhausted: 0 };

    // The S3 deletes run 5 at a time. The row writes run once after them (D09): one `deleteMany` and one `UPDATE ... FROM unnest`.
    // A crash between the two steps leaves the row, and the next run deletes the same object again (J03).
    const outcomes: CleanupOutcome[] = [];
    await forEachChunk(rows, CLEANUP_CONCURRENCY, async (chunk) => {
        outcomes.push(...await Promise.all(chunk.map(deleteOneObject)));
    });

    const deletedIds = outcomes.filter((outcome) => outcome.error === null).map((outcome) => outcome.id);
    // `deleteMany` makes a second delete of the same row a no-op (J03).
    if (deletedIds.length > 0) await prisma.storageCleanup.deleteMany({ where: { id: { in: deletedIds } } });
    result.deleted = deletedIds.length;

    const failures = outcomes.filter((outcome) => outcome.error !== null);
    result.failed = failures.length;
    for (const row of await recordFailedAttempts(failures)) {
        if (row.attempts >= CLEANUP_MAX_ATTEMPTS) {
            result.exhausted += 1;
            logger.error("Storage cleanup gave up on an object", { object_key: row.object_key, attempts: row.attempts });
        }
    }
    return result;
}

type CleanupOutcome = { id: string; object_key: string; error: string | null };

/** Delete one object. The answer holds the error text (cut to the column size) or `null`. It never throws. */
async function deleteOneObject(row: { id: string; object_key: string }): Promise<CleanupOutcome> {
    try {
        await s3.deleteObject(row.object_key);
        return { ...row, error: null };
    } catch (error) {
        return { ...row, error: (error instanceof Error ? error.message : "Unknown error").slice(0, LAST_ERROR_MAX) };
    }
}

/**
 * Add 1 to `attempts` and keep the error text, for all failed rows in one statement. Returns the new counts.
 * A row that another run already deleted is not returned.
 */
async function recordFailedAttempts(failures: readonly CleanupOutcome[]): Promise<{ object_key: string; attempts: number }[]> {
    if (failures.length === 0) return [];
    return prisma.$queryRaw<{ object_key: string; attempts: number }[]>`
        UPDATE storage_cleanup t
        SET attempts = t.attempts + 1, last_error = v.last_error
        FROM unnest(${failures.map((item) => item.id)}::text[], ${failures.map((item) => item.error)}::text[]) AS v(id, last_error)
        WHERE t.id = v.id
        RETURNING t.object_key, t.attempts`;
}

export type SweepOptions = { pageSize?: number; pagesPerJob?: number; now?: Date };
export type SweepResult = { next_cursor: string | null; keys: number; inserted: number; pages: number };

/**
 * Page through the listing under the attachment prefix from `cursor`, at most `pagesPerJob` pages (default 10 of 1,000 keys).
 * A key older than 1 day with no `ticket_attachments.object_key` and no `storage_cleanup` row gets one `orphan_upload` row.
 * A younger key is never touched, so an upload in flight is safe. Two queries for each page, not one for each key (D09).
 * `next_cursor` is the token of the next page, or `null` when the listing ends.
 */
export async function sweepStorage(cursor: string | undefined, options: SweepOptions = {}): Promise<SweepResult> {
    const pageSize = options.pageSize ?? SWEEP_PAGE_SIZE;
    const pagesPerJob = options.pagesPerJob ?? SWEEP_PAGES_PER_JOB;
    // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): the object age comes from the S3 listing, which is real time.
    const cutoff = new Date((options.now ?? new Date()).getTime() - MIN_AGE_MS);
    const result: SweepResult = { next_cursor: null, keys: 0, inserted: 0, pages: 0 };

    let token = cursor;
    while (result.pages < pagesPerJob) {
        const page = await s3.listObjects({ prefix: ATTACHMENT_KEY_PREFIX, pageSize, cursor: token });
        result.pages += 1;
        result.keys += page.objects.length;

        const old = page.objects.filter((item) => item.last_modified < cutoff).map((item) => item.key);
        if (old.length > 0) {
            const [attached, queued] = await Promise.all([
                prisma.ticketAttachment.findMany({ where: { object_key: { in: old } }, select: { object_key: true } }),
                prisma.storageCleanup.findMany({ where: { object_key: { in: old } }, select: { object_key: true } }),
            ]);
            const known = new Set([...attached, ...queued].map((row) => row.object_key));
            const orphans = old.filter((key) => !known.has(key));
            if (orphans.length > 0) {
                // The key is unique, so a parallel writer cannot make a second row.
                const created = await prisma.storageCleanup.createMany({
                    data: orphans.map((object_key) => ({ object_key, reason: "orphan_upload" as const })),
                    skipDuplicates: true,
                });
                result.inserted += created.count;
            }
        }

        if (page.next_cursor === null) return result;
        token = page.next_cursor;
    }
    result.next_cursor = token ?? null;
    return result;
}
