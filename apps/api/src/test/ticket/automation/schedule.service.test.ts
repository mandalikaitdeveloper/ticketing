import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { changeTicketPriority, reassignTicket } from "../../../modules/application/ticket/ticket.service.js";
import { requestInfo, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "../ticket.fixture.js";

// S10 T12: the writers of the wait schedule (AC1 to AC6, AC11, AC16 to AC18, BR2, BR3, BR9 to BR11, BR13). Prefix `tsc-`.
// Every case passes `now`; the cases without `now` run in `clock-default.offset.suite.ts` (N6).
const PREFIX = "tsc-";
const BASE_NUMBER = 856_000;
const wib = (iso: string) => new Date(`${iso}+07:00`);

let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a1: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const STAFF: WorkSession = STAFF_SESSION;

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

const input = (version: number) => ({ body: "Isi teks", version, idempotency_key: crypto.randomUUID() });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const moments = async (number: number) => {
    const row = await stored(number);
    return {
        reminder: row.priority_reminder_at?.toISOString() ?? null,
        drop: row.next_priority_drop_at?.toISOString() ?? null,
        close: row.no_response_close_at?.toISOString() ?? null,
        dropped: row.wait_priority_dropped,
    };
};
const iso = (text: string) => wib(text).toISOString();

const inProgress = (offset: number, priority: "high" | "medium" | "low" = "high") =>
    insertTicket(rina, category, { number: BASE_NUMBER + offset, status: "in_progress", assignee_id: s1.person.id, priority, version: 3 });

/** A waiting ticket with the schedule of AC1 (T9 on Mon 11 Jan 2027 10:00) and the given priority. */
async function waiting(offset: number, priority: "high" | "medium" | "low", dropped = false) {
    const ticket = await insertTicket(rina, category, {
        number: BASE_NUMBER + offset, status: "waiting_requester", assignee_id: s1.person.id, priority, version: 4, waiting_since: wib("2027-01-11T10:00:00"),
        target_at: wib("2027-01-20T10:00:00"),
    });
    const pair = priority === "low" ? {} : { priority_reminder_at: wib("2027-01-15T10:00:00"), next_priority_drop_at: wib("2027-01-18T10:00:00") };
    await prisma.ticket.update({ where: { number: ticket.number }, data: { ...pair, no_response_close_at: wib("2027-01-18T10:00:00"), wait_priority_dropped: dropped } });
    return ticket;
}

describe("request info stores the schedule (AC1 to AC6, BR2, BR3, BR13)", () => {
    test("AC1: Mon 11 Jan 2027 10:00 with priority `high`: reminder Fri 15 Jan, drop and close Mon 18 Jan, flag false", async () => {
        const ticket = await inProgress(1);

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00"), close: iso("2027-01-18T10:00:00"), dropped: false,
        });
    });

    test("AC1: priority `medium` gets the same moments", async () => {
        const ticket = await inProgress(2, "medium");

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));

        expect(await moments(ticket.number)).toMatchObject({ reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00") });
    });

    test("AC2: priority `low` has no reminder and no drop, and the close moment is Mon 18 Jan 10:00", async () => {
        const ticket = await inProgress(3, "low");

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));

        expect(await moments(ticket.number)).toEqual({ reminder: null, drop: null, close: iso("2027-01-18T10:00:00"), dropped: false });
    });

    test("AC3: Fri 15 Jan 10:00: reminder Thu 21 Jan, drop Fri 22 Jan", async () => {
        const ticket = await inProgress(4);

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-15T10:00:00"));

        expect(await moments(ticket.number)).toMatchObject({ reminder: iso("2027-01-21T10:00:00"), drop: iso("2027-01-22T10:00:00") });
    });

    test("AC4: 24 and 25 Dec 2026 are holidays: Mon 21 Dec 10:00 gives reminder Tue 29 Dec and drop and close Wed 30 Dec", async () => {
        await prisma.holiday.createMany({ data: [
            { date: new Date("2026-12-24T00:00:00.000Z"), name: `${PREFIX}natal-a` }, { date: new Date("2026-12-25T00:00:00.000Z"), name: `${PREFIX}natal-b` },
        ] });
        const ticket = await inProgress(5);

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2026-12-21T10:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2026-12-29T10:00:00"), drop: iso("2026-12-30T10:00:00"), close: iso("2026-12-30T10:00:00"), dropped: false,
        });
    });

    test("AC5: a Saturday start counts from the next working day: the drop moment is Fri 22 Jan 10:00", async () => {
        const ticket = await inProgress(6);

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-16T10:00:00"));

        expect(await moments(ticket.number)).toMatchObject({ drop: iso("2027-01-22T10:00:00"), close: iso("2027-01-22T10:00:00") });
    });

    test("AC6: a holiday added after the request leaves the stored moments", async () => {
        const ticket = await inProgress(7);
        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));

        await prisma.holiday.create({ data: { date: new Date("2027-01-14T00:00:00.000Z"), name: `${PREFIX}later` } });

        expect(await moments(ticket.number)).toMatchObject({ reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00") });
    });

    test("the history row of the request keeps its S6 shape: no `close_allowed_at`", async () => {
        const ticket = await inProgress(8);

        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));

        const row = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "info_requested" } });
        expect(row.after).not.toHaveProperty("close_allowed_at");
    });

    test("one bounded holiday read serves one request", async () => {
        const ticket = await inProgress(9);
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            await requestInfo(s1.sub, ticket.number, input(3), [], STAFF, wib("2027-01-11T10:00:00"));
            expect(statements.filter((sql) => /FROM "public"\."holidays"/.test(sql))).toHaveLength(1);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("the answer ends the schedule (AC11, BR9)", () => {
    test("AC11: Rina answers on Tue 12 Jan 10:00: `in_progress`, the three moments and the flag cleared, the priority stays", async () => {
        const ticket = await waiting(20, "high", true);

        await postReply(rina.sub, ticket.number, input(4), [], REQUESTER_SESSION, wib("2027-01-12T10:00:00"));

        expect(await stored(ticket.number)).toMatchObject({
            status: "in_progress", priority: "high", priority_reminder_at: null, next_priority_drop_at: null, no_response_close_at: null,
            wait_priority_dropped: false, waiting_since: null,
        });
    });

    test("AC16: an IT reply keeps the three moments and the flag", async () => {
        const ticket = await waiting(21, "high", true);

        await postReply(s1.sub, ticket.number, input(4), [], STAFF, wib("2027-01-13T10:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00"), close: iso("2027-01-18T10:00:00"), dropped: true,
        });
    });

    test("AC16: a reassign without a priority keeps them", async () => {
        const ticket = await waiting(22, "high");

        await reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, version: 4 }, ADMIN_SESSION, wib("2027-01-14T10:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00"), close: iso("2027-01-18T10:00:00"), dropped: false,
        });
    });
});

