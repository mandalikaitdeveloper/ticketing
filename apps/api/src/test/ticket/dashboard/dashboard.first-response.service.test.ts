import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Ticket, TicketChangeType } from "@prisma/client";
import prisma from "../../../config/prisma.js";
import { ResponseTicketDashboardFirstResponseSchema } from "../../../modules/application/ticket/dashboard/dashboard.schema.js";
import { readFirstResponse } from "../../../modules/application/ticket/dashboard/dashboard.service.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { assignTicket } from "../../../modules/application/ticket/ticket.service.js";
import { listEntries } from "../../../modules/application/it-calendar/it-calendar.service.js";
import { ADMIN_SESSION, cleanupTickets, createPerson, insertTicket, presetKeys, STAFF_SESSION } from "../ticket.fixture.js";
import { jakarta, recordStatements, seedCast, ticketNumber, type Cast } from "./dashboard.fixture.js";

// Fixture prefix `dfr-`: cleanup deletes only these rows. The numbers of the fixtures start at 880000 (dashboard.fixture.ts).
const PREFIX = "dfr-";
// Wednesday 10 Feb 2027 10:00 Asia/Jakarta. The window starts 720 hours earlier: 11 Jan 2027 10:00.
const NOW = jakarta("2027-02-10T10:00");

let cast: Cast;

beforeEach(async () => {
    cast = await seedCast(PREFIX);
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

/** One history row at an exact time, written straight through Prisma (the S5 actions stamp the real clock). */
const insertChangeAt = (ticket: Ticket, type: TicketChangeType, version: number, at: Date) =>
    prisma.ticketChange.create({
        data: { ticket_number: ticket.number, type, version, actor_id: cast.s1.person.id, after: {}, created_at: at },
    });

type Options = { status?: Ticket["status"]; assignedAt?: string | null; responseAt?: string | null };

/** A ticket with its first assignment (the `assigned` history row) and its first response, both in Asia/Jakarta time. */
async function insertCase(label: number, { status = "in_progress", assignedAt = null, responseAt = null }: Options): Promise<Ticket> {
    const ticket = await insertTicket(cast.requester, cast.category, {
        number: ticketNumber(label), title: `TKT-${label}`, status, assignee_id: cast.s1.person.id,
        target_at: jakarta("2027-03-01T10:00"), first_responded_at: responseAt === null ? null : jakarta(responseAt),
    });
    if (assignedAt !== null) await insertChangeAt(ticket, "assigned", 2, jakarta(assignedAt));
    return ticket;
}

describe("readFirstResponse: the average and the count (BR8)", () => {
    test("AC13: two tickets of 150 and 240 minutes give 195 from 2 tickets", async () => {
        await insertCase(601, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:30" });
        await insertCase(602, { assignedAt: "2027-02-01T09:00", responseAt: "2027-02-01T13:00" });

        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: 195, ticket_count: 2, generated_at: NOW });
    });

    test("AC14: a reassigned ticket counts from the first `assigned` row: 120 minutes from 1 ticket", async () => {
        const ticket = await insertCase(603, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:00" });
        await insertChangeAt(ticket, "reassigned", 3, jakarta("2027-02-01T11:00"));

        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: 120, ticket_count: 1 });
    });

    test("a second `assigned` row never doubles the ticket and never moves the start (data.md → Data rules)", async () => {
        const ticket = await insertCase(604, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:00" });
        await insertChangeAt(ticket, "assigned", 3, jakarta("2027-02-01T11:30"));

        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: 120, ticket_count: 1 });
    });

    test("AC15: a first response exactly 30 days back counts; one minute earlier does not", async () => {
        await insertCase(605, { assignedAt: "2027-01-11T08:00", responseAt: "2027-01-11T10:00" });
        await insertCase(606, { assignedAt: "2027-01-11T07:00", responseAt: "2027-01-11T09:59" });

        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: 120, ticket_count: 1 });
    });

    test("a first response later than now is not in the window", async () => {
        await insertCase(607, { assignedAt: "2027-02-10T08:00", responseAt: "2027-02-10T10:01" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: null, ticket_count: 0 });
    });

    test("AC16: with no ticket the average is null and the count is 0, not zero minutes", async () => {
        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: null, ticket_count: 0 });
    });

    test("AC17: a ticket assigned with no response, and a ticket rejected after the assignment, are absent", async () => {
        await insertCase(608, { assignedAt: "2027-02-01T10:00" });
        await insertCase(609, { status: "rejected", assignedAt: "2027-02-01T10:00" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: null, ticket_count: 0 });
    });

    test("AC27: the read has no status filter (flow.md → First-response read): a rejected ticket that holds a first response in the window counts", async () => {
        await insertCase(620, { status: "rejected", assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:00" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: 120, ticket_count: 1 });
    });

    test("AC26: a response before the first assignment counts 0 minutes: 30 from 2 tickets", async () => {
        await insertCase(610, { assignedAt: "2027-02-01T09:30", responseAt: "2027-02-01T09:00" });
        await insertCase(611, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:00" });

        const result = await readFirstResponse(NOW);

        expect(result).toMatchObject({ average_minutes: 30, ticket_count: 2 });
    });

    test("a ticket with a response and no `assigned` row is absent (BR8: never assigned)", async () => {
        await insertCase(612, { responseAt: "2027-02-01T12:00" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: null, ticket_count: 0 });
    });

    test("rounding is half up: a mean of 90.5 minutes gives 91", async () => {
        await insertCase(613, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:30" });
        await insertCase(614, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:31" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: 91, ticket_count: 2 });
    });

    test("a mean of 90.33 minutes rounds down to 90", async () => {
        await insertCase(615, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:30" });
        await insertCase(616, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:30" });
        await insertCase(619, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T11:31" });

        expect(await readFirstResponse(NOW)).toMatchObject({ average_minutes: 90, ticket_count: 3 });
    });
});

describe("the test clock (automation AC37, BR25)", () => {
    test("AC37: assign at 10:00 and reply at 12:00 (test time) give test-time rows, a bar from 18 Jan, and a 120-minute card", async () => {
        const admin = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
        const ticket = await insertTicket(cast.requester, cast.category, { number: ticketNumber(630), title: "TKT-630", status: "new" });
        const assignedAt = jakarta("2027-01-18T10:00");
        const repliedAt = jakarta("2027-01-18T12:00");

        await assignTicket(admin.sub, ticket.number, { assignee_id: cast.s1.person.id, priority: "high", target_at: jakarta("2027-02-01T10:00"), start_mode: "now", version: 1 }, ADMIN_SESSION, assignedAt);
        await postReply(cast.s1.sub, ticket.number, { body: "Kami cek", version: 2, idempotency_key: crypto.randomUUID() }, [], STAFF_SESSION, repliedAt);

        const row = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "assigned" } });
        expect(row.created_at).toEqual(assignedAt);
        const replied = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "replied" } });
        expect(replied.created_at).toEqual(repliedAt);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).first_responded_at).toEqual(repliedAt);
        expect(await readFirstResponse(jakarta("2027-01-18T13:00"))).toMatchObject({ average_minutes: 120, ticket_count: 1 });
        // The calendar bar of the ticket starts at the assignment (test time).
        const bars = await listEntries(admin.sub, presetKeys({ it_admin: true }), { from: "2027-01-01", to: "2027-01-31" }, jakarta("2027-01-18T13:00"));
        expect(bars.entries.find((entry) => entry.title === "TKT-630")).toMatchObject({ start_date: "2027-01-18" });
    });
});

