import { beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { addHolidays, deleteHoliday, listHolidays, renameHoliday } from "../../modules/application/holiday/holiday.service.js";

// "Today" is an argument (N6): no clock mock. Asia/Jakarta is UTC+7, so 10.00 WIB is 03.00Z.
const wib = (iso: string): Date => new Date(`${iso}+07:00`);
const NOW = wib("2026-12-16T10:00:00");

const day = (text: string): Date => new Date(`${text}T00:00:00.000Z`);
const seed = (rows: [string, string][]) =>
    prisma.holiday.createMany({ data: rows.map(([date, name]) => ({ date: day(date), name })) });
const stored = async () =>
    (await prisma.holiday.findMany({ orderBy: { date: "asc" } })).map((row) => [row.date.toISOString().slice(0, 10), row.name]);

const failure = async (run: () => Promise<unknown>): Promise<unknown> => run().then(() => null, (caught: unknown) => caught);
const detailPaths = (error: unknown): unknown[] =>
    ((error as ValidationError).details as { path: unknown[] }[]).map((issue) => issue.path[0]);

beforeEach(async () => {
    // Unfiltered on purpose (T06): the cases assert on the whole table (list, `missing_years`, `count()`), and the `_test` database is private and serial.
    await prisma.holiday.deleteMany();
});

describe("addHolidays", () => {
    test("AC3: a range 24 to 25 Dec 2026 gives two rows with one name", async () => {
        const result = await addHolidays({ start_date: "2026-12-24", end_date: "2026-12-25", name: "Cuti Bersama Natal" }, NOW);

        expect(result).toEqual({
            items: [{ date: "2026-12-24", name: "Cuti Bersama Natal" }, { date: "2026-12-25", name: "Cuti Bersama Natal" }],
        });
        expect(await stored()).toEqual([["2026-12-24", "Cuti Bersama Natal"], ["2026-12-25", "Cuti Bersama Natal"]]);
    });

    test("AC4: one date without an end date gives one row", async () => {
        const result = await addHolidays({ start_date: "2026-12-25", name: "Natal" }, NOW);

        expect(result.items).toEqual([{ date: "2026-12-25", name: "Natal" }]);
        expect(await stored()).toEqual([["2026-12-25", "Natal"]]);
    });

    test("AC7: a taken date gives 409 HOLIDAY_DATE_TAKEN with the dates, and 24 and 26 Dec are not saved", async () => {
        await seed([["2026-12-25", "Natal"]]);

        const error = await failure(() => addHolidays({ start_date: "2026-12-24", end_date: "2026-12-26", name: "Libur" }, NOW));

        expect(error).toBeInstanceOf(ConflictError);
        expect((error as ConflictError).code).toBe("HOLIDAY_DATE_TAKEN");
        expect((error as ConflictError).details).toEqual({ dates: ["2026-12-25"] });
        expect(await stored()).toEqual([["2026-12-25", "Natal"]]);
    });

    test("AC7: every taken date is listed, earliest first", async () => {
        await seed([["2026-12-26", "B"], ["2026-12-24", "A"]]);

        const error = await failure(() => addHolidays({ start_date: "2026-12-24", end_date: "2026-12-26", name: "Libur" }, NOW));

        expect((error as ConflictError).details).toEqual({ dates: ["2026-12-24", "2026-12-26"] });
    });

    test("AC8: two parallel adds of 1 Jan 2027 give one success, one 409, and one row (N8)", async () => {
        const results = await Promise.allSettled([
            addHolidays({ start_date: "2027-01-01", name: "Tahun Baru" }, NOW),
            addHolidays({ start_date: "2027-01-01", name: "Tahun Baru lagi" }, NOW),
        ]);

        const fulfilled = results.filter((result) => result.status === "fulfilled");
        const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(rejected[0]!.reason).toBeInstanceOf(ConflictError);
        expect((rejected[0]!.reason as ConflictError).code).toBe("HOLIDAY_DATE_TAKEN");
        expect((rejected[0]!.reason as ConflictError).details).toEqual({ dates: ["2027-01-01"] });
        expect(await prisma.holiday.count()).toBe(1);
    });

    test("AC8: two parallel overlapping ranges save the dates of one request only", async () => {
        const results = await Promise.allSettled([
            addHolidays({ start_date: "2027-03-01", end_date: "2027-03-03", name: "A" }, NOW),
            addHolidays({ start_date: "2027-03-03", end_date: "2027-03-05", name: "B" }, NOW),
        ]);

        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        expect(await prisma.holiday.count()).toBe(3);
    });

    test("AC9: the name is trimmed before it is stored", async () => {
        await addHolidays({ start_date: "2026-12-25", name: "  Nyepi  " }, NOW);

        expect(await stored()).toEqual([["2026-12-25", "Nyepi"]]);
    });

    test("AC10: with today 16 Dec 2026, 31 Dec 2024 and 1 Jan 2029 give 422 on the field", async () => {
        const early = await failure(() => addHolidays({ start_date: "2024-12-31", name: "Lama" }, NOW));
        const late = await failure(() => addHolidays({ start_date: "2029-01-01", name: "Jauh" }, NOW));

        expect(early).toBeInstanceOf(ValidationError);
        expect(detailPaths(early)).toEqual(["start_date"]);
        expect(late).toBeInstanceOf(ValidationError);
        expect(detailPaths(late)).toEqual(["start_date"]);
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AC10: an end date outside the window gives 422 on end_date and saves nothing", async () => {
        const error = await failure(() => addHolidays({ start_date: "2028-12-30", end_date: "2029-01-01", name: "Jauh" }, NOW));

        expect(detailPaths(error)).toEqual(["end_date"]);
        expect(await prisma.holiday.count()).toBe(0);
    });

    // A11 (T01): the shared schema refuses both cases first (AC5, AC6), so only a direct service call reaches the service guards.
    test("guard: an end date before the start date gives 422 on end_date and saves nothing", async () => {
        const error = await failure(() => addHolidays({ start_date: "2026-12-25", end_date: "2026-12-24", name: "Terbalik" }, NOW));

        expect(error).toBeInstanceOf(ValidationError);
        expect(detailPaths(error)).toEqual(["end_date"]);
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("guard: a range of 15 dates gives 422 on end_date and saves nothing", async () => {
        const error = await failure(() => addHolidays({ start_date: "2026-12-01", end_date: "2026-12-15", name: "Panjang" }, NOW));

        expect(error).toBeInstanceOf(ValidationError);
        expect(detailPaths(error)).toEqual(["end_date"]);
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AC10: 1 Jan 2025 and 31 Dec 2028 are saved", async () => {
        await addHolidays({ start_date: "2025-01-01", name: "Awal" }, NOW);
        await addHolidays({ start_date: "2028-12-31", name: "Akhir" }, NOW);

        expect(await stored()).toEqual([["2025-01-01", "Awal"], ["2028-12-31", "Akhir"]]);
    });

    test("the window follows the date of today in Asia/Jakarta: 31 Dec 2026 17:30Z is already 2027", async () => {
        const jakartaNewYear = new Date("2026-12-31T17:30:00Z");

        // With today in 2027 the window is 2026 to 2029: 31 Dec 2025 is refused and 1 Jan 2026 is the first accepted date.
        const early = await failure(() => addHolidays({ start_date: "2025-12-31", name: "Terlalu lama" }, jakartaNewYear));
        expect(detailPaths(early)).toEqual(["start_date"]);
        expect((await addHolidays({ start_date: "2026-01-01", name: "Awal 2026" }, jakartaNewYear)).items).toHaveLength(1);
    });

    test("BR7: a Saturday is saved", async () => {
        const result = await addHolidays({ start_date: "2027-01-16", name: "Sabtu libur" }, NOW);

        expect(result.items).toEqual([{ date: "2027-01-16", name: "Sabtu libur" }]);
    });

    test("a range of 14 dates over a month end saves 14 rows in one add", async () => {
        const result = await addHolidays({ start_date: "2026-12-25", end_date: "2027-01-07", name: "Libur panjang" }, NOW);

        expect(result.items).toHaveLength(14);
        expect(await prisma.holiday.count()).toBe(14);
    });
});

describe("renameHoliday", () => {
    test("AC12: the rename keeps the date and trims the name", async () => {
        await seed([["2026-12-25", "Natal"]]);

        const result = await renameHoliday("2026-12-25", { name: "  Hari Natal " });

        expect(result.holiday).toEqual({ date: "2026-12-25", name: "Hari Natal" });
        expect(result.previous_name).toBe("Natal");
        expect(result.changed).toBe(true);
        expect(await stored()).toEqual([["2026-12-25", "Hari Natal"]]);
    });

    test("AC12: an unknown date gives 404 HOLIDAY_NOT_FOUND", async () => {
        const error = await failure(() => renameHoliday("2026-12-25", { name: "Natal" }));

        expect(error).toBeInstanceOf(NotFoundError);
        expect((error as NotFoundError).code).toBe("HOLIDAY_NOT_FOUND");
    });

    test("AC12: the same name after trim is a no-op: no write, changed false", async () => {
        await seed([["2026-12-25", "Natal"]]);
        const before = await prisma.holiday.findUniqueOrThrow({ where: { date: day("2026-12-25") } });

        const result = await renameHoliday("2026-12-25", { name: " Natal " });

        expect(result.changed).toBe(false);
        expect(result.holiday).toEqual({ date: "2026-12-25", name: "Natal" });
        const after = await prisma.holiday.findUniqueOrThrow({ where: { date: day("2026-12-25") } });
        expect(after.updated_at.getTime()).toBe(before.updated_at.getTime());
    });
});

describe("deleteHoliday", () => {
    test("AC13: the delete removes the row; a second delete gives 404", async () => {
        await seed([["2026-12-25", "Natal"]]);

        const first = await deleteHoliday("2026-12-25");
        const second = await failure(() => deleteHoliday("2026-12-25"));

        expect(first).toEqual({ date: "2026-12-25", name: "Natal" });
        expect(second).toBeInstanceOf(NotFoundError);
        expect((second as NotFoundError).code).toBe("HOLIDAY_NOT_FOUND");
        expect(await prisma.holiday.count()).toBe(0);
    });

    test("AC13: a past date can be deleted", async () => {
        await seed([["2025-03-31", "Nyepi"]]);

        expect(await deleteHoliday("2025-03-31")).toEqual({ date: "2025-03-31", name: "Nyepi" });
        expect(await prisma.holiday.count()).toBe(0);
    });
});

describe("listHolidays", () => {
    test("AC20: without a year the answer is the current year, in date order, with the four years", async () => {
        await seed([["2026-12-25", "Natal"], ["2026-01-01", "Tahun Baru"], ["2027-01-01", "Tahun Baru 2027"]]);

        const result = await listHolidays({}, NOW);

        expect(result.year).toBe(2026);
        expect(result.years).toEqual([2025, 2026, 2027, 2028]);
        expect(result.items).toEqual([{ date: "2026-01-01", name: "Tahun Baru" }, { date: "2026-12-25", name: "Natal" }]);
    });

    test("AC20: year 2027 gives 1 Jan only; 2028 is empty", async () => {
        await seed([["2026-12-25", "Natal"], ["2027-01-01", "Tahun Baru 2027"]]);

        expect((await listHolidays({ year: 2027 }, NOW)).items).toEqual([{ date: "2027-01-01", name: "Tahun Baru 2027" }]);
        expect((await listHolidays({ year: 2028 }, NOW)).items).toEqual([]);
    });

    test("AC20: year 2030 and year 2024 give 422 on year", async () => {
        const late = await failure(() => listHolidays({ year: 2030 }, NOW));
        const early = await failure(() => listHolidays({ year: 2024 }, NOW));

        expect(late).toBeInstanceOf(ValidationError);
        expect(detailPaths(late)).toEqual(["year"]);
        expect(detailPaths(early)).toEqual(["year"]);
    });

    test("AC21: today 16 Dec 2026 with 2027 empty gives missing_years [2027]; after 1 Jan 2027 is added it is empty", async () => {
        await seed([["2026-12-25", "Natal"]]);

        expect((await listHolidays({}, NOW)).missing_years).toEqual([2027]);

        await seed([["2027-01-01", "Tahun Baru"]]);

        expect((await listHolidays({}, NOW)).missing_years).toEqual([]);
    });

    test("AC22: today 30 Sep 2026 gives [] when 2026 has a holiday; the next year warns from 1 Oct only", async () => {
        await seed([["2026-12-25", "Natal"]]);

        expect((await listHolidays({}, wib("2026-09-30T10:00:00"))).missing_years).toEqual([]);
        expect((await listHolidays({}, wib("2026-10-01T10:00:00"))).missing_years).toEqual([2027]);
    });

    test("AC22: today 15 Mar 2027 with 2027 empty gives [2027]", async () => {
        const result = await listHolidays({}, wib("2027-03-15T10:00:00"));

        expect(result.year).toBe(2027);
        expect(result.missing_years).toEqual([2027]);
    });

    test("missing_years holds both years when both are empty and today is in October or later", async () => {
        expect((await listHolidays({}, NOW)).missing_years).toEqual([2026, 2027]);
    });

    test("the warning follows the current year, not the year of the query", async () => {
        await seed([["2026-12-25", "Natal"], ["2027-01-01", "Tahun Baru"]]);

        const result = await listHolidays({ year: 2028 }, NOW);

        expect(result.year).toBe(2028);
        expect(result.items).toEqual([]);
        expect(result.missing_years).toEqual([]);
    });
});
