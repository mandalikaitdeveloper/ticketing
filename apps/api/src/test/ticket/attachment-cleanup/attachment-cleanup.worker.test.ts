import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import prisma from "../../../config/prisma.js";
import { redisClient } from "../../../config/redis.js";
import { ATTACHMENT_KEY_PREFIX } from "../../../lib/document-file.js";
import { logger } from "../../../lib/logger.js";
import {
    SWEEP_CURSOR_KEY, SWEEP_CYCLE_KEY, SWEEP_LOCK_KEY, acquireSweepLock, isSweepLockHeld, readSweepCursor, writeSweepCursor,
} from "../../../lib/sweep-cursor.js";
import { getTicketAttachmentCleanupQueue, sweepJobId } from "../../../modules/application/ticket/attachment-cleanup/attachment-cleanup.queue.js";
import { processTicketAttachmentCleanupJob } from "../../../modules/application/ticket/attachment-cleanup/attachment-cleanup.worker.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";

// T12, AC64, AC65: the processor of the cleanup queue: the retry run, the sweep chain, the lock, and the resume.
const KEY_PREFIX = `${ATTACHMENT_KEY_PREFIX}taw-`;
const DAY_MS = 86_400_000;
const FAST = { sleep: async () => {}, pageSize: 1000, pagesPerJob: 2 };

let fake: FakeStorage;
const key = (name: string) => `${KEY_PREFIX}${name}.png`;
const putOld = (name: string) => {
    fake.objects.set(key(name), { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date(Date.now() - 2 * DAY_MS) });
};
const job = (name: string, data: unknown = {}) => ({ id: `test-${name}`, name, data });
const queuedJobs = () => getTicketAttachmentCleanupQueue().getJobs(["waiting", "delayed", "prioritized"]);
const hashOf = (cursor: string) => createHash("sha256").update(cursor).digest("hex").slice(0, 32);

beforeEach(() => {
    fake = installFakeStorage();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { object_key: { startsWith: KEY_PREFIX } } });
    await redisClient.del(SWEEP_CURSOR_KEY, SWEEP_CYCLE_KEY, SWEEP_LOCK_KEY);
    await getTicketAttachmentCleanupQueue().obliterate({ force: true });
});

describe("retry job", () => {
    test("deletes the objects of the rows and the rows", async () => {
        putOld("r1");
        await prisma.storageCleanup.create({ data: { object_key: key("r1"), reason: "deleted_item" } });

        const result = await processTicketAttachmentCleanupJob(job("retry"), FAST);

        expect(result).toMatchObject({ kind: "retry", deleted: 1 });
        expect(fake.objects.has(key("r1"))).toBe(false);
    });

    test("a saved cursor with a free lock is resumed: it enqueues the next sweep job with the job id of the cursor (AC65)", async () => {
        await writeSweepCursor("cursor-abc");

        await processTicketAttachmentCleanupJob(job("retry"), FAST);
        await processTicketAttachmentCleanupJob(job("retry"), FAST);

        const queued = await queuedJobs();
        expect(queued).toHaveLength(1);
        expect(queued[0]).toMatchObject({ id: `sweep-${hashOf("cursor-abc")}`, name: "sweep" });
        expect(queued[0]?.id).toBe(sweepJobId("cursor-abc"));
        expect(await readSweepCursor()).toBe("cursor-abc");
    });

    test("a saved cursor with the lock held is not resumed: a sweep job is running", async () => {
        await writeSweepCursor("cursor-abc");
        await acquireSweepLock("other-job");

        await processTicketAttachmentCleanupJob(job("retry"), FAST);

        expect(await queuedJobs()).toHaveLength(0);
    });

    test("no cursor means no sweep job", async () => {
        await processTicketAttachmentCleanupJob(job("retry"), FAST);

        expect(await queuedJobs()).toHaveLength(0);
    });
});

