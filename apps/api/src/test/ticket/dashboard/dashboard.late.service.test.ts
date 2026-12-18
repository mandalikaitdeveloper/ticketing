import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketDashboardLateSchema } from "../../../modules/application/ticket/dashboard/dashboard.schema.js";
import { readLate } from "../../../modules/application/ticket/dashboard/dashboard.service.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { targetMark } from "../../../modules/application/ticket/ticket.utils.js";
import { addHelpers, cleanupTickets, insertTicket, REQUESTER_SESSION } from "../ticket.fixture.js";
import {
    insertAssigned, jakarta, NOW, recordStatements, seedCast, seedReadmeTickets, ticketNumber, type Cast,
} from "./dashboard.fixture.js";

// Fixture prefix `dlt-`: cleanup deletes only these rows. The numbers of the fixtures start at 880000 (dashboard.fixture.ts).
const PREFIX = "dlt-";

let cast: Cast;

beforeEach(async () => {
    cast = await seedCast(PREFIX);
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

const numbers = (result: Awaited<ReturnType<typeof readLate>>): number[] => result.items.map((item) => item.number);

describe("readLate: helpers (AC104)", () => {
    test("AC104: a late ticket with helpers counts once, and its row names the PIC, never a helper", async () => {
        const late = await insertAssigned(cast, 301, "in_progress", cast.s1, jakarta("2027-01-15T10:00"));
        await addHelpers(late, cast.s2, cast.s3);

        const result = await readLate(NOW);

        expect(result.count).toBe(1);
        expect(result.items).toHaveLength(1);
        expect(result.items[0]?.assignee).toEqual({ id: cast.s1.person.id, name: "Staf S1" });
    });
});

describe("readLate: the README fixtures (BR3, BR4, BR14)", () => {
    beforeEach(async () => {
        await seedReadmeTickets(cast);
    });

    test("AC5: the count is 2: TKT-101 and TKT-102", async () => {
        const result = await readLate(NOW);

        expect(result.count).toBe(2);
        expect(numbers(result)).toEqual([ticketNumber(101), ticketNumber(102)]);
    });

    test("AC6: waiting, resolved, closed, a target equal to now, and a target one minute later are not late", async () => {
        const result = await readLate(NOW);

        for (const label of [103, 104, 105, 106, 108]) expect(numbers(result)).not.toContain(ticketNumber(label));
    });

    test("AC9: TKT-101 comes first with Staf S1 and 4320 minutes, TKT-102 second with Staf S2 and 60 minutes", async () => {
        const result = await readLate(NOW);

        expect(result.items[0]).toMatchObject({
            number: ticketNumber(101), title: "TKT-101", assignee: { id: cast.s1.person.id, name: "Staf S1" }, late_minutes: 4320,
        });
        expect(result.items[0]?.target_at).toEqual(jakarta("2027-01-15T10:00"));
        expect(result.items[1]).toMatchObject({ number: ticketNumber(102), assignee: { id: cast.s2.person.id, name: "Staf S2" }, late_minutes: 60 });
    });

    test("AC18: two minutes later, at 10:02, TKT-105 and TKT-106 are late too and the count is 4", async () => {
        const result = await readLate(jakarta("2027-01-18T10:02"));

        expect(result.count).toBe(4);
        expect(numbers(result)).toEqual([ticketNumber(101), ticketNumber(102), ticketNumber(105), ticketNumber(106)]);
        expect(result.items.map((item) => item.late_minutes)).toEqual([4322, 62, 2, 1]);
    });

    test("AC22: TKT-107 of Budi, who holds no IT Staff key, is late at 20 Jan 10:01 and shows Budi as assignee (BR14)", async () => {
        const result = await readLate(jakarta("2027-01-20T10:01"));

        const row = result.items.find((item) => item.number === ticketNumber(107));
        expect(row).toMatchObject({ assignee: { id: cast.budi.person.id, name: "Budi" }, late_minutes: 1 });
    });

    test("a late time under one minute is 0 minutes, and the answer carries the one `now` as generated_at (flow.md → Time)", async () => {
        const result = await readLate(new Date(jakarta("2027-01-18T09:00").getTime() + 30_000));

        expect(result.items.find((item) => item.number === ticketNumber(102))?.late_minutes).toBe(0);
        expect(result.generated_at).toEqual(new Date(jakarta("2027-01-18T09:00").getTime() + 30_000));
    });

    test("the late set equals the open fixtures whose targetMark is overdue (N6, ADR 0020 decision 3)", async () => {
        const rows = await prisma.ticket.findMany({ where: { number: { in: [101, 102, 103, 104, 105, 106, 107, 108].map(ticketNumber) } } });
        const overdue = rows
            .filter((row) => row.status !== "resolved" && row.status !== "closed")
            .filter((row) => targetMark({ status: row.status, assigned: row.assignee_id !== null, target_at: row.target_at, resolved_at: row.resolved_at }, NOW) === "overdue")
            .map((row) => row.number)
            .sort((a, b) => a - b);

        const result = await readLate(NOW);

        expect([...numbers(result)].sort((a, b) => a - b)).toEqual(overdue);
        expect(result.count).toBe(overdue.length);
    });

    test("AB3: the answer keys equal the keys of the shared schema, and the answer passes that schema", async () => {
        const result = await readLate(NOW);

        expect(Object.keys(result).sort()).toEqual(Object.keys(ResponseTicketDashboardLateSchema.shape).sort());
        expect(Object.keys(result.items[0]!).sort()).toEqual(Object.keys(ResponseTicketDashboardLateSchema.shape.items.element.shape).sort());
        expect(Object.keys(result.items[0]!.assignee).sort()).toEqual(["id", "name"]);
        expect(ResponseTicketDashboardLateSchema.safeParse(result).success).toBe(true);
    });

    test("N5: the count and the rows come from one SQL statement", async () => {
        const { result, statements } = await recordStatements(() => readLate(NOW));

        expect(result.count).toBe(2);
        expect(statements).toHaveLength(1);
    });
});

describe("readLate: order and bound (BR4)", () => {
    test("AC7: seven late tickets give count 7 and five rows; the equal target is broken by the lower number", async () => {
        const targets: [number, string][] = [
            [201, "2027-01-11T10:00"], [202, "2027-01-12T10:00"], [203, "2027-01-13T10:00"], [204, "2027-01-13T10:00"],
            [205, "2027-01-14T10:00"], [206, "2027-01-15T10:00"], [207, "2027-01-16T10:00"],
        ];
        // Inserted in reverse, so the order of the answer cannot come from the insert order.
        for (const [label, target] of [...targets].reverse()) await insertAssigned(cast, label, "in_progress", cast.s1, jakarta(target));

        const result = await readLate(NOW);

        expect(result.count).toBe(7);
        expect(numbers(result)).toEqual([201, 202, 203, 204, 205].map(ticketNumber));
    });

    test("AC8: with no late ticket the count is 0 and the list is empty", async () => {
        await insertAssigned(cast, 301, "in_progress", cast.s1, jakarta("2027-01-19T10:00"));

        expect(await readLate(NOW)).toMatchObject({ count: 0, items: [], generated_at: NOW });
    });

    test("an empty table also gives count 0", async () => {
        expect(await readLate(NOW)).toMatchObject({ count: 0, items: [] });
    });

    test("a new ticket without an assignee has no target and is never late", async () => {
        await insertTicket(cast.requester, cast.category, { number: ticketNumber(302), status: "new" });

        expect((await readLate(NOW)).count).toBe(0);
    });
});

describe("readLate: the target that the ticket holds now (BR15, AC23)", () => {
    test("AC23: a target moved from 15 Jan to 19 Jan by the S6 answer is not late on 18 Jan 10:00", async () => {
        // Waiting since Mon 11 Jan 10:00, answered Wed 13 Jan 10:00 (48 h): the S6 writer moves Fri 15 Jan 10:00 to Tue 19 Jan 10:00.
        const ticket = await insertAssigned(cast, 401, "waiting_requester", cast.s1, jakarta("2027-01-15T10:00"), {
            version: 4, waiting_since: jakarta("2027-01-11T10:00"),
        });
        expect((await readLate(jakarta("2027-01-14T10:00"))).count).toBe(0);

        await postReply(
            cast.requester.sub, ticket.number, { body: "Ini fotonya", version: 4, idempotency_key: crypto.randomUUID() }, [],
            REQUESTER_SESSION, jakarta("2027-01-13T10:00"),
        );

        const moved = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });
        expect(moved).toMatchObject({ status: "in_progress", target_at: jakarta("2027-01-19T10:00") });
        expect((await readLate(NOW)).count).toBe(0);
        expect((await readLate(jakarta("2027-01-19T10:01"))).count).toBe(1);
    });
});
