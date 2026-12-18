import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { addCalendarDays } from "../../lib/calendar-date.js";
import { jakartaToday } from "../../lib/working-time.js";
import { addHolidays } from "../../modules/application/holiday/holiday.service.js";
import { deleteExpiredNotifications } from "../../modules/application/ticket/notification/jobs/notification-retention.service.js";
import { notifyTargetMissed } from "../../modules/application/ticket/notification/jobs/target-missed.service.js";
import { deleteAttachment, deleteReply, postReply } from "../../modules/application/ticket/reply/reply.service.js";
import {
    assignTicket, cancelTicket, changeTicketPriority, changeTicketType, createTicket, editTicket, getTicket, reassignTicket, rejectTicket, suggestTarget,
} from "../../modules/application/ticket/ticket.service.js";
import { runTicketWaiting } from "../../modules/application/ticket/work/jobs/ticket-waiting.service.js";
import {
    closeTicket, closeWithoutResponse, reopenTicket, requestInfo, resolveTicket, startTicket, type WorkSession,
} from "../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { createSessionToken } from "../helpers/session.js";
import { insertCalendarTicket } from "../it-calendar/it-calendar.fixture.js";
import {
    ADMIN_SESSION, cleanupTickets, createBody, createPerson, insertAttachment, insertReply, insertTicket, REQUESTER_SESSION, seedCategory, STAFF_SESSION,
    type TestPerson,
} from "./ticket.fixture.js";

// T10 (BR22): every ticket service reads the business clock when the caller passes no `now`.
// This file runs only inside the child process of `clock-default.test.ts`, which sets `TEST_CLOCK_AT` 400 days after the real
// time. Its name has no `.test.` part, so a plain `bun test` never collects it (T05: no skipped cases in the suite report).
// A direct run without `TEST_CLOCK_AT` fails at once. No case passes `now` and no case mocks the clock (N6).
const TEST_CLOCK_AT = process.env["TEST_CLOCK_AT"] ?? "";
if (TEST_CLOCK_AT === "") throw new Error("clock-default.offset.suite.ts needs TEST_CLOCK_AT; run it through clock-default.test.ts");
const DAY = 86_400_000;
const PREFIX = "tcd-";
const BASE_NUMBER = 855_000;

const suite = describe;
const STAFF: WorkSession = STAFF_SESSION;
const ADMIN = ADMIN_SESSION;
const REQUESTER = REQUESTER_SESSION;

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
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.holiday.deleteMany({ where: { name: `${PREFIX}holiday` } });
});

suite("S5 target checks read the business clock", () => {
    test("assign refuses a target between the real time and the test time, and accepts one after the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 1, status: "new" });
        const body = { assignee_id: s1.person.id, priority: "high" as const, start_mode: "now" as const, version: 1 };

        expect(await failure(assignTicket(a1.sub, ticket.number, { ...body, target_at: between() }, ADMIN))).not.toBeNull();
        const result = await assignTicket(a1.sub, ticket.number, { ...body, target_at: new Date(testTime() + DAY) }, ADMIN);
        expect(result.status).toBe("new");
    });

    test("reassign with a target refuses a target between the two times", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 2, status: "in_progress", assignee_id: s1.person.id });

        const error = await failure(reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, target_at: between(), version: 1 }, ADMIN));

        expect(error).not.toBeNull();
        expect((await stored(ticket.number)).assignee_id).toBe(s1.person.id);
    });

    test("change priority with a target refuses a target between the two times", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 3, status: "in_progress", assignee_id: s1.person.id });

        expect(await failure(changeTicketPriority(a1.sub, ticket.number, { target_at: between(), version: 1 }, ADMIN))).not.toBeNull();
        expect(await failure(changeTicketPriority(a1.sub, ticket.number, { target_at: new Date(testTime() + DAY), version: 1 }, ADMIN))).toBeNull();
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

        await postReply(rina.sub, ticket.number, input(1), [], REQUESTER);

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

        expect((await getTicket(rina.sub, ticket.number, REQUESTER)).target_mark).toBe("overdue");
    });
});

