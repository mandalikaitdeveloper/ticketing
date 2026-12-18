import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketCountersSchema } from "../../../modules/application/ticket/summary/summary.schema.js";
import { getTicketCounters } from "../../../modules/application/ticket/summary/summary.service.js";
import { resetDatabase } from "../../setup.js";
import { addHelpers, createPerson, insertTicket, REQUESTER_SESSION, seedCategory, sessionOf } from "../ticket.fixture.js";
import { jakarta, NOW_C, seedFixtureC, sessionOfC, ticketStatementsOf, type FixtureC } from "./summary.fixture.js";

// S7 T8: the menu counters (AC1 to AC9, BR2 to BR4, BR7, BR8). The counts are global, so each case starts from an empty database.
const PREFIX = "tsc-";

let fx: FixtureC;

beforeEach(async () => {
    await resetDatabase();
    fx = await seedFixtureC(PREFIX);
});
afterEach(async () => {
    await resetDatabase();
});

const read = async (who: keyof FixtureC["people"], now: Date = NOW_C) => {
    const person = fx.people[who];
    return getTicketCounters(person.sub, sessionOfC(who), now);
};

/**
 * The tickets that one counter holds, by README label (AC1 to AC6). A counter returns a number, so membership is found by leaving one
 * ticket out: the ticket becomes `cancelled` (no counter reads that status), the viewer reads again, and the ticket is
 * put back. A ticket is a member when the counter drops by one without it.
 */
async function membersOf(who: keyof FixtureC["people"], counter: "my_tickets" | "worklist" | "assignment_queue", now: Date = NOW_C): Promise<string[]> {
    const total = (await read(who, now))[counter] as number;
    const members: string[] = [];
    for (const [label, ticket] of Object.entries(fx.tickets)) {
        // The CHECK constraints tie `waiting_since`, `resolved_at`, and `close_allowed_at` to the status, so they move with it.
        await prisma.ticket.update({ where: { number: ticket.number }, data: { status: "cancelled", waiting_since: null, resolved_at: null, close_allowed_at: null } });
        const without = (await read(who, now))[counter] as number;
        await prisma.ticket.update({
            where: { number: ticket.number },
            data: { status: ticket.status, waiting_since: ticket.waiting_since, resolved_at: ticket.resolved_at, close_allowed_at: ticket.close_allowed_at },
        });
        if (without === total - 1) members.push(label);
    }
    expect((await read(who, now))[counter]).toBe(total);
    return members.sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));
}

describe("getTicketCounters: the tickets of each counter (AC1, AC2, AC3, AC5, AC6)", () => {
    test("AC1: Rina's Tiket Saya holds TKT-5 and TKT-6; TKT-1, TKT-3, TKT-4, TKT-8, and TKT-10 do not count", async () => {
        expect(await membersOf("rina", "my_tickets")).toEqual(["TKT-5", "TKT-6"]);
    });

    test("AC2: Dani's Tiket Saya holds TKT-7; TKT-2, TKT-9, TKT-11, and TKT-12 do not count", async () => {
        expect(await membersOf("dani", "my_tickets")).toEqual(["TKT-7"]);
    });

    test("AC3: S1's Antrean Saya holds TKT-3, TKT-4, and TKT-6; TKT-5, TKT-7, and TKT-8 do not count", async () => {
        expect(await membersOf("s1", "worklist")).toEqual(["TKT-3", "TKT-4", "TKT-6"]);
    });

    test("AC5: S2's Antrean Saya holds TKT-9 only, and no ticket of S1", async () => {
        expect(await membersOf("s2", "worklist")).toEqual(["TKT-9"]);
    });

    test("AC6: A1's Penugasan Tiket holds TKT-1 and TKT-2; TKT-3, TKT-10, and TKT-11 do not count", async () => {
        expect(await membersOf("a1", "assignment_queue")).toEqual(["TKT-1", "TKT-2"]);
    });
});

describe("getTicketCounters: the count of each entry", () => {
    test("AC1: Rina has 2 in Tiket Saya (TKT-5 waiting, TKT-6 resolved)", async () => {
        expect((await read("rina")).my_tickets).toBe(2);
    });

    test("AC2: Dani has 1 in Tiket Saya (TKT-7)", async () => {
        expect((await read("dani")).my_tickets).toBe(1);
    });

    test("AC3: Staf S1 has 3 in Antrean Saya (TKT-3, TKT-4, TKT-6); waiting, not-yet-closable, and closed tickets do not count", async () => {
        expect((await read("s1")).worklist).toBe(3);
    });

    test("AC4: Staf S1 has 4 at 25 Jan 10:00 (TKT-7 close allowed) and 3 at 09:59", async () => {
        expect((await read("s1", jakarta(25, 10))).worklist).toBe(4);
        expect((await read("s1", jakarta(25, 9, 59))).worklist).toBe(3);
    });

    test("AC5: Staf S2 has 1 in Antrean Saya (TKT-9) and sees no ticket of Staf S1", async () => {
        expect((await read("s2")).worklist).toBe(1);
    });

    test("AC6: A1 has 2 in Penugasan Tiket (TKT-1, TKT-2)", async () => {
        expect((await read("a1")).assignment_queue).toBe(2);
    });

    test("AC7: A2 has Penugasan Tiket 2 and Antrean Saya 1 (TKT-12), and no Tiket Saya counter", async () => {
        const counters = await read("a2");
        expect(counters.assignment_queue).toBe(2);
        expect(counters.worklist).toBe(1);
        expect(counters.my_tickets).toBeNull();
    });
});

