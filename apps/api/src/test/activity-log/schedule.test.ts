import { afterAll, describe, expect, test } from "bun:test";
import { getCleanupQueue } from "../../queues/activity-log.queue.js";
import { bootstrapActivityLogCleanup, createActivityLogWorker } from "../../queues/activity-log.processor.js";

// The queue is a module singleton: remove the scheduler of this test only, not the whole queue.
afterAll(async () => {
  await getCleanupQueue().removeJobScheduler("activity-log-cleanup-cron");
});

describe("activity log cleanup schedule", () => {
  test("J05: the wipe scheduler retries 3 times with exponential backoff (A06)", async () => {
    await bootstrapActivityLogCleanup();
    await bootstrapActivityLogCleanup();

    const schedulers = await getCleanupQueue().getJobSchedulers();
    const wipe = schedulers.filter((scheduler) => scheduler.key === "activity-log-cleanup-cron");

    expect(wipe).toHaveLength(1);
    expect(wipe[0]).toMatchObject({ name: "wipe", pattern: "0 3 1 1,7 *", tz: "Asia/Jakarta" });
    expect(wipe[0]?.template?.opts).toMatchObject({ attempts: 3, backoff: { type: "exponential", delay: 60_000 } });
  });

  test("C05: the worker runs one job at a time and holds the lock for 10 minutes (A07)", async () => {
    const worker = createActivityLogWorker();
    try {
      expect(worker.opts.concurrency).toBe(1);
      expect(worker.opts.lockDuration).toBe(600_000);
    } finally {
      await worker.close();
    }
  });
});
