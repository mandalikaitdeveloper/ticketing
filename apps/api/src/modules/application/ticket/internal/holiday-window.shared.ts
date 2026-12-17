import type { Prisma } from "@prisma/client";
import prisma from "../../../../config/prisma.js";
import { jakartaToday } from "../../../../lib/working-time.js";

/**
 * The holiday dates that a working-day count needs (ADR 0017 decision 3, S6 N7). One bounded read of the `holidays` table:
 * from the Asia/Jakarta date of `from` for 400 days, at most 400 rows. A ticket service reads the table itself and never
 * imports the holiday service (A02). The caller passes the set to `workingDayPredicate`. It runs before the row lock (flow.md → Write shape).
 */
const HOLIDAY_WINDOW_DAYS = 400;
const DAY_MS = 86_400_000;

export async function loadHolidayDates(from: Date, db: Pick<Prisma.TransactionClient, "holiday"> = prisma): Promise<ReadonlySet<string>> {
    const start = new Date(`${jakartaToday(from)}T00:00:00.000Z`);
    const end = new Date(start.getTime() + HOLIDAY_WINDOW_DAYS * DAY_MS);
    const rows = await db.holiday.findMany({
        where: { date: { gte: start, lt: end } },
        select: { date: true },
        take: HOLIDAY_WINDOW_DAYS,
    });
    return new Set(rows.map((row) => row.date.toISOString().slice(0, 10)));
}
