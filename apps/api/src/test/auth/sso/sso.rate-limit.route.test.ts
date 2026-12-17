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
const LIMIT = 30;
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

async function exhaust(send: () => Response | Promise<Response>): Promise<void> {
    for (let i = 0; i < LIMIT; i++) {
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
        const BLOCK_SECONDS = 300;
        let blockingApp: Hono;

        beforeEach(async () => {
            const previousProduction = env.isProduction;
            env.isProduction = true;
            try {
                const fresh = (await import(`../../../modules/auth/sso/sso.route.js?block=${crypto.randomUUID()}`)) as { default: Hono };
                blockingApp = new Hono();
                blockingApp.onError(errorHandler);
                blockingApp.route("/api/auth/sso", fresh.default);
            } finally {
                env.isProduction = previousProduction;
            }
        });

        test.each([
            ["/api/auth/sso/login", "sso-login"],
            ["/api/auth/sso/callback", "sso-callback"],
        ])("GET %s redirects and Retry-After follows the block TTL", async (path, namespace) => {
            await exhaust(() => blockingApp.request(path));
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
        await exhaust(send);

        const res = await send();

        expect(res.status).toBe(429);
        expect(res.headers.get("content-type") ?? "").toContain("json");
    }, 30_000);
});
