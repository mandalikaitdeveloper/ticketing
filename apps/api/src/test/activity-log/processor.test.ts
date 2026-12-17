import { describe, test, expect, beforeEach, afterEach, spyOn } from "bun:test";
import type { Job } from "bullmq";
import prisma from "../../config/prisma.js";
import { redisClient } from "../../config/redis.js";
import * as activityLogService from "../../modules/application/activity-log/activity-log.service.js";
import { activityLogProcessor } from "../../queues/activity-log.processor.js";
import { CLEAN_LOCK_KEY, acquireCleanLock, isFinalAttempt } from "../../queues/activity-log.queue.js";
import type { CleanJobData } from "../../queues/activity-log.queue.js";

const DAY = 24 * 60 * 60 * 1000;
const EMAIL = "proc-actlog@test.local";

type TestJob = Pick<Job<CleanJobData | Record<string, never>>, "id" | "name" | "data">;
const fakeJob = (name: string, data: CleanJobData | Record<string, never>): TestJob => ({ id: "processor-job", name, data });

async function seedOld() {
  await prisma.loggingActivity.deleteMany({ where: { email: EMAIL } });
  await prisma.loggingActivity.createMany({
    data: [
      { email: EMAIL, activity: "LOGIN",  description: "recent", created_at: new Date(Date.now() - 1 * DAY) },
      { email: EMAIL, activity: "DELETE", description: "old",    created_at: new Date(Date.now() - 40 * DAY) },
    ],
  });
}

describe("activityLogProcessor", () => {
  beforeEach(seedOld);

  test("clean/olderThan deletes old rows and writes one CLEAN audit log", async () => {
    const result = await activityLogProcessor(fakeJob("clean", { mode: "olderThan", days: 30, actorEmail: EMAIL }));
    expect(result).toEqual({ deleted: 1 });
    const cleanLogs = await prisma.loggingActivity.findMany({ where: { email: EMAIL, activity: "CLEAN" } });
    expect(cleanLogs.length).toBe(1);
    expect(cleanLogs[0]?.description).toContain("Bersihkan 1");
  });

  test("wipe truncates everything and writes a system CLEAN log", async () => {
    await activityLogProcessor(fakeJob("wipe", {}));
    const all = await prisma.loggingActivity.findMany();
    expect(all.length).toBe(1); // only the system CLEAN breadcrumb written after truncate
    expect(all[0]?.email).toBe("system@system.local");
    expect(all[0]?.activity).toBe("CLEAN");
  });

  describe("clean lock across retries (A06)", () => {
    beforeEach(async () => {
      await redisClient.del(CLEAN_LOCK_KEY);
    });
    afterEach(async () => {
      await redisClient.del(CLEAN_LOCK_KEY);
    });

    test("a successful clean releases its lock", async () => {
      await acquireCleanLock("processor-job");
      await activityLogProcessor(fakeJob("clean", { mode: "olderThan", days: 30, actorEmail: EMAIL }));
      expect(await redisClient.get(CLEAN_LOCK_KEY)).toBeNull();
    });

    test("a failed attempt keeps the lock, so a retry cannot overlap with a new clean request", async () => {
      await acquireCleanLock("processor-job");
      const failing = spyOn(activityLogService, "pruneActivityLogs").mockRejectedValueOnce(new Error("db down"));
      try {
        await expect(
          activityLogProcessor(fakeJob("clean", { mode: "olderThan", days: 30, actorEmail: EMAIL })),
        ).rejects.toThrow("db down");
      } finally {
        failing.mockRestore();
      }
      expect(await redisClient.get(CLEAN_LOCK_KEY)).toBe("processor-job");
      expect(await acquireCleanLock("another-job")).toBe(false);
    });
  });

  test("isFinalAttempt is true only when no attempt is left", () => {
    expect(isFinalAttempt({ attemptsMade: 1, opts: { attempts: 3 } })).toBe(false);
    expect(isFinalAttempt({ attemptsMade: 2, opts: { attempts: 3 } })).toBe(false);
    expect(isFinalAttempt({ attemptsMade: 3, opts: { attempts: 3 } })).toBe(true);
    expect(isFinalAttempt({ attemptsMade: 1, opts: {} })).toBe(true);
  });

  test("rejects malformed clean payload before deleting", async () => {
    const malformed = { mode: "invalid", actorEmail: EMAIL } as unknown as CleanJobData;
    await expect(activityLogProcessor(fakeJob("clean", malformed))).rejects.toThrow();
    expect(await prisma.loggingActivity.count({ where: { email: EMAIL } })).toBe(2);
  });
});
