import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import type { TicketEvent } from "../../../modules/application/ticket/notification/notification.schema.js";
import { resolveRecipients } from "../../../modules/application/ticket/notification/notification.service.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { closeWithoutResponse, requestInfo, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { ADMIN_SESSION, insertTicket, REQUESTER_SESSION, seedCategory, STAFF_SESSION, withFailingChangeInsert } from "../ticket.fixture.js";
import {
    cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, withFailingNotificationInsert, type NotificationWorld,
} from "./notification.fixture.js";

// S10 T14: the three new events and the branch of event 8 (AC13 to AC15, AC25, AC8 recipients, BR4, BR12, BR16). Prefix `nae-`.
const PREFIX = "nae-";
const BASE_NUMBER = 858_000;
const wib = (iso: string) => new Date(`${iso}+07:00`);
const CLOSE_AT = wib("2027-01-18T10:00:00");

let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const STAFF: WorkSession = STAFF_SESSION;
const ADMIN: WorkSession = ADMIN_SESSION;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
    category = await seedCategory();
});
beforeEach(() => {
    fake = installFakeStorage();
});
afterEach(async () => {
    fake.restore();
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

const input = (version: number) => ({ body: "Isi teks", version, idempotency_key: crypto.randomUUID() });

/** A waiting ticket of S1 with the schedule of AC1. `dropped` is the flag of a priority drop in this wait. */
async function waitingTicket(offset: number, dropped: boolean) {
    const ticket = await insertTicket(world.rina, category, {
        number: BASE_NUMBER + offset, status: "waiting_requester", assignee_id: world.s1.person.id, priority: dropped ? "medium" : "high", version: 4,
        waiting_since: wib("2027-01-11T10:00:00"), target_at: wib("2027-01-25T10:00:00"),
    });
    await prisma.ticket.update({
        where: { number: ticket.number },
        data: {
            priority_reminder_at: wib("2027-01-15T10:00:00"), next_priority_drop_at: wib("2027-01-18T10:00:00"),
            no_response_close_at: CLOSE_AT, wait_priority_dropped: dropped,
        },
    });
    return ticket;
}

describe("resolveRecipients: the S10 events (the pure resolver)", () => {
    const REQUESTER = "requester-rina";
    const ASSIGNEE = "staff-s1";
    const ADMIN_1 = "admin-a1";
    const ADMIN_2 = "admin-a2";
    const ADMINS = [ADMIN_1, ADMIN_2];
    const event = (overrides: Partial<TicketEvent> & Pick<TicketEvent, "type">): TicketEvent => ({
        ticket_number: 7, version: 5, actor_id: null, actor_role: null, requester_id: REQUESTER, assignee_id: ASSIGNEE, ...overrides,
    });
    const pairs = (list: ReturnType<typeof resolveRecipients>) => list.map((row) => `${row.recipient_id}:${row.audience}`).sort();

    test("`priority_reminder` goes to the Requester only", () => {
        expect(pairs(resolveRecipients(event({ type: "priority_reminder" }), ADMINS))).toEqual([`${REQUESTER}:requester`]);
    });

    test("AC8: `priority_dropped` goes to the Requester, the assignee, and every IT Admin; the job has no actor", () => {
        expect(pairs(resolveRecipients(event({ type: "priority_dropped" }), ADMINS)))
            .toEqual([`${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`, `${ASSIGNEE}:assignee`, `${REQUESTER}:requester`].sort());
    });

    test("AC25: `ticket_closed_no_response` by the IT Staff goes to the Requester only", () => {
        const result = resolveRecipients(event({ type: "ticket_closed_no_response", actor_id: ASSIGNEE, actor_role: "it_staff" }), ADMINS);
        expect(pairs(result)).toEqual([`${REQUESTER}:requester`]);
    });

    test("AC25: by an IT Admin it goes to the Requester and the assignee, and never to the actor", () => {
        const result = resolveRecipients(event({ type: "ticket_closed_no_response", actor_id: ADMIN_1, actor_role: "it_admin" }), ADMINS);
        expect(pairs(result)).toEqual([`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`]);
    });

    test("AC13: event 8 after a drop in this wait adds every IT Admin to the assignee", () => {
        const result = resolveRecipients(event({ type: "requester_replied", actor_id: REQUESTER, actor_role: "requester", priority_dropped_in_wait: true }), ADMINS);
        expect(pairs(result)).toEqual([`${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`, `${ASSIGNEE}:assignee`]);
    });

    test("AC14: event 8 with no drop, or with the flag left out, goes to the assignee only", () => {
        const base = { type: "requester_replied", actor_id: REQUESTER, actor_role: "requester" } as const;
        expect(pairs(resolveRecipients(event({ ...base, priority_dropped_in_wait: false }), ADMINS))).toEqual([`${ASSIGNEE}:assignee`]);
        expect(pairs(resolveRecipients(event(base), ADMINS))).toEqual([`${ASSIGNEE}:assignee`]);
    });

    test("the flag changes no other event", () => {
        const result = resolveRecipients(event({ type: "it_replied", actor_id: ASSIGNEE, actor_role: "it_staff", priority_dropped_in_wait: true }), ADMINS);
        expect(pairs(result)).toEqual([`${REQUESTER}:requester`]);
    });
});

describe("the answer notifies (AC13 to AC15, BR12)", () => {
    test("AC13: after a drop in this wait Rina's answer gives S1 and every IT Admin one `requester_replied`", async () => {
        const ticket = await waitingTicket(1, true);

        await postReply(world.rina.sub, ticket.number, input(4), [], REQUESTER_SESSION, wib("2027-01-19T10:00:00"));

        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee", a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC14: with no drop only S1 gets it", async () => {
        const ticket = await waitingTicket(2, false);

        await postReply(world.rina.sub, ticket.number, input(4), [], REQUESTER_SESSION, wib("2027-01-12T10:00:00"));

        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee" });
    });

    test("AC15: a new wait starts without the flag, so the second answer goes to S1 only", async () => {
        const ticket = await waitingTicket(3, true);
        await postReply(world.rina.sub, ticket.number, input(4), [], REQUESTER_SESSION, wib("2027-01-19T10:00:00"));
        await requestInfo(world.s1.sub, ticket.number, input(5), [], STAFF, wib("2027-01-20T10:00:00"));
        await prisma.notification.deleteMany({ where: { ticket_number: ticket.number } });

        await postReply(world.rina.sub, ticket.number, input(6), [], REQUESTER_SESSION, wib("2027-01-21T10:00:00"));

        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee" });
    });

    test("a failed notice rolls the answer back", async () => {
        const ticket = await waitingTicket(4, true);

        const error = await withFailingNotificationInsert(() =>
            postReply(world.rina.sub, ticket.number, input(4), [], REQUESTER_SESSION, wib("2027-01-19T10:00:00")).then(() => null, (caught: unknown) => caught));

        expect(error).not.toBeNull();
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({
            status: "waiting_requester", version: 4, wait_priority_dropped: true,
        });
    });
});

describe("the close without a response notifies (AC25, BR16)", () => {
    test("AC25: S1 closes: Rina gets one notice, S1 none", async () => {
        const ticket = await waitingTicket(10, false);

        await closeWithoutResponse(world.s1.sub, ticket.number, { reason: "Tidak ada jawaban", version: 4 }, STAFF, CLOSE_AT);

        expect(await recipientsOf(ticket.number, "ticket_closed_no_response", world)).toEqual({ rina: "requester" });
    });

    test("AC25: A1 closes a ticket of S1: Rina and S1 get one notice each, A1 none", async () => {
        const ticket = await waitingTicket(11, false);

        await closeWithoutResponse(world.a1.sub, ticket.number, { reason: "Tidak ada jawaban", version: 4 }, ADMIN, CLOSE_AT);

        expect(await recipientsOf(ticket.number, "ticket_closed_no_response", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("a failed notice rolls the close back, and a failed history insert writes no notice", async () => {
        const ticket = await waitingTicket(12, false);

        const failedNotice = await withFailingNotificationInsert(() =>
            closeWithoutResponse(world.s1.sub, ticket.number, { reason: "Tidak ada jawaban", version: 4 }, STAFF, CLOSE_AT).then(() => null, (caught: unknown) => caught));
        const failedHistory = await withFailingChangeInsert(() =>
            closeWithoutResponse(world.s1.sub, ticket.number, { reason: "Tidak ada jawaban", version: 4 }, STAFF, CLOSE_AT).then(() => null, (caught: unknown) => caught));

        expect(failedNotice).not.toBeNull();
        expect(failedHistory).not.toBeNull();
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe("waiting_requester");
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });
});
