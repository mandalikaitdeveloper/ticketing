import { describe, test, expect, beforeAll, afterAll, afterEach, mock } from "bun:test";

// Mock the queue module BEFORE importing app (controller imports it transitively).
const addMock = mock(async (_name: string, _data: unknown, opts: { jobId: string }) => ({ id: opts.jobId }));
const getJobMock = mock(async (id: string) =>
  id === "known-job"
    ? { id, getState: async () => "completed", returnvalue: { deleted: 7 } }
    : null,
);
// mock.module patches the loaded module in place and stays active for the later test files of the run.
// Copy the real exports first, and replace only the queue getter while this file runs (plan 2026-11-19-bullmq-v6, N2).
const actualQueueModule = { ...(await import("../../queues/activity-log.queue.js")) };
let mockQueueActive = true;
afterAll(() => { mockQueueActive = false; });
mock.module("../../queues/activity-log.queue.js", () => ({
  ...actualQueueModule,
  getCleanupQueue: () => (mockQueueActive ? { add: addMock, getJob: getJobMock } : actualQueueModule.getCleanupQueue()),
}));

const app = (await import("../../app.js")).default;
const { createSessionToken } = await import("../helpers/session.js");
const { getAllPermissions } = await import("../../lib/permissions.js");
const { redisClient } = await import("../../config/redis.js");

const ALL_PERMS = getAllPermissions().map((p) => p.key);
let superToken: string;
let noPermToken: string;
let readOnlyToken: string;

beforeAll(async () => {
  superToken = (await createSessionToken({ is_system: true, permissions: ALL_PERMS, email: "superadmin@test.local" })).accessToken;
  noPermToken = (await createSessionToken({ email: "staff@test.local" })).accessToken;
  readOnlyToken = (await createSessionToken({ permissions: ["ticketing:activity-log:read"], email: "reader@test.local" })).accessToken;
});

afterEach(async () => {
  await redisClient.del("activity-log:clean:lock");
  addMock.mockClear();
});

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe("GET /api/app/activity-logs", () => {
  test("401 without token", async () => {
    expect((await app.request("/api/app/activity-logs")).status).toBe(401);
  });
  test("403 without ticketing:activity-log:read", async () => {
    expect((await app.request("/api/app/activity-logs", { headers: auth(noPermToken) })).status).toBe(403);
  });
  test("200 returns paginated shape", async () => {
    const res = await app.request("/api/app/activity-logs", { headers: auth(superToken) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { items: unknown[]; total: number; page: number; take: number } };
    expect(Array.isArray(body.data.items)).toBe(true);
    expect(typeof body.data.total).toBe("number");
  });
  test("422 on take over 500", async () => {
    expect((await app.request("/api/app/activity-logs?take=999", { headers: auth(superToken) })).status).toBe(422);
  });
});

describe("POST /api/app/activity-logs/clean", () => {
  test("401 without token, and 403 for a token with only ticketing:activity-log:read", async () => {
    const send = (headers: Record<string, string>) => app.request("/api/app/activity-logs/clean", {
      method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ mode: "olderThan", days: 30 }),
    });

    expect((await send({})).status).toBe(401);
    expect((await send(auth(readOnlyToken))).status).toBe(403);
    expect(addMock).not.toHaveBeenCalled();
  });
  test("202 enqueues and returns jobId", async () => {
    const res = await app.request("/api/app/activity-logs/clean", {
      method: "POST",
      headers: { ...auth(superToken), "content-type": "application/json" },
      body: JSON.stringify({ mode: "olderThan", days: 30 }),
    });
    expect(res.status).toBe(202);
    const body = (await res.json()) as { data: { jobId: string } };
    expect(typeof body.data.jobId).toBe("string");
    expect(addMock).toHaveBeenCalledTimes(1);
    const audit = await (await import("../../config/prisma.js")).default.loggingActivity.findFirst({
      where: { email: "superadmin@test.local", activity: "CLEAN" },
      orderBy: { id: "desc" },
    });
    expect(audit?.description).toContain("Memulai pembersihan");
  });

  test("409 when a clean is already running (lock held)", async () => {
    await redisClient.set("activity-log:clean:lock", "1", "EX", 600, "NX");
    const res = await app.request("/api/app/activity-logs/clean", {
      method: "POST",
      headers: { ...auth(superToken), "content-type": "application/json" },
      body: JSON.stringify({ mode: "all" }),
    });
    expect(res.status).toBe(409);
  });

  test("422 on invalid mode", async () => {
    const res = await app.request("/api/app/activity-logs/clean", {
      method: "POST",
      headers: { ...auth(superToken), "content-type": "application/json" },
      body: JSON.stringify({ mode: "nope" }),
    });
    expect(res.status).toBe(422);
  });

  test("403 without ticketing:activity-log:clean", async () => {
    const res = await app.request("/api/app/activity-logs/clean", {
      method: "POST",
      headers: { ...auth(noPermToken), "content-type": "application/json" },
      body: JSON.stringify({ mode: "all" }),
    });
    expect(res.status).toBe(403);
  });
});

describe("GET /api/app/activity-logs/clean/:jobId", () => {
  test("401 without token, and the queue is not read", async () => {
    getJobMock.mockClear();
    expect((await app.request("/api/app/activity-logs/clean/known-job")).status).toBe(401);
    expect(getJobMock).not.toHaveBeenCalled();
  });
  test("403 for a token without ticketing:activity-log:clean, and the queue is not read", async () => {
    getJobMock.mockClear();
    expect((await app.request("/api/app/activity-logs/clean/known-job", { headers: auth(noPermToken) })).status).toBe(403);
    expect((await app.request("/api/app/activity-logs/clean/known-job", { headers: auth(readOnlyToken) })).status).toBe(403);
    expect(getJobMock).not.toHaveBeenCalled();
  });
  test("404 for unknown job", async () => {
    const res = await app.request("/api/app/activity-logs/clean/missing", { headers: auth(superToken) });
    expect(res.status).toBe(404);
  });
  test("200 returns status and deleted count for known job", async () => {
    const res = await app.request("/api/app/activity-logs/clean/known-job", { headers: auth(superToken) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { jobId: string; status: string; deleted?: number } };
    expect(body.data.status).toBe("completed");
    expect(body.data.deleted).toBe(7);
  });
});
