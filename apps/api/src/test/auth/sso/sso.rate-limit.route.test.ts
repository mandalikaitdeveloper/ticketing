import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import app from "../../../app.js";
import { env } from "../../../config/env.js";
import { AppError } from "../../../lib/errors.js";
import * as ssoService from "../../../modules/auth/sso/sso.service.js";
import { redisClient } from "../../../config/redis.js";
import prisma from "../../../config/prisma.js";
import { callback, useFakeProvider } from "./helpers.js";

// C8: login and callback are browser navigations. An IP limit answers with a redirect to the web error page, not JSON.
// The limiter skips itself when NODE_ENV is "test", so the test runs the production path against the isolated test Redis.
const LIMIT = 30;
const ERROR_PAGE = `${env.WEB_APP_URL}/auth/sso-error`;
const previousNodeEnv = env.NODE_ENV;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany();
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

    test("POST /backchannel-logout over the limit keeps the JSON 429", async () => {
        const send = () => app.request("/api/auth/sso/backchannel-logout", { method: "POST" });
        await exhaust(send);

        const res = await send();

        expect(res.status).toBe(429);
        expect(res.headers.get("content-type") ?? "").toContain("json");
    }, 30_000);
});
