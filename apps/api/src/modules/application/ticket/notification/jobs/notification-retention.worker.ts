import { randomUUID } from "node:crypto";
import { Worker } from "bullmq";
import { z } from "zod";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { logger } from "../../../../../lib/logger.js";
import { acquireNotificationRetentionLock, releaseNotificationRetentionLock, type NotificationRetentionJobData } from "./notification-retention.queue.js";
import { deleteExpiredNotifications, type RetentionResult } from "./notification-retention.service.js";

// The scheduled job carries no data; reject anything else before work starts (J06).
const RetentionPayloadSchema = z.strictObject({});

// `data` is unknown on purpose: the processor must not trust the payload type (J06).
type RetentionJob = { id?: string | undefined; data: unknown };
export type NotificationRetentionJobResult = RetentionResult & { skipped: boolean };

export async function processNotificationRetentionJob(job: RetentionJob): Promise<NotificationRetentionJobResult> {
    RetentionPayloadSchema.parse(job.data);
    const token = `${job.id ?? "notification-retention"}:${randomUUID()}`;
    let result: NotificationRetentionJobResult = { deleted: 0, batches: 0, skipped: true };
    if (await acquireNotificationRetentionLock(token)) {
        try {
            result = { ...(await deleteExpiredNotifications()), skipped: false };
        } finally {
            await releaseNotificationRetentionLock(token);
        }
    }
    // The worker log is the record of a run; the system acts, so the activity log gets no entry.
    logger.info("notification retention finished", result);
    return result;
}

export function createNotificationRetentionWorker(): Worker<NotificationRetentionJobData> {
    return new Worker<NotificationRetentionJobData>(QUEUES.NOTIFICATION_RETENTION, processNotificationRetentionJob, {
        connection: bullConnection,
        prefix: BULL_PREFIX,
        concurrency: 1,
        lockDuration: 600_000,
    });
}