suite("S10 schedule writers read the business clock (T12, BR22)", () => {
    const waitingLow = async (offset: number) => {
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + offset, status: "waiting_requester", assignee_id: s1.person.id, priority: "low", version: 4,
            waiting_since: new Date(testTime() - 3_600_000), target_at: new Date(testTime() + 5 * DAY),
        });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { no_response_close_at: new Date(testTime() + 3 * DAY) } });
        return ticket;
    };
    // 4 and 5 working days are at least 4 and 5 calendar days; on the real clock they would fall before the test time.
    const expectPairFromTestTime = async (number: number) => {
        const row = await stored(number);
        expect(row.priority_reminder_at!.getTime()).toBeGreaterThanOrEqual(testTime() + 4 * DAY);
        expect(row.next_priority_drop_at!.getTime()).toBeGreaterThanOrEqual(testTime() + 5 * DAY);
    };

    test("request info stores the three moments from the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 11, status: "in_progress", assignee_id: s1.person.id, priority: "high" });

        await requestInfo(s1.sub, ticket.number, input(1), [], STAFF);

        await expectPairFromTestTime(ticket.number);
        expect((await stored(ticket.number)).no_response_close_at!.getTime()).toBeGreaterThanOrEqual(testTime() + 5 * DAY);
    });

    test("close without a response checks the close moment on the test time", async () => {
        const ticket = await waitingLow(15);
        await prisma.ticket.update({ where: { number: ticket.number }, data: { no_response_close_at: between() } });

        // On the real clock the close moment is still ahead (409). On the test time it has passed.
        const result = await closeWithoutResponse(s1.sub, ticket.number, { reason: "Tidak ada jawaban", version: 4 }, STAFF);

        expect(result.status).toBe("closed");
    });

    test("the answer clears the schedule", async () => {
        const ticket = await waitingLow(12);
        await prisma.ticket.update({ where: { number: ticket.number }, data: { priority: "high", priority_reminder_at: new Date(testTime() + 4 * DAY), next_priority_drop_at: new Date(testTime() + 5 * DAY) } });

        await postReply(rina.sub, ticket.number, input(4), [], REQUESTER);

        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", priority_reminder_at: null, next_priority_drop_at: null, no_response_close_at: null });
    });

    test("change priority from `low` sets the pair from the test time", async () => {
        const ticket = await waitingLow(13);

        await changeTicketPriority(a1.sub, ticket.number, { priority: "high", version: 4 }, ADMIN);

        await expectPairFromTestTime(ticket.number);
    });

    test("reassign with a priority from `low` sets the pair from the test time", async () => {
        const ticket = await waitingLow(14);

        await reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, priority: "medium", version: 4 }, ADMIN);

        await expectPairFromTestTime(ticket.number);
    });
});

suite("the waiting job reads the business clock (T15, BR22)", () => {
    test("a run without `now` drops a priority whose drop moment lies between the real time and the test time", async () => {
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 16, status: "waiting_requester", assignee_id: s1.person.id, priority: "high", version: 4, waiting_since: new Date(),
        });
        const drop = between();
        await prisma.ticket.update({
            where: { number: ticket.number },
            data: { priority_reminder_at: new Date(drop.getTime() - DAY), next_priority_drop_at: drop, no_response_close_at: drop },
        });

        // On the real clock the drop moment is still ahead and nothing happens.
        const result = await runTicketWaiting();

        expect(result.dropped).toBe(1);
        expect((await stored(ticket.number)).priority).toBe("medium");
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

// Q5 (ADR 0021 exceptions): the retention job compares `created_at`, which is real time, so its default `now` stays the real clock.
// With the business clock as default, the cutoff (test time minus 90 days) would pass every row created now and purge the bell.
suite("the notification retention keeps the real clock (Q5)", () => {
    test("a notification created now survives the job when it runs with no `now`", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 30 });
        const fresh = await prisma.notification.create({
            data: {
                recipient_id: rina.person.id, ticket_number: ticket.number, type: "work_started", audience: "requester",
                dedupe_key: `work_started:${ticket.number}:v2`,
            },
        });

        const result = await deleteExpiredNotifications();

        expect(result.deleted).toBe(0);
        expect(await prisma.notification.findUnique({ where: { id: fresh.id } })).not.toBeNull();
    });
});

