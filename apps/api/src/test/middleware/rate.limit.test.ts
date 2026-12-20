import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { Hono } from "hono";
import type { Context } from "hono";
import { authenticate } from "../../middleware/auth.js";
import { env } from "../../config/env.js";
import { redisClient } from "../../config/redis.js";
import { encryptAccess, decryptRefresh } from "../../lib/paseto.js";
import prisma from "../../config/prisma.js";
import { createSessionToken } from "../helpers/session.js";
import { validate, getValidated } from "../../lib/validator.js";
import { RequestRefreshSchema, type RequestRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import { AppError } from "../../lib/errors.js";
import { rateLimiter, rateLimitBlockKey, rateLimitRequestKey } from "../../middleware/rate.limit.js";
import { peer } from "../helpers/peer.js";

describe("rate-limit key namespaces", () => {
    test("separates request windows by namespace", () => {
        expect(rateLimitRequestKey("global", "203.0.113.10")).toBe(
            "ratelimit:req:global:203.0.113.10",
        );
        expect(rateLimitRequestKey("auth-refresh", "203.0.113.10")).not.toBe(
            rateLimitRequestKey("global", "203.0.113.10"),
        );
    });

    test("separates temporary blocks by namespace", () => {
        expect(rateLimitBlockKey("global", "203.0.113.10")).toBe(
            "ratelimit:block:global:203.0.113.10",
        );
        expect(rateLimitBlockKey("auth-refresh", "203.0.113.10")).not.toBe(
            rateLimitBlockKey("global", "203.0.113.10"),
        );
    });
});

const namespaces: string[] = [];
afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "rl-" } } });
    for (const namespace of namespaces.splice(0)) {
        const keys = await redisClient.keys(`ratelimit:*:${namespace}:*`);
        if (keys.length) await redisClient.del(...keys);
    }
});

function limitedApp() {
    const namespace = `test-limit-${crypto.randomUUID()}`;
    namespaces.push(namespace);
    const app = new Hono();
    app.onError((error, c) => c.json({ code: error instanceof AppError ? error.code : "ERROR" }, error instanceof AppError && error.statusCode === 413 ? 413 : error instanceof AppError && error.statusCode === 429 ? 429 : 500));
    app.use("*", rateLimiter({ namespace, maxRequests: 1, interval: 60, temporaryBlockDuration: 60 }));
    app.all("*", c => c.json({ ok: true }));
    return { app, namespace };
}

async function runLimiter(action: () => Promise<void>): Promise<void> {
    // Run the production middleware against isolated test Redis, without changing process env or DB targets.
    const previous = env.NODE_ENV;
    env.NODE_ENV = "production";
    try { await action(); } finally { env.NODE_ENV = previous; }
}

