import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { redisClient } from "../../../config/redis.js";
import { logger } from "../../../lib/logger.js";
import { SESSION_CLEANUP_LOCK_KEY } from "../../../modules/auth/cleanup/cleanup.queue.js";
import * as cleanupService from "../../../modules/auth/cleanup/cleanup.service.js";
import { processSessionCleanupJob } from "../../../modules/auth/cleanup/cleanup.worker.js";

// Session cleanup: lock, finally release, bounded log, payload parse (J03, J06, J09).
const PREFIX = `rtw${Date.now().toString(36)}`;
const DAY_MS = 86_400_000;
const job = (data: unknown = {}) => ({ id: "cleanup-job-1", data });

// reason: winston types `info` as a one-argument overload; the worker passes (message, meta).
function cleanupLogEntries(calls: unknown[][]): unknown[][] {
    return calls.filter(([message]) => String(message).includes("session cleanup"));
}

async function createExpiredRow(name: string): Promise<void> {
    await prisma.ssoSession.create({
        data: {
            sub: `${PREFIX}-${name}`, sid: `${PREFIX}-f`, email: `${name}@test.local`, name, is_system: false, permissions: [], id_token: "t",
            started_at: new Date(Date.now() - 60 * DAY_MS),
            expires_at: new Date(Date.now() - 45 * DAY_MS),
        },
    });
}

async function ownRowCount(): Promise<number> {
    return prisma.ssoSession.count({ where: { sid: `${PREFIX}-f` } });
}

async function cleanup(): Promise<void> {
    await prisma.ssoSession.deleteMany({ where: { sid: { startsWith: PREFIX } } });
    await redisClient.del(SESSION_CLEANUP_LOCK_KEY);
}

beforeEach(cleanup);
afterEach(cleanup);

describe("processSessionCleanupJob", () => {
    test("deletes an eligible row, reports the count, and releases the lock", async () => {
        await createExpiredRow("old");

        const result = await processSessionCleanupJob(job());

        expect(result.skipped).toBe(false);
        expect(result.deleted).toBeGreaterThanOrEqual(1);
        expect(await ownRowCount()).toBe(0);
        expect(await redisClient.get(SESSION_CLEANUP_LOCK_KEY)).toBeNull();
    });

    test("AC10: skips the run while another run holds the lock and leaves its token unchanged", async () => {
        await createExpiredRow("old");
        await redisClient.set(SESSION_CLEANUP_LOCK_KEY, "other-run", "EX", 60, "NX");

        const result = await processSessionCleanupJob(job());

        expect(result).toEqual({ deleted: 0, batches: 0, skipped: true });
        expect(await ownRowCount()).toBe(1);
        expect(await redisClient.get(SESSION_CLEANUP_LOCK_KEY)).toBe("other-run");
    });

    test("AC11: releases the lock when the delete throws", async () => {
        const spy = spyOn(cleanupService, "cleanupSessions").mockRejectedValue(new Error("delete failed"));
        try {
            await expect(processSessionCleanupJob(job())).rejects.toThrow("delete failed");

            expect(await redisClient.get(SESSION_CLEANUP_LOCK_KEY)).toBeNull();
        } finally {
            spy.mockRestore();
        }
    });

    test("AC13: writes one log entry with the deleted count and no activity log row", async () => {
        const spy = spyOn(cleanupService, "cleanupSessions").mockResolvedValue({ deleted: 2500, batches: 3 });
        const info = spyOn(logger, "info");
        const before = await prisma.loggingActivity.count();
        try {
            await processSessionCleanupJob(job());

            const entries = cleanupLogEntries(info.mock.calls);
            expect(entries).toHaveLength(1);
            expect(entries[0]?.[1]).toMatchObject({ deleted: 2500, skipped: false });
            expect(await prisma.loggingActivity.count()).toBe(before);
        } finally {
            spy.mockRestore();
            info.mockRestore();
        }
    });

    test("a skipped run logs the skip with deleted 0", async () => {
        await redisClient.set(SESSION_CLEANUP_LOCK_KEY, "other-run", "EX", 60, "NX");
        const info = spyOn(logger, "info");
        try {
            await processSessionCleanupJob(job());

            const entries = cleanupLogEntries(info.mock.calls);
            expect(entries).toHaveLength(1);
            expect(entries[0]?.[1]).toMatchObject({ deleted: 0, skipped: true });
        } finally {
            info.mockRestore();
        }
    });

    test("J06: rejects a payload with data before any delete or lock", async () => {
        const spy = spyOn(cleanupService, "cleanupSessions");
        try {
            await expect(processSessionCleanupJob(job({ x: 1 }))).rejects.toThrow();

            expect(spy).not.toHaveBeenCalled();
            expect(await redisClient.get(SESSION_CLEANUP_LOCK_KEY)).toBeNull();
        } finally {
            spy.mockRestore();
        }
    });

    test("AB3: two parallel runs, one deletes and the other is skipped", async () => {
        for (let i = 0; i < 5; i += 1) await createExpiredRow(`r${i}`);
        const original = cleanupService.cleanupSessions;
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => { release = resolve; });
        let entered: () => void = () => undefined;
        const running = new Promise<void>((resolve) => { entered = resolve; });
        // The first run waits inside the service, so the second run starts while the lock is held.
        const spy = spyOn(cleanupService, "cleanupSessions").mockImplementation(async (now) => {
            entered();
            await gate;
            return original(now);
        });
        try {
            const first = processSessionCleanupJob({ id: "run-1", data: {} });
            await running;
            const second = await processSessionCleanupJob({ id: "run-2", data: {} });
            const heldToken = await redisClient.get(SESSION_CLEANUP_LOCK_KEY);
            release();
            const firstResult = await first;

            expect(second).toEqual({ deleted: 0, batches: 0, skipped: true });
            expect(heldToken).toStartWith("run-1:");
            expect(firstResult.skipped).toBe(false);
            expect(firstResult.deleted).toBeGreaterThanOrEqual(5);
            expect(spy).toHaveBeenCalledTimes(1);
            expect(await ownRowCount()).toBe(0);
        } finally {
            release();
            spy.mockRestore();
        }
    });
});