// C1 (AC36): the routes of S7, S11, and S12 read the business clock too. Each case goes through `app.request` with an access token.
suite("the summary, dashboard, and calendar routes read the business clock (C1, AC36)", () => {
    const get = async (path: string, who: TestPerson, permissions: string[]) => {
        const { accessToken } = await createSessionToken({ sub: who.sub, email: who.person.email, permissions });
        const res = await app.request(path, { headers: { Authorization: `Bearer ${accessToken}` } });
        expect(res.status).toBe(200);
        return (await res.json()).data as Record<string, unknown>;
    };

    test("the menu counters count a closable resolved ticket whose grace period ends between the two times", async () => {
        await insertTicket(rina, category, {
            number: BASE_NUMBER + 21, status: "resolved", assignee_id: s1.person.id, resolved_at: new Date(), close_allowed_at: between(),
        });

        const data = await get("/api/app/tickets/counters", s1, [...PRESET_IT_STAFF]);

        // On the real clock the grace period is still open and the counter is 0.
        expect(data["worklist"]).toBe(1);
        expect(Math.abs(Date.parse(data["generated_at"] as string) - testTime())).toBeLessThan(120_000);
    });

    test("a summary card is stamped with the test time", async () => {
        const data = await get("/api/app/tickets/dashboard/status-counts", a1, [...PRESET_IT_ADMIN]);

        expect(Math.abs(Date.parse(data["generated_at"] as string) - testTime())).toBeLessThan(120_000);
    });

    test("the resolution-time card counts a ticket resolved inside the window of the test time", async () => {
        // Resolved 1 day before the test time: inside the window of the test time, far after the real time, so the real clock counts nothing.
        const resolvedAt = new Date(testTime() - DAY);
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 23, status: "resolved", assignee_id: s1.person.id, priority: "high",
            resolved_at: resolvedAt, close_allowed_at: new Date(resolvedAt.getTime() + 5 * DAY),
        });
        // This row is written by hand, so it gets an explicit time.
        await prisma.ticketChange.create({
            data: { ticket_number: ticket.number, type: "assigned", version: 2, actor_id: a1.person.id, after: {}, created_at: new Date(resolvedAt.getTime() - 3 * 3_600_000) },
        });

        const data = await get("/api/app/tickets/dashboard/resolution-time", a1, [...PRESET_IT_ADMIN]);

        expect(data["overall"]).toEqual({ average_minutes: 180, ticket_count: 1 });
        expect(Math.abs(Date.parse(data["period_start"] as string) - (testTime() - 30 * DAY))).toBeLessThan(120_000);
    });

    test("the late card of the dashboard lists a ticket whose target lies between the two times", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 22, status: "in_progress", assignee_id: s1.person.id, target_at: between() });

        const data = await get("/api/app/tickets/dashboard/late", a1, [...PRESET_IT_ADMIN]);

        const numbers = (data["items"] as Array<{ number: number }>).map((item) => item.number);
        expect(numbers).toContain(ticket.number);
        expect(Math.abs(Date.parse(data["generated_at"] as string) - testTime())).toBeLessThan(120_000);
    });

    // Q4 (AC36): the four handlers below pass `businessNow()` to their service. A return to `new Date()` stamps the real time,
    // which is 400 days before the test time, so each case fails on `generated_at` (the data cases fail on the data too).
    // The two count cards below read no time in their query. Their cases check only the stamp of the handler, not a count.
    for (const card of ["priority-counts", "category-counts"]) {
        test(`the ${card} card handler stamps the test time`, async () => {
            const data = await get(`/api/app/tickets/dashboard/${card}`, a1, [...PRESET_IT_ADMIN]);

            expect(Math.abs(Date.parse(data["generated_at"] as string) - testTime())).toBeLessThan(120_000);
        });
    }

    test("the workload card counts a ticket whose target lies between the two times as late", async () => {
        type Workload = { items: Array<{ person: { id: string }; open_count: number; late_count: number }>; generated_at: string };
        const counts = async () => {
            const data = (await get("/api/app/tickets/dashboard/workload", a1, [...PRESET_IT_ADMIN])) as unknown as Workload;
            const row = data.items.find((item) => item.person.id === s1.person.id);
            return { open: row?.open_count ?? 0, late: row?.late_count ?? 0, generated_at: data.generated_at };
        };
        // S1 may hold other open tickets, so the case compares the counts before and after one insert.
        const before = await counts();
        await insertTicket(rina, category, { number: BASE_NUMBER + 24, status: "in_progress", assignee_id: s1.person.id, target_at: between() });

        const after = await counts();

        // On the real clock the target is still in the future and `late` does not grow.
        expect(after.open - before.open).toBe(1);
        expect(after.late - before.late).toBe(1);
        expect(Math.abs(Date.parse(after.generated_at) - testTime())).toBeLessThan(120_000);
    });

    test("the first-response card counts a ticket first answered inside the window of the test time", async () => {
        // Answered 1 day before the test time: inside the window of the test time, 399 days after the real time, so the real clock counts nothing.
        const respondedAt = new Date(testTime() - DAY);
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 25, status: "in_progress", assignee_id: s1.person.id, first_responded_at: respondedAt,
        });
        await prisma.ticketChange.create({
            data: { ticket_number: ticket.number, type: "assigned", version: 2, actor_id: a1.person.id, after: {}, created_at: new Date(respondedAt.getTime() - 3 * 3_600_000) },
        });

        const data = await get("/api/app/tickets/dashboard/first-response", a1, [...PRESET_IT_ADMIN]);

        expect(data["ticket_count"]).toBe(1);
        expect(data["average_minutes"]).toBe(180);
        expect(Math.abs(Date.parse(data["period_start"] as string) - (testTime() - 30 * DAY))).toBeLessThan(120_000);
        expect(Math.abs(Date.parse(data["generated_at"] as string) - testTime())).toBeLessThan(120_000);
    });

    test("the calendar marks a ticket whose target lies between the two times as overdue", async () => {
        const ticket = await insertCalendarTicket(rina, category, {
            title: `${PREFIX}overdue`, status: "in_progress", assignee: s1, priority: "high",
            assigned_at: new Date(Date.now() - 2 * DAY), started_at: new Date(Date.now() - DAY), target_at: between(),
        });
        const today = jakartaToday(new Date());

        const data = await get(`/api/app/it-calendar/entries?from=${addCalendarDays(today, -5)}&to=${addCalendarDays(today, 5)}`, rina, [...PRESET_REQUESTER]);

        const entry = (data["entries"] as Array<{ detail: { number: number; is_overdue: boolean } | null }>).find((item) => item.detail?.number === ticket.number);
        expect(entry?.detail?.is_overdue).toBe(true);
    });
});

