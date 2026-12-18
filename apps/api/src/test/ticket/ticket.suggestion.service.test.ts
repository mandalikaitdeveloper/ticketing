import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ValidationError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { addHolidays } from "../../modules/application/holiday/holiday.service.js";
import { QueryTicketTargetSuggestionSchema, ResponseTicketTargetSuggestionSchema } from "../../modules/application/ticket/ticket.schema.js";
import { suggestTarget } from "../../modules/application/ticket/ticket.service.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "./ticket.fixture.js";

// Fixture prefix `tsg-`: cleanup deletes only these rows. Every case passes a fixed `now` (N7): no clock mock.
const PREFIX = "tsg-";
const BASE_NUMBER = 860_000;
const wib = (iso: string): Date => new Date(`${iso}+07:00`);

let admin: TestPerson;
let rina: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin" });
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("suggestTarget: the default hours and the working-time function", () => {
    test("AC20: Monday 10.00 gives Monday 18.00, Tuesday 10.00, and Wednesday 10.00 for high, medium, and low", async () => {
        const ticket = await insertTicket(rina, category);
        const now = wib("2027-01-11T10:00:00");

        const high = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, now);
        const medium = await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, now);
        const low = await suggestTarget(admin.sub, ticket.number, { priority: "low" }, now);

        expect(ResponseTicketTargetSuggestionSchema.safeParse(high).success).toBe(true);
        expect(high).toEqual({ priority: "high", hours: 8, start_at: now, suggested_at: wib("2027-01-11T18:00:00") });
        expect(medium).toEqual({ priority: "medium", hours: 24, start_at: now, suggested_at: wib("2027-01-12T10:00:00") });
        expect(low).toEqual({ priority: "low", hours: 48, start_at: now, suggested_at: wib("2027-01-13T10:00:00") });
    });

    test("AC21: a project ticket gives suggested_at null and still names the hours (BR8)", async () => {
        const ticket = await insertTicket(rina, category, { type: "project" });

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, wib("2027-01-11T10:00:00"));

        expect(result).toEqual({ priority: "medium", hours: 24, start_at: wib("2027-01-11T10:00:00"), suggested_at: null });
    });

    test("ticket AC71: a procurement ticket gives suggested_at null and still names the hours (ticket BR40)", async () => {
        const ticket = await insertTicket(rina, category, { type: "procurement" });

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"));

        expect(result).toEqual({ priority: "high", hours: 8, start_at: wib("2027-01-11T10:00:00"), suggested_at: null });
    });

    test("AC23: Friday 10.00 with medium and low both give Monday 10.00, and high gives Friday 18.00", async () => {
        const ticket = await insertTicket(rina, category);
        const now = wib("2027-01-15T10:00:00");

        expect((await suggestTarget(admin.sub, ticket.number, { priority: "high" }, now)).suggested_at).toEqual(wib("2027-01-15T18:00:00"));
        expect((await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, now)).suggested_at).toEqual(wib("2027-01-18T10:00:00"));
        expect((await suggestTarget(admin.sub, ticket.number, { priority: "low" }, now)).suggested_at).toEqual(wib("2027-01-18T10:00:00"));
    });

    test("AC24: Friday 20.00 with high gives Monday 04.00", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-15T20:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-18T04:00:00"));
    });

    test("AC25: 15 Jan 2027 17.30 UTC is Saturday in Asia/Jakarta, so high gives Monday 08.30", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, new Date("2027-01-15T17:30:00Z"));

        expect(result.suggested_at).toEqual(wib("2027-01-18T08:30:00"));
    });

    test("AC26: Wednesday 23 Dec 2026 with low gives Friday 25 Dec 2026 (no holiday list)", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "low" }, wib("2026-12-23T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2026-12-25T10:00:00"));
    });
});