describe("change priority and reassign inside a wait (AC17, AC18, BR11)", () => {
    test("AC17: `medium` to `high` keeps both moments, the close moment, and the flag", async () => {
        const ticket = await waiting(30, "medium", true);

        await changeTicketPriority(a1.sub, ticket.number, { priority: "high", version: 4 }, ADMIN_SESSION, wib("2027-01-13T10:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2027-01-15T10:00:00"), drop: iso("2027-01-18T10:00:00"), close: iso("2027-01-18T10:00:00"), dropped: true,
        });
        expect((await stored(ticket.number)).priority).toBe("high");
    });

    test("AC18: to `low` on Tue 12 Jan 14:00 clears the reminder and the drop moments and keeps the close moment", async () => {
        const ticket = await waiting(31, "high");

        await changeTicketPriority(a1.sub, ticket.number, { priority: "low", version: 4 }, ADMIN_SESSION, wib("2027-01-12T14:00:00"));

        expect(await moments(ticket.number)).toEqual({ reminder: null, drop: null, close: iso("2027-01-18T10:00:00"), dropped: false });
    });

    test("AC18: from `low` to `high` on Wed 13 Jan 09:00 sets reminder Tue 19 Jan 09:00 and drop Wed 20 Jan 09:00; the close moment stays", async () => {
        const ticket = await waiting(32, "low");

        await changeTicketPriority(a1.sub, ticket.number, { priority: "high", version: 4 }, ADMIN_SESSION, wib("2027-01-13T09:00:00"));

        expect(await moments(ticket.number)).toEqual({
            reminder: iso("2027-01-19T09:00:00"), drop: iso("2027-01-20T09:00:00"), close: iso("2027-01-18T10:00:00"), dropped: false,
        });
    });

    test("a rise from `low` counts working days with the holiday table", async () => {
        await prisma.holiday.create({ data: { date: new Date("2027-01-14T00:00:00.000Z"), name: `${PREFIX}rise` } });
        const ticket = await waiting(33, "low");

        await changeTicketPriority(a1.sub, ticket.number, { priority: "medium", version: 4 }, ADMIN_SESSION, wib("2027-01-13T09:00:00"));

        expect(await moments(ticket.number)).toMatchObject({ reminder: iso("2027-01-20T09:00:00"), drop: iso("2027-01-21T09:00:00") });
    });

    test("reassign with a priority `low` clears the pair; with a rise from `low` it sets the pair", async () => {
        const high = await waiting(34, "high");
        const low = await waiting(35, "low");

        await reassignTicket(a1.sub, high.number, { assignee_id: s2.person.id, priority: "low", version: 4 }, ADMIN_SESSION, wib("2027-01-12T14:00:00"));
        await reassignTicket(a1.sub, low.number, { assignee_id: s2.person.id, priority: "high", version: 4 }, ADMIN_SESSION, wib("2027-01-13T09:00:00"));

        expect(await moments(high.number)).toEqual({ reminder: null, drop: null, close: iso("2027-01-18T10:00:00"), dropped: false });
        expect(await moments(low.number)).toEqual({
            reminder: iso("2027-01-19T09:00:00"), drop: iso("2027-01-20T09:00:00"), close: iso("2027-01-18T10:00:00"), dropped: false,
        });
    });

    test("a priority change outside a wait writes no moment", async () => {
        const ticket = await inProgress(36, "low");

        await changeTicketPriority(a1.sub, ticket.number, { priority: "high", version: 3 }, ADMIN_SESSION, wib("2027-01-13T09:00:00"));

        expect(await moments(ticket.number)).toEqual({ reminder: null, drop: null, close: null, dropped: false });
    });
});
