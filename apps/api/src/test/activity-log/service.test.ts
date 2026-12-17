import { describe, test, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { ResponseActivityLogSchema } from "@ticketing/shared/activity-log/activity-log.schema";
import prisma from "../../config/prisma.js";
import { redisClient } from "../../config/redis.js";
import { CLEAN_LOCK_KEY, getCleanupQueue } from "../../queues/activity-log.queue.js";
import {
  enqueueClean,
  getCleanStatus,
  listActivityLogs,
  pruneActivityLogs,
  wipeAllActivityLogs,
} from "../../modules/application/activity-log/activity-log.service.js";

const DAY = 24 * 60 * 60 * 1000;
const EMAIL = "svc-actlog@test.local";

async function seed() {
  await prisma.loggingActivity.deleteMany({ where: { email: EMAIL } });
  await prisma.loggingActivity.createMany({
    data: [
      { email: EMAIL, activity: "LOGIN",  description: "recent login",  created_at: new Date(Date.now() - 1 * DAY) },
      { email: EMAIL, activity: "UPDATE", description: "mid update",    created_at: new Date(Date.now() - 10 * DAY) },
      { email: EMAIL, activity: "DELETE", description: "old delete",    created_at: new Date(Date.now() - 40 * DAY) },
    ],
  });
}

describe("listActivityLogs", () => {
  beforeEach(seed);

  test("filters by activity and returns newest first", async () => {
    const res = await listActivityLogs({ email: EMAIL, activity: "DELETE" });
    expect(res.items.every((i) => i.activity === "DELETE")).toBe(true);
    expect(res.items[0]?.description).toBe("old delete");
  });

  test("paginates with page/take and reports total", async () => {
    const res = await listActivityLogs({ email: EMAIL, page: 1, take: 2 });
    expect(res.items.length).toBe(2);
    expect(res.total).toBeGreaterThanOrEqual(3);
    expect(res.page).toBe(1);
    expect(res.take).toBe(2);
  });

  test("date_to is an exclusive next-day boundary", async () => {
    const boundaryEmail = "svc-actlog-boundary@test.local";
    await prisma.loggingActivity.deleteMany({ where: { email: boundaryEmail } });
    await prisma.loggingActivity.createMany({
      data: [
        { email: boundaryEmail, activity: "LOGIN", description: "selected day", created_at: new Date("2026-01-01T12:00:00.000Z") },
        { email: boundaryEmail, activity: "LOGIN", description: "next day boundary", created_at: new Date("2026-01-02T00:00:00.000Z") },
      ],
    });

    const result = await listActivityLogs({
      email: boundaryEmail,
      date_to: new Date("2026-01-02T00:00:00.000Z"),
    });

    expect(result.items.map((item) => item.description)).toEqual(["selected day"]);
    await prisma.loggingActivity.deleteMany({ where: { email: boundaryEmail } });
  });
});

describe("pruneActivityLogs", () => {
  beforeEach(seed);

  test("olderThan deletes only rows older than the cutoff", async () => {
    const { deleted } = await pruneActivityLogs({ mode: "olderThan", days: 30 });
    // The table is shared: other rows older than 30 days may exist, so check the rows of this test.
    expect(deleted).toBeGreaterThanOrEqual(1);
    const remaining = await prisma.loggingActivity.findMany({ where: { email: EMAIL }, select: { description: true } });
    expect(remaining.map((r) => r.description).sort()).toEqual(["mid update", "recent login"]);
  });

  test("all deletes everything and returns count", async () => {
    const before = await prisma.loggingActivity.count();
    const { deleted } = await pruneActivityLogs({ mode: "all" });
    expect(deleted).toBe(before);
    expect(await prisma.loggingActivity.count()).toBe(0);
  });
});

describe("wipeAllActivityLogs", () => {
  beforeEach(seed);

  test("truncates the table", async () => {
    await wipeAllActivityLogs();
    expect(await prisma.loggingActivity.count()).toBe(0);
  });
});

describe("listActivityLogs mapping and order (A10)", () => {
  const TIE_EMAIL = "svc-actlog-tie@test.local";
  const SAME_TIME = new Date("2026-02-01T10:00:00.000Z");

  beforeEach(async () => {
    await prisma.loggingActivity.deleteMany({ where: { email: TIE_EMAIL } });
    await prisma.loggingActivity.createMany({
      data: [
        { email: TIE_EMAIL, activity: "LOGIN", description: "tie one", created_at: SAME_TIME },
        { email: TIE_EMAIL, activity: "LOGIN", description: "tie two", created_at: SAME_TIME },
        { email: TIE_EMAIL, activity: "LOGIN", description: "tie three", created_at: SAME_TIME },
      ],
    });
  });

  afterEach(async () => {
    await prisma.loggingActivity.deleteMany({ where: { email: TIE_EMAIL } });
  });

  test("rows with the same created_at come back by id descending, and pages do not overlap", async () => {
    const all = await listActivityLogs({ email: TIE_EMAIL, take: 10 });
    const ids = all.items.map((item) => item.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));

    const first = await listActivityLogs({ email: TIE_EMAIL, page: 1, take: 2 });
    const second = await listActivityLogs({ email: TIE_EMAIL, page: 2, take: 2 });
    expect([...first.items, ...second.items].map((item) => item.id)).toEqual(ids);
  });

  test("an item has exactly the fields of the response schema", async () => {
    const { items } = await listActivityLogs({ email: TIE_EMAIL, take: 1 });
    expect(Object.keys(items[0] ?? {}).sort()).toEqual(["activity", "created_at", "description", "email", "id"]);
    expect(ResponseActivityLogSchema.safeParse(items[0]).success).toBe(true);
  });
});

