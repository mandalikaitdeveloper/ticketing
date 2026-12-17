import { Prisma } from "@prisma/client";
import prisma from "../../../../../config/prisma.js";

export const NOTIFICATION_RETENTION_DAYS = 90;
export const NOTIFICATION_RETENTION_BATCH = 10_000;
const DAY_MS = 86_400_000;

export type RetentionResult = { deleted: number; batches: number };

/**
 * Delete the notifications older than 90 days, seen or not (BR20, flow.md → Retention job), in batches of at most `batchSize`
 * rows (S22). A batch that deletes fewer rows than its size ends the loop, so the last query finds nothing more to delete.
 * A second run finds nothing. `now` is an argument so a test passes a fixed value; the default is the real clock on purpose
 * (ADR 0021, Amendment 2026-12-17, exceptions): `created_at` is real time, and a business clock ahead of it would purge the bell.
 * The cutoff goes in as an ISO text cast to `timestamp`: the column holds UTC values.
 */
export async function deleteExpiredNotifications(now: Date = new Date(), batchSize: number = NOTIFICATION_RETENTION_BATCH): Promise<RetentionResult> {
    const cutoff = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * DAY_MS).toISOString();
    let deleted = 0;
    let batches = 0;
    for (;;) {
        const count = await prisma.$executeRaw(Prisma.sql`
            DELETE FROM notifications
            WHERE id IN (SELECT id FROM notifications WHERE created_at < ${cutoff}::timestamp ORDER BY id LIMIT ${batchSize})`);
        batches += 1;
        deleted += count;
        if (count < batchSize) break;
    }
    return { deleted, batches };
}
