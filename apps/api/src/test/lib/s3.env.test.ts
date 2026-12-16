import { describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";

// ADR 0014 decision 2, A16: the five storage variables have no default, and the link lifetime accepts 60 to 600 seconds.
// env.ts validates when it is imported, so each case starts a child bun process (as token-ttl.env.test.ts does).
// The child runs in an empty folder, so Bun loads no `.env.test` and a variable that the case removes stays removed.
const ENV_PATH = new URL("../../config/env.ts", import.meta.url).pathname;
const SCRIPT = `const { env } = await import(${JSON.stringify(ENV_PATH)}); console.log("TTL=" + env.S3_PRESIGNED_TTL_SEC + " BUCKET=" + env.S3_BUCKET);`;

const S3_NAMES = ["S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const;

/** `undefined` removes a variable from the child environment. */
async function run(overrides: Record<string, string | undefined>): Promise<{ exitCode: number; stdout: string }> {
    const base: Record<string, string | undefined> = { ...process.env, NODE_ENV: "test" };
    const merged = { ...base, ...overrides };
    const childEnv = Object.fromEntries(Object.entries(merged).filter((entry): entry is [string, string] => entry[1] !== undefined));
    const child = Bun.spawn([process.execPath, "-e", SCRIPT], { cwd: tmpdir(), env: childEnv, stdout: "pipe", stderr: "pipe" });
    const [stdout] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { exitCode: await child.exited, stdout };
}

describe("storage variables (S04)", () => {
    test("the parent test environment holds the five dummy values", () => {
        for (const name of S3_NAMES) expect(process.env[name]).toBeTruthy();
    });

    test("the start works with the five variables", async () => {
        const result = await run({ S3_PRESIGNED_TTL_SEC: undefined });

        expect(result.exitCode).toBe(0);
        expect(result.stdout).toContain("TTL=300");
    });

    for (const name of S3_NAMES) {
        test(`${name} has no default: a missing value stops the start`, async () => {
            const result = await run({ [name]: undefined });

            expect(result.exitCode).not.toBe(0);
            expect(result.stdout).not.toContain("TTL=");
        });

        test(`${name} refuses an empty value`, async () => {
            const result = await run({ [name]: "" });

            expect(result.exitCode).not.toBe(0);
            expect(result.stdout).not.toContain("TTL=");
        });
    }

    test("S3_ENDPOINT must be a URL", async () => {
        const result = await run({ S3_ENDPOINT: "not a url" });

        expect(result.exitCode).not.toBe(0);
    });
});

describe("S3_ENDPOINT in production (S3 security review)", () => {
    // A presigned link carries its signature in the query string, so a link over http leaks it on the wire.
    const production = {
        NODE_ENV: "production", DEPLOYMENT_STAGE: "production", ERP_OIDC_CLIENT_SECRET: "secret", ERP_OIDC_ISSUER: "https://erp.example/api/oidc",
        ERP_OIDC_REDIRECT_URI: "https://app.example/api/auth/sso/callback", ERP_POST_LOGOUT_REDIRECT_URI: "https://app.example/auth/signed-out",
        ERP_WEB_URL: "https://erp.example", WEB_APP_URL: "https://app.example",
    };

    test("refuses an http endpoint", async () => {
        const result = await run({ ...production, S3_ENDPOINT: "http://storage.example" });

        expect(result.exitCode).not.toBe(0);
        expect(result.stdout).not.toContain("TTL=");
    });

    test("accepts an https endpoint", async () => {
        const result = await run({ ...production, S3_ENDPOINT: "https://storage.example" });

        expect(result.exitCode).toBe(0);
    });

    test("accepts an http endpoint outside production (a local server)", async () => {
        const result = await run({ S3_ENDPOINT: "http://127.0.0.1:9000" });

        expect(result.exitCode).toBe(0);
    });
});

describe("S3_PRESIGNED_TTL_SEC (A16)", () => {
    test("defaults to 300 seconds, not the 24 hours of Bun", async () => {
        const result = await run({ S3_PRESIGNED_TTL_SEC: undefined });

        expect(result.stdout).toContain("TTL=300");
    });

    for (const value of ["60", "600", "300"]) {
        test(`accepts ${value}`, async () => {
            const result = await run({ S3_PRESIGNED_TTL_SEC: value });

            expect(result.exitCode).toBe(0);
            expect(result.stdout).toContain(`TTL=${value}`);
        });
    }

    for (const value of ["59", "601", "900.5", "0", "86400", "-1", "abc"]) {
        test(`refuses ${JSON.stringify(value)}`, async () => {
            const result = await run({ S3_PRESIGNED_TTL_SEC: value });

            expect(result.exitCode).not.toBe(0);
            expect(result.stdout).not.toContain("TTL=");
        });
    }
});
