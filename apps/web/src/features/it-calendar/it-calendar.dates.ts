import type { CalendarViewDTO } from "./it-calendar.schema";

// Calendar arithmetic on `YYYY-MM-DD` strings with Date.UTC: no local zone moves a day (ADR 0017).
const DAY_MS = 24 * 60 * 60 * 1000;
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;

const toUtc = (value: string): number =>
    Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));

const fromUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (value: string, days: number): string => fromUtc(toUtc(value) + days * DAY_MS);

/** Monday of the week of `value`. The week starts on Monday (FRM §X). */
export const weekStart = (value: string): string => {
    const weekday = new Date(toUtc(value)).getUTCDay();
    return addDays(value, -((weekday + 6) % 7));
};

const monthLength = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The date range one read covers: the month grid (35 or 42 days) or the Monday-to-Sunday week. */
export function calendarWindow(view: CalendarViewDTO, date: string): { from: string; to: string } {
    if (view === "week") {
        const from = weekStart(date);
        return { from, to: addDays(from, 6) };
    }
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7));
    const first = `${date.slice(0, 7)}-01`;
    const last = `${date.slice(0, 7)}-${String(monthLength(year, month)).padStart(2, "0")}`;
    const from = weekStart(first);
    return { from, to: addDays(weekStart(last), 6) };
}

/** Move one week or one month; the day of month clamps to the length of the target month. */
export function shiftCalendarDate(view: CalendarViewDTO, date: string, step: 1 | -1): string {
    if (view === "week") return addDays(date, step * 7);
    const index = Number(date.slice(0, 4)) * 12 + (Number(date.slice(5, 7)) - 1) + step;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    const day = Math.min(Number(date.slice(8, 10)), monthLength(year, month));
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Today in Asia/Jakarta (UTC+7, no daylight saving). */
export const todayJakarta = (now: Date = new Date()): string => fromUtc(now.getTime() + JAKARTA_OFFSET_MS);

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
