import type { TICKET_STATUS } from "@ticketing/shared/enums";
import type { CalendarLabelDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { isTicketLate } from "@ticketing/shared/ticket/ticket-late";
import { jakartaToday } from "../../../lib/working-time.js";

/**
 * The facts of one ticket that the bar rules need (data.md → Facts read from other slices). The service maps rows to this shape.
 * `assigned_at` is the time of the latest `assigned` or `reassigned` history row. `started_at` is the time of the earliest `started` row.
 * `planned_start_at` is the planned start of the assignment (ADR 0024). It is null for an assignment saved before that change (BR34).
 */
export type CalendarFacts = {
    status: (typeof TICKET_STATUS)[number];
    assigned: boolean;
    target_at: Date | null;
    planned_start_at: Date | null;
    assigned_at: Date | null;
    started_at: Date | null;
    resolved_at: Date | null;
};

export type CalendarBar = {
    label: CalendarLabelDTO;
    /** Calendar days `YYYY-MM-DD` in Asia/Jakarta. */
    start_date: string;
    end_date: string;
    /** The "Lewat target" mark of S6: an open ticket past its target, or a resolve after the target (BR7, A3). */
    is_overdue: boolean;
};

/**
 * The label and the two days of one ticket, or `null` when the ticket does not show (flow.md → Bar dates, BR3 to BR7). Pure: `now` is
 * an argument. Every day is the calendar day in Asia/Jakarta. The overdue rule is the S6 rule: the status is in `TICKET_LATE_STATUSES`
 * and the target is earlier than `now`, so a waiting ticket is never overdue (S6 `targetMark`, ADR 0020 decision 3).
 */
export function calendarBar(facts: CalendarFacts, now: Date): CalendarBar | null {
    const { status, target_at: target } = facts;
    const today = jakartaToday(now);
    const dayOf = (instant: Date): string => jakartaToday(instant);

    if (status === "new" && facts.assigned) {
        // ADR 0024 decision 6: the planned start comes first, else the latest assignment time. The SQL `bar_start` of
        // `candidateQuery` uses the same expression (flow.md → Planned start and finish).
        return openBar("scheduled", facts.planned_start_at ?? facts.assigned_at, facts, today, now);
    }
    if (status === "in_progress") return openBar("in_progress", facts.started_at ?? facts.assigned_at, facts, today, now);
    if (status === "waiting_requester") return openBar("waiting_requester", facts.started_at ?? facts.assigned_at, facts, today, now);
    // `closed` with a resolve time is T14. `closed` without one is T15 (no response) and does not show.
    if ((status === "resolved" || status === "closed") && facts.resolved_at !== null) {
        const startInstant = facts.started_at ?? facts.assigned_at;
        if (startInstant === null) return null;
        const start = dayOf(startInstant);
        const end = dayOf(facts.resolved_at);
        const late = target !== null && facts.resolved_at.getTime() > target.getTime();
        return { label: "done", start_date: start, end_date: end < start ? start : end, is_overdue: late };
    }
    return null;
}

function openBar(label: CalendarLabelDTO, startInstant: Date | null, facts: CalendarFacts, today: string, now: Date): CalendarBar | null {
    if (startInstant === null) return null;
    const start = jakartaToday(startInstant);
    const overdue = isTicketLate(facts.status, facts.target_at, now);
    const target = facts.target_at === null ? start : jakartaToday(facts.target_at);
    const end = overdue ? today : target;
    // A bar covers at least one day (flow.md → Bar dates, step 4).
    return { label, start_date: start, end_date: end < start ? start : end, is_overdue: overdue };
}

/** The bar touches the window when it starts on or before `to` and ends on or after `from` (flow.md → Bar dates, step 5). */
export function barTouchesWindow(bar: Pick<CalendarBar, "start_date" | "end_date">, from: string, to: string): boolean {
    return bar.start_date <= to && bar.end_date >= from;
}
