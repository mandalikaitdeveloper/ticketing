import { beforeEach, describe, expect, setSystemTime, spyOn, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../config/env.js";
import { redisClient } from "../../config/redis.js";
import { encryptAccess } from "../../lib/paseto.js";
import { sessionActiveKey } from "../../lib/session-cache.js";
import { createSessionToken } from "../helpers/session.js";
import { useFakeProvider } from "../auth/sso/helpers.js";
import type { FakeProvider } from "../auth/sso/fake-provider.js";

// Review M1: `authenticate` also checks the session of the token's `fid`, so a session that ended stops the
// access token at once (README BR4, BR5; supersedes plan N11).
const ROUTE = "/api/app/activity-logs";
const call = (token?: string) => app.request(ROUTE, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const post = (path: string, init: { cookie?: string; body?: string; type?: string } = {}) =>
    app.request(path, {
        method: "POST",
        headers: { "Content-Type": init.type ?? "application/json", ...(init.cookie ? { Cookie: init.cookie } : {}) },
        body: init.body ?? "{}",
    });
const refreshCookie = (token: string) => `${env.REFRESH_COOKIE_NAME}=${token}`;
let provider: FakeProvider;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
});

const live = () => createSessionToken({ is_system: true });

describe("authenticate checks the session", () => {
    test("a live session passes", async () => {
        const { accessToken } = await live();

        expect((await call(accessToken)).status).toBe(200);
    });

    test("401 for a token without a session id", async () => {
        const token = await encryptAccess({ sub: "s", role: "", perms: [], is_system: true, email: "x@test.local" });

        expect((await call(token)).status).toBe(401);
    });

    test("401 for an access token whose exp passed (plan 2026-11-19-paseto-v4 AC3)", async () => {
        const { session } = await live();
        setSystemTime(new Date(Date.now() - 2 * env.ACCESS_TOKEN_TTL_SEC * 1000));
        let expired: string;
        try {
            expired = await encryptAccess({ sub: session.sub, role: "", perms: [], is_system: true, email: session.email, fid: session.id });
        } finally {
            setSystemTime();
        }

        expect((await call(expired)).status).toBe(401);
    });

    test("401 for a session id that has no row", async () => {
        const token = await encryptAccess({ sub: "s", role: "", perms: [], is_system: true, email: "x@test.local", fid: crypto.randomUUID() });

        expect((await call(token)).status).toBe(401);
    });

    test("401 when the sub of the token does not own the session", async () => {
        const { session } = await live();
        const forged = await encryptAccess({ sub: "someone-else", role: "", perms: [], is_system: true, email: "x@test.local", fid: session.id });

        expect((await call(forged)).status).toBe(401);
    });

    test("401 once the session passed its 12 h limit, also after a cached pass", async () => {
        const { session, accessToken } = await live();
        expect((await call(accessToken)).status).toBe(200);
        await prisma.ssoSession.update({ where: { id: session.id }, data: { expires_at: new Date(Date.now() - 1000) } });
        await redisClient.del(sessionActiveKey(session.id));

        expect((await call(accessToken)).status).toBe(401);
    });

    test("one database read per session in a cache window", async () => {
        const { session, accessToken } = await live();
        // The fill script runs only after a database read of the session: it counts the reads of this window.
        const cacheWrites = spyOn(redisClient, "eval");
        try {
            for (let i = 0; i < 4; i += 1) expect((await call(accessToken)).status).toBe(200);

            expect(cacheWrites.mock.calls.filter((args) => args.includes(sessionActiveKey(session.id)))).toHaveLength(1);
            const ttl = await redisClient.ttl(sessionActiveKey(session.id));
            expect(ttl).toBeGreaterThan(0);
            expect(ttl).toBeLessThanOrEqual(30);
        } finally {
            cacheWrites.mockRestore();
        }
    });
});

/** Hold every Redis write that targets `key` until `release()`: the request waits between its database read and its cache write. */
function holdCacheWrite(key: string) {
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let reachedHold: () => void = () => {};
    const reached = new Promise<void>((resolve) => { reachedHold = resolve; });
    const hold = <T extends (...args: never[]) => unknown>(original: T) =>
        async function (this: unknown, ...args: unknown[]) {
            if (args.includes(key)) {
                reachedHold();
                await held;
            }
            return Reflect.apply(original, redisClient, args);
        } as unknown as T;
    // Take both originals before any spy exists, so a hold never calls itself.
    const realSet = redisClient.set.bind(redisClient);
    const realEval = redisClient.eval.bind(redisClient);
    const writes = [
        spyOn(redisClient, "set").mockImplementation(hold(realSet) as typeof redisClient.set),
        spyOn(redisClient, "eval").mockImplementation(hold(realEval) as typeof redisClient.eval),
    ];
    return { reached, release, restore: () => { release(); for (const spy of writes) spy.mockRestore(); } };
}

describe("a cache fill that started before the session ended (review F2, S25)", () => {
    test("does not bring the ended session back: the next request gets 401", async () => {
        const { session, accessToken, refreshToken } = await live();
        const gate = holdCacheWrite(sessionActiveKey(session.id));
        try {
            const pending = call(accessToken);
            await gate.reached;

            expect((await post("/api/auth/logout", { cookie: refreshCookie(refreshToken) })).status).toBe(200);
            gate.release();

            expect((await pending).status).toBe(200);
            expect(await redisClient.get(sessionActiveKey(session.id))).toBeNull();
            expect((await call(accessToken)).status).toBe(401);
        } finally {
            gate.restore();
        }
    });
});

describe("an access token that is still unexpired gets 401 once the session ends", () => {
    test("after Keluar (logout)", async () => {
        const { accessToken, refreshToken } = await live();
        expect((await call(accessToken)).status).toBe(200);

        expect((await post("/api/auth/logout", { cookie: refreshCookie(refreshToken) })).status).toBe(200);

        expect((await call(accessToken)).status).toBe(401);
    });

    test("after a back-channel logout", async () => {
        const { session, accessToken } = await live();
        expect((await call(accessToken)).status).toBe(200);
        const token = await provider.sign({ jti: crypto.randomUUID(), sub: session.sub, sid: session.sid, events: { "http://schemas.openid.net/event/backchannel-logout": {} } });

        const res = await post("/api/auth/sso/backchannel-logout", { type: "application/x-www-form-urlencoded", body: new URLSearchParams({ logout_token: token }).toString() });

        expect(res.status).toBe(200);
        expect((await call(accessToken)).status).toBe(401);
    });

    test("after refresh token reuse (REUSE)", async () => {
        const { accessToken, refreshToken } = await live();
        expect((await call(accessToken)).status).toBe(200);
        await post("/api/auth/refresh", { cookie: refreshCookie(refreshToken) });

        expect((await post("/api/auth/refresh", { cookie: refreshCookie(refreshToken) })).status).toBe(401);

        expect((await call(accessToken)).status).toBe(401);
    });
});
