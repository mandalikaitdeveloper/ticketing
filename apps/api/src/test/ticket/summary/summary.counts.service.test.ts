import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
    ResponseTicketCategoryCountsSchema, ResponseTicketPriorityCountsSchema, ResponseTicketStatusCountsSchema,
} from "../../../modules/application/ticket/summary/summary.schema.js";
import { getCategoryCounts, getPriorityCounts, getStatusCounts } from "../../../modules/application/ticket/summary/summary.service.js";
import { resetDatabase } from "../../setup.js";
import { NOW_C, seedFixtureC, ticketStatementsOf } from "./summary.fixture.js";

// S7 T9: the status, priority, and category cards (AC14 to AC17, BR11 to BR13). The counts are global: each case starts from an empty database.
const PREFIX = "tsn-";

beforeEach(async () => {
    await resetDatabase();
});
afterEach(async () => {
    await resetDatabase();
});

describe("getStatusCounts (AC14, AC15)", () => {
    test("AC14: fixture C gives the 7 rows in TICKET_STATUS order: 3, 3, 1, 2, 1, 1, 1 and the total 12", async () => {
        await seedFixtureC(PREFIX);

        const answer = await getStatusCounts(NOW_C);

        expect(answer.items).toEqual([
            { status: "new", count: 3 },
            { status: "in_progress", count: 3 },
            { status: "waiting_requester", count: 1 },
            { status: "resolved", count: 2 },
            { status: "closed", count: 1 },
            { status: "rejected", count: 1 },
            { status: "cancelled", count: 1 },
        ]);
        expect(answer.total).toBe(12);
        expect(answer.generated_at).toEqual(NOW_C);
        expect(ResponseTicketStatusCountsSchema.safeParse(answer).success).toBe(true);
    });

    test("AC15: no ticket gives 7 rows of 0 and the total 0", async () => {
        const answer = await getStatusCounts(NOW_C);

        expect(answer.items).toHaveLength(7);
        expect(answer.items.every((item) => item.count === 0)).toBe(true);
        expect(answer.total).toBe(0);
    });

    test("the sum of the rows equals the total", async () => {
        await seedFixtureC(PREFIX);
        const answer = await getStatusCounts(NOW_C);
        expect(answer.items.reduce((sum, item) => sum + item.count, 0)).toBe(answer.total);
    });

    test("one statement reads the tickets (D09)", async () => {
        await seedFixtureC(PREFIX);
        const { statements } = await ticketStatementsOf(() => getStatusCounts(NOW_C));
        expect(statements).toHaveLength(1);
    });
});

describe("getPriorityCounts (AC16)", () => {
    test("AC16: fixture C gives high 3, medium 3, low 2, null 4 in that order, and they add up to 12", async () => {
        await seedFixtureC(PREFIX);

        const answer = await getPriorityCounts(NOW_C);

        expect(answer.items).toEqual([
            { priority: "high", count: 3 },
            { priority: "medium", count: 3 },
            { priority: "low", count: 2 },
            { priority: null, count: 4 },
        ]);
        expect(answer.total).toBe(12);
        expect(answer.generated_at).toEqual(NOW_C);
        expect(ResponseTicketPriorityCountsSchema.safeParse(answer).success).toBe(true);
    });

    test("no ticket gives the 4 rows of 0 and the total 0", async () => {
        const answer = await getPriorityCounts(NOW_C);

        expect(answer.items.map((item) => item.priority)).toEqual(["high", "medium", "low", null]);
        expect(answer.total).toBe(0);
    });

    test("one statement reads the tickets (D09)", async () => {
        await seedFixtureC(PREFIX);
        const { statements } = await ticketStatementsOf(() => getPriorityCounts(NOW_C));
        expect(statements).toHaveLength(1);
    });
});

describe("getCategoryCounts (AC17, BR13)", () => {
    test("AC17: rows in sort_order, name order; Printer lama is inactive with 1; Email has 0; Faks is absent; the sum is 12", async () => {
        await seedFixtureC(PREFIX);

        const answer = await getCategoryCounts(NOW_C);

        expect(answer.items.map((item) => [item.category.name, item.count, item.category.is_active])).toEqual([
            ["Akun dan akses", 1, true],
            ["Aplikasi", 4, true],
            ["Jaringan", 4, true],
            ["Perangkat kerja", 1, true],
            ["Lainnya", 1, true],
            ["Email", 0, true],
            ["Printer lama", 1, false],
        ]);
        expect(answer.items.map((item) => item.category.name)).not.toContain("Faks");
        expect(answer.total).toBe(12);
        expect(answer.items.reduce((sum, item) => sum + item.count, 0)).toBe(answer.total);
        expect(ResponseTicketCategoryCountsSchema.safeParse(answer).success).toBe(true);
    });

    test("with no ticket the active categories show with 0, the total is 0, and an inactive category with no ticket is absent", async () => {
        const answer = await getCategoryCounts(NOW_C);

        expect(answer.items.every((item) => item.count === 0 && item.category.is_active)).toBe(true);
        expect(answer.items).toHaveLength(5);
        expect(answer.total).toBe(0);
    });

    test("each category carries only its id, name, and is_active (BR17)", async () => {
        await seedFixtureC(PREFIX);
        const answer = await getCategoryCounts(NOW_C);
        for (const item of answer.items) expect(Object.keys(item.category).sort()).toEqual(["id", "is_active", "name"]);
    });

    test("one statement reads the tickets (D09)", async () => {
        await seedFixtureC(PREFIX);
        const { statements } = await ticketStatementsOf(() => getCategoryCounts(NOW_C));
        expect(statements).toHaveLength(1);
    });
});