describe("suggestTarget: defaults, ticket, and session", () => {
    test("AC28: a changed default changes the next proposal and leaves a stored target", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const stored = new Date("2027-01-11T11:00:00.000Z");
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, priority: "high", target_at: stored });
        await prisma.ticketTargetDefault.update({ where: { priority: "high" }, data: { resolution_hours: 6 } });

        try {
            const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"));

            expect(result).toEqual({ priority: "high", hours: 6, start_at: wib("2027-01-11T10:00:00"), suggested_at: wib("2027-01-11T16:00:00") });
            expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).target_at).toEqual(stored);
        } finally {
            await prisma.ticketTargetDefault.update({ where: { priority: "high" }, data: { resolution_hours: 8 } });
        }
    });

    test("a missing number gives 404", async () => {
        await expect(suggestTarget(admin.sub, BASE_NUMBER + 999, { priority: "high" }, wib("2027-01-11T10:00:00")))
            .rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("the status is ignored: a cancelled ticket still gets a proposal (api.md → Target proposal)", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-11T18:00:00"));
    });

    test("a missing default row gives an unhandled error (a data fault, logged, rendered as a plain 500) and no invented value", async () => {
        const ticket = await insertTicket(rina, category);
        await prisma.ticketTargetDefault.delete({ where: { priority: "low" } });

        try {
            const error = await suggestTarget(admin.sub, ticket.number, { priority: "low" }, wib("2027-01-11T10:00:00")).then(() => null, (caught: unknown) => caught);

            expect(error).toBeInstanceOf(Error);
            expect((error as Error).message).toContain("ticket_target_defaults row is missing");
            expect(error).not.toHaveProperty("statusCode");
        } finally {
            await prisma.ticketTargetDefault.create({ data: { priority: "low", resolution_hours: 48 } });
        }
    });

    test("AB15: a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(suggestTarget(`${PREFIX}nobody`, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00")))
            .rejects.toMatchObject({ statusCode: 403 });
    });
});

// ---- S8: the proposal skips holidays (ADR 0017 decision 3, holiday AC11 and AC14 to AC19) ----
// The holiday rows come from the test. Every case passes a fixed `now` (N6). A case deletes only its own rows (name prefix, T06).
const holiday = (text: string, name = `${PREFIX}libur`) => prisma.holiday.create({ data: { date: new Date(`${text}T00:00:00.000Z`), name } });
const deleteOwnHolidays = () => prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });

