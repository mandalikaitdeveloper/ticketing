import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
    holidayDateLabel, holidayShortDateLabel, holidayYearOptions, missingYearMessage,
} from "@/features/holiday/holiday.labels";

describe("holidayDateLabel", () => {
    test("shows the weekday and the date in Indonesian", () => {
        expect(holidayDateLabel("2026-12-25")).toBe("Jumat, 25 Des 2026");
        expect(holidayDateLabel("2027-03-01")).toBe("Senin, 1 Mar 2027");
    });

    test("adds (akhir pekan) on a Saturday and on a Sunday", () => {
        expect(holidayDateLabel("2027-01-16")).toMatch(/\(akhir pekan\)$/);
        expect(holidayDateLabel("2027-01-17")).toBe("Minggu, 17 Jan 2027 (akhir pekan)");
    });

    test("adds nothing on a weekday", () => {
        expect(holidayDateLabel("2027-01-15")).not.toContain("akhir pekan");
    });

    test("the weekday does not depend on the zone of the runtime", () => {
        const source = readFileSync(new URL("../../features/holiday/holiday.labels.ts", import.meta.url), "utf8");
        expect(source).not.toMatch(/new Date\(/);
        expect(source).not.toMatch(/parseISO|date-fns/);
    });
});

describe("holidayShortDateLabel", () => {
    test("shows the date without the weekday", () => {
        expect(holidayShortDateLabel("2026-12-25")).toBe("25 Des 2026");
    });
});

describe("missingYearMessage", () => {
    const years = [2026, 2027, 2028, 2029];

    test("names the current year without the start hint", () => {
        expect(missingYearMessage(2027, years)).toBe("Hari libur tahun 2027 belum diisi.");
    });

    test("names another missing year with the start hint", () => {
        expect(missingYearMessage(2028, years)).toBe("Hari libur tahun 2028 belum diisi. Isi sebelum tahun itu dimulai.");
    });
});

describe("holidayYearOptions", () => {
    test("maps the server years to select options", () => {
        expect(holidayYearOptions([2026, 2027])).toEqual([
            { value: 2026, label: "2026" },
            { value: 2027, label: "2027" },
        ]);
    });
});
