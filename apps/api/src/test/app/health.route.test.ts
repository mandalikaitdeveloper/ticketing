import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import { redisClient } from "../../config/redis.js";

const app = (await import("../../app.js")).default;

// The 503 body is the standard error envelope, which carries a `requestId`; the rest must never appear.
const INTERNAL_KEYS = ["database", "redis", "ip", "uptime", "timestamp"];

// `pg-pool` calls `client.query(text, values, callback)`; a direct call returns a promise. One stub serves both forms.
const failingQuery = ((...args: unknown[]) => {
    const error = new Error("db down");
    const callback = args.find((arg): arg is (err: Error) => void => typeof arg === "function");
    if (callback) {
        queueMicrotask(() => callback(error));
        return undefined;
    }
    return Promise.reject(error);
}) as unknown as PgClient["query"];

const spies: Array<{ mockRestore: () => void }> = [];

// Every spy of this file is restored here, so a failed assertion never leaks a failure into the next test.
afterEach(() => {
    spies.splice(0).forEach((spy) => spy.mockRestore());
});

describe("GET /health", () => {
    test("answers 200 with only the status when the database and Redis answer", async () => {
        const res = await app.request("/health");

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ status: "healthy" });
    });

    test("answers 503 without dependency detail when the database query fails", async () => {
        spies.push(spyOn(PgClient.prototype, "query").mockImplementationOnce(failingQuery));

        const res = await app.request("/health");
        const text = await res.text();

        expect(res.status).toBe(503);
        for (const key of INTERNAL_KEYS) expect(text).not.toContain(`"${key}"`);
        expect(text).not.toContain("db down");
    });

    test("answers 503 without dependency detail when the Redis ping fails", async () => {
        spies.push(spyOn(redisClient, "ping").mockRejectedValueOnce(new Error("redis down")));

        const res = await app.request("/health");
        const text = await res.text();

        expect(res.status).toBe(503);
        for (const key of INTERNAL_KEYS) expect(text).not.toContain(`"${key}"`);
        expect(text).not.toContain("redis down");
    });
});
