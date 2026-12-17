import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import prisma from "../../../config/prisma.js";
import { redisClient } from "../../../config/redis.js";
import { changeTicketPriority } from "../../../modules/application/ticket/ticket.service.js";
import {
    acquireTicketWaitingLock, releaseTicketWaitingLock, TICKET_WAITING_LOCK_KEY,
} from "../../../modules/application/ticket/work/jobs/ticket-waiting.queue.js";
import { runTicketWaiting } from "../../../modules/application/ticket/work/jobs/ticket-waiting.service.js";
import { processTicketWaitingJob } from "../../../modules/application/ticket/work/jobs/ticket-waiting.worker.js";
import { ADMIN_SESSION, lockWaiters, raceOnHeldLock, seedCategory, insertTicket, waitUntil } from "../ticket.fixture.js";
import {
    cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, type NotificationWorld,
} from "../notification/notification.fixture.js";

// S10 T15: the waiting job (AC7 to AC10, AC12, AC28, AC29, AC33, A1, BR4 to BR9, BR20, BR21). Prefix `tjw-`. Every run passes `now` (N6).
const PREFIX = "tjw-";
const BASE_NUMBER = 859_000;
const wib = (iso: string) => new Date(`${iso}+07:00`);
const iso = (text: string) => wib(text).toISOString();

