import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import { insertTicket, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, type NotificationWorld } from "./notification.fixture.js";

// T10: one route-level call for assign, reassign, and reject (ADR 0018 Consequences). Fixture prefix `ntp-`.
const PREFIX = "ntp-";
const BASE = "/api/app/tickets";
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

const post = (token: string, path: string, body: unknown) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const future = () => new Date(Date.now() + 3 * 86_400_000).toISOString();

describe("S5 call sites through HTTP", () => {
    test("AC3: POST /:number/reject gives Rina and the assignee one row each", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        const res = await post(world.tokens.a1, `/${ticket.number}/reject`, { version: ticket.version, reason: "Di luar layanan" });
        expect(res.status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_rejected", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("AC5: POST /:number/assign gives Rina and the new staff one row each", async () => {
        const ticket = await insertTicket(world.rina, category);
        const res = await post(world.tokens.a1, `/${ticket.number}/assign`, {
            assignee_id: world.s1.person.id, priority: "high", target_at: future(), start_mode: "now", version: ticket.version,
        });
        expect(res.status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_assigned", world)).toEqual({ rina: "requester", s1: "assignee" });
    });

    test("AC6: POST /:number/reassign gives Rina, the new staff, and the old staff", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        const res = await post(world.tokens.a1, `/${ticket.number}/reassign`, { assignee_id: world.s2.person.id, version: ticket.version });
        expect(res.status).toBe(200);
        expect(await recipientsOf(ticket.number, "ticket_reassigned", world)).toEqual({ rina: "requester", s2: "assignee", s1: "previous_assignee" });
    });
});
