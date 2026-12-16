import { afterAll, describe, expect, test } from "bun:test";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../config/queue.js";
import { redisClient } from "../../config/redis.js";
import { bootstrapSessionCleanup, getSessionCleanupQueue } from "../../modules/auth/cleanup/cleanup.queue.js";
import { createSessionCleanupWorker } from "../../modules/auth/cleanup/cleanup.worker.js";
import { bootstrapActivityLogCleanup, createActivityLogWorker } from "../../queues/activity-log.processor.js";
import { getCleanupQueue } from "../../queues/activity-log.queue.js";

// Plan 2026-11-19-bullmq-v6: Job Schedulers (BR2, BR3), RESP2 (BR6), and the key prefix (BR7; `ticketing` since ADR 0011).
// Remove the keys only: both queues are module singletons that other test files also use, and a closed
// singleton fails every later file of the run.
afterAll(async () => {
    for (const queue of [getCleanupQueue(), getSessionCleanupQueue()]) await queue.obliterate({ force: true });
});

const keysOf = async (pattern: string): Promise<string[]> => {
    const keys: string[] = [];
    let cursor = "0";
    do {
        const [next, batch] = await redisClient.scan(cursor, "MATCH", pattern, "COUNT", 500);
        cursor = next;
        keys.push(...batch);
    } while (cursor !== "0");
    return keys;
};

describe("activity-log cleanup schedule", () => {
    test("one Job Scheduler at 03:00 Asia/Jakarta on 1 January and 1 July, however often it bootstraps (AC2)", async () => {
        await bootstrapActivityLogCleanup();
        await bootstrapActivityLogCleanup();

        const schedulers = await getCleanupQueue().getJobSchedulers();

        expect(schedulers).toHaveLength(1);
        expect(schedulers[0]).toMatchObject({ key: "activity-log-cleanup-cron", name: "wipe", pattern: "0 3 1 1,7 *", tz: "Asia/Jakarta" });
    });
});

describe("connection and key prefix", () => {
    test("BullMQ connections keep RESP2 (AC5)", () => {
        expect(bullConnection.protocol).toBe(2);
    });

    test("every Ticketing queue and worker uses the ticketing prefix (AC6)", async () => {
        const workers = [createSessionCleanupWorker(), createActivityLogWorker()];
        try {
            expect(BULL_PREFIX).toBe("ticketing");
            for (const queue of [getCleanupQueue(), getSessionCleanupQueue()]) expect(queue.opts.prefix).toBe(BULL_PREFIX);
            for (const worker of workers) expect(worker.opts.prefix).toBe(BULL_PREFIX);
        } finally {
            await Promise.all(workers.map((worker) => worker.close()));
        }
    });

    test("the schedulers write keys under ticketing:, none under bull: (AC6)", async () => {
        await bootstrapSessionCleanup();
        await bootstrapActivityLogCleanup();

        expect(await keysOf(`ticketing:${QUEUES.SESSION_CLEANUP}:*`)).not.toHaveLength(0);
        expect(await keysOf(`ticketing:${QUEUES.ACTIVITY_LOG}:*`)).not.toHaveLength(0);
        expect(await keysOf("bull:*")).toEqual([]);
    });
});

describe("legacy repeatable entries", () => {
    // A BullMQ 5 repeatable job key, `name:id:endDate:tz:pattern`, as an ERP worker writes it.
    const legacyKey = "wipe:activity-log-cleanup-cron::Asia/Jakarta:0 3 1 1,7 *";

    test("an entry under bull: does not reach the Ticketing bootstrap or worker (AC4)", async () => {
        const legacyZset = `bull:${QUEUES.ACTIVITY_LOG}:repeat`;
        await redisClient.zadd(legacyZset, Date.now(), legacyKey);
        const worker = createActivityLogWorker();
        try {
            await bootstrapActivityLogCleanup();
            await worker.waitUntilReady();

            const schedulers = await getCleanupQueue().getJobSchedulers();

            expect(schedulers.map((scheduler) => scheduler.key)).toEqual(["activity-log-cleanup-cron"]);
        } finally {
            await worker.close();
            await redisClient.del(legacyZset);
        }
    });

    test("the same entry under ticketing: raises, which proves the fixture (AC4)", async () => {
        const prefixedZset = `ticketing:${QUEUES.ACTIVITY_LOG}:repeat`;
        await redisClient.zadd(prefixedZset, Date.now(), legacyKey);
        try {
            await expect(getCleanupQueue().getJobSchedulers()).rejects.toThrow("Legacy repeatable job metadata is not supported");
        } finally {
            await redisClient.zrem(prefixedZset, legacyKey);
        }
    });
});