let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
    category = await seedCategory();
});
afterEach(async () => {
    await clearTicketsOnly(PREFIX);
    await redisClient.del(TICKET_WAITING_LOCK_KEY);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

type WaitingOptions = {
    priority?: "high" | "medium" | "low";
    reminder?: string | null;
    drop?: string | null;
    close?: string | null;
    dropped?: boolean;
    version?: number;
};

/** A ticket of S1 that waits since Mon 11 Jan 2027 10:00 with the schedule of AC1, unless the options change it. */
async function waiting(offset: number, options: WaitingOptions = {}) {
    const priority = options.priority ?? "high";
    const withPair = priority !== "low";
    const reminder = options.reminder === undefined ? (withPair ? "2027-01-15T10:00:00" : null) : options.reminder;
    const drop = options.drop === undefined ? (withPair ? "2027-01-18T10:00:00" : null) : options.drop;
    const close = options.close === undefined ? "2027-01-18T10:00:00" : options.close;
    const ticket = await insertTicket(world.rina, category, {
        number: BASE_NUMBER + offset, status: "waiting_requester", assignee_id: world.s1.person.id, priority, version: options.version ?? 4,
        waiting_since: wib("2027-01-11T10:00:00"), target_at: wib("2027-02-20T10:00:00"),
    });
    await prisma.ticket.update({
        where: { number: ticket.number },
        data: {
            priority_reminder_at: reminder === null ? null : wib(reminder), next_priority_drop_at: drop === null ? null : wib(drop),
            no_response_close_at: close === null ? null : wib(close), wait_priority_dropped: options.dropped ?? false,
        },
    });
    return ticket;
}

const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const moments = async (number: number) => {
    const row = await stored(number);
    return {
        priority: row.priority, reminder: row.priority_reminder_at?.toISOString() ?? null, drop: row.next_priority_drop_at?.toISOString() ?? null,
        close: row.no_response_close_at?.toISOString() ?? null, dropped: row.wait_priority_dropped, version: row.version,
    };
};
const notices = (number: number, type: "priority_reminder" | "priority_dropped") => prisma.notification.count({ where: { ticket_number: number, type } });

describe("reminders (AC7, BR4, BR20)", () => {
    test("AC7: at Fri 15 Jan 10:05 Rina has one reminder and the priority is `high`; at 09:55 nobody has one", async () => {
        const early = await waiting(1);
        const late = await waiting(2);

        await runTicketWaiting(wib("2027-01-15T09:55:00"));
        expect(await notices(early.number, "priority_reminder")).toBe(0);

        const result = await runTicketWaiting(wib("2027-01-15T10:05:00"));

        expect(result).toMatchObject({ reminded: 2, dropped: 0 });
        expect(await recipientsOf(late.number, "priority_reminder", world)).toEqual({ rina: "requester" });
        expect((await stored(late.number)).priority).toBe("high");
    });

    test("a run at 10:10 sends no second reminder for the same moment", async () => {
        const ticket = await waiting(3);

        await runTicketWaiting(wib("2027-01-15T10:05:00"));
        await runTicketWaiting(wib("2027-01-15T10:10:00"));

        expect(await notices(ticket.number, "priority_reminder")).toBe(1);
    });

    test("an already sent reminder does not fill the batch of 500: an unsent one is still found", async () => {
        const sent = await waiting(4);
        await runTicketWaiting(wib("2027-01-15T10:05:00"));
        const fresh = await waiting(5, { reminder: "2027-01-15T10:02:00" });

        await runTicketWaiting(wib("2027-01-15T10:10:00"));

        expect(await notices(sent.number, "priority_reminder")).toBe(1);
        expect(await notices(fresh.number, "priority_reminder")).toBe(1);
    });
});

describe("drops (AC8, AC9, BR5 to BR8, BR19)", () => {
    test("AC8: at Mon 18 Jan 10:05 the priority is `medium`, version +1, one history row of the system, five notices, the next moments from the old drop", async () => {
        const ticket = await waiting(10);
        await runTicketWaiting(wib("2027-01-15T10:05:00"));

        const result = await runTicketWaiting(wib("2027-01-18T10:05:00"));

        expect(result).toMatchObject({ dropped: 1 });
        expect(await moments(ticket.number)).toEqual({
            priority: "medium", reminder: iso("2027-01-22T10:00:00"), drop: iso("2027-01-25T10:00:00"), close: iso("2027-01-18T10:00:00"), dropped: true, version: 5,
        });
        const rows = (await history(ticket.number)).filter((row) => row.type === "priority_dropped");
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            version: 5, actor_id: null, before: { priority: "high" }, after: { priority: "medium", next_priority_drop_at: iso("2027-01-25T10:00:00") },
        });
        expect(await recipientsOf(ticket.number, "priority_dropped", world)).toEqual({
            rina: "requester", s1: "assignee", a1: "it_admin", a2: "it_admin", a3: "it_admin",
        });
        expect(await notices(ticket.number, "priority_reminder")).toBe(1);
        // AC41 (notification BR23): every drop notice names the new level; the reminder names none.
        const levels = await prisma.notification.findMany({ where: { ticket_number: ticket.number }, select: { type: true, priority: true } });
        expect(levels.filter((row) => row.type === "priority_dropped").map((row) => row.priority)).toEqual(["medium", "medium", "medium", "medium", "medium"]);
        expect(levels.filter((row) => row.type === "priority_reminder").map((row) => row.priority)).toEqual([null]);
    });

    test("AC41: the second drop names `low`", async () => {
        const ticket = await waiting(25);
        for (const at of ["2027-01-15T10:05:00", "2027-01-18T10:05:00", "2027-01-25T10:05:00"]) await runTicketWaiting(wib(at));

        const levels = await prisma.notification.findMany({ where: { ticket_number: ticket.number, type: "priority_dropped" }, orderBy: { id: "asc" }, select: { priority: true } });

        expect(levels.map((row) => row.priority)).toEqual(["medium", "medium", "medium", "medium", "medium", "low", "low", "low", "low", "low"]);
    });

    test("AC9: a second reminder on Fri 22 Jan, the drop to `low` on Mon 25 Jan with no moment left, and no change on Mon 1 Feb", async () => {
        const ticket = await waiting(11);
        for (const at of ["2027-01-15T10:05:00", "2027-01-18T10:05:00"]) await runTicketWaiting(wib(at));

        await runTicketWaiting(wib("2027-01-22T10:05:00"));
        expect(await notices(ticket.number, "priority_reminder")).toBe(2);

        await runTicketWaiting(wib("2027-01-25T10:05:00"));
        expect(await moments(ticket.number)).toEqual({ priority: "low", reminder: null, drop: null, close: iso("2027-01-18T10:00:00"), dropped: true, version: 6 });

        const before = await moments(ticket.number);
        const result = await runTicketWaiting(wib("2027-02-01T10:05:00"));
        expect(result).toEqual({ adopted: 0, dropped: 0, reminded: 0 });
        expect(await moments(ticket.number)).toEqual(before);
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });

    test("AC10: a second run at 10:10 adds no drop and no notice", async () => {
        const ticket = await waiting(12);
        await runTicketWaiting(wib("2027-01-18T10:05:00"));
        const noticeCount = await prisma.notification.count({ where: { ticket_number: ticket.number } });

        const second = await runTicketWaiting(wib("2027-01-18T10:10:00"));

        expect(second.dropped).toBe(0);
        expect((await stored(ticket.number)).version).toBe(5);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(noticeCount);
    });

    test("AC10: two runs at the same moment (held lock): one drop, one notice for each recipient", async () => {
        const ticket = await waiting(13);

        const results = await raceOnHeldLock(ticket.number, 2, () => [runTicketWaiting(wib("2027-01-18T10:05:00")), runTicketWaiting(wib("2027-01-18T10:05:00"))]);

        expect(results.every((item) => item.status === "fulfilled")).toBe(true);
        expect((await history(ticket.number)).filter((row) => row.type === "priority_dropped")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(5);
        expect(await notices(ticket.number, "priority_dropped")).toBe(5);
    });

    test("AC12: an answer that holds the row lock commits first: no drop follows it", async () => {
        const ticket = await waiting(14);
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const answer = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${ticket.number} FOR UPDATE`;
            taken();
            await released;
            await tx.$executeRaw`
                UPDATE tickets SET status = 'in_progress'::"TicketStatus", waiting_since = NULL, priority_reminder_at = NULL, next_priority_drop_at = NULL,
                    no_response_close_at = NULL, wait_priority_dropped = false, version = version + 1 WHERE number = ${ticket.number}`;
        }, { timeout: 20_000 });
        await lockTaken;

        const job = runTicketWaiting(wib("2027-01-18T10:05:00"));
        await waitUntil(async () => (await lockWaiters()) >= 1);
        release();
        await answer;
        const result = await job;

        expect(result.dropped).toBe(0);
        expect(await moments(ticket.number)).toMatchObject({ priority: "high", drop: null, dropped: false, version: 5 });
        expect((await stored(ticket.number)).status).toBe("in_progress");
        expect(await notices(ticket.number, "priority_dropped")).toBe(0);
        expect((await history(ticket.number)).filter((row) => row.type === "priority_dropped")).toHaveLength(0);
    });

    test("AC12 (reminder): an answer that holds the row lock commits first: no reminder follows it (CODE r1 F1)", async () => {
        const ticket = await waiting(20);
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const answer = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${ticket.number} FOR UPDATE`;
            taken();
            await released;
            await tx.$executeRaw`
                UPDATE tickets SET status = 'in_progress'::"TicketStatus", waiting_since = NULL, priority_reminder_at = NULL, next_priority_drop_at = NULL,
                    no_response_close_at = NULL, wait_priority_dropped = false, version = version + 1 WHERE number = ${ticket.number}`;
        }, { timeout: 20_000 });
        await lockTaken;

        // The reminder moment (Fri 15 Jan 10:00) is due, the drop moment is not.
        const job = runTicketWaiting(wib("2027-01-15T10:05:00"));
        await waitUntil(async () => (await lockWaiters()) >= 1);
        release();
        await answer;
        const result = await job;

        expect(result.reminded).toBe(0);
        expect(await notices(ticket.number, "priority_reminder")).toBe(0);
    });

    test("AC33: a drop makes an open version stale", async () => {
        const ticket = await waiting(15, { version: 3 });
        await runTicketWaiting(wib("2027-01-18T10:05:00"));

        const error = await changeTicketPriority(world.a1.sub, ticket.number, { priority: "low", version: 3 }, ADMIN_SESSION, wib("2027-01-18T10:06:00"))
            .then(() => null, (caught: unknown) => caught);

        expect(error).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("A1: after an outage the reminder is skipped when the drop is due, and the next run drops again", async () => {
        const ticket = await waiting(16);

        await runTicketWaiting(wib("2027-01-26T10:05:00"));
        expect(await moments(ticket.number)).toMatchObject({ priority: "medium", drop: iso("2027-01-25T10:00:00"), version: 5 });

        await runTicketWaiting(wib("2027-01-26T10:10:00"));
        expect(await moments(ticket.number)).toMatchObject({ priority: "low", reminder: null, drop: null, version: 6 });
        expect(await notices(ticket.number, "priority_reminder")).toBe(0);
        expect((await history(ticket.number)).filter((row) => row.type === "priority_dropped")).toHaveLength(2);
    });

    test("a `low` ticket and a ticket outside `waiting_requester` never drop", async () => {
        const low = await waiting(17, { priority: "low" });
        const live = await insertTicket(world.rina, category, { number: BASE_NUMBER + 18, status: "in_progress", assignee_id: world.s1.person.id, priority: "high" });

        const result = await runTicketWaiting(wib("2027-03-01T10:05:00"));

        expect(result.dropped).toBe(0);
        expect((await stored(low.number)).priority).toBe("low");
        expect((await stored(live.number)).version).toBe(1);
    });

    test("a holiday in the table moves the next moments of a drop", async () => {
        await prisma.holiday.create({ data: { date: new Date("2027-01-21T00:00:00.000Z"), name: `${PREFIX}holiday` } });
        const ticket = await waiting(19);

        await runTicketWaiting(wib("2027-01-18T10:05:00"));
        await prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });

        // From Mon 18 Jan: Tue 19 (1), Wed 20 (2), Thu 21 is a holiday, Fri 22 (3), Mon 25 (4), Tue 26 (5).
        expect(await moments(ticket.number)).toMatchObject({ reminder: iso("2027-01-25T10:00:00"), drop: iso("2027-01-26T10:00:00") });
    });

    test("AC17: A1 raises `medium` to `high` on Wed 13 Jan; the drop at Mon 18 Jan 10:05 makes it `medium`", async () => {
        const ticket = await waiting(18, { priority: "medium" });

        await changeTicketPriority(world.a1.sub, ticket.number, { priority: "high", version: 4 }, ADMIN_SESSION, wib("2027-01-13T10:00:00"));
        expect(await moments(ticket.number)).toMatchObject({ priority: "high", reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00") });
        const result = await runTicketWaiting(wib("2027-01-18T10:05:00"));

        expect(result).toMatchObject({ dropped: 1 });
        expect(await moments(ticket.number)).toMatchObject({ priority: "medium", dropped: true });
    });

    test("a run drops at most 500 tickets; the next run takes the rest", async () => {
        const base = await waiting(100);
        const rows = Array.from({ length: 500 }, (_, index) => ({
            number: BASE_NUMBER + 1_000 + index, requester_id: base.requester_id, department_id: base.department_id, category_id: base.category_id,
            type: base.type, title: "bulk", description: "bulk", status: "waiting_requester" as const, idempotency_key: randomUUID(), request_hash: base.request_hash,
            assignee_id: base.assignee_id, priority: "high" as const, target_at: base.target_at, waiting_since: base.waiting_since,
            priority_reminder_at: wib("2027-01-15T10:00:00"), next_priority_drop_at: wib("2027-01-18T10:00:00"), no_response_close_at: wib("2027-01-18T10:00:00"),
        }));
        await prisma.ticket.createMany({ data: rows });

        const first = await runTicketWaiting(wib("2027-01-18T10:05:00"));
        const second = await runTicketWaiting(wib("2027-01-18T10:10:00"));

        expect(first.dropped).toBe(500);
        expect(second.dropped).toBe(1);
        expect(await prisma.ticket.count({ where: { number: { gte: BASE_NUMBER }, status: "waiting_requester", priority: "high" } })).toBe(0);
        await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
        await prisma.ticketChange.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER + 1_000, lt: BASE_NUMBER + 10_000 } } });
        await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER + 1_000, lt: BASE_NUMBER + 10_000 } } });
    }, 120_000);
});

