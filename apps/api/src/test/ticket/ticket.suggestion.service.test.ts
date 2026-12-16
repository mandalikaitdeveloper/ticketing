import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ResponseTicketTargetSuggestionSchema } from "../../modules/application/ticket/ticket.schema.js";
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
        expect(high).toEqual({ priority: "high", hours: 8, suggested_at: wib("2027-01-11T18:00:00") });
        expect(medium).toEqual({ priority: "medium", hours: 24, suggested_at: wib("2027-01-12T10:00:00") });
        expect(low).toEqual({ priority: "low", hours: 48, suggested_at: wib("2027-01-13T10:00:00") });
    });

    test("AC21: a project ticket gives suggested_at null and still names the hours (BR8)", async () => {
        const ticket = await insertTicket(rina, category, { type: "project" });

        const result = await suggestTarget(admin.sub, ticket.number, { priority: "medium" }, wib("2027-01-11T10:00:00"));

        expect(result).toEqual({ priority: "medium", hours: 24, suggested_at: null });
    });

    test("AC23: Friday 10.00 with medium and low both give Monday 10.00", async () => {
        const ticket = await insertTicket(rina, category);
        const now = wib("2027-01-15T10:00:00");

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

            expect(result).toEqual({ priority: "high", hours: 6, suggested_at: wib("2027-01-11T16:00:00") });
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
