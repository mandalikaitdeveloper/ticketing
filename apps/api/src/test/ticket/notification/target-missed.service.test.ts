import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { notifyTargetMissed } from "../../../modules/application/ticket/notification/jobs/target-missed.service.js";
import { addHelpers, createPerson, insertTicket, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, type NotificationWorld } from "./notification.fixture.js";

// T14: the target job service. `now` is an argument, so no test mocks the clock. Fixture prefix `ntt-`.
const PREFIX = "ntt-";
const HOUR = 3_600_000;
const NOW = new Date("2027-01-11T03:00:00.000Z");
const PAST = new Date(NOW.getTime() - HOUR);
const FUTURE = new Date(NOW.getTime() + HOUR);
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

const ADMINS = { s1: "assignee", a1: "it_admin", a2: "it_admin", a3: "it_admin" };
const rowCount = (number: number) => prisma.notification.count({ where: { ticket_number: number } });

describe("notifyTargetMissed", () => {
    test("AC15: an `in_progress` ticket with a past target gives the assignee and every IT Admin one row each", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        expect(await notifyTargetMissed(NOW)).toBe(4);
        expect(await recipientsOf(ticket.number, "target_missed", world)).toEqual(ADMINS);
        const rows = await prisma.notification.findMany({ where: { ticket_number: ticket.number } });
        expect(rows.every((row) => row.dedupe_key === `target_missed:${ticket.number}:t${PAST.getTime()}` && row.staff_id === null)).toBe(true);
    });

    test("AC101: a helper of the ticket gets no target_missed notice: only the PIC and the IT Admin do (BR43)", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await addHelpers(ticket, world.s2);
        expect(await notifyTargetMissed(NOW)).toBe(4);
        expect(await recipientsOf(ticket.number, "target_missed", world)).toEqual(ADMINS);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number, recipient_id: world.s2.person.id } })).toBe(0);
    });

    test("AC16: a second run adds nothing", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        expect(await notifyTargetMissed(NOW)).toBe(0);
        expect(await rowCount(ticket.number)).toBe(4);
    });

    test("AC17: `waiting_requester`, `resolved`, `closed`, and unassigned `new` tickets get nothing", async () => {
        const waiting = await insertTicket(world.rina, category, { status: "waiting_requester", assignee_id: world.s1.person.id, target_at: PAST });
        const resolved = await insertTicket(world.rina, category, { status: "resolved", assignee_id: world.s1.person.id, target_at: PAST });
        const closed = await insertTicket(world.rina, category, { status: "closed", assignee_id: world.s1.person.id, target_at: PAST });
        const unassigned = await insertTicket(world.rina, category);
        expect(await notifyTargetMissed(NOW)).toBe(0);
        for (const ticket of [waiting, resolved, closed, unassigned]) expect(await rowCount(ticket.number)).toBe(0);
    });

    test("AC18: a `new` ticket with an assignee is notified after the target, not before", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id, target_at: FUTURE });
        expect(await notifyTargetMissed(NOW)).toBe(0);
        expect(await rowCount(ticket.number)).toBe(0);
        expect(await notifyTargetMissed(new Date(FUTURE.getTime() + 1))).toBe(4);
        expect(await recipientsOf(ticket.number, "target_missed", world)).toEqual(ADMINS);
    });

    test("a target equal to `now` is not late; one millisecond later it is (BR26, WB-08)", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: NOW });
        expect(await notifyTargetMissed(NOW)).toBe(0);
        expect(await rowCount(ticket.number)).toBe(0);
        expect(await notifyTargetMissed(new Date(NOW.getTime() + 1))).toBe(4);
    });

    test("AC19: a new target value that passes gives a second row for each person", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        const later = new Date(NOW.getTime() + 24 * HOUR);
        await prisma.ticket.update({ where: { number: ticket.number }, data: { target_at: later } });
        expect(await notifyTargetMissed(NOW)).toBe(0);
        expect(await notifyTargetMissed(new Date(later.getTime() + 1))).toBe(4);
        expect(await rowCount(ticket.number)).toBe(8);
    });

    test("AC26 and AB5: two runs through `Promise.all` give one row for each recipient", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        const counts = await Promise.all([notifyTargetMissed(NOW), notifyTargetMissed(NOW)]);
        expect(counts[0]! + counts[1]!).toBe(4);
        expect(await rowCount(ticket.number)).toBe(4);
    });

    test("BR3: an assignee who is an IT Admin gets one row, with the audience `assignee`", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.a3.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        const forA3 = await prisma.notification.findMany({ where: { ticket_number: ticket.number, recipient_id: world.a3.person.id } });
        expect(forA3.map((row) => row.audience)).toEqual(["assignee"]);
        expect(await rowCount(ticket.number)).toBe(3);
    });

    test("persons without the IT Admin key (Z, Nia) and the requester get no row (BR4)", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        const recipients = (await prisma.notification.findMany({ where: { ticket_number: ticket.number } })).map((row) => row.recipient_id);
        for (const person of [world.z, world.nia, world.rina, world.oki]) expect(recipients).not.toContain(person.person.id);
    });

    test("AC42: a reassign with the same target gives the new assignee one row; nobody else gets a new one; a reassign back writes nothing (BR5, BR8)", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        expect(await rowCount(ticket.number)).toBe(4);

        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: world.s2.person.id } });
        expect(await notifyTargetMissed(NOW)).toBe(1);
        const forS2 = await prisma.notification.findMany({ where: { ticket_number: ticket.number, recipient_id: world.s2.person.id } });
        expect(forS2.map((row) => row.audience)).toEqual(["assignee"]);
        expect(await rowCount(ticket.number)).toBe(5);

        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: world.s1.person.id } });
        expect(await notifyTargetMissed(NOW)).toBe(0);
        expect(await rowCount(ticket.number)).toBe(5);
    });

    test("AC43: a person who becomes an IT Admin after the first run gets no row for that target, but gets one for a new target (BR5, BR8)", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        const newcomer = await createPerson(PREFIX, "newcomer", { name: "Admin Baru", keys: { it_admin: true } });
        try {
            expect(await notifyTargetMissed(NOW)).toBe(0);
            expect(await prisma.notification.count({ where: { recipient_id: newcomer.person.id } })).toBe(0);

            const later = new Date(NOW.getTime() + 24 * HOUR);
            await prisma.ticket.update({ where: { number: ticket.number }, data: { target_at: later } });
            expect(await notifyTargetMissed(new Date(later.getTime() + 1))).toBe(5);
            const forNewcomer = await prisma.notification.findMany({ where: { recipient_id: newcomer.person.id } });
            expect(forNewcomer.map((row) => row.dedupe_key)).toEqual([`target_missed:${ticket.number}:t${later.getTime()}`]);
        } finally {
            await prisma.notification.deleteMany({ where: { recipient_id: newcomer.person.id } });
            await prisma.person.delete({ where: { id: newcomer.person.id } });
        }
    });

    test("AC43: the new assignee still gets a row when an IT Admin joined after the first run", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: PAST });
        await notifyTargetMissed(NOW);
        const newcomer = await createPerson(PREFIX, "newcomer", { name: "Admin Baru", keys: { it_admin: true } });
        try {
            await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: world.s2.person.id } });
            expect(await notifyTargetMissed(NOW)).toBe(1);
            expect(await prisma.notification.count({ where: { recipient_id: newcomer.person.id } })).toBe(0);
        } finally {
            await prisma.notification.deleteMany({ where: { recipient_id: newcomer.person.id } });
            await prisma.person.delete({ where: { id: newcomer.person.id } });
        }
    });

    test("the default `now` is the database clock: a target 1 hour in the past is found", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: new Date(Date.now() - HOUR) });
        await notifyTargetMissed();
        expect(await rowCount(ticket.number)).toBe(4);
    });
});
