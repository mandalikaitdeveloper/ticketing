import { describe, expect, test } from "vitest";
import {
    daysBetween,
    formatDateRange,
    formatDayTitle,
    formatPeriod,
    weekdayLabels,
} from "@/features/it-calendar/it-calendar.dates";

describe("formatPeriod", () => {
    test("month shows the month name and the year", () => {
        expect(formatPeriod("month", "2027-01-13")).toBe("Januari 2027");
        expect(formatPeriod("month", "2027-05-01")).toBe("Mei 2027");
    });

    test("week shows the Monday to Sunday range", () => {
        expect(formatPeriod("week", "2027-01-13")).toBe("11–17 Jan 2027");
        expect(formatPeriod("week", "2027-01-30")).toBe("25–31 Jan 2027");
    });

    test("a week across two months or two years names both", () => {
        expect(formatPeriod("week", "2027-02-02")).toBe("1–7 Feb 2027");
        expect(formatPeriod("week", "2027-03-31")).toBe("29 Mar – 4 Apr 2027");
        expect(formatPeriod("week", "2026-12-31")).toBe("28 Des 2026 – 3 Jan 2027");
    });
});

describe("formatDateRange", () => {
    test("one date when both ends are equal", () => {
        expect(formatDateRange("2027-01-11", "2027-01-11")).toBe("11 Jan 2027");
    });

    test("a range inside one month", () => {
        expect(formatDateRange("2027-01-11", "2027-01-15")).toBe("11–15 Jan 2027");
    });

    test("a range across months and across years", () => {
        expect(formatDateRange("2027-01-30", "2027-02-02")).toBe("30 Jan – 2 Feb 2027");
        expect(formatDateRange("2026-12-30", "2027-01-02")).toBe("30 Des 2026 – 2 Jan 2027");
    });
});

describe("formatDayTitle", () => {
    test("names the weekday, the day, the month, and the year", () => {
        expect(formatDayTitle("2027-01-11")).toBe("Senin, 11 Januari 2027");
        expect(formatDayTitle("2027-01-17")).toBe("Minggu, 17 Januari 2027");
    });
});

describe("weekdayLabels and daysBetween", () => {
    test("the week starts on Monday", () => {
        expect(weekdayLabels).toEqual(["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]);
    });

    test("daysBetween counts whole days", () => {
        expect(daysBetween("2027-01-11", "2027-01-15")).toBe(4);
        expect(daysBetween("2027-01-15", "2027-01-11")).toBe(-4);
    });
});
