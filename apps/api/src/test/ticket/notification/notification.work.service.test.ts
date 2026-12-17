import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { closeTicket, reopenTicket, requestInfo, resolveTicket, startTicket, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { ADMIN_SESSION, insertTicket, REQUESTER_SESSION, seedCategory, STAFF_SESSION } from "../ticket.fixture.js";
import {
    cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, withFailingNotificationInsert, type NotificationWorld,
} from "./notification.fixture.js";

// T11: the notification of the S6 call sites. Fixture prefix `ntw-`. The `now` value is passed in, so no test mocks the clock.
const PREFIX = "ntw-";
const DAY = 86_400_000;
const STAFF: WorkSession = STAFF_SESSION;
const ADMIN: WorkSession = ADMIN_SESSION;
const REQUESTER: WorkSession = REQUESTER_SESSION;
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

const text = (version: number) => ({ body: "Teks", version, idempotency_key: crypto.randomUUID() });
const rowsOf = (number: number) => prisma.notification.findMany({ where: { ticket_number: number }, orderBy: { id: "asc" } });
const inProgress = (assignee = world.s1) => insertTicket(world.rina, category, { status: "in_progress", assignee_id: assignee.person.id });

describe("work_started and info_requested (AC7, AC8)", () => {
    test("AC7: start gives Rina one `work_started`", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await startTicket(world.s1.sub, ticket.number, { version: ticket.version }, STAFF);
        expect(await recipientsOf(ticket.number, "work_started", world)).toEqual({ rina: "requester" });
    });

    test("AC8: request information gives Rina exactly one row, `info_requested`, and no `it_replied` (A4)", async () => {
        const ticket = await inProgress();
        await requestInfo(world.s1.sub, ticket.number, text(ticket.version), [], STAFF);
        const rows = await rowsOf(ticket.number);
        expect(rows.map((row) => [row.recipient_id, row.type])).toEqual([[world.rina.person.id, "info_requested"]]);
    });
});

describe("replies (AC9, AC11)", () => {
    test("AC9: a Requester reply in `in_progress` gives the assignee only `requester_replied`", async () => {
        const ticket = await inProgress();
        await postReply(world.rina.sub, ticket.number, text(ticket.version), [], REQUESTER);
        const rows = await rowsOf(ticket.number);
        expect(rows.map((row) => [row.recipient_id, row.type, row.audience])).toEqual([[world.s1.person.id, "requester_replied", "assignee"]]);
    });

    test("AC9 and T10: the answer of the Requester in `waiting_requester` writes only `requester_replied`, no `it_replied`", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "waiting_requester", assignee_id: world.s1.person.id });
        await postReply(world.rina.sub, ticket.number, text(ticket.version), [], REQUESTER);
        const rows = await rowsOf(ticket.number);
        expect(rows.map((row) => row.type)).toEqual(["requester_replied"]);
    });

    test("AC11: an IT Staff reply gives Rina one `it_replied`", async () => {
        const ticket = await inProgress();
        await postReply(world.s1.sub, ticket.number, text(ticket.version), [], STAFF);
        expect(await recipientsOf(ticket.number, "it_replied", world)).toEqual({ rina: "requester" });
    });

    test("AC11: an IT Admin reply gives Rina and the assignee one `it_replied` each", async () => {
        const ticket = await inProgress();
        await postReply(world.a1.sub, ticket.number, text(ticket.version), [], ADMIN);
        expect(await recipientsOf(ticket.number, "it_replied", world)).toEqual({ rina: "requester", s1: "assignee" });
    });
});

describe("ticket_resolved, ticket_reopened, ticket_closed (AC12 to AC14, AC21)", () => {
    test("AC12: resolve gives Rina one `ticket_resolved`", async () => {
        const ticket = await inProgress();
        await resolveTicket(world.s1.sub, ticket.number, text(ticket.version), [], STAFF);
        expect(await recipientsOf(ticket.number, "ticket_resolved", world)).toEqual({ rina: "requester" });
    });

    test("AC13: still broken gives the assignee, A1, A2, and A3 one `ticket_reopened` each", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "resolved", assignee_id: world.s1.person.id });
        await reopenTicket(world.rina.sub, ticket.number, text(ticket.version), [], REQUESTER);
        expect(await recipientsOf(ticket.number, "ticket_reopened", world)).toEqual({ s1: "assignee", a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC21: A3 as the assignee and an IT Admin gets one `ticket_reopened`, with the audience `assignee`", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "resolved", assignee_id: world.a3.person.id });
        await reopenTicket(world.rina.sub, ticket.number, text(ticket.version), [], REQUESTER);
        const forA3 = (await rowsOf(ticket.number)).filter((row) => row.recipient_id === world.a3.person.id);
        expect(forA3.map((row) => [row.type, row.audience])).toEqual([["ticket_reopened", "assignee"]]);
        // The other IT Admins get one each with the audience `it_admin`; A3 gets no second row; the Requester gets none.
        expect(await recipientsOf(ticket.number, "ticket_reopened", world)).toEqual({ a3: "assignee", a1: "it_admin", a2: "it_admin" });
    });

    const closable = () => insertTicket(world.rina, category, {
        status: "resolved", assignee_id: world.s1.person.id, resolved_at: new Date(Date.now() - 10 * DAY), close_allowed_at: new Date(Date.now() - DAY),
    });

    test("AC14: close by the IT Staff gives Rina one `ticket_closed`", async () => {
        const ticket = await closable();
        await closeTicket(world.s1.sub, ticket.number, { version: ticket.version }, STAFF);
        expect(await recipientsOf(ticket.number, "ticket_closed", world)).toEqual({ rina: "requester" });
    });

    test("AC14: close by the IT Admin gives Rina and the assignee one `ticket_closed` each", async () => {
        const ticket = await closable();
        await closeTicket(world.a1.sub, ticket.number, { version: ticket.version }, ADMIN);
        expect(await recipientsOf(ticket.number, "ticket_closed", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("a close inside the grace period (409) writes no notification", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "resolved", assignee_id: world.s1.person.id });
        await expect(closeTicket(world.s1.sub, ticket.number, { version: ticket.version }, STAFF)).rejects.toMatchObject({ statusCode: 409 });
        expect(await rowsOf(ticket.number)).toHaveLength(0);
    });

    test("a forced failure of the notification insert on resolve leaves the ticket `in_progress` and the thread empty (N6)", async () => {
        const ticket = await inProgress();
        await expect(withFailingNotificationInsert(() => resolveTicket(world.s1.sub, ticket.number, text(ticket.version), [], STAFF))).rejects.toThrow("forced notifications failure");
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "in_progress", version: ticket.version });
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });
});
