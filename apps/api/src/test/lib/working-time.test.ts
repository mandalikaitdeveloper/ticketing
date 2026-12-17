import { describe, expect, test } from "bun:test";
import {
    WORKING_TIME_ZONE, addWorkingDays, isWeekday, jakartaDayStart, jakartaToday, proposeTarget, shiftTarget, workingDayPredicate, type CalendarDay,
} from "../../lib/working-time.js";

// Every case passes a fixed `from`: no clock mock (ADR 0015). Asia/Jakarta is UTC+7 all year, so 10.00 WIB is 03.00Z.
const wib = (iso: string): Date => new Date(`${iso}+07:00`);
const at = (date: Date): string => date.toISOString();

describe("proposeTarget: the worked examples of ADR 0015", () => {
    test("AC20: Monday 10.00 with 8, 24, and 48 hours gives Monday 18.00, Tuesday 10.00, Wednesday 10.00", () => {
        const from = wib("2027-01-11T10:00:00");

        expect(at(proposeTarget(from, 8))).toBe(at(wib("2027-01-11T18:00:00")));
        expect(at(proposeTarget(from, 24))).toBe(at(wib("2027-01-12T10:00:00")));
        expect(at(proposeTarget(from, 48))).toBe(at(wib("2027-01-13T10:00:00")));
    });

    test("AC23: Friday 10.00 with 24 and 48 hours both give Monday 10.00", () => {
        const from = wib("2027-01-15T10:00:00");

        expect(at(proposeTarget(from, 24))).toBe(at(wib("2027-01-18T10:00:00")));
        expect(at(proposeTarget(from, 48))).toBe(at(wib("2027-01-18T10:00:00")));
    });

    test("AC24: Friday 20.00 with 8 hours gives Monday 04.00 (the night counts)", () => {
        expect(at(proposeTarget(wib("2027-01-15T20:00:00"), 8))).toBe(at(wib("2027-01-18T04:00:00")));
    });

    test("AC25: 15 Jan 2027 17.30 UTC is Saturday in Asia/Jakarta, so 8 hours give Monday 08.30", () => {
        const from = new Date("2027-01-15T17:30:00Z");

        expect(at(proposeTarget(from, 8))).toBe(at(wib("2027-01-18T08:30:00")));
    });

    test("AC26: Wednesday 23 Dec 2026 with 48 hours gives Friday 25 Dec 2026 (no holiday list)", () => {
        expect(at(proposeTarget(wib("2026-12-23T10:00:00"), 48))).toBe(at(wib("2026-12-25T10:00:00")));
    });

    test("a result that lands on Sunday moves to Monday at the same time of day", () => {
        expect(at(proposeTarget(wib("2027-01-14T09:15:00"), 72))).toBe(at(wib("2027-01-18T09:15:00")));
    });

    test("the boundary: 1 hour and 720 hours are valid", () => {
        const from = wib("2027-01-11T10:00:00");

        expect(at(proposeTarget(from, 1))).toBe(at(wib("2027-01-11T11:00:00")));
        // 720 hours = 30 days, so Mon 11 Jan + 30 days = Wed 10 Feb 2027 10.00.
        expect(at(proposeTarget(from, 720))).toBe(at(wib("2027-02-10T10:00:00")));
    });
});

describe("proposeTarget: the day predicate (the S8 case)", () => {
    test("a custom predicate skips more days: a holiday on Tuesday moves the result to Wednesday", () => {
        const tuesday = (day: CalendarDay) => !(day.year === 2027 && day.month === 1 && day.day === 12);
        const holidayAware = (day: CalendarDay) => isWeekday(day) && tuesday(day);

        expect(at(proposeTarget(wib("2027-01-11T10:00:00"), 24, holidayAware))).toBe(at(wib("2027-01-13T10:00:00")));
    });

    test("the predicate gets the calendar day of Asia/Jakarta, not of UTC", () => {
        const seen: CalendarDay[] = [];
        // 15 Jan 17:30Z + 8 hours = 16 Jan 01:30Z = 16 Jan 08:30 WIB (Saturday). The first day given to the predicate is 16 Jan.
        proposeTarget(new Date("2027-01-15T17:30:00Z"), 8, (day) => {
            seen.push(day);
            return isWeekday(day);
        });

        expect(seen[0]).toEqual({ year: 2027, month: 1, day: 16 });
    });

    test("throws after 366 steps for a predicate that is never true", () => {
        expect(() => proposeTarget(wib("2027-01-11T10:00:00"), 8, () => false)).toThrow(/366/);
    });
});

