import { describe, expect, test } from "bun:test";

// CODE r1 C1 F3: the default `now` of `getBoard` is the business clock. The clock fixes its offset when the process starts, so the case
// runs in a child `bun test` process with `TEST_CLOCK_AT` 400 days after the real time (`board-clock.offset.suite.ts`).
// The child resets the test database at its start and its end. This suite runs serially and holds no row meanwhile.
const API_ROOT = new URL("../../../../", import.meta.url).pathname;
const OFFSET_SUITE = "./src/test/ticket/board/board-clock.offset.suite.ts";

describe("the default now of getBoard is the business clock", () => {
    test("the offset suite passes with a test time 400 days ahead", async () => {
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
        expect(report).toMatch(/\b1 pass\b/);
        expect(report).toMatch(/\b0 fail\b/);
        expect(report).not.toMatch(/\bskip\b/);
    }, 180_000);
});
