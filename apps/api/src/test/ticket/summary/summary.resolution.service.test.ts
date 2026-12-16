import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketResolutionTimeSchema } from "../../../modules/application/ticket/summary/summary.schema.js";
import { getResolutionTime } from "../../../modules/application/ticket/summary/summary.service.js";
import { resetDatabase } from "../../setup.js";
import { createPerson, seedCategory, type TestPerson } from "../ticket.fixture.js";
import { insertResolvedTicket, jakartaAt, NOW_R, ticketStatementsOf, type HistoryStep } from "./summary.fixture.js";

// S7 T10: the card Rata-rata Waktu Selesai (AC24 to AC32, BR14 to BR16). "Now" is Wed 10 Feb 2027 10:00 Asia/Jakarta (fixture R).
const PREFIX = "tsr-";

let rina: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeEach(async () => {
    await resetDatabase();
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    staff = await createPerson(PREFIX, "staff", { name: "Staf", keys: { it_staff: true } });
    category = await seedCategory();
});
afterEach(async () => {
    await resetDatabase();
});

/** `at(day, hour, minute)` is a Jakarta time of February 2027. */
const feb = (day: number, hour: number, minute = 0): Date => jakartaAt(2, day, hour, minute);
const step = (type: HistoryStep["type"], at: Date): HistoryStep => ({ type, at });

type Seed = Parameters<typeof insertResolvedTicket>[3];
const seed = (options: Seed) => insertResolvedTicket(rina, staff, category, options);

/** Fixture R: R1 (high, 240), R2 (medium, 1800 minus 1440 waiting = 360), R3 (medium, 180). */
async function seedFixtureR() {
    await seed({ priority: "high", resolvedAt: feb(1, 12), steps: [step("assigned", feb(1, 8)), step("resolved", feb(1, 12))] });
    await seed({
        priority: "medium", status: "closed", resolvedAt: feb(3, 15),
        steps: [step("assigned", feb(2, 9)), step("info_requested", feb(2, 10)), step("answered", feb(3, 10)), step("resolved", feb(3, 15)), step("closed", feb(3, 16))],
    });
    await seed({ priority: "medium", resolvedAt: feb(4, 11), steps: [step("assigned", feb(4, 8)), step("resolved", feb(4, 11))] });
}

describe("getResolutionTime: the average (AC24, BR14 to BR16)", () => {
    test("AC24: fixture R gives overall 260 from 3, high 240 from 1, medium 270 from 2, low null from 0", async () => {
        await seedFixtureR();

        const answer = await getResolutionTime(NOW_R);

        expect(answer.overall).toEqual({ average_minutes: 260, ticket_count: 3 });
        expect(answer.by_priority).toEqual([
            { priority: "high", average_minutes: 240, ticket_count: 1 },
            { priority: "medium", average_minutes: 270, ticket_count: 2 },
            { priority: "low", average_minutes: null, ticket_count: 0 },
        ]);
        expect(answer.generated_at).toEqual(NOW_R);
        expect(ResponseTicketResolutionTimeSchema.safeParse(answer).success).toBe(true);
    });

    test("AC25: two waiting periods (60 and 120 minutes) are subtracted: 360 - 180 = 180", async () => {
        await seed({
            priority: "high", resolvedAt: feb(1, 14),
            steps: [
                step("assigned", feb(1, 8)), step("info_requested", feb(1, 9)), step("answered", feb(1, 10)),
                step("info_requested", feb(1, 11)), step("answered", feb(1, 13)), step("resolved", feb(1, 14)),
            ],
        });

        expect((await getResolutionTime(NOW_R)).overall).toEqual({ average_minutes: 180, ticket_count: 1 });
    });

    test("AC26: a reassign does not move the start: the first assignment counts (120)", async () => {
        await seed({
            priority: "high", resolvedAt: feb(1, 10),
            steps: [step("assigned", feb(1, 8)), step("reassigned", feb(1, 9)), step("resolved", feb(1, 10))],
        });

        expect((await getResolutionTime(NOW_R)).overall.average_minutes).toBe(120);
    });

    test("AC27: a reopened and resolved-again ticket uses the latest resolved_at: 300", async () => {
        await seed({
            priority: "high", resolvedAt: feb(1, 13),
            steps: [step("assigned", feb(1, 8)), step("resolved", feb(1, 10)), step("reopened", feb(1, 12)), step("resolved", feb(1, 13))],
        });

        expect((await getResolutionTime(NOW_R)).overall).toEqual({ average_minutes: 300, ticket_count: 1 });
    });

    test("AC28: a resolved_at exactly 30 days before now counts; one minute earlier does not", async () => {
        // now = 10 Feb 10:00, so the start is 11 Jan 10:00.
        await seed({ priority: "high", resolvedAt: jakartaAt(1, 11, 10, 0), steps: [step("assigned", jakartaAt(1, 11, 8)), step("resolved", jakartaAt(1, 11, 10, 0))] });
        await seed({ priority: "low", resolvedAt: jakartaAt(1, 11, 9, 59), steps: [step("assigned", jakartaAt(1, 11, 8)), step("resolved", jakartaAt(1, 11, 9, 59))] });

        const answer = await getResolutionTime(NOW_R);

        expect(answer.overall.ticket_count).toBe(1);
        expect(answer.by_priority.find((row) => row.priority === "high")?.ticket_count).toBe(1);
        expect(answer.by_priority.find((row) => row.priority === "low")?.ticket_count).toBe(0);
        expect(answer.period_start).toEqual(jakartaAt(1, 11, 10, 0));
    });

    test("a resolved_at later than now is not in the period", async () => {
        await seed({ priority: "high", resolvedAt: feb(10, 10, 1), steps: [step("assigned", feb(10, 8)), step("resolved", feb(10, 10, 1))] });

        expect((await getResolutionTime(NOW_R)).overall.ticket_count).toBe(0);
    });

    test("AC29: a reopened in_progress ticket, a closed ticket with no resolved_at, and a rejected ticket are absent", async () => {
        await seed({
            priority: "high", status: "in_progress", resolvedAt: null,
            steps: [step("assigned", feb(1, 8)), step("resolved", feb(1, 10)), step("reopened", feb(1, 12))],
        });
        await seed({ priority: "high", status: "closed", resolvedAt: null, steps: [step("assigned", feb(1, 8)), step("closed", feb(1, 12))] });
        const rejected = await seed({ priority: "high", status: "in_progress", resolvedAt: null, steps: [step("assigned", feb(1, 8))] });
        await prisma.$executeRaw`UPDATE tickets SET status = 'rejected'::"TicketStatus" WHERE number = ${rejected.number}`;

        expect((await getResolutionTime(NOW_R)).overall).toEqual({ average_minutes: null, ticket_count: 0 });
    });

    test("AC30: 61 and 62 minutes give 62 (61.5 rounded half up)", async () => {
        await seed({ priority: "high", resolvedAt: feb(1, 9, 1), steps: [step("assigned", feb(1, 8)), step("resolved", feb(1, 9, 1))] });
        await seed({ priority: "high", resolvedAt: feb(2, 9, 2), steps: [step("assigned", feb(2, 8)), step("resolved", feb(2, 9, 2))] });

        expect((await getResolutionTime(NOW_R)).overall).toEqual({ average_minutes: 62, ticket_count: 2 });
    });

    test("AC31: no ticket in the period gives null averages and 0 counts in the total and the three priority rows", async () => {
        const answer = await getResolutionTime(NOW_R);

        expect(answer.overall).toEqual({ average_minutes: null, ticket_count: 0 });
        expect(answer.by_priority.map((row) => [row.priority, row.average_minutes, row.ticket_count])).toEqual([
            ["high", null, 0], ["medium", null, 0], ["low", null, 0],
        ]);
    });

    test("AC32: the priority at the read decides the row: a ticket changed to low counts under low", async () => {
        await seedFixtureR();
        const r3 = await prisma.ticketChange.findFirstOrThrow({ where: { type: "resolved", created_at: feb(4, 11) } });
        await prisma.ticket.update({ where: { number: r3.ticket_number }, data: { priority: "low" } });

        const answer = await getResolutionTime(NOW_R);

        expect(answer.by_priority).toEqual([
            { priority: "high", average_minutes: 240, ticket_count: 1 },
            { priority: "medium", average_minutes: 360, ticket_count: 1 },
            { priority: "low", average_minutes: 180, ticket_count: 1 },
        ]);
    });
});

