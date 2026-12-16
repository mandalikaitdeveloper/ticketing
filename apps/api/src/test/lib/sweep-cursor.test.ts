import { afterEach, describe, expect, test } from "bun:test";
import { redisClient } from "../../config/redis.js";
import {
    SWEEP_CURSOR_KEY, SWEEP_CYCLE_KEY, SWEEP_LOCK_KEY, acquireSweepLock, addSweepCycleProgress, clearSweepCursor, clearSweepCycle,
    isSweepLockHeld, readSweepCursor, releaseSweepLock, writeSweepCursor,
} from "../../lib/sweep-cursor.js";

// The cursor of the storage sweep (flow.md → Cleanup job, J07, J08). A processor never imports ioredis, so it calls this helper.
afterEach(async () => {
    await redisClient.del(SWEEP_CURSOR_KEY, SWEEP_CYCLE_KEY, SWEEP_LOCK_KEY);
});

describe("sweep cursor", () => {
    test("the key is ticketing:ticket-attachment-sweep:cursor", () => {
        expect(SWEEP_CURSOR_KEY).toBe("ticketing:ticket-attachment-sweep:cursor");
    });

    test("reads nothing before a write, then the token that was written, then nothing after a clear", async () => {
        expect(await readSweepCursor()).toBeNull();

        await writeSweepCursor("token-1");
        expect(await readSweepCursor()).toBe("token-1");

        await writeSweepCursor("token-2");
        expect(await readSweepCursor()).toBe("token-2");

        await clearSweepCursor();
        expect(await readSweepCursor()).toBeNull();
        expect(await redisClient.exists(SWEEP_CURSOR_KEY)).toBe(0);
    });

    test("the key has no TTL (-1 means a key with no expiry)", async () => {
        await writeSweepCursor("token-1");

        expect(await redisClient.ttl(SWEEP_CURSOR_KEY)).toBe(-1);
    });
});

describe("sweep lock (SET NX EX, release in finally)", () => {
    test("the first holder gets it, a second holder does not, and the lock expires", async () => {
        expect(await acquireSweepLock("a")).toBe(true);
        expect(await acquireSweepLock("b")).toBe(false);

        const ttl = await redisClient.ttl(SWEEP_LOCK_KEY);
        expect(ttl).toBeGreaterThan(0);
        expect(ttl).toBeLessThanOrEqual(900);
    });

    test("only the holder releases it", async () => {
        await acquireSweepLock("a");

        await releaseSweepLock("b");
        expect(await isSweepLockHeld()).toBe(true);

        await releaseSweepLock("a");
        expect(await isSweepLockHeld()).toBe(false);
        expect(await acquireSweepLock("b")).toBe(true);
    });
});

describe("sweep cycle counters", () => {
    test("adds the jobs and the keys of each job, and clears at the end of the cycle", async () => {
        expect(await addSweepCycleProgress(1, 2000)).toEqual({ jobs: 1, keys: 2000 });
        expect(await addSweepCycleProgress(1, 500)).toEqual({ jobs: 2, keys: 2500 });

        await clearSweepCycle();

        expect(await addSweepCycleProgress(1, 10)).toEqual({ jobs: 1, keys: 10 });
    });
});
