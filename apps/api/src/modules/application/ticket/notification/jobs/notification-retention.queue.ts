import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { redisClient } from "../../../../../config/redis.js";

/** The fixed scheduler id keeps one schedule across worker restarts (J09). */
export const NOTIFICATION_RETENTION_SCHEDULER_ID = "notification-retention";
export const NOTIFICATION_RETENTION_LOCK_KEY = "notification:retention:lock";
export const NOTIFICATION_RETENTION_LOCK_TTL_SECONDS = 900;

/** The job carries no data (J04). */
export type NotificationRetentionJobData = Record<string, never>;

let queue: Queue<NotificationRetentionJobData> | undefined;

// Lazy: importing app.ts must not open a BullMQ socket.
export function getNotificationRetentionQueue(): Queue<NotificationRetentionJobData> {
    if (!queue) queue = new Queue<NotificationRetentionJobData>(QUEUES.NOTIFICATION_RETENTION, { connection: bullConnection, prefix: BULL_PREFIX });
    return queue;
}

/** Daily at 02:30 WIB, after the session cleanup at 02:00 (flow.md → Retention job). */
export async function bootstrapNotificationRetention(): Promise<void> {
    await getNotificationRetentionQueue().upsertJobScheduler(
        NOTIFICATION_RETENTION_SCHEDULER_ID,
        { pattern: "30 2 * * *", tz: "Asia/Jakarta" },
        {
            name: "retention",
            data: {},
            opts: {
                attempts: 3,
                backoff: { type: "exponential", delay: 60_000 },
                removeOnComplete: { age: 7 * 24 * 3600, count: 30 },
                removeOnFail: { age: 30 * 24 * 3600, count: 100 },
            },
        },
    );
}

export async function acquireNotificationRetentionLock(token: string): Promise<boolean> {
    return (await redisClient.set(NOTIFICATION_RETENTION_LOCK_KEY, token, "EX", NOTIFICATION_RETENTION_LOCK_TTL_SECONDS, "NX")) === "OK";
}

export async function releaseNotificationRetentionLock(token: string): Promise<void> {
    await redisClient.eval(
        `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`,
        1,
        NOTIFICATION_RETENTION_LOCK_KEY,
        token,
    );
}
