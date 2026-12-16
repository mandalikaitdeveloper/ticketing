import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { insertTicket, multipartBody, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, type NotificationWorld } from "./notification.fixture.js";

// T9: one route-level call for each S2 and S3 call site (ADR 0018 Consequences). Fixture prefix `ntq-`.
const PREFIX = "ntq-";
const BASE = "/api/app/tickets";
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

const json = (token: string, method: string, path: string, body: unknown) =>
    app.request(`${BASE}${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const form = (token: string, path: string, fields: Record<string, string | number>) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: multipartBody(fields) });

describe("S2 and S3 call sites through HTTP", () => {
    test("AC1: POST /tickets gives every IT Admin one `ticket_created`", async () => {
        const res = await form(world.tokens.rina, "", {
            title: "Printer mati", type: "incident", category_id: category.id, description: "Tidak mencetak", idempotency_key: crypto.randomUUID(),
        });
        expect(res.status).toBe(201);
        const number = (await res.json()).data.number as number;
        expect(await recipientsOf(number, "ticket_created", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC2: POST /tickets/:number/cancel gives every IT Admin one `ticket_cancelled`", async () => {
        const ticket = await insertTicket(world.rina, category);
        const res = await json(world.tokens.rina, "POST", `/${ticket.number}/cancel`, { version: ticket.version });
        expect(res.status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_cancelled", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC9: a Requester reply on an assigned ticket gives the assignee one `requester_replied`", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        const res = await form(world.tokens.rina, `/${ticket.number}/replies`, { body: "Masih mati", version: ticket.version, idempotency_key: crypto.randomUUID() });
        expect(res.status).toBe(201);
        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee" });
    });

    test("AC10: a Requester reply with no assignee gives every IT Admin one `requester_replied`", async () => {
        const ticket = await insertTicket(world.rina, category);
        const res = await form(world.tokens.rina, `/${ticket.number}/replies`, { body: "Masih mati", version: ticket.version, idempotency_key: crypto.randomUUID() });
        expect(res.status).toBe(201);
        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });
});
