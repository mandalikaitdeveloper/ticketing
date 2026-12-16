import { randomUUID } from "node:crypto";
import { Worker } from "bullmq";
import { z } from "zod";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../config/queue.js";
import { logger } from "../../../../lib/logger.js";
import {
    acquireSweepLock, addSweepCycleProgress, clearSweepCursor, clearSweepCycle, isSweepLockHeld, readSweepCursor,
    releaseSweepLock, writeSweepCursor,
} from "../../../../lib/sweep-cursor.js";
import { enqueueSweep, type TicketAttachmentCleanupJobData } from "./attachment-cleanup.queue.js";
import { runCleanupRetry, sweepStorage, type CleanupRetryResult } from "./attachment-cleanup.service.js";

// The scheduled jobs carry no data; reject anything else before work starts (J06).
const CleanupJobPayloadSchema = z.strictObject({});
const CleanupJobNameSchema = z.enum(["retry", "sweep"]);

// `data` is unknown on purpose: the processor must not trust the payload type (J06).
type CleanupJob = { id?: string | undefined; name: string; data: unknown };

/** Tuning and test seams. The defaults are the production values of the service. */
export type ProcessOptions = { pageSize?: number; pagesPerJob?: number; sleep?: (ms: number) => Promise<unknown> };

export type TicketAttachmentCleanupResult =
    | ({ kind: "retry" } & CleanupRetryResult)
    | { kind: "sweep"; skipped: boolean; keys: number; inserted: number; pages: number };

async function processRetry(options: ProcessOptions): Promise<TicketAttachmentCleanupResult> {
    const result = await runCleanupRetry();
    // Resume: a saved cursor with a free lock means a sweep chain stopped. The same job id keeps a queued job single (J03).
    const cursor = await readSweepCursor();
    if (cursor !== null && !(await isSweepLockHeld())) await enqueueSweep(cursor, options.sleep);
    logger.info("storage cleanup retry finished", result);
    return { kind: "retry", ...result };
}

async function processSweep(job: CleanupJob, options: ProcessOptions): Promise<TicketAttachmentCleanupResult> {
    const token = `${job.id ?? "sweep"}:${randomUUID()}`;
    if (!(await acquireSweepLock(token))) {
        // One sweep job runs at a time. Leave the cursor as it is.
        logger.info("storage sweep skipped: another job holds the lock");
        return { kind: "sweep", skipped: true, keys: 0, inserted: 0, pages: 0 };
    }
    let next: string | null;
    let result: { keys: number; inserted: number; pages: number };
    try {
        const cursor = await readSweepCursor();
        const swept = await sweepStorage(cursor ?? undefined, {
            ...(options.pageSize !== undefined ? { pageSize: options.pageSize } : {}),
            ...(options.pagesPerJob !== undefined ? { pagesPerJob: options.pagesPerJob } : {}),
        });
        next = swept.next_cursor;
        result = { keys: swept.keys, inserted: swept.inserted, pages: swept.pages };
        // The cursor is saved before the next job is enqueued, so a failed enqueue loses no place (J08).
        if (next !== null) await writeSweepCursor(next);
        else await clearSweepCursor();
        const cycle = await addSweepCycleProgress(1, swept.keys);
        if (next === null) {
            logger.info("sweep cycle finished", cycle);
            await clearSweepCycle();
        }
    } finally {
        await releaseSweepLock(token);
    }
    // After the release: the next job finds the lock free and does not end at once.
    if (next !== null) await enqueueSweep(next, options.sleep);
    logger.info("storage sweep job finished", result);
    return { kind: "sweep", skipped: false, ...result };
}

export async function processTicketAttachmentCleanupJob(job: CleanupJob, options: ProcessOptions = {}): Promise<TicketAttachmentCleanupResult> {
    CleanupJobPayloadSchema.parse(job.data);
    const name = CleanupJobNameSchema.parse(job.name);
    return name === "retry" ? processRetry(options) : processSweep(job, options);
}

export function createTicketAttachmentCleanupWorker(): Worker<TicketAttachmentCleanupJobData> {
    return new Worker<TicketAttachmentCleanupJobData>(QUEUES.TICKET_ATTACHMENT_CLEANUP, (job) => processTicketAttachmentCleanupJob(job), {
        connection: bullConnection,
        prefix: BULL_PREFIX,
        // A retry run and a sweep job may overlap. The sweep lock keeps one sweep at a time.
        concurrency: 2,
        lockDuration: 600_000,
    });
}
