import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Hono } from "hono";
import app from "../../../app.js";
import { env } from "../../../config/env.js";
import { AppError } from "../../../lib/errors.js";
import { errorHandler } from "../../../middleware/error.handler.js";
import { rateLimitBlockKey } from "../../../middleware/rate.limit.js";
import * as ssoService from "../../../modules/auth/sso/sso.service.js";
import { redisClient } from "../../../config/redis.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { callback, useFakeProvider } from "./helpers.js";

// C8: login and callback are browser navigations. An IP limit answers with a redirect to the web error page, not JSON.
// The limiter skips itself when NODE_ENV is "test", so the test runs the production path against the isolated test Redis.
// Login and callback read the limit from env (auth BR15; defaults 120 per 60 s, block 60 s). The back-channel limit is fixed at 30.
const LIMIT = env.SSO_RATE_LIMIT_MAX;
const BACKCHANNEL_LIMIT = 30;
const ERROR_PAGE = `${env.WEB_APP_URL}/auth/sso-error`;
const previousNodeEnv = env.NODE_ENV;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    await useFakeProvider();
    env.NODE_ENV = "production";
});
afterEach(async () => {
    env.NODE_ENV = previousNodeEnv;
    await redisClient.flushdb();
});

async function exhaust(send: () => Response | Promise<Response>, limit = LIMIT): Promise<void> {
    for (let i = 0; i < limit; i++) {
        const res = await send();
        expect(res.status).not.toBe(429);
    }
}