describe("suggestTarget: holidays (S8)", () => {
    beforeEach(async () => {
        await deleteOwnHolidays();
    });
    afterEach(async () => {
        await deleteOwnHolidays();
    });

    test("AC11: a holiday on a Saturday changes nothing: Friday 15 Jan 2027 10.00 with medium gives Monday 18 Jan 10.00", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-16");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, wib("2027-01-15T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-18T10:00:00"));
    });

    test("AC14: a ticket assigned before the holidays keeps its target (Fri 25 Dec 10.00) after 24 and 25 Dec are added", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const stored = wib("2026-12-25T10:00:00");
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, priority: "low", target_at: stored });

        // The add goes through the holiday service, as the IT Admin does it. The date window follows the fixed `now` (N6).
        const now = wib("2026-12-23T10:00:00");
        const added = await addHolidays({ start_date: "2026-12-24", end_date: "2026-12-25", name: `${PREFIX}cuti natal` }, now);
        // A new proposal for the same ticket skips the holidays; the stored target of the ticket does not move (BR10).
        const proposal = await suggestTarget(admin.sub, ticket.number, { priority: "low" }, now);

        expect(added.items).toHaveLength(2);
        expect(proposal.suggested_at).toEqual(wib("2026-12-28T10:00:00"));
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).target_at).toEqual(stored);
    });

    test("AC15: Wednesday 23 Dec 2026 10.00 with low and holidays 24 and 25 Dec gives Monday 28 Dec 10.00", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2026-12-24");
        await holiday("2026-12-25");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "low" }, wib("2026-12-23T10:00:00"));

        expect(result).toEqual({ priority: "low", hours: 48, start_at: wib("2026-12-23T10:00:00"), suggested_at: wib("2026-12-28T10:00:00") });
    });

    test("AC16: Friday 15 Jan 2027 20.00 with high and the holiday 18 Jan gives Tuesday 19 Jan 04.00", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-18");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-15T20:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-19T04:00:00"));
    });

    test("AC17: Thursday 24 Dec 2026 10.00 with high and holidays 24 and 25 Dec gives Monday 28 Dec 18.00", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2026-12-24");
        await holiday("2026-12-25");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2026-12-24T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2026-12-28T18:00:00"));
    });

    test("AC18: Thursday 31 Dec 2026 10.00 with medium and the holiday 1 Jan 2027 gives Monday 4 Jan 10.00", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-01");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, wib("2026-12-31T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-04T10:00:00"));
    });

    test("AC19: after the delete of 25 Dec the proposal is Friday 25 Dec 10.00 again (no cache)", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2026-12-24");
        await holiday("2026-12-25");
        const now = wib("2026-12-23T10:00:00");
        expect((await suggestTarget(admin.sub, ticket.number, { priority: "low" }, now)).suggested_at).toEqual(wib("2026-12-28T10:00:00"));

        await prisma.holiday.delete({ where: { date: new Date("2026-12-25T00:00:00.000Z") } });

        expect((await suggestTarget(admin.sub, ticket.number, { priority: "low" }, now)).suggested_at).toEqual(wib("2026-12-25T10:00:00"));
    });

    test("a holiday before today does not matter: only dates from today are read", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-04");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-11T18:00:00"));
    });

    test("every weekday of 400 days is a holiday: suggested_at is null, nothing throws, and a warning is logged (ADR 0017 decision 4)", async () => {
        const ticket = await insertTicket(rina, category);
        const start = Date.UTC(2027, 0, 11);
        const days = Array.from({ length: 400 }, (_, index) => new Date(start + index * 86_400_000)).filter((day) => day.getUTCDay() !== 0 && day.getUTCDay() !== 6);
        await prisma.holiday.createMany({ data: days.map((date) => ({ date, name: `${PREFIX}libur panjang` })) });
        const warn = spyOn(logger, "warn");

        try {
            const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, wib("2027-01-11T10:00:00"));

            expect(result).toEqual({ priority: "high", hours: 8, start_at: wib("2027-01-11T10:00:00"), suggested_at: null });
            expect(warn).toHaveBeenCalledTimes(1);
        } finally {
            warn.mockRestore();
        }
    });

    // D09 (one holiday read for each call) holds by structure: one `findMany` inside the `Promise.all` of `suggestTarget`, and no loop.
    // A `spyOn` on the Prisma delegate does not see the call, so no test counts reads.
});

