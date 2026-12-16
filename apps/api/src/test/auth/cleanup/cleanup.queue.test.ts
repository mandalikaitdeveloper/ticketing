import { afterAll, describe, expect, test } from "bun:test";
import { QUEUES } from "../../../config/queue.js";
import {
    bootstrapSessionCleanup,
    getSessionCleanupQueue,
    SESSION_CLEANUP_JOB_ID,
} from "../../../modules/auth/cleanup/cleanup.queue.js";

// README BR9, J05, J07, J09.
// Remove the keys only: the queue is a module singleton that src/test/queues/job-schedule.test.ts also uses,
// and a closed singleton fails every later file of the run.
afterAll(async () => {
    await getSessionCleanupQueue().obliterate({ force: true });
});

describe("session cleanup schedule", () => {
    test("J07: the queue name is registered in QUEUES", () => {
        expect(QUEUES.SESSION_CLEANUP).toEndWith("session-cleanup");
        expect(getSessionCleanupQueue().name).toBe(QUEUES.SESSION_CLEANUP);
        expect("REFRESH_TOKEN_CLEANUP" in QUEUES).toBe(false);
    });

    test("J09: one Job Scheduler at 02:00 Asia/Jakarta with the fixed id, however often it bootstraps (plan 2026-11-19-bullmq-v6 AC1)", async () => {
        await bootstrapSessionCleanup();
        await bootstrapSessionCleanup();

        const schedulers = await getSessionCleanupQueue().getJobSchedulers();

        expect(SESSION_CLEANUP_JOB_ID).toBe("session-cleanup");
        expect(schedulers).toHaveLength(1);
        expect(schedulers[0]).toMatchObject({ key: SESSION_CLEANUP_JOB_ID, name: "cleanup", pattern: "0 2 * * *", tz: "Asia/Jakarta" });
        expect(schedulers[0]?.template?.opts).toMatchObject({
            attempts: 3,
            backoff: { type: "exponential", delay: 60_000 },
            removeOnComplete: { age: 7 * 24 * 3600, count: 30 },
            removeOnFail: { age: 30 * 24 * 3600, count: 100 },
        });
    });

    test("J05: the job retries 3 times with exponential backoff and keeps bounded history", async () => {
        await bootstrapSessionCleanup();
        const [next] = await getSessionCleanupQueue().getDelayed();

        expect(next?.opts.attempts).toBe(3);
        expect(next?.opts.backoff).toEqual({ type: "exponential", delay: 60_000 });
        expect(next?.opts.removeOnComplete).toEqual({ age: 7 * 24 * 3600, count: 30 });
        expect(next?.opts.removeOnFail).toEqual({ age: 30 * 24 * 3600, count: 100 });
    });
});
