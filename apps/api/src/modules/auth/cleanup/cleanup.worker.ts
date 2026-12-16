import { randomUUID } from "node:crypto";
import { Worker } from "bullmq";
import { z } from "zod";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../config/queue.js";
import { logger } from "../../../lib/logger.js";
import { cleanupSessions } from "./cleanup.service.js";
import { acquireSessionCleanupLock, releaseSessionCleanupLock, type SessionCleanupJobData } from "./cleanup.queue.js";

// The scheduled job carries no data; reject anything else before work starts (J06).
const CleanupJobPayloadSchema = z.strictObject({});

// `data` is unknown on purpose: the processor must not trust the payload type (J06).
type CleanupJob = { id?: string | undefined; data: unknown };
export type SessionCleanupJobResult = { deleted: number; batches: number; skipped: boolean };

export async function processSessionCleanupJob(job: CleanupJob): Promise<SessionCleanupJobResult> {
    CleanupJobPayloadSchema.parse(job.data);
    const token = `${job.id ?? "session-cleanup"}:${randomUUID()}`;
    let result: SessionCleanupJobResult = { deleted: 0, batches: 0, skipped: true };
    if (await acquireSessionCleanupLock(token)) {
        try {
            result = { ...(await cleanupSessions()), skipped: false };
        } finally {
            await releaseSessionCleanupLock(token);
        }
    }
    // BR7: the worker log is the record of a run; the activity log gets no entry.
    logger.info("session cleanup finished", result);
    return result;
}

export function createSessionCleanupWorker(): Worker<SessionCleanupJobData> {
    return new Worker<SessionCleanupJobData>(QUEUES.SESSION_CLEANUP, processSessionCleanupJob, {
        connection: bullConnection,
        prefix: BULL_PREFIX,
        concurrency: 1,
        lockDuration: 600_000,
    });
}