describe("release adoption (AC28, AC29, BR21)", () => {
    test("AC28, AC29: waiting tickets without a schedule get their moments from the run time; no version, no history, no notice", async () => {
        const high = await waiting(30, { reminder: null, drop: null, close: null });
        const low = await waiting(31, { priority: "low", reminder: null, drop: null, close: null });

        const result = await runTicketWaiting(wib("2027-02-03T09:00:00"));

        expect(result).toMatchObject({ adopted: 2, dropped: 0, reminded: 0 });
        expect(await moments(high.number)).toEqual({
            priority: "high", reminder: iso("2027-02-09T09:00:00"), drop: iso("2027-02-10T09:00:00"), close: iso("2027-02-10T09:00:00"), dropped: false, version: 4,
        });
        expect(await moments(low.number)).toEqual({ priority: "low", reminder: null, drop: null, close: iso("2027-02-10T09:00:00"), dropped: false, version: 4 });
        expect(await history(high.number)).toHaveLength(1);
        expect(await prisma.notification.count({ where: { ticket_number: { in: [high.number, low.number] } } })).toBe(0);
    });

    test("a ticket that already has a close moment is not adopted again", async () => {
        const ticket = await waiting(32);

        const result = await runTicketWaiting(wib("2027-01-12T10:00:00"));

        expect(result.adopted).toBe(0);
        expect((await moments(ticket.number)).close).toBe(iso("2027-01-18T10:00:00"));
    });
});

