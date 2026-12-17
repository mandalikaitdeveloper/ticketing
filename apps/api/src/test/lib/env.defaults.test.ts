import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const envModule = join(import.meta.dir, "../../config/env.ts");
const queueModule = join(import.meta.dir, "../../config/queue.ts");
const redisModule = join(import.meta.dir, "../../config/redis.ts");
const controllerModule = join(import.meta.dir, "../../modules/auth/sso/sso.controller.ts");
const examplePath = join(import.meta.dir, "../../../.env.example");
// The five storage variables have no default (S3 T9), so a clean child needs dummy values.
const S3_DUMMY = {
    S3_ENDPOINT: "http://127.0.0.1:9000", S3_REGION: "us-east-1", S3_BUCKET: "ticketing-attachments-test",
    S3_ACCESS_KEY_ID: "dummy-access-key", S3_SECRET_ACCESS_KEY: "dummy-secret-key",
};
const BASE_ENV = { NODE_ENV: "test", DATABASE_URL: "postgresql://local@localhost/ticketing_test", PASETO_LOCAL_KEY: "0".repeat(64), ...S3_DUMMY };

// A child process with a clean environment and a clean cwd, so no .env file or inherited variable hides a default.
async function runChild(script: string, env: Record<string, string>): Promise<{ code: number; out: string; err: string }> {
    const proc = Bun.spawn([process.execPath, "-e", script], {
        cwd: mkdtempSync(join(tmpdir(), "ticketing-env-")),
        env, stdout: "pipe", stderr: "pipe",
    });
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    return { code: await proc.exited, out: out.trim().split("\n").pop() ?? "", err };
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

        const { code, out, err } = await runChild(script, BASE_ENV);

        expect(code).not.toBe(0);
        expect(out).not.toBe("started");
        expect(err).toContain("REDIS_DB");
    });

    test("AC7: the start fails without NODE_ENV and names it (no default, auth BR11)", async () => {
        const script = `await import(${JSON.stringify(envModule)}); console.log("started");`;
        const { NODE_ENV: _omitted, ...withoutNodeEnv } = BASE_ENV;
        // The two values below have only a `devDefault`. They stay set, so the only missing value is NODE_ENV.
        const others = { DEPLOYMENT_STAGE: "local", ERP_OIDC_CLIENT_SECRET: "dummy-secret", REDIS_DB: "3" };

        const { code, out, err } = await runChild(script, { ...withoutNodeEnv, ...others });

        expect(code).not.toBe(0);
        expect(out).not.toBe("started");
        expect(err).toContain("NODE_ENV");
    });

    test("AC7: the start works with NODE_ENV=development", async () => {
        const script = `const { env } = await import(${JSON.stringify(envModule)}); console.log(env.NODE_ENV);`;

        const { code, out } = await runChild(script, { ...BASE_ENV, NODE_ENV: "development", REDIS_DB: "3" });

        expect(code).toBe(0);
        expect(out).toBe("development");
    });

    for (const value of ["", "-1", "1.5", "0 # comment"]) {
        test(`the start fails for REDIS_DB=${JSON.stringify(value)}`, async () => {
            const script = `await import(${JSON.stringify(envModule)}); console.log("started");`;

            const { code, err } = await runChild(script, { ...BASE_ENV, REDIS_DB: value });

            expect(code).not.toBe(0);
            expect(err).toContain("REDIS_DB");
        });
    }

    test("the Redis client uses env.REDIS_DB", async () => {
        const script = `const { redisClient } = await import(${JSON.stringify(redisModule)}); redisClient.on("error", () => {}); console.log(JSON.stringify({ db: redisClient.options.db })); redisClient.disconnect(); process.exit(0);`;

        const { code, out } = await runChild(script, { ...BASE_ENV, REDIS_DB: "7", REDIS_PORT: "1" });

        expect(code).toBe(0);
        expect(JSON.parse(out)).toEqual({ db: 7 });
    });

    test("the BullMQ connection uses env.REDIS_DB", async () => {
        const script = `const { bullConnection, BULL_PREFIX } = await import(${JSON.stringify(queueModule)}); console.log(JSON.stringify({ db: bullConnection.db, prefix: BULL_PREFIX }));`;

        const { out } = await runChild(script, { ...BASE_ENV, REDIS_DB: "7" });

        expect(JSON.parse(out)).toEqual({ db: 7, prefix: "ticketing" });
    });

    test(".env.example warns that a production host must set NODE_ENV=production (QA Q3, auth BR11)", () => {
        const lines = readFileSync(examplePath, "utf8").split("\n");
        const at = lines.indexOf("NODE_ENV=development");

        expect(at).toBeGreaterThan(0);
        // The comment is the two lines above the value.
        expect(lines.slice(at - 2, at).join("\n")).toContain("NODE_ENV=production");
    });

    test(".env.example uses the same values", () => {
        const example = readFileSync(examplePath, "utf8");

        expect(example).toMatch(/^HOSTNAME=127\.0\.0\.1$/m);
        expect(example).toMatch(/^APP_NAME=Ticketing$/m);
        expect(example).toMatch(/^REFRESH_COOKIE_NAME=TICKETING-REFRESH-TOKEN$/m);
        expect(example).toMatch(/^ERP_OIDC_CLIENT_ID=ticketing$/m);
        expect(example).toMatch(/^ERP_OIDC_REDIRECT_URI=http:\/\/localhost:4000\/api\/auth\/sso\/callback$/m);
        // No index in the template: a copied .env stops the start until the operator picks a free index.
        expect(example).toMatch(/^REDIS_DB=$/m);
    });
});