const subjectOf = (label: string) => `rl-${label}`;
const accessToken = (label: string) => encryptAccess({ sub: subjectOf(label), role: "staff", perms: [], is_system: false, email: `${label}@test.local` });
async function createRefresh(label: string): Promise<string> {
    return (await createSessionToken({ sub: subjectOf(label) })).refreshToken;
}
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe("account rate-limit isolation", () => {
    test("both limiter layers preserve bounded JSON for the refresh validator", async () => {
        const token = await createRefresh("limit-a");
        const app = new Hono();
        for (const namespace of [`test-limit-${crypto.randomUUID()}`, `test-limit-${crypto.randomUUID()}`]) {
            namespaces.push(namespace);
            app.use("*", rateLimiter({ namespace, maxRequests: 10, interval: 60, temporaryBlockDuration: 60 }));
        }
        app.post("/api/auth/refresh", validate("json", RequestRefreshSchema), c => c.json(getValidated<RequestRefreshDTO>(c, "json")));
        await runLimiter(async () => {
            const response = await app.request("/api/auth/refresh", { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body: "{}" });
            expect(response.status).toBe(200);
            // The shared schema drops a body refresh token: the cookie is the only carrier (review fe F2).
            expect(await response.json()).toEqual({});
        });
    });

    test("rotated, database-expired and unknown refresh sessions use IP quota", async () => {
        for (const state of ["rotated", "expired", "unknown", "ended-session"] as const) {
            const { app } = limitedApp();
            const token = await createRefresh("limit-a");
            const claims = await decryptRefresh(token);
            if (state === "unknown") await prisma.refreshToken.delete({ where: { jti: claims.jti } });
            else if (state === "ended-session") await prisma.ssoSession.update({ where: { id: claims.fid }, data: { ended_at: new Date(), end_reason: "LOGOUT" } });
            else await prisma.refreshToken.update({ where: { jti: claims.jti }, data: state === "rotated" ? { replaced_by_id: "replacement" } : { expires_at: new Date(0) } });
            await runLimiter(async () => {
                expect((await app.request("/api/auth/refresh", { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body: "{}" })).status).toBe(200);
                expect((await app.request("/api/app/me", { headers: bearer(await accessToken("limit-a")) })).status).toBe(200);
                expect((await app.request("/api/auth/login")).status).toBe(429);
            });
        }
    });

    test("oversized session bodies are rejected before parsing even for blocked IPs", async () => {
        const { app, namespace } = limitedApp();
        await redisClient.set(rateLimitBlockKey(namespace, "127.0.0.1"), "1", "EX", 60);
        await runLimiter(async () => {
            for (const path of ["/api/auth/refresh", "/api/auth/logout"]) {
                for (const length of [undefined, "20000", "2"]) {
                    const headers = new Headers({ "Content-Type": "application/json" });
                    if (length !== undefined) headers.set("Content-Length", length);
                    const response = await app.request(path, { method: "POST", headers, body: JSON.stringify({ refreshToken: "x".repeat(20000) }) });
                    expect(response.status).toBe(413);
                }
            }
        });
    });

    test("revoked refresh credentials use IP quota without consuming the account quota", async () => {
        const { app } = limitedApp();
        const token = await createRefresh("limit-a");
        const claims = await decryptRefresh(token);
        await prisma.refreshToken.update({ where: { jti: claims.jti }, data: { revoked_at: new Date() } });
        await runLimiter(async () => {
            expect((await app.request("/api/auth/refresh", { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body: "{}" })).status).toBe(200);
            expect((await app.request("/api/app/me", { headers: bearer(await accessToken("limit-a")) })).status).toBe(200);
            expect((await app.request("/api/auth/login")).status).toBe(429);
        });
    });
    test("existing IP blocks do not affect a verified session", async () => {
        const { app, namespace } = limitedApp();
        const token = await accessToken("limit-a");
        await redisClient.set(rateLimitBlockKey(namespace, "127.0.0.1"), "1", "EX", 60);
        await runLimiter(async () => {
            expect((await app.request("/api/app/me", { headers: bearer(token) })).status).toBe(200);
            expect((await app.request("/api/auth/login")).status).toBe(429);
        });
    });

    test("expired access tokens cannot select an account quota", async () => {
        const { app } = limitedApp();
        // An access token minted in the past: its exp passed before the request (paseto API free).
        setSystemTime(new Date("2020-01-01T00:00:00.000Z"));
        let expired: string;
        try {
            expired = await encryptAccess({ sub: "limit-a", role: "", perms: [], is_system: false, email: "limit-a@test.local" });
        } finally {
            setSystemTime();
        }
        await runLimiter(async () => {
            expect((await app.request("/api/app/me", { headers: bearer(expired) })).status).toBe(200);
            expect((await app.request("/api/app/me")).status).toBe(429);
            expect((await app.request("/api/app/me", { headers: bearer(await accessToken("limit-a")) })).status).toBe(200);
        });
    });

    test("identity selection does not authenticate invalid requests", async () => {
        const namespace = `test-limit-${crypto.randomUUID()}`;
        namespaces.push(namespace);
        const app = new Hono();
        app.onError((error, c) => c.json({ error: error.message }, error instanceof AppError && error.statusCode === 401 ? 401 : 500));
        app.use("*", rateLimiter({ namespace, maxRequests: 10, interval: 60, temporaryBlockDuration: 60 }));
        app.use("*", authenticate);
        app.get("/api/app/me", c => c.json({ ok: true }));
        await runLimiter(async () => {
            expect((await app.request("/api/app/me", { headers: bearer("forged") })).status).toBe(401);
            const { accessToken: sessionToken } = await createSessionToken({ sub: subjectOf("limit-a") });
            expect((await app.request("/api/app/me", { headers: bearer(sessionToken) })).status).toBe(200);
        });
    });

    test("blocking account A does not block account B or anonymous requests from the same IP", async () => {
        const { app } = limitedApp();
        const a = await accessToken("limit-a");
        const b = await accessToken("limit-b");
        await runLimiter(async () => {
            expect((await app.request("/api/app/me", { headers: bearer(a) })).status).toBe(200);
            expect((await app.request("/api/app/me", { headers: bearer(a) })).status).toBe(429);
            expect((await app.request("/api/app/me", { headers: bearer(b) })).status).toBe(200);
            expect((await app.request("/api/auth/login")).status).toBe(200);
        });
    });

    test("rotated access tokens for the same account share their quota", async () => {
        const { app } = limitedApp();
        const tokens = await Promise.all([accessToken("limit-a"), accessToken("limit-a")]);
        await runLimiter(async () => {
            const responses = await Promise.all(tokens.map(token => app.request("/api/app/me", { headers: bearer(token) })));
            expect(responses.map(response => response.status).sort()).toEqual([200, 429]);
        });
    });

    test("forged bearer and forwarded headers cannot create separate quotas", async () => {
        const { app } = limitedApp();
        await runLimiter(async () => {
            expect((await app.request("/api/app/me", { headers: { ...bearer("forged-a"), "x-forwarded-for": "203.0.113.1" } })).status).toBe(200);
            expect((await app.request("/api/app/me", { headers: { ...bearer("forged-b"), "x-forwarded-for": "203.0.113.2" } })).status).toBe(429);
        });
    });

    test("refresh cookie quotas are isolated by verified session", async () => {
        const { app } = limitedApp();
        const a = await createRefresh("limit-a");
        const b = await createRefresh("limit-b");
        const request = (token: string) => app.request("/api/auth/refresh", { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body: "{}" });
        await runLimiter(async () => {
            expect((await request(a)).status).toBe(200);
            expect((await request(a)).status).toBe(429);
            expect((await request(b)).status).toBe(200);
        });
    });

    test("logout shares the session quota of refresh, apart from the access-token quota", async () => {
        const { app } = limitedApp();
        const token = await createRefresh("limit-a");
        const sessionRequest = (path: string) => app.request(path, { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body: "{}" });
        await runLimiter(async () => {
            expect((await sessionRequest("/api/auth/refresh")).status).toBe(200);
            expect((await sessionRequest("/api/auth/logout")).status).toBe(429);
            expect((await app.request("/api/app/me", { headers: bearer(await accessToken("limit-a")) })).status).toBe(200);
        });
    });

    test("a body refreshToken never changes the identity: the cookie decides (review fe F2)", async () => {
        const { app } = limitedApp();
        const token = await createRefresh("limit-a");
        const forged = await createRefresh("limit-b");
        await runLimiter(async () => {
            const request = (path: string, body: string) => app.request(path, { method: "POST", headers: { Cookie: `${env.REFRESH_COOKIE_NAME}=${token}`, "Content-Type": "application/json" }, body });
            expect((await request("/api/auth/refresh", JSON.stringify({ refreshToken: forged }))).status).toBe(200);
            // Same session bucket as the first request, so the second call is limited; a body token would have chosen another bucket.
            expect((await request("/api/auth/logout", JSON.stringify({ refreshToken: "forged" }))).status).toBe(429);
        });
    });
});