// ---- Planned start: the anchor of the proposal is `start_at` (ADR 0024 decision 5, BR28, BR30, AC82, AC83) ----
describe("suggestTarget: the planned start as the anchor", () => {
    beforeEach(async () => {
        await deleteOwnHolidays();
    });
    afterEach(async () => {
        await deleteOwnHolidays();
    });

    test("AC82: an eight-hour default and a start on Monday 11 Jan 13.00 give 21.00 that day, and the answer echoes the start", async () => {
        const ticket = await insertTicket(rina, category);
        const start = wib("2027-01-11T13:00:00");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: start }, wib("2027-01-08T10:00:00"));

        expect(ResponseTicketTargetSuggestionSchema.safeParse(result).success).toBe(true);
        expect(result).toEqual({ priority: "high", hours: 8, start_at: start, suggested_at: wib("2027-01-11T21:00:00") });
    });

    test("AC82: a project and a procurement ticket get no proposal with a start, and the answer still echoes the start and names the hours", async () => {
        const start = wib("2027-01-11T13:00:00");
        const project = await insertTicket(rina, category, { type: "project" });
        const procurement = await insertTicket(rina, category, { type: "procurement" });

        const forProject = await suggestTarget(admin.sub, project.number, { priority: "high", start_at: start }, wib("2027-01-08T10:00:00"));
        const forProcurement = await suggestTarget(admin.sub, procurement.number, { priority: "medium", start_at: start }, wib("2027-01-08T10:00:00"));

        expect(forProject).toEqual({ priority: "high", hours: 8, start_at: start, suggested_at: null });
        expect(forProcurement).toEqual({ priority: "medium", hours: 24, start_at: start, suggested_at: null });
    });

    test("AC83: a Friday 15 Jan 20.00 start and eight hours skip the holiday Monday 18 Jan that lies outside the 400 days of today", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-18");
        // Today is 1 Dec 2025: its window ends in early Jan 2027, so only a read from the start day sees the holiday.
        const now = wib("2025-12-01T10:00:00");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: wib("2027-01-15T20:00:00") }, now);

        expect(result.suggested_at).toEqual(wib("2027-01-19T04:00:00"));
    });

    test("BR30: a start in the past is not refused; the proposal counts from that start", async () => {
        const ticket = await insertTicket(rina, category);
        const past = wib("2027-01-08T10:00:00");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: past }, wib("2027-01-11T10:00:00"));

        expect(result).toEqual({ priority: "high", hours: 8, start_at: past, suggested_at: wib("2027-01-08T18:00:00") });
    });

    test("without start_at the anchor is now and the answer echoes now", async () => {
        const ticket = await insertTicket(rina, category);
        const now = wib("2027-01-11T10:00:00");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high" }, now);

        expect(result.start_at).toEqual(now);
        expect(result.suggested_at).toEqual(wib("2027-01-11T18:00:00"));
    });

    test("a holiday between today and the start does not matter: the window starts at the Jakarta day of the start", async () => {
        const ticket = await insertTicket(rina, category);
        await holiday("2027-01-12");

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: wib("2027-01-13T10:00:00") }, wib("2027-01-11T10:00:00"));

        expect(result.suggested_at).toEqual(wib("2027-01-13T18:00:00"));
    });

    test("a guard stop with a start answers 200 with suggested_at null, echoes the start, and logs one warning", async () => {
        const ticket = await insertTicket(rina, category);
        const start = wib("2027-02-01T10:00:00");
        const first = Date.UTC(2027, 1, 1);
        const days = Array.from({ length: 400 }, (_, index) => new Date(first + index * 86_400_000)).filter((day) => day.getUTCDay() !== 0 && day.getUTCDay() !== 6);
        await prisma.holiday.createMany({ data: days.map((date) => ({ date, name: `${PREFIX}libur panjang` })) });
        const warn = spyOn(logger, "warn");

        try {
            const result = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: start }, wib("2027-01-11T10:00:00"));

            expect(result).toEqual({ priority: "high", hours: 8, start_at: start, suggested_at: null });
            expect(warn).toHaveBeenCalledTimes(1);
        } finally {
            warn.mockRestore();
        }
    });

    test("F1, F2: an anchor whose anchor + 400 days passes year 9999 gives 422 on start_at, before any holiday read", async () => {
        const ticket = await insertTicket(rina, category);
        const findMany = spyOn(prisma.holiday, "findMany");

        try {
            const error = await suggestTarget(admin.sub, ticket.number, { priority: "high", start_at: new Date("9999-12-31T23:59:59Z") }, wib("2027-01-11T10:00:00"))
                .then(() => null, (caught: unknown) => caught);

            expect(error).toBeInstanceOf(ValidationError);
            expect((error as ValidationError).details).toEqual([{ code: "custom", path: ["start_at"], message: "Waktu mulai tidak valid" }]);
            expect(findMany).not.toHaveBeenCalled();
        } finally {
            findMany.mockRestore();
        }
    });

    test("an offset input is echoed as the same instant in UTC (13.00+07:00 gives 06.00Z)", async () => {
        const ticket = await insertTicket(rina, category);
        const query = QueryTicketTargetSuggestionSchema.parse({ priority: "high", start_at: "2027-01-11T13:00:00+07:00" });

        const result = await suggestTarget(admin.sub, ticket.number, query, wib("2027-01-08T10:00:00"));

        expect(result.start_at.toISOString()).toBe("2027-01-11T06:00:00.000Z");
        expect(result.suggested_at?.toISOString()).toBe("2027-01-11T14:00:00.000Z");
    });
});
