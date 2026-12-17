import { afterEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { corsConfig, env } from "../../config/env.js";
import { errorHandler } from "../../middleware/error.handler.js";
import { originGuard } from "../../middleware/origin.js";

const app = new Hono();
app.onError(errorHandler);
app.post("/guarded", originGuard, (c) => c.json({ ok: true }));

const allowedOrigin = corsConfig.origins[0] ?? "";
const initialNodeEnv = env.NODE_ENV;

afterEach(() => {
    env.NODE_ENV = initialNodeEnv;
});

const post = (headers: Record<string, string> = {}) => app.request("/guarded", { method: "POST", headers });

describe("originGuard", () => {
    test("enforces the origin in production: a request without an Origin header gets 403", async () => {
        env.NODE_ENV = "production";

        const res = await post();

        expect(res.status).toBe(403);
    });

    test("enforces the origin in production: an unlisted origin gets 403", async () => {
        env.NODE_ENV = "production";

        const res = await post({ Origin: "https://attacker.example" });

        expect(res.status).toBe(403);
    });

    test("allows a listed origin in production", async () => {
        env.NODE_ENV = "production";

        const res = await post({ Origin: allowedOrigin });

        expect(res.status).toBe(200);
    });

    test("is off in test and in development only", async () => {
        for (const mode of ["test", "development"] as const) {
            env.NODE_ENV = mode;

            const res = await post();

            expect(res.status).toBe(200);
        }
    });
});