describe("sweep job chain (AC65)", () => {
    test("2,500 old keys, 2 pages a job: the first job saves the cursor and enqueues the second; the second clears the cursor and enqueues nothing; each key is checked once", async () => {
        for (let index = 0; index < 2500; index += 1) putOld(`chain-${String(index).padStart(4, "0")}`);

        const first = await processTicketAttachmentCleanupJob(job("sweep"), FAST);
        const cursor = await readSweepCursor();

        expect(first).toMatchObject({ kind: "sweep", skipped: false, keys: 2000, inserted: 2000 });
        expect(cursor).not.toBeNull();
        const queued = await queuedJobs();
        expect(queued).toHaveLength(1);
        expect(queued[0]).toMatchObject({ id: sweepJobId(cursor ?? ""), name: "sweep" });
        expect(await isSweepLockHeld()).toBe(false);

        const second = await processTicketAttachmentCleanupJob(job("sweep"), FAST);

        expect(second).toMatchObject({ kind: "sweep", skipped: false, keys: 500, inserted: 500 });
        expect(await readSweepCursor()).toBeNull();
        expect(await queuedJobs()).toHaveLength(1);
        expect(await prisma.storageCleanup.count({ where: { object_key: { startsWith: `${KEY_PREFIX}chain-` } } })).toBe(2500);
        expect(await isSweepLockHeld()).toBe(false);
    });

    test("the end of a cycle logs its length: the jobs and the keys", async () => {
        for (let index = 0; index < 5; index += 1) putOld(`len-${index}`);
        const infoSpy = spyOn(logger, "info").mockImplementation((() => logger) as never);
        try {
            await processTicketAttachmentCleanupJob(job("sweep"), { ...FAST, pageSize: 2, pagesPerJob: 1 });
            await processTicketAttachmentCleanupJob(job("sweep"), { ...FAST, pageSize: 2, pagesPerJob: 1 });
            await processTicketAttachmentCleanupJob(job("sweep"), { ...FAST, pageSize: 2, pagesPerJob: 1 });

            const lines = infoSpy.mock.calls.map((call) => JSON.stringify(call));
            expect(lines.some((line) => line.includes("sweep cycle finished") && line.includes('"jobs":3') && line.includes('"keys":5'))).toBe(true);
        } finally {
            infoSpy.mockRestore();
        }
    });

    test("an enqueue that fails 5 times logs an error with the cursor, and the cursor stays for the 15-minute resume", async () => {
        for (let index = 0; index < 3; index += 1) putOld(`enq-${index}`);
        const addSpy = spyOn(getTicketAttachmentCleanupQueue(), "add").mockRejectedValue(new Error("redis down"));
        const errorSpy = spyOn(logger, "error").mockImplementation((() => logger) as never);
        try {
            await processTicketAttachmentCleanupJob(job("sweep"), { ...FAST, pageSize: 1, pagesPerJob: 1 });

            const cursor = await readSweepCursor();
            expect(cursor).not.toBeNull();
            expect(addSpy).toHaveBeenCalledTimes(5);
            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(JSON.stringify(errorSpy.mock.calls[0])).toContain(cursor ?? "no cursor");
            expect(await isSweepLockHeld()).toBe(false);
        } finally {
            addSpy.mockRestore();
            errorSpy.mockRestore();
        }
    });

    test("an enqueue that works on the third try ends with one queued job", async () => {
        for (let index = 0; index < 3; index += 1) putOld(`ret-${index}`);
        const queue = getTicketAttachmentCleanupQueue();
        const realAdd = queue.add.bind(queue);
        let calls = 0;
        const addSpy = spyOn(queue, "add").mockImplementation(((...args: Parameters<typeof queue.add>) => {
            calls += 1;
            return calls < 3 ? Promise.reject(new Error("blip")) : realAdd(...args);
        }) as typeof queue.add);
        try {
            await processTicketAttachmentCleanupJob(job("sweep"), { ...FAST, pageSize: 1, pagesPerJob: 1 });

            expect(calls).toBe(3);
            expect(await queuedJobs()).toHaveLength(1);
        } finally {
            addSpy.mockRestore();
        }
    });

    test("a sweep job that finds the lock held ends, lists nothing, and leaves the cursor", async () => {
        await writeSweepCursor("keep-me");
        await acquireSweepLock("other-job");

        const result = await processTicketAttachmentCleanupJob(job("sweep"), FAST);

        expect(result).toMatchObject({ kind: "sweep", skipped: true });
        expect(fake.listCalls).toBe(0);
        expect(await readSweepCursor()).toBe("keep-me");
        expect(await isSweepLockHeld()).toBe(true);
        expect(await queuedJobs()).toHaveLength(0);
    });

    test("the lock is released in finally when the storage fails, and the cursor stays", async () => {
        await writeSweepCursor("resume-here");
        fake.failList = true;

        await expect(processTicketAttachmentCleanupJob(job("sweep"), FAST)).rejects.toMatchObject({ code: "STORAGE_ERROR" });

        expect(await isSweepLockHeld()).toBe(false);
        expect(await readSweepCursor()).toBe("resume-here");
    });
});

describe("payload and name (J04, J06)", () => {
    test("refuses a payload with any field", async () => {
        await expect(processTicketAttachmentCleanupJob(job("retry", { cursor: "x" }), FAST)).rejects.toBeDefined();
        await expect(processTicketAttachmentCleanupJob(job("sweep", "text"), FAST)).rejects.toBeDefined();
    });

    test("refuses an unknown job name", async () => {
        await expect(processTicketAttachmentCleanupJob(job("other"), FAST)).rejects.toBeDefined();
    });
});