describe("SSO IP rate limit on browser navigations (C8)", () => {
    test("GET /login over the limit redirects to the error page", async () => {
        await exhaust(() => app.request("/api/auth/sso/login"));

        const res = await app.request("/api/auth/sso/login");

        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(ERROR_PAGE);
        expect(res.headers.get("retry-after")).toBe("60");
        expect(res.headers.get("content-type") ?? "").not.toContain("json");
    }, 30_000);

    // AC14: the default is 120 per 60 s (it was 30). A redirect to the error page is also the 429 answer, so check the location.
    test("GET /login allows the default 120 requests, then redirects to the error page", async () => {
        expect(LIMIT).toBe(120);
        for (let i = 0; i < LIMIT; i++) {
            const res = await app.request("/api/auth/sso/login");
            expect(res.headers.get("location")).not.toBe(ERROR_PAGE);
        }

        const res = await app.request("/api/auth/sso/login");

        expect(res.headers.get("location")).toBe(ERROR_PAGE);
    }, 60_000);

    test("GET /callback over the limit redirects to the error page", async () => {
        await exhaust(() => callback({}));

        const res = await callback({});

        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(ERROR_PAGE);
        expect(res.headers.get("retry-after")).toBe("60");
        expect(res.headers.get("content-type") ?? "").not.toContain("json");
    }, 30_000);

    // CODE r1 F1: only the limiter's own 429 becomes a redirect. A 429 thrown by the handler keeps its JSON answer.
    test("GET /callback keeps a 429 that the handler throws as JSON", async () => {
        const failing = spyOn(ssoService, "completeLogin").mockRejectedValue(new AppError("Handler limit", 429, "RATE_LIMIT_EXCEEDED"));
        try {
            const res = await callback({ code: "c", state: "s" }, "login-id");

            expect(res.status).toBe(429);
            expect(res.headers.get("content-type") ?? "").toContain("json");
        } finally {
            failing.mockRestore();
        }
    });

    // CODE self-check F2: the temporary block is on in production only (`enableBlocking: env.isProduction`, read when
    // the route module loads). A fresh copy of the route module loads with that flag on, so a request AFTER the block
    // is set reaches the `RATE_LIMIT_BLOCKED` branch of the limiter.
    describe("a request after the temporary block is set", () => {
        // A block longer than the window keeps the "Retry-After follows the block TTL" check meaningful.
        const BLOCK_SECONDS = 300;
        const BLOCK_LIMIT = 30;
        let blockingApp: Hono;

        beforeEach(async () => {
            const previousProduction = env.isProduction;
            const previousMax = env.SSO_RATE_LIMIT_MAX;
            const previousBlock = env.SSO_RATE_LIMIT_BLOCK_SEC;
            env.isProduction = true;
            env.SSO_RATE_LIMIT_MAX = BLOCK_LIMIT;
            env.SSO_RATE_LIMIT_BLOCK_SEC = BLOCK_SECONDS;
            try {
                const fresh = (await import(`../../../modules/auth/sso/sso.route.js?block=${crypto.randomUUID()}`)) as { default: Hono };
                blockingApp = new Hono();
                blockingApp.onError(errorHandler);
                blockingApp.route("/api/auth/sso", fresh.default);
            } finally {
                env.isProduction = previousProduction;
                env.SSO_RATE_LIMIT_MAX = previousMax;
                env.SSO_RATE_LIMIT_BLOCK_SEC = previousBlock;
            }
        });

        test.each([
            ["/api/auth/sso/login", "sso-login"],
            ["/api/auth/sso/callback", "sso-callback"],
        ])("GET %s redirects and Retry-After follows the block TTL", async (path, namespace) => {
            await exhaust(() => blockingApp.request(path), BLOCK_LIMIT);
            const setsBlock = await blockingApp.request(path);
            expect(setsBlock.status).toBe(302);
            expect(setsBlock.headers.get("retry-after")).toBe("60");
            const blockKey = rateLimitBlockKey(namespace, "127.0.0.1");
            expect(await redisClient.get(blockKey)).toBe("1");

            const res = await blockingApp.request(path);

            expect(res.status).toBe(302);
            expect(res.headers.get("location")).toBe(ERROR_PAGE);
            expect(res.headers.get("content-type") ?? "").not.toContain("json");
            const retryAfter = Number(res.headers.get("retry-after"));
            const ttl = await redisClient.ttl(blockKey);
            expect(retryAfter).toBeGreaterThan(60);
            expect(retryAfter).toBeLessThanOrEqual(BLOCK_SECONDS);
            expect(Math.abs(retryAfter - ttl)).toBeLessThanOrEqual(2);
        }, 30_000);
    });

    test("POST /backchannel-logout over the limit keeps the JSON 429", async () => {
        const send = () => app.request("/api/auth/sso/backchannel-logout", { method: "POST" });
        await exhaust(send, BACKCHANNEL_LIMIT);

        const res = await send();

        expect(res.status).toBe(429);
        expect(res.headers.get("content-type") ?? "").toContain("json");
    }, 30_000);

    // AC14 / auth BR15: the three env values reach the limiter. A fresh copy of the route module reads them when it loads.
    describe("limit from env", () => {
        const WINDOW = 30;
        const BLOCK = 7;
        const MAX = 5;
        let configuredApp: Hono;

        beforeEach(async () => {
            const previous = { production: env.isProduction, max: env.SSO_RATE_LIMIT_MAX, window: env.SSO_RATE_LIMIT_WINDOW_SEC, block: env.SSO_RATE_LIMIT_BLOCK_SEC };
            env.isProduction = true;
            env.SSO_RATE_LIMIT_MAX = MAX;
            env.SSO_RATE_LIMIT_WINDOW_SEC = WINDOW;
            env.SSO_RATE_LIMIT_BLOCK_SEC = BLOCK;
            try {
                const fresh = (await import(`../../../modules/auth/sso/sso.route.js?env=${crypto.randomUUID()}`)) as { default: Hono };
                configuredApp = new Hono();
                configuredApp.onError(errorHandler);
                configuredApp.route("/api/auth/sso", fresh.default);
            } finally {
                env.isProduction = previous.production;
                env.SSO_RATE_LIMIT_MAX = previous.max;
                env.SSO_RATE_LIMIT_WINDOW_SEC = previous.window;
                env.SSO_RATE_LIMIT_BLOCK_SEC = previous.block;
            }
        });

        test("the max, the window, and the block length come from env", async () => {
            await exhaust(() => configuredApp.request("/api/auth/sso/login"), MAX);

            const res = await configuredApp.request("/api/auth/sso/login");

            expect(res.status).toBe(302);
            expect(res.headers.get("location")).toBe(ERROR_PAGE);
            expect(res.headers.get("retry-after")).toBe(String(WINDOW));
            const ttl = await redisClient.ttl(rateLimitBlockKey("sso-login", "127.0.0.1"));
            expect(ttl).toBeGreaterThan(0);
            expect(ttl).toBeLessThanOrEqual(BLOCK);
        }, 30_000);

        test("the back-channel route keeps its own limit of 30", async () => {
            await exhaust(() => configuredApp.request("/api/auth/sso/backchannel-logout", { method: "POST" }), BACKCHANNEL_LIMIT);

            const res = await configuredApp.request("/api/auth/sso/backchannel-logout", { method: "POST" });

            expect(res.status).toBe(429);
        }, 30_000);
    });
});
