import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { addHolidays } from "../../modules/application/holiday/holiday.service.js";
import { notifyTargetMissed } from "../../modules/application/ticket/notification/jobs/target-missed.service.js";
import { postReply } from "../../modules/application/ticket/reply/reply.service.js";
import {
    assignTicket, changeTicketPriority, getTicket, reassignTicket, suggestTarget,
} from "../../modules/application/ticket/ticket.service.js";
import { closeTicket, requestInfo, resolveTicket, type WorkSession } from "../../modules/application/ticket/work/work.service.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "./ticket.fixture.js";

// T10 (BR22): every ticket service reads the business clock when the caller passes no `now`.
// This file runs only inside the child process of `clock-default.test.ts`, which sets `TEST_CLOCK_AT` 400 days after the real
// time. A direct run (no `TEST_CLOCK_AT`) skips it. No case passes `now` and no case mocks the clock (N6).
const TEST_CLOCK_AT = process.env["TEST_CLOCK_AT"] ?? "";
const DAY = 86_400_000;
const PREFIX = "tcd-";
const BASE_NUMBER = 855_000;

const suite = TEST_CLOCK_AT === "" ? describe.skip : describe;
const STAFF: WorkSession = { role: "it_staff", holdsItStaffKey: true };

let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a1: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

// A target between the real time and the test time: later than the real "now", earlier than the business "now".
const between = (): Date => new Date(Date.now() + 30 * DAY);
const testTime = (): number => Date.parse(TEST_CLOCK_AT);
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const input = (version: number) => ({ body: "Isi teks", version, idempotency_key: crypto.randomUUID() });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });

beforeEach(async () => {
    if (TEST_CLOCK_AT === "") return;
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    category = await seedCategory();
});
afterEach(async () => {
    if (TEST_CLOCK_AT === "") return;
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.holiday.deleteMany({ where: { name: `${PREFIX}holiday` } });
});

suite("S5 target checks read the business clock", () => {
    test("assign refuses a target between the real time and the test time, and accepts one after the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 1, status: "new" });
        const body = { assignee_id: s1.person.id, priority: "high" as const, version: 1 };

        expect(await failure(assignTicket(a1.sub, ticket.number, { ...body, target_at: between() }))).not.toBeNull();
        const result = await assignTicket(a1.sub, ticket.number, { ...body, target_at: new Date(testTime() + DAY) });
        expect(result.status).toBe("new");
    });

    test("reassign with a target refuses a target between the two times", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 2, status: "in_progress", assignee_id: s1.person.id });

        const error = await failure(reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, target_at: between(), version: 1 }));

        expect(error).not.toBeNull();
        expect((await stored(ticket.number)).assignee_id).toBe(s1.person.id);
    });

    test("change priority with a target refuses a target between the two times", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 3, status: "in_progress", assignee_id: s1.person.id });

        expect(await failure(changeTicketPriority(a1.sub, ticket.number, { target_at: between(), version: 1 }))).not.toBeNull();
        expect(await failure(changeTicketPriority(a1.sub, ticket.number, { target_at: new Date(testTime() + DAY), version: 1 }))).toBeNull();
    });

    test("the target proposal starts from the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 4, status: "new" });

        const result = await suggestTarget(a1.sub, ticket.number, { priority: "high" });

        expect(result.suggested_at).not.toBeNull();
        expect(result.suggested_at!.getTime()).toBeGreaterThan(testTime());
    });
});

suite("S6 reads the business clock", () => {
    test("request info stores `waiting_since` from the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 5, status: "in_progress", assignee_id: s1.person.id });

        await requestInfo(s1.sub, ticket.number, input(1), [], STAFF);

        const waitingSince = (await stored(ticket.number)).waiting_since!.getTime();
        expect(Math.abs(waitingSince - testTime())).toBeLessThan(120_000);
    });

    test("the answer shifts the target by the wait length counted on the test time", async () => {
        const target = new Date(testTime() + 5 * DAY);
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 6, status: "waiting_requester", assignee_id: s1.person.id, target_at: target,
            waiting_since: new Date(testTime() - 2 * 3_600_000),
        });

        await postReply(rina.sub, ticket.number, input(1), []);

        // On the real clock the wait is negative and counts as 0, so the target would not move.
        const moved = (await stored(ticket.number)).target_at!.getTime() - target.getTime();
        expect(moved).toBeGreaterThanOrEqual(2 * 3_600_000 - 120_000);
        expect(moved).toBeLessThan(30 * DAY);
    });

    test("resolve stores `resolved_at` from the test time and `close_allowed_at` 5 working days later", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 7, status: "in_progress", assignee_id: s1.person.id });

        await resolveTicket(s1.sub, ticket.number, input(1), [], STAFF);

        const row = await stored(ticket.number);
        expect(Math.abs(row.resolved_at!.getTime() - testTime())).toBeLessThan(120_000);
        expect(row.close_allowed_at!.getTime() - row.resolved_at!.getTime()).toBeGreaterThanOrEqual(5 * DAY);
    });

    test("close checks the grace period on the test time", async () => {
        const resolvedAt = new Date();
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 8, status: "resolved", assignee_id: s1.person.id, resolved_at: resolvedAt, close_allowed_at: between(),
        });

        // On the real clock the grace period is still open (409). On the test time it has ended.
        const result = await closeTicket(s1.sub, ticket.number, { version: 1 }, STAFF);

        expect(result.status).toBe("closed");
    });

    test("the target mark reads the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 9, status: "in_progress", assignee_id: s1.person.id, target_at: between() });

        expect((await getTicket(rina.sub, ticket.number)).target_mark).toBe("overdue");
    });
});

suite("S8 and S9 read the business clock", () => {
    test("the holiday window follows the year of the test time", async () => {
        const businessYear = new Date(testTime() + 7 * 3_600_000).getUTCFullYear();
        const realYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
        expect(businessYear).toBeGreaterThan(realYear);

        // The window ends at the end of year + 2. This date is outside the window of the real year.
        const result = await addHolidays({ start_date: `${businessYear + 2}-06-01`, name: `${PREFIX}holiday` });

        expect(result.items).toEqual([{ date: `${businessYear + 2}-06-01`, name: `${PREFIX}holiday` }]);
    });

    test("the target job counts a target between the two times as missed", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 10, status: "in_progress", assignee_id: s1.person.id, target_at: between() });

        await notifyTargetMissed();

        expect(await prisma.notification.count({ where: { ticket_number: ticket.number, type: "target_missed" } })).toBeGreaterThan(0);
    });
});
