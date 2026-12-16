import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { redisClient } from "../../../../../config/redis.js";

/** The fixed scheduler id keeps one schedule across worker restarts (J09, BR20). */
export const TICKET_WAITING_SCHEDULER_ID = "ticket-waiting-automation";
export const TICKET_WAITING_LOCK_KEY = "ticket:waiting:lock";
export const TICKET_WAITING_LOCK_TTL_SECONDS = 300;

/** The job carries no data: it reads the tickets and the business clock itself (J04). */
export type TicketWaitingJobData = Record<string, never>;

let queue: Queue<TicketWaitingJobData> | undefined;

// Lazy: importing app.ts must not open a BullMQ socket.
export function getTicketWaitingQueue(): Queue<TicketWaitingJobData> {
    if (!queue) queue = new Queue<TicketWaitingJobData>(QUEUES.TICKET_WAITING, { connection: bullConnection, prefix: BULL_PREFIX });
    return queue;
}

/** Every 5 minutes in Asia/Jakarta (BR20, Q4). A lost run is covered by the next one: each step reads every due row. */
export async function bootstrapTicketWaiting(): Promise<void> {
    await getTicketWaitingQueue().upsertJobScheduler(
        TICKET_WAITING_SCHEDULER_ID,
        { pattern: "*/5 * * * *", tz: "Asia/Jakarta" },
        {
            name: "ticket-waiting",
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

/** Redis `SET NX` with a TTL (J03). A run that does not get the lock ends at once: the guarded SQL is the real guard, the lock only saves work. */
export async function acquireTicketWaitingLock(token: string): Promise<boolean> {
    return (await redisClient.set(TICKET_WAITING_LOCK_KEY, token, "EX", TICKET_WAITING_LOCK_TTL_SECONDS, "NX")) === "OK";
}

export async function releaseTicketWaitingLock(token: string): Promise<void> {
    await redisClient.eval(
        `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`,
        1,
        TICKET_WAITING_LOCK_KEY,
        token,
    );
}