describe("rate limiter identify/skip options", () => {
    function optionApp(opts: { identify?: (c: Context) => string; skip?: (c: Context) => boolean | Promise<boolean> }) {
        const namespace = `test-limit-${crypto.randomUUID()}`;
        namespaces.push(namespace);
        const app = new Hono();
        app.onError((error, c) => c.json({ code: error instanceof AppError ? error.code : "ERROR" }, error instanceof AppError && error.statusCode === 429 ? 429 : 500));
        app.use("*", rateLimiter({ namespace, maxRequests: 1, interval: 60, temporaryBlockDuration: 60, enableBlocking: true, ...opts }));
        app.all("*", (c) => c.json({ ok: true }));
        return { app, namespace };
    }

    test("identify buckets by the returned identity and 429 carries Retry-After", async () => {
        await runLimiter(async () => {
            const { app } = optionApp({ identify: (c) => `client:${c.req.header("X-Client") ?? "none"}` });
            expect((await app.request("/", { headers: { "X-Client": "pos" } })).status).toBe(200);
            const limited = await app.request("/", { headers: { "X-Client": "pos" } });
            expect(limited.status).toBe(429);
            expect(limited.headers.get("Retry-After")).toBe("60");
            expect((await app.request("/", { headers: { "X-Client": "ecommerce" } })).status).toBe(200);
        });
    });

    test("async skip bypasses counting and an existing IP block", async () => {
        await runLimiter(async () => {
            const { app, namespace } = optionApp({ skip: async (c) => c.req.header("X-Verified") === "yes" });
            await redisClient.set(rateLimitBlockKey(namespace, "127.0.0.1"), "1", "EX", 60);
            const blocked = await app.request("/");
            expect(blocked.status).toBe(429);
            expect(await blocked.json()).toMatchObject({ code: "RATE_LIMIT_BLOCKED" });
            // Sisa TTL blok, bukan jendela limiter (review I3): consumer tahu kapan boleh mencoba lagi.
            const retryAfter = Number(blocked.headers.get("Retry-After"));
            expect(retryAfter).toBeGreaterThan(0);
            expect(retryAfter).toBeLessThanOrEqual(60);
            for (let i = 0; i < 3; i++) expect((await app.request("/", { headers: { "X-Verified": "yes" } })).status).toBe(200);
        });
    });
});

