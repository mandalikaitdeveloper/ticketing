import { env } from "../config/env.js";
import { logger } from "./logger.js";

/**
 * The business clock (ADR 0021 decision 4, BR22). A ticket service or a ticket job reads "now" here by default, for every
 * time that decides a ticket rule. Six sites keep `new Date()` on purpose; ADR 0021 → Exceptions names each one with its reason.
 * The offset between the test time and the real time is fixed when the clock is created, so the test time keeps running.
 * Sessions, tokens, rate limits, links, and the `created_at` defaults of the database keep the real clock.
 */
export type BusinessClock = { readonly offsetMs: number; now(): Date };

/** `testClockAt` is empty or an ISO 8601 instant (env.ts checks it). `realNow` is injected for a unit test. */
export function createBusinessClock(testClockAt: string, realNow: () => number = Date.now): BusinessClock {
    let offsetMs = 0;
    if (testClockAt !== "") {
        const target = Date.parse(testClockAt);
        if (Number.isNaN(target)) throw new Error("TEST_CLOCK_AT is not a valid instant");
        offsetMs = target - realNow();
    }
    return { offsetMs, now: () => new Date(realNow() + offsetMs) };
}

/** The start log line, or null when the clock runs on the real time. A test server shows the shift in its log. */
export function describeClockOffset(offsetMs: number): string | null {
    if (offsetMs === 0) return null;
    return `Business clock offset ${offsetMs > 0 ? "+" : ""}${Math.round(offsetMs / 1000)}s from the real time (TEST_CLOCK_AT)`;
}

const clock = createBusinessClock(env.TEST_CLOCK_AT);
const line = describeClockOffset(clock.offsetMs);
if (line !== null) logger.warn(line);

/** The current business time. The default `now` of every ticket service and ticket job. */
export const businessNow = (): Date => clock.now();
