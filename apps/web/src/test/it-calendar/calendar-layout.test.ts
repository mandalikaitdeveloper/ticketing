import { describe, expect, test } from "vitest";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { MONTH_LANE_CAP, buildWeeks, entriesOnDay, sortEntries } from "@/features/it-calendar/components/calendar-layout";

const entry = (title: string, start: string, end: string, over: Partial<ResponseCalendarEntryDTO> = {}): ResponseCalendarEntryDTO => ({
    title,
    department: null,
    assignee: { id: "11111111-1111-4111-8111-111111111111", name: "Rani Pratama" },
    helpers: [],
    label: "scheduled",
    start_date: start,
    end_date: end,
    can_open: false,
    detail: null,
    ...over,
});

const MONTH = { from: "2026-12-28", to: "2027-01-31" };

describe("sortEntries", () => {
    test("earlier start first, then the longer bar, then the title", () => {
        const sorted = sortEntries([
            entry("B", "2027-01-12", "2027-01-12"),
            entry("Z short", "2027-01-11", "2027-01-11"),
            entry("A long", "2027-01-11", "2027-01-14"),
            entry("M short", "2027-01-11", "2027-01-11"),
        ]);
        expect(sorted.map((item) => item.title)).toEqual(["A long", "M short", "Z short", "B"]);
    });
});

describe("buildWeeks", () => {
    test("a month window of 35 days gives five rows that start on Monday", () => {
        const weeks = buildWeeks([], MONTH, MONTH_LANE_CAP);
        expect(weeks).toHaveLength(5);
        expect(weeks[0]?.days).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
        expect(weeks[4]?.days[6]).toBe("2027-01-31");
    });

    test("a one-week bar covers its columns in lane 0", () => {
        const week = buildWeeks([entry("Printer", "2027-01-11", "2027-01-13")], MONTH, MONTH_LANE_CAP)[2];
        expect(week?.segments).toHaveLength(1);
        expect(week?.segments[0]).toMatchObject({ startCol: 0, endCol: 2, lane: 0, continuesFromPrev: false, continuesToNext: false });
    });

    test("a bar across a week edge continues on the next row (AC34 edge)", () => {
        const weeks = buildWeeks([entry("VPN", "2027-01-14", "2027-01-20")], MONTH, MONTH_LANE_CAP);
        const first = weeks[2]?.segments[0];
        const second = weeks[3]?.segments[0];
        expect(first).toMatchObject({ startCol: 3, endCol: 6, continuesFromPrev: false, continuesToNext: true });
        expect(second).toMatchObject({ startCol: 0, endCol: 2, continuesFromPrev: true, continuesToNext: false });
        expect(first?.key).toBe(second?.key);
    });

    test("five bars on Mon 11 Jan show three and count two as overflow (AC34)", () => {
        const entries = ["A", "B", "C", "D", "E"].map((title) => entry(title, "2027-01-11", "2027-01-11"));
        const week = buildWeeks(entries, MONTH, MONTH_LANE_CAP)[2];
        expect(week?.segments.map((segment) => segment.lane)).toEqual([0, 1, 2]);
        expect(week?.overflow).toEqual([2, 0, 0, 0, 0, 0, 0]);
    });

    test("the week view has no cap", () => {
        const entries = ["A", "B", "C", "D", "E"].map((title) => entry(title, "2027-01-11", "2027-01-11"));
        const week = buildWeeks(entries, { from: "2027-01-11", to: "2027-01-17" }, Number.POSITIVE_INFINITY)[0];
        expect(week?.segments).toHaveLength(5);
        expect(week?.overflow).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    test("a bar keeps one lane for its whole row", () => {
        const entries = [entry("Long", "2027-01-11", "2027-01-15"), entry("Short", "2027-01-11", "2027-01-11"), entry("Later", "2027-01-12", "2027-01-12")];
        const segments = buildWeeks(entries, MONTH, MONTH_LANE_CAP)[2]?.segments ?? [];
        const lane = (title: string) => segments.find((segment) => segment.entry.title === title)?.lane;
        expect(lane("Long")).toBe(0);
        expect(lane("Short")).toBe(1);
        expect(lane("Later")).toBe(1);
    });

    test("a bar outside the window is left out", () => {
        const weeks = buildWeeks([entry("Old", "2026-11-01", "2026-11-05")], MONTH, MONTH_LANE_CAP);
        expect(weeks.every((week) => week.segments.length === 0)).toBe(true);
    });
});

describe("entriesOnDay", () => {
    test("lists every bar of a day in grid order, with no cap", () => {
        const entries = ["A", "B", "C", "D", "E"].map((title) => entry(title, "2027-01-11", "2027-01-11"));
        entries.push(entry("Other day", "2027-01-12", "2027-01-12"), entry("Spans", "2027-01-08", "2027-01-12"));
        expect(entriesOnDay(entries, "2027-01-11").map((item) => item.title)).toEqual(["Spans", "A", "B", "C", "D", "E"]);
    });
});
