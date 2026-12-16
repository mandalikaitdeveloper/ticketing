import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../config/queue.js";
import { redisClient } from "../../../config/redis.js";

export const SESSION_CLEANUP_JOB_ID = "session-cleanup";
export const SESSION_CLEANUP_LOCK_KEY = "session:cleanup:lock";
export const SESSION_CLEANUP_LOCK_TTL_SECONDS = 900;

export type SessionCleanupJobData = Record<string, never>;

let queue: Queue<SessionCleanupJobData> | undefined;

// Lazy: importing app.ts must not open a BullMQ socket.
export function getSessionCleanupQueue(): Queue<SessionCleanupJobData> {
    if (!queue) queue = new Queue<SessionCleanupJobData>(QUEUES.SESSION_CLEANUP, { connection: bullConnection, prefix: BULL_PREFIX });
    return queue;
}

/** Daily at 02:00 WIB. The fixed scheduler id keeps one schedule across worker restarts (J09). */
export async function bootstrapSessionCleanup(): Promise<void> {
    await getSessionCleanupQueue().upsertJobScheduler(
        SESSION_CLEANUP_JOB_ID,
        { pattern: "0 2 * * *", tz: "Asia/Jakarta" },
        {
            name: "cleanup",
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

export async function acquireSessionCleanupLock(token: string): Promise<boolean> {
    const result = await redisClient.set(SESSION_CLEANUP_LOCK_KEY, token, "EX", SESSION_CLEANUP_LOCK_TTL_SECONDS, "NX");
    return result === "OK";
}

export async function releaseSessionCleanupLock(token: string): Promise<void> {
    await redisClient.eval(
        `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`,
        1,
        SESSION_CLEANUP_LOCK_KEY,
        token,
    );
}
