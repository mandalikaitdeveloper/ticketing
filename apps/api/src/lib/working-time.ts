/**
 * Working time (ADR 0015 decisions 1 to 4). Pure functions: no Prisma, no module import (A08).
 * S5 builds `proposeTarget` only. S8 passes a holiday-aware day predicate to the same function.
 */

/** The one time zone of the office. Asia/Jakarta has no daylight saving time, so 24 hours keep the time of day. */
export const WORKING_TIME_ZONE = "Asia/Jakarta";

/** A calendar day of `WORKING_TIME_ZONE`. `month` is 1 to 12. */
export type CalendarDay = { year: number; month: number; day: number };

/** Tells whether a calendar day is a working day. The service loads any data (holidays) first and passes a sync function. */
export type WorkingDayPredicate = (day: CalendarDay) => boolean;

export const MIN_TARGET_HOURS = 1;
export const MAX_TARGET_HOURS = 720;
/** A guard against a predicate that is never true. A year of consecutive refused days stops the loop. */
const MAX_DAY_STEPS = 366;
const HOUR_MS = 3_600_000;

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: WORKING_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric",
});

/** The calendar day of an instant in `WORKING_TIME_ZONE`. */
function calendarDayOf(instant: Date): CalendarDay {
    const parts = dayFormatter.formatToParts(instant);
    const read = (type: "year" | "month" | "day"): number => Number(parts.find((part) => part.type === type)?.value);
    return { year: read("year"), month: read("month"), day: read("day") };
}

/** Monday to Friday. The weekday of a calendar day does not depend on a zone. */
export const isWeekday: WorkingDayPredicate = ({ year, month, day }) => {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    return weekday !== 0 && weekday !== 6;
};

const pad = (value: number, width: number): string => String(value).padStart(width, "0");

/** The calendar date `YYYY-MM-DD` of an instant in `WORKING_TIME_ZONE` (ADR 0017 decision 5). Throws `RangeError` for an invalid date. */
export function jakartaToday(now: Date): string {
    if (Number.isNaN(now.getTime())) throw new RangeError("now must be a valid date");
    const { year, month, day } = calendarDayOf(now);
    return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Asia/Jakarta is UTC+7 all year (no daylight saving time), so a day starts 7 hours before 00:00 UTC. */
const ZONE_OFFSET_MS = 7 * HOUR_MS;

/**
 * The first instant of a calendar date `YYYY-MM-DD` in `WORKING_TIME_ZONE`, as a UTC `Date` (S11 ADR 0019 decision 3).
 * The end bound of a day is the start of the next date. Throws `RangeError` for a value that is not a real calendar date.
 */
export function jakartaDayStart(date: string): Date {
    const match = CALENDAR_DATE.exec(date);
    if (!match) throw new RangeError("date must be YYYY-MM-DD");
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
        throw new RangeError("date must be a real calendar date");
    }
    return new Date(utc.getTime() - ZONE_OFFSET_MS);
}

/**
 * The predicate of ADR 0015 decision 3 with holidays (ADR 0017 decision 3): true for Monday to Friday
 * when the date string of the day is not in `holidays`. The service loads the dates first and passes the set.
 */
export function workingDayPredicate(holidays: ReadonlySet<string>): WorkingDayPredicate {
    return (day) => isWeekday(day) && !holidays.has(`${pad(day.year, 4)}-${pad(day.month, 2)}-${pad(day.day, 2)}`);
}

/**
 * Add `hours` of exact time to `from`. While the calendar day of the result is not a working day, add 24 hours.
 * The time of day stays the same. Throws `RangeError` for hours outside 1 to 720 or not whole, and for an invalid date.
 * Throws `Error` after 366 steps (a predicate that is never true).
 */
export function proposeTarget(from: Date, hours: number, isWorkingDay: WorkingDayPredicate = isWeekday): Date {
    if (Number.isNaN(from.getTime())) throw new RangeError("from must be a valid date");
    if (!Number.isInteger(hours) || hours < MIN_TARGET_HOURS || hours > MAX_TARGET_HOURS) {
        throw new RangeError(`hours must be a whole number from ${MIN_TARGET_HOURS} to ${MAX_TARGET_HOURS}`);
    }
    return toWorkingDay(new Date(from.getTime() + hours * HOUR_MS), isWorkingDay);
}

/**
 * The step that `proposeTarget` and `shiftTarget` share (ADR 0016 decision 4): while the calendar day of `moment`
 * is not a working day, add 24 hours. The time of day stays the same. Throws `Error` after 366 steps.
 */
function toWorkingDay(moment: Date, isWorkingDay: WorkingDayPredicate): Date {
    let result = moment;
    for (let step = 0; step < MAX_DAY_STEPS; step += 1) {
        if (isWorkingDay(calendarDayOf(result))) return result;
        result = new Date(result.getTime() + 24 * HOUR_MS);
    }
    throw new Error(`no working day found after ${MAX_DAY_STEPS} steps`);
}

/**
 * The moment that is `days` working days after `from`, at the same time of day (S6 BR22). The count starts on the first
 * working day after the calendar day of `from` in Asia/Jakarta: the day of `from` itself never counts. The moment of the
 * last counted day is the result. Throws `RangeError` for an invalid date or `days` that is not a whole number of 1 or more.
 * Throws `Error` after 366 steps (a predicate that is never true).
 */
export function addWorkingDays(from: Date, days: number, isWorkingDay: WorkingDayPredicate = isWeekday): Date {
    if (Number.isNaN(from.getTime())) throw new RangeError("from must be a valid date");
    if (!Number.isInteger(days) || days < 1) throw new RangeError("days must be a whole number of 1 or more");
    let result = from;
    let counted = 0;
    for (let step = 0; step < MAX_DAY_STEPS && counted < days; step += 1) {
        result = new Date(result.getTime() + 24 * HOUR_MS);
        if (isWorkingDay(calendarDayOf(result))) counted += 1;
    }
    if (counted < days) throw new Error(`no working day found after ${MAX_DAY_STEPS} steps`);
    return result;
}

/**
 * Move a target by the time that the ticket waited for the Requester (S6 BR13): add the exact wait, then move a result that
 * falls on a non-working day to the next working day at the same time of day. Throws `RangeError` for an invalid date or a
 * wait that is negative or not finite. Throws `Error` after 366 steps.
 */
export function shiftTarget(target: Date, waitMs: number, isWorkingDay: WorkingDayPredicate = isWeekday): Date {
    if (Number.isNaN(target.getTime())) throw new RangeError("target must be a valid date");
    if (!Number.isFinite(waitMs) || waitMs < 0) throw new RangeError("waitMs must be a finite number of 0 or more");
    return toWorkingDay(new Date(target.getTime() + waitMs), isWorkingDay);
}
