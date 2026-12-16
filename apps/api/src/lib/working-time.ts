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
    let result = new Date(from.getTime() + hours * HOUR_MS);
    for (let step = 0; step < MAX_DAY_STEPS; step += 1) {
        if (isWorkingDay(calendarDayOf(result))) return result;
        result = new Date(result.getTime() + 24 * HOUR_MS);
    }
    throw new Error(`no working day found after ${MAX_DAY_STEPS} steps`);
}