describe("readFirstResponse: the answer shape (BR13, AB3, N5)", () => {
    test("period_start is `now` minus 720 hours and generated_at is the one `now`", async () => {
        const result = await readFirstResponse(NOW);

        expect(result.period_start).toEqual(new Date(NOW.getTime() - 720 * 3_600_000));
        expect(result.period_start).toEqual(jakarta("2027-01-11T10:00"));
        expect(result.generated_at).toEqual(NOW);
    });

    test("the answer keys equal the keys of the shared schema, and the answer passes that schema", async () => {
        await insertCase(617, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:00" });

        const result = await readFirstResponse(NOW);

        expect(Object.keys(result).sort()).toEqual(Object.keys(ResponseTicketDashboardFirstResponseSchema.shape).sort());
        expect(ResponseTicketDashboardFirstResponseSchema.safeParse(result).success).toBe(true);
    });

    test("N5: the read is one SQL statement, with and without a ticket", async () => {
        await insertCase(618, { assignedAt: "2027-02-01T10:00", responseAt: "2027-02-01T12:00" });

        const withTicket = await recordStatements(() => readFirstResponse(NOW));
        await cleanupTickets(PREFIX);
        cast = await seedCast(PREFIX);
        const empty = await recordStatements(() => readFirstResponse(NOW));

        expect(withTicket.statements).toHaveLength(1);
        expect(empty.statements).toHaveLength(1);
    });
});
