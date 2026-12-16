import { describe, expect, test } from "bun:test";

// S25: a fractional TTL makes Redis refuse `SET ... EX`, so env.ts must refuse it at start.
// env.ts validates when it is imported, so each case starts a child bun process.
const ENV_PATH = new URL("../../config/env.ts", import.meta.url).pathname;
const SESSION_CACHE_PATH = new URL("../../lib/session-cache.ts", import.meta.url).pathname;
const API_DIR = new URL("../../../", import.meta.url).pathname;

const ENV_SCRIPT = `const { env } = await import(${JSON.stringify(ENV_PATH)}); console.log("TTL=" + env[process.env.TTL_NAME]);`;
const MARKER_SCRIPT = `const m = await import(${JSON.stringify(SESSION_CACHE_PATH)}); console.log("MARKER=" + m.SESSION_ENDED_TTL_SEC); process.exit(0);`;

async function run(script: string, overrides: Record<string, string>): Promise<{ exitCode: number; stdout: string }> {
    const child = Bun.spawn([process.execPath, "-e", script], {
        cwd: API_DIR,
        env: { ...process.env, NODE_ENV: "test", ...overrides },
        stdout: "pipe",
        stderr: "pipe",
    });
    const [stdout] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { exitCode: await child.exited, stdout };
}

const TTL_NAMES = ["ACCESS_TOKEN_TTL_SEC", "REFRESH_TOKEN_TTL_SEC", "SSO_SESSION_MAX_AGE_SEC"] as const;

describe("whole-second TTL variables (S25)", () => {
    for (const name of TTL_NAMES) {
        test(`${name} accepts a whole number of seconds`, async () => {
            const result = await run(ENV_SCRIPT, { TTL_NAME: name, [name]: "900" });

            expect(result.exitCode).toBe(0);
            expect(result.stdout).toContain("TTL=900");
        });

        for (const value of ["900.5", "0", "-1", "abc"]) {
            test(`refuses to start with ${name}=${value}`, async () => {
                const result = await run(ENV_SCRIPT, { TTL_NAME: name, [name]: value });

                expect(result.exitCode).not.toBe(0);
                expect(result.stdout).not.toContain("TTL=");
            });
        }
    }

    test("the ended-session marker TTL is a whole number", async () => {
        const result = await run(MARKER_SCRIPT, { ACCESS_TOKEN_TTL_SEC: "901" });

        expect(result.exitCode).toBe(0);
        const ttl = Number(result.stdout.match(/MARKER=(\S+)/)?.[1]);
        expect(Number.isInteger(ttl)).toBe(true);
        expect(ttl).toBeGreaterThan(901);
    });
});
