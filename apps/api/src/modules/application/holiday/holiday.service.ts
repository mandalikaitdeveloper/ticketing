import { Prisma } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { calendarDateRange, fromCalendarDate, toCalendarDate } from "../../../lib/calendar-date.js";
import { businessNow } from "../../../lib/clock.js";
import { ConflictError, NotFoundError, ValidationError } from "../../../lib/errors.js";
import { isPrismaNotFoundError, isPrismaUniqueError } from "../../../lib/prisma-errors.js";
import { jakartaToday } from "../../../lib/working-time.js";
import {
    HOLIDAY_RANGE_MAX_DATES,
    type QueryHolidayListDTO,
    type RequestHolidayCreateDTO,
    type RequestHolidayRenameDTO,
    type ResponseHolidayCreateDTO,
    type ResponseHolidayDeleteDTO,
    type ResponseHolidayItemDTO,
    type ResponseHolidayListDTO,
    type ResponseHolidayRenameDTO,
} from "./holiday.schema.js";

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/** BR6, A2: the year of today minus 1 through the year of today plus 2. */
const YEARS_BEFORE = 1;
const YEARS_AFTER = 2;

// ADR 0017 decision 5: only the server clock decides "today". Each function that reads it takes `now` (N6).
const yearOf = (calendarDate: string): number => Number(calendarDate.slice(0, 4));

const fieldRefused = (field: string, message: string) =>
    new ValidationError("Validasi gagal", [{ code: "custom", path: [field], message }]);

// S26, L139, E04: a name is typed text. A control character could forge a line in the activity log, and a NUL byte makes Postgres
// refuse the insert (a 500). The shared schema only trims, so the service refuses them with 422 on `name`.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const refuseControlCharacters = (name: string): void => {
    if (CONTROL_CHARACTERS.test(name)) throw fieldRefused("name", "Nama Hari Libur tidak boleh memuat karakter kontrol.");
};

const holidayNotFound = () => new NotFoundError("Hari Libur tidak ditemukan", "HOLIDAY_NOT_FOUND");

const dateTaken = (dates: string[]) =>
    new ConflictError("Tanggal ini sudah menjadi hari libur.", "HOLIDAY_DATE_TAKEN", { dates });

const toItem = (row: { date: Date; name: string }): ResponseHolidayItemDTO => ({ date: toCalendarDate(row.date), name: row.name });

/** The dates of `dates` that already are holidays, earliest first. */
async function readTakenDates(client: Prisma.TransactionClient | typeof prisma, dates: string[]): Promise<string[]> {
    const rows = await client.holiday.findMany({
        where: { date: { in: dates.map(fromCalendarDate) } },
        select: { date: true },
        orderBy: { date: "asc" },
    });
    return rows.map((row) => toCalendarDate(row.date));
}

/**
 * Add one date or a range with one name (BR3, BR4). All rows or none. The PK is the guard of a parallel add (D13, D14):
 * the read of taken dates only names them in the answer, and a P2002 of the insert gives the same 409 (flow.md → Add).
 * The controller writes the activity log after the commit.
 */
export async function addHolidays(body: RequestHolidayCreateDTO, now: Date = businessNow()): Promise<ResponseHolidayCreateDTO> {
    const today = jakartaToday(now);
    const windowStart = `${yearOf(today) - YEARS_BEFORE}-01-01`;
    const windowEnd = `${yearOf(today) + YEARS_AFTER}-12-31`;
    const name = body.name.trim();
    const last = body.end_date ?? body.start_date;
    refuseControlCharacters(name);

    // BR6: the window is a calendar rule of the server clock. A date outside it names the field.
    if (body.start_date < windowStart || body.start_date > windowEnd) {
        throw fieldRefused("start_date", `Tanggal harus antara ${windowStart} dan ${windowEnd}.`);
    }
    if (last < windowStart || last > windowEnd) {
        throw fieldRefused("end_date", `Tanggal harus antara ${windowStart} dan ${windowEnd}.`);
    }
    const dates = calendarDateRange(body.start_date, last);
    // The shared schema already refuses both cases (AC5, AC6, AB2). This guard keeps a direct caller honest.
    if (dates.length === 0) throw fieldRefused("end_date", "Tanggal Selesai tidak boleh sebelum Tanggal Mulai.");
    if (dates.length > HOLIDAY_RANGE_MAX_DATES) throw fieldRefused("end_date", `Rentang paling banyak ${HOLIDAY_RANGE_MAX_DATES} hari.`);

    try {
        await prisma.$transaction(async (tx) => {
            const taken = await readTakenDates(tx, dates);
            if (taken.length > 0) throw dateTaken(taken);
            await tx.holiday.createMany({ data: dates.map((date) => ({ date: fromCalendarDate(date), name })) });
        }, TX_OPTIONS);
    } catch (error) {
        if (!isPrismaUniqueError(error)) throw error;
        // A parallel add won the race. The transaction rolled back; name the dates that are taken now.
        const taken = await readTakenDates(prisma, dates);
        if (taken.length === 0) throw error;
        throw dateTaken(taken);
    }
    return { items: dates.map((date) => ({ date, name })) };
}