describe("getResolutionTime: edge rules of the time (flow.md → Time, BR15)", () => {
    test("a negative time per ticket counts as 0 (a wait that started before the first assignment)", async () => {
        // Total 150 minutes (10:00 to 12:30), waiting 240 minutes (08:00 to 12:00): the difference is negative.
        await seed({
            priority: "high", resolvedAt: feb(1, 12, 30),
            steps: [step("info_requested", feb(1, 8)), step("assigned", feb(1, 10)), step("answered", feb(1, 12)), step("resolved", feb(1, 12, 30))],
        });

        expect((await getResolutionTime(NOW_R)).overall).toEqual({ average_minutes: 0, ticket_count: 1 });
    });

    test("a resolved ticket with no assigned row is absent", async () => {
        await seed({ priority: "high", resolvedAt: feb(1, 12), steps: [step("resolved", feb(1, 12))] });

        expect((await getResolutionTime(NOW_R)).overall.ticket_count).toBe(0);
    });

    test("an answered row at the same time as resolved_at still pairs with its question", async () => {
        await seed({
            priority: "high", resolvedAt: feb(1, 12),
            steps: [step("assigned", feb(1, 8)), step("info_requested", feb(1, 10)), step("answered", feb(1, 12)), step("resolved", feb(1, 12))],
        });

        // 240 minutes minus 120 waiting.
        expect((await getResolutionTime(NOW_R)).overall.average_minutes).toBe(120);
    });

    test("an open question after resolved_at is ignored (a wait never reaches past the resolve)", async () => {
        await seed({
            priority: "high", resolvedAt: feb(1, 12),
            steps: [step("assigned", feb(1, 8)), step("resolved", feb(1, 12)), step("info_requested", feb(1, 13))],
        });

        expect((await getResolutionTime(NOW_R)).overall.average_minutes).toBe(240);
    });

    test("no by_priority row has a null priority, and the period starts 720 hours before now", async () => {
        await seedFixtureR();

        const answer = await getResolutionTime(NOW_R);

        expect(answer.by_priority.every((row) => row.priority !== null)).toBe(true);
        expect(answer.period_start).toEqual(new Date(NOW_R.getTime() - 720 * 3_600_000));
    });

    test("one statement reads the tickets (D09)", async () => {
        await seedFixtureR();

        const { statements } = await ticketStatementsOf(() => getResolutionTime(NOW_R));

        expect(statements).toHaveLength(1);
    });
});