describe("the processor and the lock (J03, J06)", () => {
    test("the processor refuses a payload with data", async () => {
        const error = await processTicketWaitingJob({ id: "job-1", data: { number: 1 } }).then(() => null, (caught: unknown) => caught);

        expect(error).not.toBeNull();
    });

    test("a run that does not get the lock ends at once; a run that gets it releases it in `finally`", async () => {
        expect(await acquireTicketWaitingLock("other-run")).toBe(true);
        expect(await processTicketWaitingJob({ id: "job-2", data: {} })).toEqual({ adopted: 0, dropped: 0, reminded: 0, skipped: true });
        await releaseTicketWaitingLock("other-run");

        expect(await processTicketWaitingJob({ id: "job-3", data: {} })).toMatchObject({ skipped: false });
        expect(await redisClient.get(TICKET_WAITING_LOCK_KEY)).toBeNull();
    });
});

describe("the plans (N9)", () => {
    // 10,000 waiting tickets, a few of them due. The read of each step must use its index and stay under 100 ms [Guessing].
    test("the drop and the reminder selects run under 100 ms on 10,000 tickets", async () => {
        const base = await waiting(200);
        const rows = Array.from({ length: 10_000 }, (_, index) => ({
            number: BASE_NUMBER + 2_000 + index, requester_id: base.requester_id, department_id: base.department_id, category_id: base.category_id,
            type: base.type, title: "bulk", description: "bulk", status: "waiting_requester" as const, idempotency_key: randomUUID(), request_hash: base.request_hash,
            assignee_id: base.assignee_id, priority: "high" as const, target_at: base.target_at, waiting_since: base.waiting_since,
            priority_reminder_at: new Date(wib("2027-03-01T10:00:00").getTime() + index * 60_000),
            next_priority_drop_at: new Date(wib("2027-03-05T10:00:00").getTime() + index * 60_000),
            no_response_close_at: wib("2027-03-05T10:00:00"),
        }));
        for (let offset = 0; offset < rows.length; offset += 2_000) await prisma.ticket.createMany({ data: rows.slice(offset, offset + 2_000) });
        await prisma.$executeRaw`ANALYZE tickets`;
        const now = wib("2027-03-01T10:30:00");
        const plan = async (query: Promise<{ "QUERY PLAN": string }[]>) => (await query).map((row) => row["QUERY PLAN"]).join("\n");

        const drop = await plan(prisma.$queryRaw`
            EXPLAIN (ANALYZE, COSTS OFF) SELECT number, priority, next_priority_drop_at FROM tickets
            WHERE status = 'waiting_requester'::"TicketStatus" AND priority IN ('high'::"TicketPriority", 'medium'::"TicketPriority")
              AND next_priority_drop_at <= ${now} ORDER BY next_priority_drop_at LIMIT 500`);
        const reminder = await plan(prisma.$queryRaw`
            EXPLAIN (ANALYZE, COSTS OFF) SELECT t.number FROM tickets t
            WHERE t.status = 'waiting_requester'::"TicketStatus" AND t.priority_reminder_at <= ${now} AND t.next_priority_drop_at > ${now}
            ORDER BY t.priority_reminder_at LIMIT 500`);

        if (process.env["EXPLAIN_OUT"]) writeFileSync(process.env["EXPLAIN_OUT"], `DROP SELECT\n${drop}\n\nREMINDER SELECT\n${reminder}\n`);
        const timeOf = (text: string) => Number(/Execution Time: ([\d.]+) ms/.exec(text)?.[1]);
        expect(timeOf(drop)).toBeLessThan(100);
        expect(timeOf(reminder)).toBeLessThan(100);
        expect(drop).toContain("tickets_status_next_priority_drop_at_idx");
        expect(reminder).toContain("tickets_status_priority_reminder_at_idx");
        await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER + 2_000, lt: BASE_NUMBER + 20_000 } } });
    }, 120_000);
});
