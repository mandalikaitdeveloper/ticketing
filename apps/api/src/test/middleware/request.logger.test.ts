import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { Hono } from "hono";
import { z } from "zod";
import { logger } from "../../lib/logger.js";
import { validate } from "../../lib/validator.js";
import { requestLogger } from "../../middleware/request.logger.js";

const app = new Hono();
app.use("*", requestLogger);
app.post("/refused", (c) => c.json({ status: "error" }, 422));
app.post("/too-large", (c) => c.json({ status: "error" }, 413));
app.get("/api/auth/sso/callback", (c) => c.json({ status: "error" }, 401));
app.get("/api/auth/sso/callback-ok", (c) => c.json({ status: "success" }, 200));
app.get("/api/auth/sso/callback-validated", validate("query", z.object({ code: z.string(), state: z.string(), session_state: z.string(), iss: z.string() })), (c) => c.json({ status: "success" }, 200));
app.post("/valid", validate("json", z.object({ name: z.string() })), (c) => c.json({ status: "success" }, 200));

const warn = spyOn(logger, "warn");
const http = spyOn(logger, "http");
afterEach(() => {
    warn.mockClear();
    http.mockClear();
});

const post = (path: string, body: string) => app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) },
    body,
});

const metaOf = (spy: typeof warn) => (spy.mock.calls as unknown[][])[0]?.[1] as Record<string, unknown> | undefined;

describe("requestLogger — request body (N6)", () => {
    test("logs the raw body of a small refused request", async () => {
        await post("/refused", JSON.stringify({ name: "a" }));

        expect(metaOf(warn)?.body).toEqual({ name: "a" });
    });

    test("does not read the raw body above 64 KB", async () => {
        await post("/refused", JSON.stringify({ name: "x".repeat(65 * 1024) }));

        expect(metaOf(warn)).toBeDefined();
        expect(metaOf(warn)).not.toHaveProperty("body");
    });

    test("does not read the raw body of a 413", async () => {
        await post("/too-large", JSON.stringify({ name: "a" }));

        expect(metaOf(warn)).not.toHaveProperty("body");
    });

    test("logs the validated body of an accepted request", async () => {
        await post("/valid", JSON.stringify({ name: "a", extra: 1 }));

        expect(metaOf(http)?.body).toEqual({ name: "a" });
    });
});

describe("requestLogger — SSO callback query (C3, AC6)", () => {
    const QUERY = "code=abc&state=xyz&session_state=s1&iss=https://erp";
    const lineOf = (spy: typeof warn) => JSON.stringify((spy.mock.calls as unknown[][])[0]);

    test.each([
        ["a refused callback", "/api/auth/sso/callback", () => warn],
        ["an accepted callback", "/api/auth/sso/callback-ok", () => http],
        ["a validated callback", "/api/auth/sso/callback-validated", () => http],
    ])("%s logs no code, state, or session_state value", async (_label, path, spy) => {
        const res = await app.request(`${path}?${QUERY}`);

        const line = lineOf(spy() as typeof warn);
        for (const secret of ["abc", "xyz", "s1"]) expect(line).not.toContain(secret);
        expect(line).toContain(path);
        expect(line).toContain(String(res.status));
        expect(metaOf(spy() as typeof warn)?.query).toEqual({ code: "[REDACTED]", state: "[REDACTED]", session_state: "[REDACTED]", iss: "https://erp" });
    });

    test("matches the key names in any case (Q3)", async () => {
        await app.request("/api/auth/sso/callback?CODE=abc&State=xyz&SESSION_STATE=s1&Iss=https://erp");

        const line = lineOf(warn);
        for (const secret of ["abc", "xyz", "s1"]) expect(line).not.toContain(secret);
        expect(metaOf(warn)?.query).toEqual({ CODE: "[REDACTED]", State: "[REDACTED]", SESSION_STATE: "[REDACTED]", Iss: "https://erp" });
    });

    test("redacts a semicolon pair and a bracket key in the logged query (QA self-check F1)", async () => {
        await app.request("/api/auth/sso/callback?x=1;code=abc&State[]=xyz&session_state[0]=s1&page=2");

        const line = lineOf(warn);
        for (const secret of ["abc", "xyz", "s1"]) expect(line).not.toContain(secret);
        expect(metaOf(warn)?.query).toEqual({ x: "1;code=[REDACTED]", "State[]": "[REDACTED]", "session_state[0]": "[REDACTED]", page: "2" });
    });

    test("keeps the other query values", async () => {
        await app.request("/api/auth/sso/callback?page=2");

        expect(metaOf(warn)?.query).toEqual({ page: "2" });
    });
});
