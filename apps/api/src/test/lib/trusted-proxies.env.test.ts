import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Plan docs/plans/2026-12-21-rate-limit-proxy-ip.md: BR6 (AC11) and BR8 (AC14). Child process pattern of lib/env.defaults.test.ts.
const envModule = join(import.meta.dir, "../../config/env.ts");
const examplePath = join(import.meta.dir, "../../../.env.example");
const S3_DUMMY = {
    S3_ENDPOINT: "http://127.0.0.1:9000", S3_REGION: "us-east-1", S3_BUCKET: "ticketing-attachments-test",
    S3_ACCESS_KEY_ID: "dummy-access-key", S3_SECRET_ACCESS_KEY: "dummy-secret-key",
};
const BASE_ENV = { NODE_ENV: "test", DATABASE_URL: "postgresql://local@localhost/ticketing_test", PASETO_LOCAL_KEY: "0".repeat(64), REDIS_DB: "3", ...S3_DUMMY };

async function load(extra: Record<string, string>): Promise<{ code: number; out: string; err: string }> {
    const script = `const { env } = await import(${JSON.stringify(envModule)}); console.log(JSON.stringify({ t: env.TRUSTED_PROXIES, max: env.SSO_RATE_LIMIT_MAX, win: env.SSO_RATE_LIMIT_WINDOW_SEC, block: env.SSO_RATE_LIMIT_BLOCK_SEC }));`;
    const proc = Bun.spawn([process.execPath, "-e", script], {
        cwd: mkdtempSync(join(tmpdir(), "ticketing-env-")),
        env: { ...BASE_ENV, ...extra }, stdout: "pipe", stderr: "pipe",
    });
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    return { code: await proc.exited, out: out.trim().split("\n").pop() ?? "", err };
}

describe("TRUSTED_PROXIES and the SSO limit in env.ts", () => {
    test("defaults: no trusted proxy, 120 requests per 60 s, block 60 s", async () => {
        const { code, out } = await load({});

        expect(code).toBe(0);
        expect(JSON.parse(out)).toEqual({ t: "", max: 120, win: 60, block: 60 });
    });

    test("a valid list and valid limits are read", async () => {
        const { code, out } = await load({ TRUSTED_PROXIES: "loopback, uniquelocal", SSO_RATE_LIMIT_MAX: "5", SSO_RATE_LIMIT_WINDOW_SEC: "30", SSO_RATE_LIMIT_BLOCK_SEC: "7" });

        expect(code).toBe(0);
        expect(JSON.parse(out)).toEqual({ t: "loopback, uniquelocal", max: 5, win: 30, block: 7 });
    });

    test("AC11: a bad TRUSTED_PROXIES entry stops the start and names the entry", async () => {
        for (const bad of ["0.0.0.0/0", "10.0.0.0/33", "banana", "Loopback"]) {
            const { code, err } = await load({ TRUSTED_PROXIES: `loopback,${bad}` });

            expect(code).not.toBe(0);
            expect(err).toContain(bad);
        }
    });

    test("AC14: a bad SSO limit value stops the start", async () => {
        for (const name of ["SSO_RATE_LIMIT_MAX", "SSO_RATE_LIMIT_WINDOW_SEC", "SSO_RATE_LIMIT_BLOCK_SEC"]) {
            for (const bad of ["0", "abc", "-1", "1.5"]) {
                const { code, err } = await load({ [name]: bad });

                expect(code).not.toBe(0);
                expect(err).toContain(name);
            }
        }
    });

    test(".env.example documents the new variables", () => {
        const example = readFileSync(examplePath, "utf8");

        for (const name of ["TRUSTED_PROXIES", "SSO_RATE_LIMIT_MAX", "SSO_RATE_LIMIT_WINDOW_SEC", "SSO_RATE_LIMIT_BLOCK_SEC"]) {
            expect(example).toContain(name);
        }
    });
});
