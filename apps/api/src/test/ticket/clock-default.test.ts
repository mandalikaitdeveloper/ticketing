import { describe, expect, test } from "bun:test";

// T10 (BR22): the default `now` of every S5, S6, S8, and S9 ticket path is the business clock.
// The business clock fixes its offset when the process starts, so the cases run in a child `bun test` process
// with `TEST_CLOCK_AT` 400 days after the real time (the cases are in `clock-default.offset.suite.ts`; its name keeps a plain `bun test` from collecting it).
// The child resets the test database at its start and its end. This suite runs serially and holds no row meanwhile.
const API_ROOT = new URL("../../../", import.meta.url).pathname;
const OFFSET_SUITE = "./src/test/ticket/clock-default.offset.suite.ts";

describe("BR22: the default now is the business clock", () => {
    test("every path of the offset suite passes with a test time 400 days ahead", async () => {
        const testClockAt = new Date(Date.now() + 400 * 86_400_000).toISOString();
        const child = Bun.spawn([process.execPath, "test", "--serial", "--timeout", "60000", OFFSET_SUITE], {
            cwd: API_ROOT,
            env: { ...process.env, NODE_ENV: "test", DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: testClockAt },
            stdout: "pipe",
            stderr: "pipe",
        });
        const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
        const exitCode = await child.exited;
        const report = `${out}\n${err}`;

        expect({ exitCode, report: exitCode === 0 ? "" : report }).toEqual({ exitCode: 0, report: "" });
        expect(report).toMatch(/\b\d+ pass\b/);
        expect(report).toMatch(/\b0 fail\b/);
        expect(report).not.toMatch(/\bskip\b/);
    }, 180_000);
});
