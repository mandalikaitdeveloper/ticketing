import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { isTicketLate } from "@ticketing/shared/ticket/ticket-late";
import prisma from "../../config/prisma.js";
import { calendarBar } from "../../modules/application/it-calendar/it-calendar.utils.js";
import { readLate } from "../../modules/application/ticket/dashboard/dashboard.service.js";
import { notifyTargetMissed } from "../../modules/application/ticket/notification/jobs/target-missed.service.js";
import { targetMark } from "../../modules/application/ticket/ticket.utils.js";
import { insertTicket, seedCategory } from "./ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, type NotificationWorld } from "./notification/notification.fixture.js";

// C10: one late predicate at every site (ADR 0020 decision 3, FRM WB-08, automation BR26). Fixture prefix `ltp-`.
// A ticket is late when its status is in TICKET_LATE_STATUSES and target_at < now. Equal to now is not late.
const PREFIX = "ltp-";
const NOW = new Date("2027-01-18T03:00:00.000Z");
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
    category = await seedCategory();
});
afterEach(async () => {
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

type Verdicts = { shared: boolean; targetMark: boolean; calendar: boolean; dashboard: boolean; job: boolean };

/** Run the five sites on one `in_progress` ticket whose target is `offsetMs` from `NOW`. */
async function verdictsAt(offsetMs: number): Promise<Verdicts> {
    const target = new Date(NOW.getTime() + offsetMs);
    // The dashboard answer holds at most five rows and counts every late ticket of the database. The count before and after
    // the insert says whether this one ticket is late, whatever other rows exist.
    const lateBefore = (await readLate(NOW)).count;
    const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: target });
    const lateAfter = (await readLate(NOW)).count;
    const jobRows = await (async () => {
        await notifyTargetMissed(NOW);
        return prisma.notification.count({ where: { ticket_number: ticket.number, type: "target_missed" } });
    })();
    return {
        shared: isTicketLate("in_progress", target, NOW),
        targetMark: targetMark({ status: "in_progress", assigned: true, target_at: target, resolved_at: null }, NOW) === "overdue",
        calendar: calendarBar(
            { status: "in_progress", assigned: true, target_at: target, planned_start_at: null, assigned_at: new Date(NOW.getTime() - 86_400_000), started_at: new Date(NOW.getTime() - 86_400_000), resolved_at: null },
            NOW,
        )?.is_overdue === true,
        dashboard: lateAfter - lateBefore === 1,
        job: jobRows > 0,
    };
}

describe("C10: every late site agrees (BR26)", () => {
    test("AC38: target equal to now is late at no site", async () => {
        expect(await verdictsAt(0)).toEqual({ shared: false, targetMark: false, calendar: false, dashboard: false, job: false });
    });

    test("target one millisecond earlier than now is late at every site", async () => {
        expect(await verdictsAt(-1)).toEqual({ shared: true, targetMark: true, calendar: true, dashboard: true, job: true });
    });

    test("target one millisecond later than now is late at no site", async () => {
        expect(await verdictsAt(1)).toEqual({ shared: false, targetMark: false, calendar: false, dashboard: false, job: false });
    });

    test("a waiting ticket whose target passed is late at no site", async () => {
        const target = new Date(NOW.getTime() - 60_000);
        const lateBefore = (await readLate(NOW)).count;
        const ticket = await insertTicket(world.rina, category, { status: "waiting_requester", assignee_id: world.s1.person.id, target_at: target });
        expect(isTicketLate("waiting_requester", target, NOW)).toBe(false);
        expect(targetMark({ status: "waiting_requester", assigned: true, target_at: target, resolved_at: null }, NOW)).toBeNull();
        expect((await readLate(NOW)).count).toBe(lateBefore);
        const bar = calendarBar(
            { status: "waiting_requester", assigned: true, target_at: target, planned_start_at: null, assigned_at: new Date(NOW.getTime() - 86_400_000), started_at: new Date(NOW.getTime() - 86_400_000), resolved_at: null },
            NOW,
        );
        expect(bar).not.toBeNull();
        expect(bar?.is_overdue).toBe(false);
        await notifyTargetMissed(NOW);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number, type: "target_missed" } })).toBe(0);
    });
});
