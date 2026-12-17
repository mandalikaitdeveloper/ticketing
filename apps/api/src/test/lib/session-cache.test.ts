import { beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../config/env.js";
import { redisClient } from "../../config/redis.js";
import {
    SESSION_ACTIVE_CACHE_SEC,
    SESSION_ENDED_TTL_SEC,
    forgetSessions,
    isSessionActive,
    sessionActiveKey,
    sessionEndedKey,
} from "../../lib/session-cache.js";
import { createSessionToken } from "../helpers/session.js";

// Review r2 F2 (S25): the end marker must outlive every access token of the ended session.
beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await redisClient.flushdb();
});

describe("the ended-session marker lifetime", () => {
    test("is at least the access token lifetime plus the cache lifetime", () => {
        expect(SESSION_ENDED_TTL_SEC).toBeGreaterThanOrEqual(env.ACCESS_TOKEN_TTL_SEC + SESSION_ACTIVE_CACHE_SEC);
    });

    test("is the lifetime that forgetSessions sets on the marker in Redis", async () => {
        await forgetSessions(["marker-ttl"]);

        const ttl = await redisClient.ttl(sessionEndedKey("marker-ttl"));

        expect(ttl).toBeGreaterThanOrEqual(env.ACCESS_TOKEN_TTL_SEC + SESSION_ACTIVE_CACHE_SEC);
        expect(ttl).toBeLessThanOrEqual(SESSION_ENDED_TTL_SEC);
    });
});

describe("a cache fill that comes after the end", () => {
    test("writes no active entry while the marker exists", async () => {
        const { session } = await createSessionToken();
        await forgetSessions([session.id]);

        // The database row is still active here, so this models a read that finished late.
        expect(await isSessionActive(session.id, session.sub)).toBe(true);

        expect(await redisClient.get(sessionActiveKey(session.id))).toBeNull();
    });
});
