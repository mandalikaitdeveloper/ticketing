import { describe, expect, test } from "bun:test";
import { barTouchesWindow, calendarBar, type CalendarFacts } from "../../modules/application/it-calendar/it-calendar.utils.js";
import { targetMark } from "../../modules/application/ticket/ticket.utils.js";

// Pure tests: `now` is an argument, no clock mock (ADR 0015). Asia/Jakarta is UTC+7, so a wib() time is a fixed instant.
const wib = (iso: string): Date => new Date(`${iso}+07:00`);
// README → Acceptance criteria: "now" is Wed 13 Jan 2027 10:00.
const NOW = wib("2027-01-13T10:00:00");

const facts = (overrides: Partial<CalendarFacts>): CalendarFacts => ({
    status: "new", assigned: true, target_at: null, planned_start_at: null, assigned_at: null, started_at: null, resolved_at: null, ...overrides,
});

// The fixture tickets TKT-1 to TKT-9 of the README.
const TKT = {
    1: facts({ status: "new", assigned_at: wib("2027-01-11T09:00:00"), target_at: wib("2027-01-15T17:00:00") }),
    2: facts({ status: "in_progress", started_at: wib("2027-01-05T08:00:00"), target_at: wib("2027-01-08T17:00:00") }),
    3: facts({ status: "waiting_requester", started_at: wib("2027-01-07T09:00:00"), target_at: wib("2027-01-19T17:00:00") }),
    4: facts({ status: "resolved", started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-06T15:00:00"), target_at: wib("2027-01-08T17:00:00") }),
    5: facts({ status: "closed", started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-05T11:00:00"), target_at: wib("2027-01-08T17:00:00") }),
    6: facts({ status: "new", assigned: false }),
    7: facts({ status: "rejected", assigned: false }),
    8: facts({ status: "cancelled", assigned: false }),
    9: facts({ status: "closed", started_at: null, resolved_at: null, target_at: wib("2027-01-08T17:00:00"), assigned_at: wib("2027-01-04T09:00:00") }),
};

describe("calendarBar: labels and 'not shown' (BR3, AC4, AC5)", () => {
    test("AC4: TKT-1 to TKT-5 show with the label of the fixture table", () => {
        expect(calendarBar(TKT[1], NOW)?.label).toBe("scheduled");
        expect(calendarBar(TKT[2], NOW)?.label).toBe("in_progress");
        expect(calendarBar(TKT[3], NOW)?.label).toBe("waiting_requester");
        expect(calendarBar(TKT[4], NOW)?.label).toBe("done");
        expect(calendarBar(TKT[5], NOW)?.label).toBe("done");
    });

    test("AC5: TKT-6 (new, no assignee), TKT-7 (rejected), TKT-8 (cancelled), TKT-9 (closed without a resolve) are not shown", () => {
        for (const key of [6, 7, 8, 9] as const) expect(calendarBar(TKT[key], NOW)).toBeNull();
    });
});

describe("calendarBar: the bar days (BR4 to BR7, AC6 to AC14)", () => {
    test("AC6: TKT-1 is 11 to 15 Jan", () => {
        expect(calendarBar(TKT[1], NOW)).toMatchObject({ start_date: "2027-01-11", end_date: "2027-01-15", is_overdue: false });
    });

    test("AC7: a reassign moves the start to the latest assignment: 12 to 15 Jan", () => {
        const reassigned = facts({ assigned_at: wib("2027-01-12T14:00:00"), target_at: wib("2027-01-15T17:00:00") });

        expect(calendarBar(reassigned, NOW)).toMatchObject({ label: "scheduled", start_date: "2027-01-12", end_date: "2027-01-15" });
    });

    test("AC8: an overdue new ticket ends today: 4 to 13 Jan", () => {
        const overdue = facts({ assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-07T17:00:00") });

        expect(calendarBar(overdue, NOW)).toMatchObject({ label: "scheduled", start_date: "2027-01-04", end_date: "2027-01-13", is_overdue: true });
    });

    test("AC9: TKT-2 is overdue and ends today: 5 to 13 Jan, not 5 to 8 Jan", () => {
        expect(calendarBar(TKT[2], NOW)).toMatchObject({ start_date: "2027-01-05", end_date: "2027-01-13", is_overdue: true });
    });

    test("AC10: TKT-3 is 7 to 19 Jan", () => {
        expect(calendarBar(TKT[3], NOW)).toMatchObject({ start_date: "2027-01-07", end_date: "2027-01-19", is_overdue: false });
    });

    test("AC11: a waiting ticket is never overdue: 4 to 8 Jan, although the stored target is past", () => {
        const waiting = facts({ status: "waiting_requester", started_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00") });

        expect(calendarBar(waiting, NOW)).toMatchObject({ label: "waiting_requester", start_date: "2027-01-04", end_date: "2027-01-08", is_overdue: false });
    });

    test("AC12: TKT-4 is 4 to 6 Jan", () => {
        expect(calendarBar(TKT[4], NOW)).toMatchObject({ start_date: "2027-01-04", end_date: "2027-01-06" });
    });

    test("TKT-5 (closed after a resolve) is 4 to 5 Jan", () => {
        expect(calendarBar(TKT[5], NOW)).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-05" });
    });

    test("AC13: a reopened and resolved-again ticket keeps the first start and the last resolve: 4 to 8 Jan", () => {
        const again = facts({ status: "resolved", started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-08T16:00:00"), target_at: wib("2027-01-12T17:00:00") });

        expect(calendarBar(again, NOW)).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-08" });
    });

    test("AC14: the day is the Asia/Jakarta day, not the UTC day", () => {
        const lateEvening = facts({ status: "in_progress", started_at: new Date("2027-01-05T16:30:00Z"), target_at: wib("2027-01-15T17:00:00") });
        const afterMidnight = facts({ status: "in_progress", started_at: new Date("2027-01-05T17:30:00Z"), target_at: wib("2027-01-15T17:00:00") });

        expect(calendarBar(lateEvening, NOW)?.start_date).toBe("2027-01-05");
        expect(calendarBar(afterMidnight, NOW)?.start_date).toBe("2027-01-06");
    });

    test("'today' is the Asia/Jakarta day of now: an overdue bar ends on 14 Jan after 17:00 UTC on 13 Jan", () => {
        const overdue = facts({ status: "in_progress", started_at: wib("2027-01-05T08:00:00"), target_at: wib("2027-01-08T17:00:00") });

        expect(calendarBar(overdue, new Date("2027-01-13T17:30:00Z"))?.end_date).toBe("2027-01-14");
    });

    test("flow step 4: a target before the start gives one day, never a negative bar", () => {
        const odd = facts({ status: "waiting_requester", started_at: wib("2027-01-07T09:00:00"), target_at: wib("2027-01-05T17:00:00") });

        expect(calendarBar(odd, NOW)).toMatchObject({ start_date: "2027-01-07", end_date: "2027-01-07" });
    });

    test("a missing start fact falls back to the latest assignment, and with none the ticket is not shown", () => {
        const noStart = facts({ status: "in_progress", started_at: null, assigned_at: wib("2027-01-06T09:00:00"), target_at: wib("2027-01-15T17:00:00") });
        const nothing = facts({ status: "in_progress", started_at: null, assigned_at: null, target_at: wib("2027-01-15T17:00:00") });

        expect(calendarBar(noStart, NOW)?.start_date).toBe("2027-01-06");
        expect(calendarBar(nothing, NOW)).toBeNull();
    });
});

describe("calendarBar: the overdue mark agrees with the S6 targetMark (ADR 0020 decision 3, A3)", () => {
    const mark = (item: CalendarFacts): boolean =>
        targetMark({ status: item.status, assigned: item.assigned, target_at: item.target_at, resolved_at: item.resolved_at }, NOW) === "overdue";

    test("is_overdue equals targetMark === 'overdue' on every shown fixture", () => {
        for (const key of [1, 2, 3, 4, 5] as const) expect(calendarBar(TKT[key], NOW)?.is_overdue).toBe(mark(TKT[key]));
        const overdueNew = facts({ assigned_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-07T17:00:00") });
        const waiting = facts({ status: "waiting_requester", started_at: wib("2027-01-04T09:00:00"), target_at: wib("2027-01-08T17:00:00") });
        expect(calendarBar(overdueNew, NOW)?.is_overdue).toBe(mark(overdueNew));
        expect(calendarBar(waiting, NOW)?.is_overdue).toBe(mark(waiting));
    });

    test("A3: a resolve after the target is late, a resolve at the target is on time", () => {
        const late = facts({ status: "resolved", started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-09T10:00:00"), target_at: wib("2027-01-08T17:00:00") });
        const onTime = facts({ status: "closed", started_at: wib("2027-01-04T10:00:00"), resolved_at: wib("2027-01-08T17:00:00"), target_at: wib("2027-01-08T17:00:00") });

        expect(calendarBar(late, NOW)?.is_overdue).toBe(true);
        expect(calendarBar(onTime, NOW)?.is_overdue).toBe(false);
        expect(calendarBar(late, NOW)?.is_overdue).toBe(mark(late));
        expect(calendarBar(onTime, NOW)?.is_overdue).toBe(mark(onTime));
    });
});

describe("barTouchesWindow (flow step 5, AC17)", () => {
    test("AC17: 11 to 17 Jan keeps TKT-1 to TKT-3 and drops TKT-4 and TKT-5", () => {
        const touches = (key: 1 | 2 | 3 | 4 | 5): boolean => barTouchesWindow(calendarBar(TKT[key], NOW)!, "2027-01-11", "2027-01-17");

        expect([1, 2, 3, 4, 5].map((key) => touches(key as 1 | 2 | 3 | 4 | 5))).toEqual([true, true, true, false, false]);
    });

    test("both ends of the window count", () => {
        const bar = { start_date: "2027-01-05", end_date: "2027-01-08" };

        expect(barTouchesWindow(bar, "2027-01-08", "2027-01-20")).toBe(true);
        expect(barTouchesWindow(bar, "2027-01-01", "2027-01-05")).toBe(true);
        expect(barTouchesWindow(bar, "2027-01-09", "2027-01-20")).toBe(false);
        expect(barTouchesWindow(bar, "2027-01-01", "2027-01-04")).toBe(false);
    });
});

// ---- Planned start (ADR 0024 decision 6, assignment BR29, BR34, BR35, AC84, AC85, AC91) ----
describe("calendarBar: the planned start", () => {
    const scheduled = (overrides: Partial<CalendarFacts>): CalendarFacts =>
        facts({ status: "new", assigned_at: wib("2027-01-11T09:00:00"), planned_start_at: wib("2027-01-12T13:00:00"), target_at: wib("2027-01-14T17:00:00"), ...overrides });

    test("AC84: a scheduled bar starts on the planned day, not on the assignment day", () => {
        expect(calendarBar(scheduled({}), NOW)).toMatchObject({ label: "scheduled", start_date: "2027-01-12", end_date: "2027-01-14" });
    });

    test("AC84: the planned day decides the window: 11 Jan alone has no bar, 12 to 13 Jan has it", () => {
        const bar = calendarBar(scheduled({}), NOW)!;

        expect(barTouchesWindow(bar, "2027-01-11", "2027-01-11")).toBe(false);
        expect(barTouchesWindow(bar, "2027-01-12", "2027-01-13")).toBe(true);
    });

    test("AC91, BR34: a null planned start keeps the latest assignment day", () => {
        expect(calendarBar(scheduled({ planned_start_at: null }), NOW)).toMatchObject({ start_date: "2027-01-11", end_date: "2027-01-14" });
    });

    test("AC85, BR35: an early start moves an in_progress bar to the actual day; the planned start does not count", () => {
        const started = facts({
            status: "in_progress", assigned_at: wib("2027-01-11T08:00:00"), started_at: wib("2027-01-11T09:00:00"),
            planned_start_at: wib("2027-01-12T13:00:00"), target_at: wib("2027-01-14T17:00:00"),
        });

        expect(calendarBar(started, NOW)).toMatchObject({ label: "in_progress", start_date: "2027-01-11" });
    });

    test("BR35: waiting_requester and done keep their start rule and ignore the planned start", () => {
        const waiting = facts({ status: "waiting_requester", started_at: wib("2027-01-07T09:00:00"), planned_start_at: wib("2027-01-12T13:00:00"), target_at: wib("2027-01-19T17:00:00") });
        const done = facts({
            status: "resolved", started_at: wib("2027-01-04T10:00:00"), planned_start_at: wib("2027-01-12T13:00:00"),
            resolved_at: wib("2027-01-06T15:00:00"), target_at: wib("2027-01-08T17:00:00"),
        });

        expect(calendarBar(waiting, NOW)?.start_date).toBe("2027-01-07");
        expect(calendarBar(done, NOW)).toMatchObject({ label: "done", start_date: "2027-01-04", end_date: "2027-01-06" });
    });

    test("the planned start is a Jakarta day: 23.30 WIB stays, 00.30 WIB of the next day moves", () => {
        expect(calendarBar(scheduled({ planned_start_at: new Date("2027-01-12T16:30:00Z") }), NOW)?.start_date).toBe("2027-01-12");
        expect(calendarBar(scheduled({ planned_start_at: new Date("2027-01-12T17:30:00Z") }), NOW)?.start_date).toBe("2027-01-13");
    });

    test("an overdue scheduled bar starts on the planned day and ends today", () => {
        const overdue = scheduled({ planned_start_at: wib("2027-01-04T09:00:00"), assigned_at: wib("2027-01-03T09:00:00"), target_at: wib("2027-01-07T17:00:00") });

        expect(calendarBar(overdue, NOW)).toMatchObject({ start_date: "2027-01-04", end_date: "2027-01-13", is_overdue: true });
    });

    test("a bar covers at least one day: a planned start after the target day ends on its own day (rule 4)", () => {
        const odd = scheduled({ planned_start_at: wib("2027-01-14T09:00:00"), target_at: wib("2027-01-13T17:00:00") });

        expect(calendarBar(odd, NOW)).toMatchObject({ start_date: "2027-01-14", end_date: "2027-01-14" });
    });
});
