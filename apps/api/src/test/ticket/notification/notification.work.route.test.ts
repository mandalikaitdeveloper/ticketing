import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { insertTicket, multipartBody, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, type NotificationWorld } from "./notification.fixture.js";

// T11: one route-level call for each S6 endpoint of flow.md → Writers, and the reply route of the IT roles. Fixture prefix `ntk-`.
const PREFIX = "ntk-";
const BASE = "/api/app/tickets";
const DAY = 86_400_000;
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

const json = (token: string, path: string, body: unknown) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const form = (token: string, path: string, version: number) =>
    app.request(`${BASE}${path}`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` },
        body: multipartBody({ body: "Teks", version, idempotency_key: crypto.randomUUID() }),
    });
const working = () => insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id });

describe("S6 call sites through HTTP", () => {
    test("AC7: POST /:number/start gives Rina `work_started`", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        expect((await json(world.tokens.s1, `/${ticket.number}/start`, { version: ticket.version })).status).toBe(200);
        expect(await recipientsOf(ticket.number, "work_started", world)).toEqual({ rina: "requester" });
    });

    test("AC8: POST /:number/request-info gives Rina `info_requested`", async () => {
        const ticket = await working();
        expect((await form(world.tokens.s1, `/${ticket.number}/request-info`, ticket.version)).status).toBe(200);
        expect(await recipientsOf(ticket.number, "info_requested", world)).toEqual({ rina: "requester" });
    });

    test("AC9: a Requester reply gives the assignee `requester_replied`", async () => {
        const ticket = await working();
        expect((await form(world.tokens.rina, `/${ticket.number}/replies`, ticket.version)).status).toBe(201);
        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee" });
    });

    test("AC11: an IT Staff reply gives Rina `it_replied`; an IT Admin reply gives Rina and the assignee", async () => {
        const staffTicket = await working();
        expect((await form(world.tokens.s1, `/${staffTicket.number}/replies`, staffTicket.version)).status).toBe(201);
        expect(await recipientsOf(staffTicket.number, "it_replied", world)).toEqual({ rina: "requester" });
        const adminTicket = await working();
        expect((await form(world.tokens.a1, `/${adminTicket.number}/replies`, adminTicket.version)).status).toBe(201);
        expect(await recipientsOf(adminTicket.number, "it_replied", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("AC12: POST /:number/resolve gives Rina `ticket_resolved`", async () => {
        const ticket = await working();
        expect((await form(world.tokens.s1, `/${ticket.number}/resolve`, ticket.version)).status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_resolved", world)).toEqual({ rina: "requester" });
    });

    test("AC13: POST /:number/reopen gives the assignee and the IT Admins `ticket_reopened`", async () => {
        const ticket = await insertTicket(world.rina, category, { status: "resolved", assignee_id: world.s1.person.id });
        expect((await form(world.tokens.rina, `/${ticket.number}/reopen`, ticket.version)).status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_reopened", world)).toEqual({ s1: "assignee", a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC14: POST /:number/close gives Rina `ticket_closed`", async () => {
        const ticket = await insertTicket(world.rina, category, {
            status: "resolved", assignee_id: world.s1.person.id, resolved_at: new Date(Date.now() - 10 * DAY), close_allowed_at: new Date(Date.now() - DAY),
        });
        expect((await json(world.tokens.s1, `/${ticket.number}/close`, { version: ticket.version })).status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_closed", world)).toEqual({ rina: "requester" });
    });
});