describe("enqueueClean and getCleanStatus (A05, A06)", () => {
  beforeEach(async () => {
    await redisClient.del(CLEAN_LOCK_KEY);
  });
  afterEach(async () => {
    await redisClient.del(CLEAN_LOCK_KEY);
    for (const id of createdJobIds.splice(0)) await (await getCleanupQueue().getJob(id))?.remove();
    spyOn(getCleanupQueue(), "add").mockRestore();
  });
  const createdJobIds: string[] = [];

  test("enqueues a clean job with 3 attempts and exponential backoff, and keeps the lock", async () => {
    const { jobId } = await enqueueClean({ mode: "olderThan", days: 30 }, "actor@test.local");
    createdJobIds.push(jobId);

    const job = await getCleanupQueue().getJob(jobId);
    expect(job?.name).toBe("clean");
    expect(job?.data).toEqual({ mode: "olderThan", days: 30, actorEmail: "actor@test.local" });
    expect(job?.opts.attempts).toBe(3);
    expect(job?.opts.backoff).toMatchObject({ type: "exponential" });
    expect(await redisClient.get(CLEAN_LOCK_KEY)).toBe(jobId);
  });

  test("a second enqueue while the lock is held is 409 and adds no job", async () => {
    const { jobId } = await enqueueClean({ mode: "all" }, "actor@test.local");
    createdJobIds.push(jobId);
    const addSpy = spyOn(getCleanupQueue(), "add");

    await expect(enqueueClean({ mode: "all" }, "actor@test.local")).rejects.toMatchObject({ statusCode: 409 });
    expect(addSpy).not.toHaveBeenCalled();
    expect(await redisClient.get(CLEAN_LOCK_KEY)).toBe(jobId);
  });

  test("when the queue refuses the job, the lock is released and the error is rethrown", async () => {
    spyOn(getCleanupQueue(), "add").mockRejectedValueOnce(new Error("redis down"));

    await expect(enqueueClean({ mode: "all" }, "actor@test.local")).rejects.toThrow("redis down");
    expect(await redisClient.get(CLEAN_LOCK_KEY)).toBeNull();
  });

  test("getCleanStatus is 404 for an unknown job and returns the state of a known job", async () => {
    await expect(getCleanStatus("missing-job")).rejects.toMatchObject({ statusCode: 404 });

    const { jobId } = await enqueueClean({ mode: "all" }, "actor@test.local");
    createdJobIds.push(jobId);
    expect(await getCleanStatus(jobId)).toEqual({ jobId, status: "waiting", deleted: undefined });
  });
});
