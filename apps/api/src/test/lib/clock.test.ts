import { describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { createBusinessClock, describeClockOffset } from "../../lib/clock.js";

// ADR 0021 decision 4, BR22: one business clock. The unit cases inject the real time, so no test mocks the global clock (N6).
const CLOCK_PATH = new URL("../../lib/clock.ts", import.meta.url).pathname;

describe("createBusinessClock", () => {
    test("AC30: a test time gives that instant at the start, plus the elapsed real time", () => {
        let real = Date.parse("2026-12-17T01:00:00Z");
        const clock = createBusinessClock("2027-01-11T10:00:00+07:00", () => real);

        expect(clock.now().toISOString()).toBe("2027-01-11T03:00:00.000Z");
        real += 90_000;
        expect(clock.now().toISOString()).toBe("2027-01-11T03:01:30.000Z");
    });

    test("an empty value gives the real time and the offset 0", () => {
        const real = Date.parse("2026-12-17T01:00:00Z");
        const clock = createBusinessClock("", () => real);

        expect(clock.offsetMs).toBe(0);
        expect(clock.now().getTime()).toBe(real);
    });

    test("the offset is fixed at the creation, not at each read", () => {
        let real = Date.parse("2026-12-17T01:00:00Z");
        const clock = createBusinessClock("2026-12-18T01:00:00Z", () => real);

        real += 3_600_000;

        expect(clock.offsetMs).toBe(86_400_000);
        expect(clock.now().toISOString()).toBe("2026-12-18T02:00:00.000Z");
    });

    test("an invalid instant throws", () => {
        expect(() => createBusinessClock("not a time", () => 0)).toThrow(/TEST_CLOCK_AT/);
    });
});

describe("describeClockOffset", () => {
    test("names the offset in the log line when it is not 0", () => {
        const line = describeClockOffset(86_400_000 + 3_600_000);

        expect(line).toContain("offset");
        expect(line).toContain("+90000");
    });

    test("gives no line when the offset is 0", () => {
        expect(describeClockOffset(0)).toBeNull();
    });
});

describe("the module clock", () => {
    // clock.ts reads `TEST_CLOCK_AT` from env.ts when it loads, so a case starts a child process.
    async function run(testClockAt: string): Promise<{ exitCode: number; out: string }> {
        const script = `const { businessNow } = await import(${JSON.stringify(CLOCK_PATH)}); console.log("NOW=" + businessNow().toISOString());`;
        const merged: Record<string, string | undefined> = { ...process.env, NODE_ENV: "test", DEPLOYMENT_STAGE: "test", TEST_CLOCK_AT: testClockAt };
        const childEnv = Object.fromEntries(Object.entries(merged).filter((entry): entry is [string, string] => entry[1] !== undefined));
        const child = Bun.spawn([process.execPath, "-e", script], { cwd: tmpdir(), env: childEnv, stdout: "pipe", stderr: "pipe" });
        const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
        return { exitCode: await child.exited, out: out + err };
    }

    test("AC30: with `TEST_CLOCK_AT` the process reads the test time, and the start logs the offset", async () => {
        const target = Date.now() + 365 * 86_400_000;
        const result = await run(new Date(target).toISOString());

        expect(result.exitCode).toBe(0);
        const read = Date.parse(/NOW=(\S+)/.exec(result.out)?.[1] ?? "");
        expect(read - target).toBeGreaterThanOrEqual(0);
        expect(read - target).toBeLessThan(30_000);
        expect(result.out).toContain("offset");
    });

    test("an empty `TEST_CLOCK_AT` reads the real time and logs no offset line", async () => {
        const before = Date.now();
        const result = await run("");

        expect(result.exitCode).toBe(0);
        const read = Date.parse(/NOW=(\S+)/.exec(result.out)?.[1] ?? "");
        expect(read - before).toBeLessThan(30_000);
        expect(result.out).not.toContain("offset");
    });
});