describe("getTicketCounters: the null matrix of the six key sets (rbac BR3, BR8, ui.md → Permission matrix)", () => {
    // Requester, IT Staff, IT Admin, IT Admin with the IT Staff preset, is_system, Requester with the IT Staff preset.
    // Each counter needs its own read key, so Eka (read-own and read-assigned) has a Tiket Saya counter of 0 (no role is derived any more).
    const matrix: Array<[keyof FixtureC["people"], { my_tickets: number | null; worklist: number | null; assignment_queue: number | null }]> = [
        ["rina", { my_tickets: 2, worklist: null, assignment_queue: null }],
        ["s1", { my_tickets: null, worklist: 3, assignment_queue: null }],
        ["a1", { my_tickets: null, worklist: null, assignment_queue: 2 }],
        ["a2", { my_tickets: null, worklist: 1, assignment_queue: 2 }],
        ["z", { my_tickets: null, worklist: null, assignment_queue: 2 }],
        ["eka", { my_tickets: 0, worklist: 0, assignment_queue: null }],
    ];
    for (const [who, expected] of matrix) {
        test(`${who}: ${JSON.stringify(expected)}`, async () => {
            const counters = await read(who);

            expect({ my_tickets: counters.my_tickets, worklist: counters.worklist, assignment_queue: counters.assignment_queue }).toEqual(expected);
            expect(ResponseTicketCountersSchema.safeParse(counters).success).toBe(true);
        });
    }

    test("AC8: Z (is_system, no key) has only Penugasan Tiket; the bypass is not an IT Staff key", async () => {
        const counters = await read("z");
        expect(counters.assignment_queue).toBe(2);
        expect(counters.worklist).toBeNull();
        expect(counters.my_tickets).toBeNull();
    });

    test("the answer carries generated_at equal to the now of the call", async () => {
        expect((await read("rina")).generated_at).toEqual(NOW_C);
    });
});

describe("getTicketCounters: the read cost (D09, N5)", () => {
    test("a Requester runs one statement that counts only Tiket Saya (no count for a null counter)", async () => {
        const { statements } = await ticketStatementsOf(() => read("rina"));
        expect(statements).toHaveLength(1);
        expect(statements[0]).toContain("my_tickets");
        expect(statements[0]).not.toContain("worklist");
        expect(statements[0]).not.toContain("assignment_queue");
    });

    test("A2 runs one statement for the two applying counters", async () => {
        const { statements } = await ticketStatementsOf(() => read("a2"));
        expect(statements).toHaveLength(1);
        expect(statements[0]).toContain("worklist");
        expect(statements[0]).toContain("assignment_queue");
        expect(statements[0]).not.toContain("my_tickets");
    });

    test("a session with no read key reads nothing and every counter is null", async () => {
        const nobody = await createPerson(PREFIX, "nobody", { keys: {} });
        const { result, statements } = await ticketStatementsOf(() => getTicketCounters(nobody.sub, sessionOf([]), NOW_C));
        expect(statements).toHaveLength(0);
        expect([result.my_tickets, result.worklist, result.assignment_queue]).toEqual([null, null, null]);
    });
});

describe("getTicketCounters: the person row", () => {
    test("a session with no person row gives 403 and no count runs", async () => {
        const { statements } = await ticketStatementsOf(async () => {
            await expect(getTicketCounters("tsc-unknown-sub", REQUESTER_SESSION, NOW_C)).rejects.toMatchObject({
                statusCode: 403,
            });
        });
        expect(statements).toHaveLength(0);
    });

    test("the scope is the person of the session: another person's tickets never count (AB3)", async () => {
        const counters = await read("dani");
        // Rina holds 2 tickets that count for a Requester; Dani sees only his own 1.
        expect(counters.my_tickets).toBe(1);
    });
});

describe("getTicketCounters: helpers (AC100, BR45)", () => {
    const BASE = 990_100;
    const teamTicket = async (offset: number, overrides: Parameters<typeof insertTicket>[2]) => {
        const ticket = await insertTicket(fx.people.rina, await seedCategory(), { number: BASE + offset, assignee_id: fx.people.s2.person.id, ...overrides });
        await addHelpers(ticket, fx.people.s1);
        return ticket;
    };

    test("AC100: a new ticket and an in_progress ticket of a helper add one each to Antrean Saya", async () => {
        const before = (await read("s1")).worklist as number;

        await teamTicket(1, { status: "new" });
        await teamTicket(2, { status: "in_progress" });

        expect((await read("s1")).worklist).toBe(before + 2);
    });

    test("AC100: a waiting, a resolved, and a closed ticket of a helper add nothing, also when the close moment has passed", async () => {
        const before = (await read("s1")).worklist as number;

        await teamTicket(3, { status: "waiting_requester" });
        await teamTicket(4, { status: "resolved", resolved_at: jakarta(10, 9), close_allowed_at: jakarta(11, 9) });
        await teamTicket(5, { status: "closed", resolved_at: jakarta(10, 9), close_allowed_at: jakarta(11, 9) });

        expect((await read("s1")).worklist).toBe(before);
    });

    test("AC100: a resolved ticket of the PIC past its close moment counts for the PIC only", async () => {
        const before = (await read("s2")).worklist as number;

        await teamTicket(6, { status: "resolved", resolved_at: jakarta(10, 9), close_allowed_at: jakarta(11, 9) });

        expect((await read("s2")).worklist).toBe(before + 1);
    });

    test("AC100: a helper removed from the ticket stops counting at once", async () => {
        const before = (await read("s1")).worklist as number;
        const ticket = await teamTicket(7, { status: "in_progress" });
        expect((await read("s1")).worklist).toBe(before + 1);

        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });

        expect((await read("s1")).worklist).toBe(before);
    });

    test("D09: the counter is still one statement with a helper in the scope", async () => {
        await teamTicket(8, { status: "in_progress" });

        const { statements } = await ticketStatementsOf(() => read("s1"));

        expect(statements).toHaveLength(1);
    });
});
