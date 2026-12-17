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

export const weekdayLabels = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;
const WEEKDAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"] as const;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;

const parts = (value: string) => ({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) - 1, day: Number(value.slice(8, 10)) });

/** "11 Jan 2027", "11–15 Jan 2027", "30 Jan – 2 Feb 2027", or "30 Des 2026 – 2 Jan 2027". */
export function formatDateRange(start: string, end: string): string {
    const a = parts(start);
    const b = parts(end);
    if (start === end) return `${a.day} ${MONTH_SHORT[a.month]} ${a.year}`;
    if (a.year === b.year && a.month === b.month) return `${a.day}–${b.day} ${MONTH_SHORT[a.month]} ${a.year}`;
    if (a.year === b.year) return `${a.day} ${MONTH_SHORT[a.month]} – ${b.day} ${MONTH_SHORT[b.month]} ${b.year}`;
    return `${a.day} ${MONTH_SHORT[a.month]} ${a.year} – ${b.day} ${MONTH_SHORT[b.month]} ${b.year}`;
}

/** The period label: "Januari 2027" for a month, the Monday-to-Sunday range for a week. */
export function formatPeriod(view: CalendarViewDTO, date: string): string {
    if (view === "month") {
        const { year, month } = parts(date);
        return `${MONTH_NAMES[month]} ${year}`;
    }
    const { from, to } = calendarWindow("week", date);
    return formatDateRange(from, to);
}

/** "Senin, 11 Januari 2027". */
export function formatDayTitle(value: string): string {
    const { year, month, day } = parts(value);
    return `${WEEKDAY_NAMES[new Date(toUtc(value)).getUTCDay()]}, ${day} ${MONTH_NAMES[month]} ${year}`;
}