describe("rate-limit bucket per client address behind a trusted proxy (ADR 0026)", () => {
    const previousProxies = env.TRUSTED_PROXIES;
    afterEach(() => { env.TRUSTED_PROXIES = previousProxies; });
    const send = (app: Hono, forwarded: string, from = "172.18.0.3") =>
        app.request("/x", { headers: { "X-Forwarded-For": forwarded } }, peer(from));

    test("AC12: two clients behind one trusted proxy use two buckets", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";
        const { app } = limitedApp();
        await runLimiter(async () => {
            expect((await send(app, "198.51.100.9")).status).toBe(200);
            expect((await send(app, "198.51.100.9")).status).toBe(429);
            expect((await send(app, "198.51.100.10")).status).toBe(200);
        });
    });

    test("AC2: a forged header from an untrusted peer does not open a second bucket", async () => {
        env.TRUSTED_PROXIES = "loopback,uniquelocal";
        const { app } = limitedApp();
        await runLimiter(async () => {
            expect((await send(app, "198.51.100.9", "203.0.113.7")).status).toBe(200);
            expect((await send(app, "198.51.100.10", "203.0.113.7")).status).toBe(429);
        });
    });

    test("with an empty list every caller behind the proxy shares the proxy bucket (the QA finding)", async () => {
        env.TRUSTED_PROXIES = "";
        const { app } = limitedApp();
        await runLimiter(async () => {
            expect((await send(app, "198.51.100.9")).status).toBe(200);
            expect((await send(app, "198.51.100.10")).status).toBe(429);
        });
    });
});
