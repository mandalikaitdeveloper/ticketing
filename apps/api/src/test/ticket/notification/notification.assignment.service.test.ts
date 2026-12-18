import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { assignTicket, changeTicketPriority, changeTicketType, reassignTicket, rejectTicket } from "../../../modules/application/ticket/ticket.service.js";
import { ADMIN_SESSION, addHelpers, insertTicket, seedCategory } from "../ticket.fixture.js";
import {
    cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, withFailingNotificationInsert, type NotificationWorld,
} from "./notification.fixture.js";

// T10: the notification of the S5 call sites (assign, reassign, reject). Fixture prefix `nta-`.
const PREFIX = "nta-";
const NOW = new Date("2027-01-11T03:00:00.000Z");
const TARGET = new Date("2027-01-13T09:00:00.000Z");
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

const assignBody = (assigneeId: string, version = 1) => ({ assignee_id: assigneeId, priority: "high" as const, target_at: TARGET, start_mode: "now" as const, version });
const count = () => prisma.notification.count({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });

describe("ticket_rejected (AC3, AC4)", () => {
    test("AC3: reject with an assignee gives Rina and the assignee one row each", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await rejectTicket(world.a1.sub, ticket.number, { version: ticket.version, reason: "Di luar layanan" }, ADMIN_SESSION);
        expect(await recipientsOf(ticket.number, "ticket_rejected", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("AC4: reject with no assignee gives Rina one row", async () => {
        const ticket = await insertTicket(world.rina, category);
        await rejectTicket(world.a1.sub, ticket.number, { version: ticket.version, reason: "Di luar layanan" }, ADMIN_SESSION);
        expect(await recipientsOf(ticket.number, "ticket_rejected", world)).toEqual({ rina: "requester" });
    });
});

describe("ticket_assigned and ticket_reassigned (AC5, AC6, AC20, AC23)", () => {
    test("AC5: assign gives Rina and the new staff one row each, with `staff_id` set", async () => {
        const ticket = await insertTicket(world.rina, category);
        await assignTicket(world.a1.sub, ticket.number, assignBody(world.s1.person.id), ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_assigned", world)).toEqual({ rina: "requester", s1: "assignee" });
        const rows = await prisma.notification.findMany({ where: { ticket_number: ticket.number, type: "ticket_assigned" } });
        expect(rows.every((row) => row.staff_id === world.s1.person.id)).toBe(true);
    });

    test("AC6: reassign gives Rina, the new staff, and the old staff as `previous_assignee`", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await reassignTicket(world.a1.sub, ticket.number, { assignee_id: world.s2.person.id, version: ticket.version }, ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_reassigned", world)).toEqual({ rina: "requester", s2: "assignee", s1: "previous_assignee" });
        const rows = await prisma.notification.findMany({ where: { ticket_number: ticket.number, type: "ticket_reassigned" } });
        expect(rows.every((row) => row.staff_id === world.s2.person.id)).toBe(true);
    });

    test("AC20: A3 assigns A3 and only Rina gets a row", async () => {
        const ticket = await insertTicket(world.rina, category);
        await assignTicket(world.a3.sub, ticket.number, assignBody(world.a3.person.id), ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_assigned", world)).toEqual({ rina: "requester" });
    });

    test("AC23: the first notification of the create stays after the reassign", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await prisma.notification.create({
            data: { recipient_id: world.a1.person.id, ticket_number: ticket.number, type: "ticket_created", audience: "it_admin", dedupe_key: `ticket_created:${ticket.number}:v1` },
        });
        await reassignTicket(world.a1.sub, ticket.number, { assignee_id: world.s2.person.id, version: ticket.version }, ADMIN_SESSION, NOW);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number, type: "ticket_created" } })).toBe(1);
    });

    test("AC23: the first `ticket_assigned` notification of S1 stays after A1 reassigns the ticket to S2", async () => {
        const ticket = await insertTicket(world.rina, category);
        const assigned = await assignTicket(world.a1.sub, ticket.number, assignBody(world.s1.person.id), ADMIN_SESSION, NOW);
        const first = await prisma.notification.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "ticket_assigned", recipient_id: world.s1.person.id } });

        await reassignTicket(world.a1.sub, ticket.number, { assignee_id: world.s2.person.id, version: assigned.version }, ADMIN_SESSION, NOW);

        expect(await prisma.notification.findUnique({ where: { id: first.id } })).toMatchObject({ recipient_id: world.s1.person.id, type: "ticket_assigned" });
        expect(await recipientsOf(ticket.number, "ticket_reassigned", world)).toEqual({ rina: "requester", s2: "assignee", s1: "previous_assignee" });
    });

    test("AC24: a forced failure of the notification insert on assign leaves the ticket unassigned at its version (N6)", async () => {
        const ticket = await insertTicket(world.rina, category);
        await expect(withFailingNotificationInsert(() => assignTicket(world.a1.sub, ticket.number, assignBody(world.s1.person.id), ADMIN_SESSION, NOW))).rejects.toThrow("forced notifications failure");
        const stored = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });
        expect(stored).toMatchObject({ assignee_id: null, version: ticket.version });
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number, type: "assigned" } })).toBe(0);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("BR43 and AC101: assign with a helper gives the helper one ticket_helper_added row with the audience helper, and the PIC only the assigned row", async () => {
        const ticket = await insertTicket(world.rina, category);
        await assignTicket(world.a1.sub, ticket.number, { ...assignBody(world.s1.person.id), helper_ids: [world.s2.person.id] }, ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_helper_added", world)).toEqual({ s2: "helper" });
        expect(await recipientsOf(ticket.number, "ticket_assigned", world)).toEqual({ rina: "requester", s1: "assignee" });
        expect(await recipientsOf(ticket.number, "ticket_helper_removed", world)).toEqual({});
    });

    test("BR43: the actor gets no helper notice when the actor is in the list", async () => {
        const ticket = await insertTicket(world.rina, category);
        await assignTicket(world.a3.sub, ticket.number, { ...assignBody(world.s1.person.id), helper_ids: [world.a3.person.id, world.s2.person.id] }, ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_helper_added", world)).toEqual({ s2: "helper" });
        expect(await prisma.ticketHelper.count({ where: { ticket_number: ticket.number } })).toBe(2);
    });

    test("BR43: removing a helper gives the removed helper one ticket_helper_removed row and nobody else", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id, status: "in_progress", version: 3 });
        await addHelpers(ticket, world.s2);
        await changeTicketPriority(world.a1.sub, ticket.number, { helper_ids: [], version: 3 }, ADMIN_SESSION, NOW);
        expect(await recipientsOf(ticket.number, "ticket_helper_removed", world)).toEqual({ s2: "helper" });
        expect(await recipientsOf(ticket.number, "ticket_helper_added", world)).toEqual({});
    });

    test("BR43: a helper notice that fails rolls the whole write back, helper rows included", async () => {
        const ticket = await insertTicket(world.rina, category);
        await expect(withFailingNotificationInsert(() =>
            assignTicket(world.a1.sub, ticket.number, { ...assignBody(world.s1.person.id), helper_ids: [world.s2.person.id] }, ADMIN_SESSION, NOW),
        )).rejects.toThrow("forced notifications failure");
        expect(await prisma.ticketHelper.count({ where: { ticket_number: ticket.number } })).toBe(0);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ assignee_id: null, version: ticket.version });
    });

    test("a 409 STALE_VERSION on assign writes no notification", async () => {
        const ticket = await insertTicket(world.rina, category);
        await expect(assignTicket(world.a1.sub, ticket.number, assignBody(world.s1.person.id, 9), ADMIN_SESSION, NOW)).rejects.toMatchObject({ statusCode: 409 });
        expect(await count()).toBe(0);
    });

    test("change type and change priority write no notification (user Q2)", async () => {
        const unassigned = await insertTicket(world.rina, category);
        await changeTicketType(world.a1.sub, unassigned.number, { version: unassigned.version, type: "service", category_id: category.id }, ADMIN_SESSION);
        const assigned = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await changeTicketPriority(world.a1.sub, assigned.number, { version: assigned.version, priority: "low" }, ADMIN_SESSION, NOW);
        expect(await prisma.ticketChange.count({ where: { type: { in: ["reclassified", "reprioritized"] }, ticket: { requester: { sub: { startsWith: PREFIX } } } } })).toBe(2);
        expect(await count()).toBe(0);
    });
});
