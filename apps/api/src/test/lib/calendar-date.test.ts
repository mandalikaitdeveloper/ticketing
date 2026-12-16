import { describe, expect, test } from "bun:test";
import { addCalendarDays, calendarDateRange, fromCalendarDate, toCalendarDate } from "../../lib/calendar-date.js";

// The mapping uses UTC parts only (ADR 0017 decision 2, holiday AB6). Run this file with TZ=America/Los_Angeles:
// a local formatter would show 24 Dec for the Prisma value of 25 Dec.
describe("toCalendarDate and fromCalendarDate", () => {
    test("the Prisma value of 25 Dec 2026 (00:00 UTC) gives 2026-12-25 under the zone of the process", () => {
        expect(toCalendarDate(new Date("2026-12-25T00:00:00.000Z"))).toBe("2026-12-25");
    });

    test("fromCalendarDate gives the value back at 00:00 UTC", () => {
        expect(fromCalendarDate("2026-12-25").toISOString()).toBe("2026-12-25T00:00:00.000Z");
    });

    test.each(["2026-12-25", "2027-01-01", "2028-02-29", "2026-12-31"])("%s survives the round trip", (text) => {
        expect(toCalendarDate(fromCalendarDate(text))).toBe(text);
    });

    test.each(["2027-02-30", "25-12-2026", "2026-12-25T00:00:00Z", "", "2026-1-5"])("fromCalendarDate refuses %j", (text) => {
        expect(() => fromCalendarDate(text)).toThrow(RangeError);
    });

    test("toCalendarDate refuses an invalid Date", () => {
        expect(() => toCalendarDate(new Date("not a date"))).toThrow(RangeError);
    });
});

describe("addCalendarDays and calendarDateRange", () => {
    test("addCalendarDays crosses a month and a year", () => {
        expect(addCalendarDays("2026-12-30", 3)).toBe("2027-01-02");
        expect(addCalendarDays("2027-03-01", -1)).toBe("2027-02-28");
    });

    test("calendarDateRange gives every date from start to end, earliest first", () => {
        expect(calendarDateRange("2026-12-24", "2026-12-26")).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
    });

    test("calendarDateRange of one date gives that date", () => {
        expect(calendarDateRange("2026-12-25", "2026-12-25")).toEqual(["2026-12-25"]);
    });

    test("calendarDateRange of 14 dates over a month end gives 14 entries", () => {
        const range = calendarDateRange("2026-12-25", "2027-01-07");
        expect(range).toHaveLength(14);
        expect(range[0]).toBe("2026-12-25");
        expect(range[13]).toBe("2027-01-07");
    });

    test("calendarDateRange gives an empty list when the end is before the start", () => {
        expect(calendarDateRange("2026-12-26", "2026-12-25")).toEqual([]);
    });
});
