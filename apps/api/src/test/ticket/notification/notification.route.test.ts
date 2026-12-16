import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import {
    ResponseNotificationListSchema, ResponseNotificationSchema, ResponseNotificationSeenSchema,
} from "../../../modules/application/ticket/notification/notification.schema.js";
import { insertTicket, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, type NotificationWorld } from "./notification.fixture.js";

// T13: the three endpoints (api.md): 401, the gate, the scope, and the strict bodies. Fixture prefix `ntn-`.
const PREFIX = "ntn-";
const BASE = "/api/app/notifications";
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let ticketNumber: number;
let sequence = 0;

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

async function give(recipient: { person: { id: string } }) {
    if ((await prisma.ticket.findUnique({ where: { number: ticketNumber ?? -1 } })) === null) {
        ticketNumber = (await insertTicket(world.rina, category, { title: "Printer mati" })).number;
    }
    sequence += 1;
    return prisma.notification.create({
        data: { recipient_id: recipient.person.id, ticket_number: ticketNumber, type: "work_started", audience: "requester", dedupe_key: `work_started:${ticketNumber}:v${sequence}` },
    });
}

const call = (method: string, path: string, token?: string, body?: unknown, rawBody?: string) =>
    app.request(`${BASE}${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined || rawBody !== undefined ? { "Content-Type": "application/json" } : {}) },
        ...(rawBody !== undefined ? { body: rawBody } : body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

describe("401 and the gate (AC27, AB2)", () => {
    test.each([["GET", ""], ["POST", "/seen"], ["POST", "/1/read"]])("%s %s with no session gives 401", async (method, path) => {
        expect((await call(method, path, undefined, method === "POST" && path === "/seen" ? { up_to_id: 1 } : undefined)).status).toBe(401);
    });

    test.each([["Rina", "rina"], ["IT Staff S1", "s1"], ["IT Admin A1", "a1"], ["Z (is_system)", "z"]] as const)("AC27: %s gets 200 on the list", async (_label, who) => {
        const res = await call("GET", "", world.tokens[who]);
        expect(res.status).toBe(200);
        expect(ResponseNotificationListSchema.safeParse((await res.json()).data).success).toBe(true);
    });

    test("AC27: Z gets an empty list", async () => {
        await give(world.rina);
        expect((await (await call("GET", "", world.tokens.z)).json()).data).toEqual({ items: [], unseen_count: 0 });
    });

    test.each([["GET", ""], ["POST", "/seen"], ["POST", "/1/read"]])("AB2: Oki (no role key) gets 403 on %s %s", async (method, path) => {
        expect((await call(method, path, world.tokens.oki, method === "POST" && path === "/seen" ? { up_to_id: 1 } : undefined)).status).toBe(403);
    });

    test("a session with no person row gives 403", async () => {
        expect((await call("GET", "", world.tokens.ghost)).status).toBe(403);
    });
});

describe("the endpoints through HTTP (AC29, AC31, AC37)", () => {
    test("AC29: seen up to the largest id answers the count 0", async () => {
        const row = await give(world.rina);
        const res = await call("POST", "/seen", world.tokens.rina, { up_to_id: row.id });
        expect(res.status).toBe(200);
        const data = (await res.json()).data;
        expect(ResponseNotificationSeenSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ unseen_count: 0 });
    });

    test("AC31: read answers the item and a second read answers 200 with the same marks", async () => {
        const row = await give(world.rina);
        const first = await call("POST", `/${row.id}/read`, world.tokens.rina);
        expect(first.status).toBe(200);
        const item = (await first.json()).data;
        expect(ResponseNotificationSchema.safeParse(item).success).toBe(true);
        const second = (await (await call("POST", `/${row.id}/read`, world.tokens.rina)).json()).data;
        expect(second.read_at).toBe(item.read_at);
    });

    test("AC37: Rina reads the id of A1 and gets 404 NOTIFICATION_NOT_FOUND with the body of a missing id; A1's row stays unread", async () => {
        const theirs = await give(world.a1);
        const notYours = await call("POST", `/${theirs.id}/read`, world.tokens.rina);
        const missing = await call("POST", "/2000000000/read", world.tokens.rina);
        expect(notYours.status).toBe(404);
        expect(missing.status).toBe(404);
        const a = await notYours.json();
        const b = await missing.json();
        expect(a.code).toBe("NOTIFICATION_NOT_FOUND");
        // The request id differs for each request; every other field of the body is the same.
        expect({ ...a, requestId: null }).toEqual({ ...b, requestId: null });
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: theirs.id } })).read_at).toBeNull();
    });

    test("the list answer never names recipient_id or dedupe_key (H04)", async () => {
        await give(world.rina);
        const text = await (await call("GET", "", world.tokens.rina)).text();
        expect(text).not.toContain("recipient_id");
        expect(text).not.toContain("dedupe_key");
    });
});

describe("strict inputs (AB4, S22, S06)", () => {
    test.each([
        ["recipient_id", { up_to_id: 1, recipient_id: "x" }],
        ["ids", { up_to_id: 1, ids: [1] }],
        ["seen_at", { up_to_id: 1, seen_at: "2027-01-01T00:00:00Z" }],
    ])("a seen body with `%s` gives 422", async (_name, body) => {
        expect((await call("POST", "/seen", world.tokens.rina, body)).status).toBe(422);
    });

    test.each([[{ up_to_id: 0 }], [{ up_to_id: 1.5 }], [{ up_to_id: "1" }], [{}]])("a seen body %j gives 422", async (body) => {
        expect((await call("POST", "/seen", world.tokens.rina, body)).status).toBe(422);
    });

    test("a query key on the list gives 422", async () => {
        expect((await call("GET", "?recipient_id=x", world.tokens.rina)).status).toBe(422);
    });

    test("a read id of `abc` or 0 gives 422", async () => {
        expect((await call("POST", "/abc/read", world.tokens.rina)).status).toBe(422);
        expect((await call("POST", "/0/read", world.tokens.rina)).status).toBe(422);
    });

    test("a read with a body ignores it", async () => {
        const row = await give(world.rina);
        const res = await call("POST", `/${row.id}/read`, world.tokens.rina, { recipient_id: world.a1.person.id, read_at: "2020-01-01T00:00:00Z" });
        expect(res.status).toBe(200);
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: row.id } })).recipient_id).toBe(world.rina.person.id);
    });

    test("a seen body above 1 KiB gives 413", async () => {
        const res = await call("POST", "/seen", world.tokens.rina, undefined, JSON.stringify({ up_to_id: 1, pad: "x".repeat(2048) }));
        expect(res.status).toBe(413);
    });
});
