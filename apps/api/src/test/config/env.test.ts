import { describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";

// ADR 0021 decision 4, N5: `DEPLOYMENT_STAGE` and `TEST_CLOCK_AT` are checked when env.ts loads, in the API and in the worker.
// env.ts validates on import, so each case starts a child bun process in an empty folder (no `.env.test` is loaded).
const ENV_PATH = new URL("../../config/env.ts", import.meta.url).pathname;
const SCRIPT = `const { env } = await import(${JSON.stringify(ENV_PATH)}); console.log("STAGE=" + env.DEPLOYMENT_STAGE + " CLOCK=" + env.TEST_CLOCK_AT);`;

const PRODUCTION = {
    NODE_ENV: "production", ERP_OIDC_CLIENT_SECRET: "secret", ERP_OIDC_ISSUER: "https://erp.example/api/oidc",
    ERP_OIDC_REDIRECT_URI: "https://app.example/api/auth/sso/callback", ERP_POST_LOGOUT_REDIRECT_URI: "https://app.example/auth/signed-out",
    ERP_WEB_URL: "https://erp.example", WEB_APP_URL: "https://app.example", S3_ENDPOINT: "https://storage.example",
};

/** `undefined` removes a variable from the child environment. */
async function run(overrides: Record<string, string | undefined>): Promise<{ exitCode: number; out: string }> {
    const merged: Record<string, string | undefined> = { ...process.env, NODE_ENV: "test", DEPLOYMENT_STAGE: undefined, TEST_CLOCK_AT: undefined, ...overrides };
    const childEnv = Object.fromEntries(Object.entries(merged).filter((entry): entry is [string, string] => entry[1] !== undefined));
    const child = Bun.spawn([process.execPath, "-e", SCRIPT], { cwd: tmpdir(), env: childEnv, stdout: "pipe", stderr: "pipe" });
    const [out] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { exitCode: await child.exited, out };
}

describe("DEPLOYMENT_STAGE and TEST_CLOCK_AT (BR22, AC31, AB6)", () => {
    test("outside production the stage defaults to `local` and the test time to empty", async () => {
        const result = await run({});

        expect(result.exitCode).toBe(0);
        expect(result.out).toContain("STAGE=local CLOCK=");
    });

    test("the production mode without a stage stops the start", async () => {
        const result = await run(PRODUCTION);

        expect(result.exitCode).not.toBe(0);
        expect(result.out).not.toContain("STAGE=");
    });

    test("the production mode with the stage `production` and no test time starts", async () => {
        const result = await run({ ...PRODUCTION, DEPLOYMENT_STAGE: "production" });

        expect(result.exitCode).toBe(0);
        expect(result.out).toContain("STAGE=production");
    });

    test("AB6: the stage `production` with a test time stops the start, also outside the production mode", async () => {
        const inProduction = await run({ ...PRODUCTION, DEPLOYMENT_STAGE: "production", TEST_CLOCK_AT: "2027-01-11T10:00:00+07:00" });
        const inTestMode = await run({ DEPLOYMENT_STAGE: "production", TEST_CLOCK_AT: "2027-01-11T10:00:00+07:00" });

        expect(inProduction.exitCode).not.toBe(0);
        expect(inTestMode.exitCode).not.toBe(0);
        expect(inProduction.out).not.toContain("STAGE=");
    });

    test("AC31: the stage `test` with a test time starts", async () => {
        const result = await run({ ...PRODUCTION, DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: "2027-01-11T10:00:00+07:00" });

        expect(result.exitCode).toBe(0);
        expect(result.out).toContain("STAGE=test CLOCK=2027-01-11T10:00:00+07:00");
    });

    test("an invalid test time stops the start", async () => {
        const result = await run({ DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: "next monday" });

        expect(result.exitCode).not.toBe(0);
    });

    test.each(["2027-02-30T10:00:00Z", "2027-02-29T10:00:00+07:00", "2027-01-11T24:00:00Z", "2027-01-11T10:60:00Z", "2027-01-11T10:00:00", "2027-01-11"])(
        "CODE r1 F1: the test time %s is refused, so no date is moved to another one",
        async (value) => {
            const result = await run({ DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: value });

            expect(result.exitCode).not.toBe(0);
        },
    );

    test.each(["2028-02-29T10:00:00Z", "2027-01-11T10:00:00.500+07:00", "2027-12-31T23:59:59-05:30"])("a valid test time %s starts", async (value) => {
        const result = await run({ DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: value });

        expect(result.exitCode).toBe(0);
        expect(result.out).toContain(`CLOCK=${value}`);
    });

    test("a stage outside the three values stops the start", async () => {
        const result = await run({ DEPLOYMENT_STAGE: "staging" });

        expect(result.exitCode).not.toBe(0);
    });
});