// AC37 (BR25): a history row takes the business clock, so the readers of S7 and S12 never mix two clocks.
suite("history rows read the business clock (AC37, BR25)", () => {
    const get = async (path: string) => {
        const { accessToken } = await createSessionToken({ sub: a1.sub, email: a1.person.email, permissions: [...PRESET_IT_ADMIN] });
        const res = await app.request(path, { headers: { Authorization: `Bearer ${accessToken}` } });
        expect(res.status).toBe(200);
        return (await res.json()).data as Record<string, unknown>;
    };
    const rowTime = async (number: number, type: "assigned" | "started") =>
        (await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: number, type } })).created_at.getTime();
    // The ticket goes through the services, with no `now` and no clock mock: new, assigned, started.
    const assignedAndStarted = async (number: number) => {
        const ticket = await insertTicket(rina, category, { number, status: "new" });
        await assignTicket(a1.sub, ticket.number, { assignee_id: s1.person.id, priority: "high", target_at: new Date(testTime() + 3 * DAY), start_mode: "now", version: 1 }, ADMIN);
        await startTicket(s1.sub, ticket.number, { version: 2 }, STAFF);
        return ticket;
    };

    test("the `assigned` and `started` rows carry the test time", async () => {
        const ticket = await assignedAndStarted(BASE_NUMBER + 31);

        expect(Math.abs((await rowTime(ticket.number, "assigned")) - testTime())).toBeLessThan(120_000);
        expect(Math.abs((await rowTime(ticket.number, "started")) - testTime())).toBeLessThan(120_000);
    });

    test("the first-response card measures the wait on one clock", async () => {
        const ticket = await assignedAndStarted(BASE_NUMBER + 32);
        await requestInfo(s1.sub, ticket.number, input(3), [], STAFF);

        const data = await get("/api/app/tickets/dashboard/first-response");

        // The `assigned` row and `first_responded_at` both lie at the test time. With two clocks the answer is about 576 000 minutes.
        expect(data["ticket_count"]).toBe(1);
        expect(data["average_minutes"] as number).toBeLessThan(5);
    });

    test("a calendar bar starts on the day of the test time", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 33, status: "new" });
        await assignTicket(a1.sub, ticket.number, { assignee_id: s1.person.id, priority: "high", target_at: new Date(testTime() + 3 * DAY), start_mode: "now", version: 1 }, ADMIN);
        const day = jakartaToday(new Date(testTime()));

        const data = await get(`/api/app/it-calendar/entries?from=${addCalendarDays(day, -5)}&to=${addCalendarDays(day, 5)}`);

        const entry = (data["entries"] as Array<{ start_date: string; detail: { number: number } | null }>).find((item) => item.detail?.number === ticket.number);
        expect(entry?.start_date).toBe(day);
    });

    // N4: a row written on the real clock before the test time stays valid for the readers. It is old, not wrong.
    test("N4: an old `assigned` row on the real clock gives a valid card result and a valid bar", async () => {
        const first = new Date(testTime() - 3_600_000);
        const ticket = await insertTicket(rina, category, {
            number: BASE_NUMBER + 34, status: "resolved", assignee_id: s1.person.id, priority: "high", first_responded_at: first,
            resolved_at: first, close_allowed_at: new Date(testTime() + 5 * DAY),
        });
        // Default `created_at`: the real clock, 400 days before the test time.
        await prisma.ticketChange.create({ data: { ticket_number: ticket.number, type: "assigned", version: 2, actor_id: a1.person.id, after: {} } });
        const day = jakartaToday(new Date(testTime()));

        const card = await get("/api/app/tickets/dashboard/first-response");
        const calendar = await get(`/api/app/it-calendar/entries?from=${addCalendarDays(day, -5)}&to=${addCalendarDays(day, 5)}`);

        expect(card["ticket_count"]).toBe(1);
        expect(card["average_minutes"] as number).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(card["average_minutes"])).toBe(true);
        const entry = (calendar["entries"] as Array<{ start_date: string; end_date: string; detail: { number: number } | null }>).find((item) => item.detail?.number === ticket.number);
        expect(entry).toBeDefined();
        expect(entry!.start_date <= entry!.end_date).toBe(true);
        expect(entry!.end_date >= addCalendarDays(day, -5)).toBe(true);
    });
});

