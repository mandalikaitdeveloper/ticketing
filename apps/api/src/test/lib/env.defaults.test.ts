import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const envModule = join(import.meta.dir, "../../config/env.ts");
const queueModule = join(import.meta.dir, "../../config/queue.ts");
const controllerModule = join(import.meta.dir, "../../modules/auth/sso/sso.controller.ts");
const examplePath = join(import.meta.dir, "../../../.env.example");
const BASE_ENV = { NODE_ENV: "test", DATABASE_URL: "postgresql://local@localhost/ticketing_test", PASETO_LOCAL_KEY: "0".repeat(64) };

// A child process with a clean environment and a clean cwd, so no .env file or inherited variable hides a default.
async function runChild(script: string, env: Record<string, string>): Promise<{ code: number; out: string }> {
    const proc = Bun.spawn([process.execPath, "-e", script], {
        cwd: mkdtempSync(join(tmpdir(), "ticketing-env-")),
        env, stdout: "pipe", stderr: "pipe",
    });
    const out = await new Response(proc.stdout).text();
    return { code: await proc.exited, out: out.trim().split("\n").pop() ?? "" };
}

const DEFAULT_KEYS = ["HOSTNAME", "APP_NAME", "REFRESH_COOKIE_NAME", "ERP_OIDC_CLIENT_ID", "ERP_OIDC_REDIRECT_URI"] as const;

describe("env defaults", () => {
    test("the defaults name Ticketing, bind IPv4, and point the SSO callback at the API origin", async () => {
        const script = `const { env } = await import(${JSON.stringify(envModule)}); console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(DEFAULT_KEYS)}.map((k) => [k, env[k]]))));`;

        const { code, out } = await runChild(script, { ...BASE_ENV, REDIS_DB: "3" });

        expect(code).toBe(0);
        expect(JSON.parse(out)).toEqual({
            HOSTNAME: "127.0.0.1",
            APP_NAME: "Ticketing",
            REFRESH_COOKIE_NAME: "TICKETING-REFRESH-TOKEN",
            ERP_OIDC_CLIENT_ID: "ticketing",
            ERP_OIDC_REDIRECT_URI: "http://localhost:4000/api/auth/sso/callback",
        });
    });

    test("the SSO login cookie has the Ticketing name", async () => {
        const script = `const m = await import(${JSON.stringify(controllerModule)}); console.log(m.LOGIN_COOKIE_NAME); process.exit(0);`;

        const { out } = await runChild(script, { ...BASE_ENV, REDIS_DB: "3" });

        expect(out).toBe("TICKETING-SSO-LOGIN");
    });

    test("the start fails without REDIS_DB instead of falling back to index 0 (ADR 0011 item 9)", async () => {
        const script = `await import(${JSON.stringify(envModule)}); console.log("started");`;

        const { code, out } = await runChild(script, BASE_ENV);

        expect(code).not.toBe(0);
        expect(out).not.toBe("started");
    });

    test("the BullMQ connection uses env.REDIS_DB", async () => {
        const script = `const { bullConnection, BULL_PREFIX } = await import(${JSON.stringify(queueModule)}); console.log(JSON.stringify({ db: bullConnection.db, prefix: BULL_PREFIX }));`;

        const { out } = await runChild(script, { ...BASE_ENV, REDIS_DB: "7" });

        expect(JSON.parse(out)).toEqual({ db: 7, prefix: "ticketing" });
    });

    test(".env.example uses the same values", () => {
        const example = readFileSync(examplePath, "utf8");

        expect(example).toMatch(/^HOSTNAME=127\.0\.0\.1$/m);
        expect(example).toMatch(/^APP_NAME=Ticketing$/m);
        expect(example).toMatch(/^REFRESH_COOKIE_NAME=TICKETING-REFRESH-TOKEN$/m);
        expect(example).toMatch(/^ERP_OIDC_CLIENT_ID=ticketing$/m);
        expect(example).toMatch(/^ERP_OIDC_REDIRECT_URI=http:\/\/localhost:4000\/api\/auth\/sso\/callback$/m);
        expect(example).toMatch(/^REDIS_DB=\d+$/m);
    });
});
