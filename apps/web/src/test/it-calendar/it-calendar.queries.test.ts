import { describe, expect, test } from "vitest";
import { IT_CALENDAR_KEY, calendarEntriesParams, calendarQueries } from "@/features/it-calendar/it-calendar.queries";
import { calendarWindow, shiftCalendarDate, todayJakarta } from "@/features/it-calendar/it-calendar.dates";

describe("calendarWindow", () => {
    test("month of 13 Jan 2027 runs 2026-12-28 to 2027-01-31 (35 days)", () => {
        expect(calendarWindow("month", "2027-01-13")).toEqual({ from: "2026-12-28", to: "2027-01-31" });
    });

    test("month of March 2027 runs 2027-03-01 to 2027-04-04 (35 days)", () => {
        expect(calendarWindow("month", "2027-03-15")).toEqual({ from: "2027-03-01", to: "2027-04-04" });
    });

    test("month of August 2027 runs 2027-07-26 to 2027-09-05 (42 days)", () => {
        expect(calendarWindow("month", "2027-08-10")).toEqual({ from: "2027-07-26", to: "2027-09-05" });
    });

    test("week of 13 Jan 2027 runs Monday 11 to Sunday 17", () => {
        expect(calendarWindow("week", "2027-01-13")).toEqual({ from: "2027-01-11", to: "2027-01-17" });
    });

    test("a Sunday belongs to the week that ends on it", () => {
        expect(calendarWindow("week", "2027-01-17")).toEqual({ from: "2027-01-11", to: "2027-01-17" });
    });
});

describe("shiftCalendarDate", () => {
    test("moves a week by 7 days and a month by one month, clamping the day", () => {
        expect(shiftCalendarDate("week", "2027-01-13", 1)).toBe("2027-01-20");
        expect(shiftCalendarDate("week", "2027-01-03", -1)).toBe("2026-12-27");
        expect(shiftCalendarDate("month", "2027-01-31", 1)).toBe("2027-02-28");
        expect(shiftCalendarDate("month", "2027-01-13", -1)).toBe("2026-12-13");
    });
});

describe("todayJakarta", () => {
    test("uses the Asia/Jakarta day, not the UTC day", () => {
        expect(todayJakarta(new Date("2027-01-12T20:00:00Z"))).toBe("2027-01-13");
        expect(todayJakarta(new Date("2027-01-13T16:59:00Z"))).toBe("2027-01-13");
    });
});

describe("calendarEntriesParams", () => {
    test("adds the window to the filters and omits an empty filter", () => {
        expect(calendarEntriesParams({ view: "week", date: "2027-01-13", staff_id: "11111111-1111-4111-8111-111111111111" })).toEqual({
            from: "2027-01-11",
            to: "2027-01-17",
            staff_id: "11111111-1111-4111-8111-111111111111",
        });
    });
});

describe("calendarQueries", () => {
    test("keys are namespaced and carry the params", () => {
        const params = { from: "2027-01-11", to: "2027-01-17" };
        expect(calendarQueries.entries(params).queryKey).toEqual([IT_CALENDAR_KEY, "entries", params]);
        expect(calendarQueries.itStaff().queryKey).toEqual([IT_CALENDAR_KEY, "it-staff"]);
    });

    test("entries stay fresh for 60 s and the staff options for 5 min", () => {
        expect(calendarQueries.entries({ from: "2027-01-11", to: "2027-01-17" }).staleTime).toBe(60_000);
        expect(calendarQueries.itStaff().staleTime).toBe(300_000);
    });
});