// Q2 of the QA report rev01-followups (AC37, BR25): each of the 15 `ticket_changes` writer sites runs under the test time, and the
// `created_at` of its row is read. A writer that falls back to the database default (the real clock, 400 days earlier) fails here.
// One case for each of the 19 row types the 15 sites write. No case passes `now` (N6), so each site takes its default clock.
suite("every history writer site stamps its row with the business clock (Q2, AC37, BR25)", () => {
    let fake: FakeStorage;
    let other: Awaited<ReturnType<typeof seedCategory>>;
    beforeEach(async () => {
        fake = installFakeStorage();
        other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
    });
    afterEach(async () => {
        fake.restore();
        await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    });

    let next = 40;
    const numberFor = () => BASE_NUMBER + next++;
    const target = () => new Date(testTime() + 3 * DAY);

    type Case = { site: string; type: string; run: () => Promise<number> };
    const CASES: Case[] = [
        { site: "ticket.service.ts createTicket", type: "created", run: async () => (await createTicket(rina.sub, createBody(category.id), REQUESTER)).number },
        {
            site: "ticket.service.ts editTicket", type: "edited",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await editTicket(rina.sub, t.number, { title: "Judul baru", type: "incident", category_id: category.id, description: "Fixture description", version: 1 }, REQUESTER);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts cancelTicket", type: "cancelled",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await cancelTicket(rina.sub, t.number, { version: 1 }, REQUESTER);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts assignTicket", type: "assigned",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await assignTicket(a1.sub, t.number, { assignee_id: s1.person.id, priority: "high", target_at: target(), start_mode: "now", version: 1 }, ADMIN);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts reassignTicket", type: "reassigned",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), status: "in_progress", assignee_id: s1.person.id, target_at: target() });
                await reassignTicket(a1.sub, t.number, { assignee_id: s2.person.id, version: 1 }, ADMIN);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts rejectTicket", type: "rejected",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await rejectTicket(a1.sub, t.number, { reason: "Bukan ranah IT", version: 1 }, ADMIN);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts changeTicketType", type: "reclassified",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await changeTicketType(a1.sub, t.number, { type: "service", category_id: other.id, version: 1 }, ADMIN);
                return t.number;
            },
        },
        {
            site: "ticket.service.ts changeTicketPriority", type: "reprioritized",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), status: "in_progress", assignee_id: s1.person.id, target_at: target() });
                await changeTicketPriority(a1.sub, t.number, { priority: "low", version: 1 }, ADMIN);
                return t.number;
            },
        },
        {
            site: "reply.service.ts bumpVersionWithChange (deleteReply)", type: "reply_deleted",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), version: 3 });
                const reply = await insertReply(t, rina, { version: 3 });
                await deleteReply(rina.sub, t.number, reply.id, { version: 3 }, REQUESTER);
                return t.number;
            },
        },
        {
            site: "reply.service.ts bumpVersionWithChange (deleteAttachment)", type: "attachment_deleted",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), version: 3 });
                const file = await insertAttachment(t, { name: "awal.png" });
                fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
                await deleteAttachment(rina.sub, t.number, file.id, { version: 3 });
                return t.number;
            },
        },
        {
            site: "reply.service.ts postReply (reply)", type: "replied",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor() });
                await postReply(rina.sub, t.number, input(1), [], REQUESTER);
                return t.number;
            },
        },
        {
            site: "reply.service.ts postReply (answer to a wait)", type: "answered",
            run: async () => {
                const t = await insertTicket(rina, category, {
                    number: numberFor(), status: "waiting_requester", assignee_id: s1.person.id, target_at: new Date(testTime() + 5 * DAY),
                    waiting_since: new Date(testTime() - 2 * 3_600_000),
                });
                await postReply(rina.sub, t.number, input(1), [], REQUESTER);
                return t.number;
            },
        },
        {
            site: "work.service.ts startTicket", type: "started",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), assignee_id: s1.person.id, target_at: target() });
                await startTicket(s1.sub, t.number, { version: 1 }, STAFF);
                return t.number;
            },
        },
        {
            site: "work.service.ts closeTicket", type: "closed",
            run: async () => {
                const t = await insertTicket(rina, category, {
                    number: numberFor(), status: "resolved", assignee_id: s1.person.id,
                    resolved_at: new Date(testTime() - 6 * DAY), close_allowed_at: new Date(testTime() - DAY),
                });
                await closeTicket(s1.sub, t.number, { version: 1 }, STAFF);
                return t.number;
            },
        },
        {
            site: "work.service.ts closeWithoutResponse", type: "closed_no_response",
            run: async () => {
                const t = await insertTicket(rina, category, {
                    number: numberFor(), status: "waiting_requester", assignee_id: s1.person.id, priority: "low", version: 4,
                    waiting_since: new Date(testTime() - 6 * DAY), target_at: new Date(testTime() + 5 * DAY),
                });
                await prisma.ticket.update({ where: { number: t.number }, data: { no_response_close_at: new Date(testTime() - 3_600_000) } });
                await closeWithoutResponse(s1.sub, t.number, { reason: "Tidak ada jawaban", version: 4 }, STAFF);
                return t.number;
            },
        },
        {
            site: "work.service.ts postTextAction (request_info)", type: "info_requested",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), status: "in_progress", assignee_id: s1.person.id, priority: "high" });
                await requestInfo(s1.sub, t.number, input(1), [], STAFF);
                return t.number;
            },
        },
        {
            site: "work.service.ts postTextAction (resolve)", type: "resolved",
            run: async () => {
                const t = await insertTicket(rina, category, { number: numberFor(), status: "in_progress", assignee_id: s1.person.id });
                await resolveTicket(s1.sub, t.number, input(1), [], STAFF);
                return t.number;
            },
        },
        {
            site: "work.service.ts postTextAction (reopen)", type: "reopened",
            run: async () => {
                const t = await insertTicket(rina, category, {
                    number: numberFor(), status: "resolved", assignee_id: s1.person.id,
                    resolved_at: new Date(testTime() - DAY), close_allowed_at: new Date(testTime() + 4 * DAY),
                });
                await reopenTicket(rina.sub, t.number, input(1), [], REQUESTER);
                return t.number;
            },
        },
        {
            site: "ticket-waiting.service.ts drop (createMany)", type: "priority_dropped",
            run: async () => {
                const t = await insertTicket(rina, category, {
                    number: numberFor(), status: "waiting_requester", assignee_id: s1.person.id, priority: "high", version: 4, waiting_since: new Date(),
                });
                const drop = between();
                await prisma.ticket.update({
                    where: { number: t.number },
                    data: { priority_reminder_at: new Date(drop.getTime() - DAY), next_priority_drop_at: drop, no_response_close_at: drop },
                });
                await runTicketWaiting();
                return t.number;
            },
        },
    ];

    test("the table names 15 writer sites and 19 row types", () => {
        // The text in brackets names the branch of a site that writes more than one type. 8 sites in `ticket.service.ts`, 2 in
        // `reply.service.ts`, 4 in `work.service.ts`, and the job: 14 `create` calls and one `createMany` (QA Q2).
        const sites = new Set(CASES.map((item) => item.site.replace(/ \(.*\)$/, "")));
        expect(sites.size).toBe(15);
        expect(CASES).toHaveLength(19);
        expect(new Set(CASES.map((item) => item.type)).size).toBe(19);
    });

    test.each(CASES.map((item) => [item.site, item.type, item.run] as const))("%s writes `%s` with the test time", async (_site, type, run) => {
        const number = await run();

        const row = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: number, type: type as never }, orderBy: { version: "desc" } });
        expect(Math.abs(row.created_at.getTime() - testTime())).toBeLessThan(120_000);
    });
});
