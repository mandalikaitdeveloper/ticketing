import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { redisClient } from "../../../../../config/redis.js";

/** The fixed scheduler id keeps one schedule across worker restarts (J09). */
export const TARGET_MISSED_SCHEDULER_ID = "notification-target-missed";
export const TARGET_MISSED_LOCK_KEY = "notification:target-missed:lock";
export const TARGET_MISSED_LOCK_TTL_SECONDS = 300;

/** The job carries no data: it reads the tickets and the clock itself (J04). */
export type TargetMissedJobData = Record<string, never>;

let queue: Queue<TargetMissedJobData> | undefined;

// Lazy: importing app.ts must not open a BullMQ socket.
export function getTargetMissedQueue(): Queue<TargetMissedJobData> {
    if (!queue) queue = new Queue<TargetMissedJobData>(QUEUES.NOTIFICATION_TARGET_MISSED, { connection: bullConnection, prefix: BULL_PREFIX });
    return queue;
}

/** Every 5 minutes (A1), in Asia/Jakarta. A lost run is covered by the next one, because the query reads every past target with no row yet. */
export async function bootstrapTargetMissed(): Promise<void> {
    await getTargetMissedQueue().upsertJobScheduler(
        TARGET_MISSED_SCHEDULER_ID,
        { pattern: "*/5 * * * *", tz: "Asia/Jakarta" },
        {
            name: "target-missed",
            data: {},
            opts: {
                attempts: 3,
                backoff: { type: "exponential", delay: 30_000 },
                removeOnComplete: { age: 24 * 3600, count: 50 },
                removeOnFail: { age: 7 * 24 * 3600, count: 100 },
            },
        },
    );
}

/** Redis `SET NX` with a TTL (J03). A run that does not get the lock ends at once: the unique key is the guard, the lock only saves work. */
export async function acquireTargetMissedLock(token: string): Promise<boolean> {
    return (await redisClient.set(TARGET_MISSED_LOCK_KEY, token, "EX", TARGET_MISSED_LOCK_TTL_SECONDS, "NX")) === "OK";
}

export async function releaseTargetMissedLock(token: string): Promise<void> {
    await redisClient.eval(
        `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`,
        1,
        TARGET_MISSED_LOCK_KEY,
        token,
    );
}