/** What a rename tells the controller: the answer, the old name for the log, and whether a write happened (flow.md → Rename). */
export type RenameHolidayResult = { holiday: ResponseHolidayRenameDTO; previous_name: string; changed: boolean };

/**
 * Rename one holiday (BR8: the date never changes). The same name after trim is a no-op: no write, no log row.
 * One write, so no transaction (D03). The last write wins between two renames; the activity log keeps each change.
 */
export async function renameHoliday(date: string, body: RequestHolidayRenameDTO): Promise<RenameHolidayResult> {
    const name = body.name.trim();
    refuseControlCharacters(name);
    const key = fromCalendarDate(date);
    const current = await prisma.holiday.findUnique({ where: { date: key }, select: { name: true } });
    if (!current) throw holidayNotFound();
    if (current.name === name) return { holiday: { date, name }, previous_name: current.name, changed: false };
    try {
        const updated = await prisma.holiday.update({ where: { date: key }, data: { name }, select: { date: true, name: true } });
        return { holiday: toItem(updated), previous_name: current.name, changed: true };
    } catch (error) {
        if (isPrismaNotFoundError(error)) throw holidayNotFound();
        throw error;
    }
}

/** Delete one holiday by its date (BR9). The answer carries the name of the deleted row for the activity log. */
export async function deleteHoliday(date: string): Promise<ResponseHolidayItemDTO> {
    try {
        const deleted = await prisma.holiday.delete({ where: { date: fromCalendarDate(date) }, select: { date: true, name: true } });
        return toItem(deleted);
    } catch (error) {
        if (isPrismaNotFoundError(error)) throw holidayNotFound();
        throw error;
    }
}

/** The holidays of one year, the Year options, and the years that need the warning (BR6, BR13, AC20 to AC22). */
export async function listHolidays(query: QueryHolidayListDTO, now: Date = businessNow()): Promise<ResponseHolidayListDTO> {
    const today = jakartaToday(now);
    const currentYear = yearOf(today);
    const years = Array.from({ length: YEARS_BEFORE + 1 + YEARS_AFTER }, (_, index) => currentYear - YEARS_BEFORE + index);
    // The shared schema type is the input type (a number or a numeric string); the validator already gave a number.
    const year = query.year === undefined ? currentYear : Number(query.year);
    if (!years.includes(year)) throw fieldRefused("year", "Tahun tidak tersedia.");

    const nextYear = currentYear + 1;
    // Two independent bounded reads; a read of settings needs no snapshot (flow.md → List).
    const [rows, counts] = await Promise.all([
        prisma.holiday.findMany({
            where: { date: { gte: fromCalendarDate(`${year}-01-01`), lte: fromCalendarDate(`${year}-12-31`) } },
            select: { date: true, name: true },
            orderBy: { date: "asc" },
        }),
        prisma.$queryRaw<{ year: number; count: number }[]>(Prisma.sql`
            SELECT EXTRACT(YEAR FROM "date")::int AS year, COUNT(*)::int AS count
            FROM "holidays"
            WHERE "date" >= ${`${currentYear}-01-01`}::date AND "date" <= ${`${nextYear}-12-31`}::date
            GROUP BY 1`),
    ]);
    const countOf = (target: number): number => counts.find((row) => row.year === target)?.count ?? 0;

    const missing_years: number[] = [];
    if (countOf(currentYear) === 0) missing_years.push(currentYear);
    // BR13: the next year warns from 1 October of the current year.
    if (countOf(nextYear) === 0 && today >= `${currentYear}-10-01`) missing_years.push(nextYear);

    return { year, years, missing_years, items: rows.map(toItem) };
}
