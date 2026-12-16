import { randomUUID } from "node:crypto";
import { Worker } from "bullmq";
import { z } from "zod";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { logger } from "../../../../../lib/logger.js";
import { acquireTargetMissedLock, releaseTargetMissedLock, type TargetMissedJobData } from "./target-missed.queue.js";
import { notifyTargetMissed } from "./target-missed.service.js";

// The scheduled job carries no data; reject anything else before work starts (J06).
const TargetMissedPayloadSchema = z.strictObject({});

// `data` is unknown on purpose: the processor must not trust the payload type (J06).
type TargetMissedJob = { id?: string | undefined; data: unknown };
export type TargetMissedJobResult = { written: number; skipped: boolean };

export async function processTargetMissedJob(job: TargetMissedJob): Promise<TargetMissedJobResult> {
    TargetMissedPayloadSchema.parse(job.data);
    const token = `${job.id ?? "target-missed"}:${randomUUID()}`;
    let result: TargetMissedJobResult = { written: 0, skipped: true };
    if (await acquireTargetMissedLock(token)) {
        try {
            result = { written: await notifyTargetMissed(), skipped: false };
        } finally {
            await releaseTargetMissedLock(token);
        }
    }
    // The worker log is the record of a run; the system acts, so the activity log gets no entry.
    logger.info("target missed notification run finished", result);
    return result;
}

export function createTargetMissedWorker(): Worker<TargetMissedJobData> {
    return new Worker<TargetMissedJobData>(QUEUES.NOTIFICATION_TARGET_MISSED, processTargetMissedJob, {
        connection: bullConnection,
        prefix: BULL_PREFIX,
        concurrency: 1,
        lockDuration: 120_000,
    });
}
