import { BULL_PREFIX } from "../config/queue.js";
import { redisClient } from "../config/redis.js";

/**
 * State of the storage sweep in Redis (flow.md → Cleanup job, J07, J08). A processor never imports ioredis (Q4),
 * so it calls this helper. Every key sits under the `ticketing` prefix and has no TTL, apart from the lock.
 *
 * - cursor: the next continuation token of the listing. A job saves it before it enqueues the next job.
 *   A lost key only restarts the sweep at the first key.
 * - lock: `SET NX EX`, so one sweep job runs at a time. A job releases it in `finally`.
 * - cycle: the counters (jobs and keys) of the running cycle, for the log line at its end.
 * The test reset clears all of them with the Redis test index.
 */
export const SWEEP_CURSOR_KEY = `${BULL_PREFIX}:ticket-attachment-sweep:cursor`;
export const SWEEP_LOCK_KEY = `${BULL_PREFIX}:ticket-attachment-sweep:lock`;
export const SWEEP_CYCLE_KEY = `${BULL_PREFIX}:ticket-attachment-sweep:cycle`;
/** A sweep job holds the lock for a few seconds. The expiry only frees a lock that a dead worker left behind. */
export const SWEEP_LOCK_TTL_SEC = 900;

export const readSweepCursor = (): Promise<string | null> => redisClient.get(SWEEP_CURSOR_KEY);

export async function writeSweepCursor(token: string): Promise<void> {
    await redisClient.set(SWEEP_CURSOR_KEY, token);
}

export async function clearSweepCursor(): Promise<void> {
    await redisClient.del(SWEEP_CURSOR_KEY);
}

export async function acquireSweepLock(token: string): Promise<boolean> {
    return (await redisClient.set(SWEEP_LOCK_KEY, token, "EX", SWEEP_LOCK_TTL_SEC, "NX")) === "OK";
}

/** Release the lock only when this holder still owns it. */
export async function releaseSweepLock(token: string): Promise<void> {
    await redisClient.eval(
        `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0`,
        1,
        SWEEP_LOCK_KEY,
        token,
    );
}

export async function isSweepLockHeld(): Promise<boolean> {
    return (await redisClient.exists(SWEEP_LOCK_KEY)) === 1;
}

/** Add the work of one job to the counters of the cycle and return the totals so far. */
export async function addSweepCycleProgress(jobs: number, keys: number): Promise<{ jobs: number; keys: number }> {
    const results = await redisClient.multi().hincrby(SWEEP_CYCLE_KEY, "jobs", jobs).hincrby(SWEEP_CYCLE_KEY, "keys", keys).exec();
    const [jobsTotal, keysTotal] = (results ?? []).map((entry) => Number(entry[1]));
    return { jobs: jobsTotal ?? jobs, keys: keysTotal ?? keys };
}

export async function clearSweepCycle(): Promise<void> {
    await redisClient.del(SWEEP_CYCLE_KEY);
}