describe("jakartaToday (ADR 0017 decision 5)", () => {
    test("31 Dec 2026 17:30 UTC is 1 Jan 2027 in Asia/Jakarta", () => {
        expect(jakartaToday(new Date("2026-12-31T17:30:00Z"))).toBe("2027-01-01");
    });

    test("31 Dec 2026 16:59 UTC is still 31 Dec 2026", () => {
        expect(jakartaToday(new Date("2026-12-31T16:59:00Z"))).toBe("2026-12-31");
    });

    test("pads a one-digit month and day", () => {
        expect(jakartaToday(wib("2027-03-05T10:00:00"))).toBe("2027-03-05");
    });

    test("throws for an invalid date", () => {
        expect(() => jakartaToday(new Date("not a date"))).toThrow(RangeError);
    });

    test("AC14: Tue 5 Jan 2027 16:30 UTC is 5 Jan, and 17:30 UTC is 6 Jan", () => {
        expect(jakartaToday(new Date("2027-01-05T16:30:00Z"))).toBe("2027-01-05");
        expect(jakartaToday(new Date("2027-01-05T17:30:00Z"))).toBe("2027-01-06");
    });

    test("31 Dec 2026 17:00 UTC is 1 Jan 2027 (the year edge, the first instant of the day)", () => {
        expect(jakartaToday(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
    });
});

describe("jakartaDayStart (S11, the UTC bound of a calendar day)", () => {
    test("the first instant of 5 Jan 2027 in Asia/Jakarta is 4 Jan 17:00 UTC", () => {
        expect(at(jakartaDayStart("2027-01-05"))).toBe("2027-01-04T17:00:00.000Z");
    });

    test("crosses the year edge", () => {
        expect(at(jakartaDayStart("2027-01-01"))).toBe("2026-12-31T17:00:00.000Z");
    });

    test("is the inverse of jakartaToday at the edge of the day", () => {
        const start = jakartaDayStart("2027-02-28");
        expect(jakartaToday(start)).toBe("2027-02-28");
        expect(jakartaToday(new Date(start.getTime() - 1))).toBe("2027-02-27");
    });

    test("throws RangeError for a value that is not a real calendar date", () => {
        expect(() => jakartaDayStart("2027-02-30")).toThrow(RangeError);
        expect(() => jakartaDayStart("2027-1-5")).toThrow(RangeError);
        expect(() => jakartaDayStart("2027-01-01T00:00:00Z")).toThrow(RangeError);
    });
});

describe("workingDayPredicate (ADR 0017 decision 3)", () => {
    const isWorking = workingDayPredicate(new Set(["2026-12-25"]));

    test("is false for the holiday 25 Dec 2026 (Friday)", () => {
        expect(isWorking({ year: 2026, month: 12, day: 25 })).toBe(false);
    });

    test("is true for Wednesday 23 Dec 2026", () => {
        expect(isWorking({ year: 2026, month: 12, day: 23 })).toBe(true);
    });

    test("is false for Saturday 26 Dec 2026", () => {
        expect(isWorking({ year: 2026, month: 12, day: 26 })).toBe(false);
    });

    test("pads a one-digit month and day when it looks the date up", () => {
        const january = workingDayPredicate(new Set(["2027-01-04"]));

        expect(january({ year: 2027, month: 1, day: 4 })).toBe(false);
        expect(january({ year: 2027, month: 1, day: 5 })).toBe(true);
    });

    test("an empty set behaves as isWeekday", () => {
        const none = workingDayPredicate(new Set());

        expect(none({ year: 2027, month: 1, day: 15 })).toBe(true);
        expect(none({ year: 2027, month: 1, day: 16 })).toBe(false);
    });
});

describe("proposeTarget with holidays: the five worked examples of ADR 0017", () => {
    test("holiday AC15: Wed 23 Dec 10:00, low (48), holidays 24 and 25 Dec gives Mon 28 Dec 10:00", () => {
        const isWorking = workingDayPredicate(new Set(["2026-12-24", "2026-12-25"]));

        expect(at(proposeTarget(wib("2026-12-23T10:00:00"), 48, isWorking))).toBe(at(wib("2026-12-28T10:00:00")));
    });

    test("holiday AC17: Thu 24 Dec 10:00, high (8), holidays 24 and 25 Dec gives Mon 28 Dec 18:00", () => {
        const isWorking = workingDayPredicate(new Set(["2026-12-24", "2026-12-25"]));

        expect(at(proposeTarget(wib("2026-12-24T10:00:00"), 8, isWorking))).toBe(at(wib("2026-12-28T18:00:00")));
    });

    test("holiday AC18: Thu 31 Dec 10:00, medium (24), holiday 1 Jan 2027 gives Mon 4 Jan 10:00", () => {
        const isWorking = workingDayPredicate(new Set(["2027-01-01"]));

        expect(at(proposeTarget(wib("2026-12-31T10:00:00"), 24, isWorking))).toBe(at(wib("2027-01-04T10:00:00")));
    });

    test("holiday AC16: Fri 15 Jan 2027 20:00, high (8), holiday 18 Jan gives Tue 19 Jan 04:00", () => {
        const isWorking = workingDayPredicate(new Set(["2027-01-18"]));

        expect(at(proposeTarget(wib("2027-01-15T20:00:00"), 8, isWorking))).toBe(at(wib("2027-01-19T04:00:00")));
    });

    test("holiday AC11: a holiday on Saturday 16 Jan changes nothing: Fri 15 Jan 10:00, medium (24) gives Mon 18 Jan 10:00", () => {
        const isWorking = workingDayPredicate(new Set(["2027-01-16"]));

        expect(at(proposeTarget(wib("2027-01-15T10:00:00"), 24, isWorking))).toBe(at(wib("2027-01-18T10:00:00")));
    });

    test("a predicate that is never true reaches the guard of ADR 0015", () => {
        const everyDay = new Set(Array.from({ length: 800 }, (_, index) => new Date(Date.UTC(2027, 0, 1 + index)).toISOString().slice(0, 10)));

        expect(() => proposeTarget(wib("2027-01-11T10:00:00"), 8, workingDayPredicate(everyDay))).toThrow(/366/);
    });
});

describe("isWeekday", () => {
    test.each([
        [{ year: 2027, month: 1, day: 11 }, true],
        [{ year: 2027, month: 1, day: 15 }, true],
        [{ year: 2027, month: 1, day: 16 }, false],
        [{ year: 2027, month: 1, day: 17 }, false],
        [{ year: 2028, month: 2, day: 29 }, true],
    ] satisfies [CalendarDay, boolean][])("%o gives %p", (day, expected) => {
        expect(isWeekday(day)).toBe(expected);
    });
});

describe("proposeTarget: input guard", () => {
    test.each([0, -1, 721, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("throws for %p hours", (hours) => {
        expect(() => proposeTarget(wib("2027-01-11T10:00:00"), hours)).toThrow(RangeError);
    });

    test("throws for an invalid date", () => {
        expect(() => proposeTarget(new Date("not a date"), 8)).toThrow(RangeError);
    });

    test("keeps the zone in one constant", () => {
        expect(WORKING_TIME_ZONE).toBe("Asia/Jakarta");
    });
});

const holidays = (...dates: string[]) => workingDayPredicate(new Set(dates));

describe("addWorkingDays (S6 T9, BR22)", () => {
    test("AC51: Monday 11 Jan 2027 10.00 plus 5 working days gives Monday 18 Jan 10.00", () => {
        expect(at(addWorkingDays(wib("2027-01-11T10:00:00"), 5))).toBe(at(wib("2027-01-18T10:00:00")));
    });

    test("AC52: Friday 15 Jan and Saturday 16 Jan 2027 both give Friday 22 Jan 10.00", () => {
        expect(at(addWorkingDays(wib("2027-01-15T10:00:00"), 5))).toBe(at(wib("2027-01-22T10:00:00")));
        expect(at(addWorkingDays(wib("2027-01-16T10:00:00"), 5))).toBe(at(wib("2027-01-22T10:00:00")));
    });

    test("AC54: Wednesday 13 Jan 10.00 gives Wednesday 20 Jan 10.00", () => {
        expect(at(addWorkingDays(wib("2027-01-13T10:00:00"), 5))).toBe(at(wib("2027-01-20T10:00:00")));
    });

    test("AC53: with the holidays 24 and 25 Dec 2026, Wed 23 Dec 10.00 gives Fri 1 Jan 2027 10.00; with 1 Jan too, Mon 4 Jan 10.00", () => {
        const from = wib("2026-12-23T10:00:00");

        expect(at(addWorkingDays(from, 5, holidays("2026-12-24", "2026-12-25")))).toBe(at(wib("2027-01-01T10:00:00")));
        expect(at(addWorkingDays(from, 5, holidays("2026-12-24", "2026-12-25", "2027-01-01")))).toBe(at(wib("2027-01-04T10:00:00")));
    });

    test("HK-05 shape: Monday 21 Dec 2026 with the holidays 24 and 25 Dec gives Wednesday 30 Dec 2026", () => {
        expect(at(addWorkingDays(wib("2026-12-21T10:00:00"), 5, holidays("2026-12-24", "2026-12-25")))).toBe(at(wib("2026-12-30T10:00:00")));
    });

    test("the day of `from` in Asia/Jakarta decides: 15 Jan 2027 17.30 UTC is Saturday, so the count gives Friday 22 Jan 00.30 WIB", () => {
        expect(at(addWorkingDays(new Date("2027-01-15T17:30:00Z"), 5))).toBe(at(wib("2027-01-22T00:30:00")));
    });

    test("a predicate that is never true throws after 366 steps", () => {
        expect(() => addWorkingDays(wib("2027-01-11T10:00:00"), 5, () => false)).toThrow(Error);
    });

    test.each([0, -1, 1.5, Number.NaN])("throws RangeError for %p days", (days) => {
        expect(() => addWorkingDays(wib("2027-01-11T10:00:00"), days)).toThrow(RangeError);
    });

    test("throws RangeError for an invalid date", () => {
        expect(() => addWorkingDays(new Date("not a date"), 5)).toThrow(RangeError);
    });
});

describe("shiftTarget (S6 T9, BR13)", () => {
    const HOUR = 3_600_000;

    test("AC32: Tuesday 12 Jan 18.00 plus 48 hours gives Thursday 14 Jan 18.00", () => {
        expect(at(shiftTarget(wib("2027-01-12T18:00:00"), 48 * HOUR))).toBe(at(wib("2027-01-14T18:00:00")));
    });

    test("AC33: Friday 15 Jan 16.00 plus 24 hours gives Monday 18 Jan 16.00; with the holiday Monday 18 Jan it gives Tuesday 19 Jan 16.00", () => {
        const target = wib("2027-01-15T16:00:00");

        expect(at(shiftTarget(target, 24 * HOUR))).toBe(at(wib("2027-01-18T16:00:00")));
        expect(at(shiftTarget(target, 24 * HOUR, holidays("2027-01-18")))).toBe(at(wib("2027-01-19T16:00:00")));
    });

    test("AC34: two shifts in a row: Thursday 21 Jan 10.00 plus 24 hours, then plus 72 hours, gives Monday 25 Jan 10.00", () => {
        const first = shiftTarget(wib("2027-01-20T10:00:00"), 24 * HOUR);
        expect(at(first)).toBe(at(wib("2027-01-21T10:00:00")));
        expect(at(shiftTarget(first, 72 * HOUR))).toBe(at(wib("2027-01-25T10:00:00")));
    });

    test("AC35, AB18: Friday 15 Jan 00.30 WIB plus 24 hours gives Monday 18 Jan 00.30 (the weekday of Asia/Jakarta, not of UTC)", () => {
        expect(at(shiftTarget(wib("2027-01-15T00:30:00"), 24 * HOUR))).toBe(at(wib("2027-01-18T00:30:00")));
    });

    test("a wait of zero keeps a target on a working day", () => {
        expect(at(shiftTarget(wib("2027-01-12T18:00:00"), 0))).toBe(at(wib("2027-01-12T18:00:00")));
    });

    test.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("throws RangeError for a wait of %p", (wait) => {
        expect(() => shiftTarget(wib("2027-01-12T18:00:00"), wait)).toThrow(RangeError);
    });

    test("throws RangeError for an invalid target date, and Error for a predicate that is never true", () => {
        expect(() => shiftTarget(new Date("not a date"), HOUR)).toThrow(RangeError);
        expect(() => shiftTarget(wib("2027-01-12T18:00:00"), HOUR, () => false)).toThrow(Error);
    });
});
