/**
 * Calendar date mapping (ADR 0017 decision 2). A calendar date is the string `YYYY-MM-DD` outside the database.
 * Prisma reads a PostgreSQL `date` column as a `Date` at 00:00 UTC, so every function here uses UTC parts only.
 * No local zone moves the day. Pure functions: no Prisma, no module import (A08).
 */

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

const pad = (value: number, width: number): string => String(value).padStart(width, "0");

/** The calendar date string of a Prisma `date` value. Throws `RangeError` for an invalid `Date`. */
export function toCalendarDate(value: Date): string {
    if (Number.isNaN(value.getTime())) throw new RangeError("value must be a valid date");
    return `${pad(value.getUTCFullYear(), 4)}-${pad(value.getUTCMonth() + 1, 2)}-${pad(value.getUTCDate(), 2)}`;
}

/** The Prisma `date` value (00:00 UTC) of a calendar date string. Throws `RangeError` when it is not a real calendar date. */
export function fromCalendarDate(text: string): Date {
    const parts = CALENDAR_DATE.exec(text);
    if (!parts) throw new RangeError("text must be a calendar date YYYY-MM-DD");
    const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
    const value = new Date(Date.UTC(year, month - 1, day));
    if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) {
        throw new RangeError("text must be a real calendar date");
    }
    return value;
}

/** The calendar date `days` after `text` (negative: before). Calendar arithmetic, no zone. */
export function addCalendarDays(text: string, days: number): string {
    return toCalendarDate(new Date(fromCalendarDate(text).getTime() + days * DAY_MS));
}

/** Every calendar date from `start` through `end`, earliest first. An end before the start gives an empty list. */
export function calendarDateRange(start: string, end: string): string[] {
    const first = fromCalendarDate(start).getTime();
    const last = fromCalendarDate(end).getTime();
    const dates: string[] = [];
    for (let at = first; at <= last; at += DAY_MS) dates.push(toCalendarDate(new Date(at)));
    return dates;
}
