import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createPerson, insertTicket, multipartBody, presetKeys, seedCategory } from "./ticket.fixture.js";
import { clearTickets, createRouteWorld, type RouteWorld, type Who } from "./reply/reply.route.fixture.js";

// Ticket numbers and notification ids are Postgres `integer` columns (max 2147483647). A value above the maximum answers exactly like
// a missing row: 404 with the code of the route (ticket README BR12, AC22; notification README BR18, AC37). It never reaches Postgres,
// so it never gives 500. `up_to_id` above the maximum marks every own notification (notification api.md → Seen).
const PREFIX = "tint-";
const BASE = "/api/app";
const MAX_INT = 2_147_483_647;
const OVER_INT = MAX_INT + 1;
const UUID = "00000000-0000-4000-8000-000000000000";

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;

type Row = {
    label: string;
    method: "GET" | "POST" | "PATCH" | "DELETE";
    path: (n: number) => string;
    who: Who;
    code: string;
    body?: Record<string, unknown>;
    multipart?: Record<string, string | number>;
};

const TICKET = "TICKET_NOT_FOUND";
const ROUTES: readonly Row[] = [
    { label: "get", method: "GET", path: (n) => `/tickets/${n}`, who: "admin", code: TICKET },
    { label: "edit", method: "PATCH", path: (n) => `/tickets/${n}`, who: "rina", code: TICKET, body: { title: "Baru", type: "incident", category_id: UUID, description: "Baru", version: 1 } },
    { label: "changes", method: "GET", path: (n) => `/tickets/${n}/changes`, who: "admin", code: TICKET },
    { label: "target-suggestion", method: "GET", path: (n) => `/tickets/${n}/target-suggestion?priority=high`, who: "admin", code: TICKET },
    { label: "cancel", method: "POST", path: (n) => `/tickets/${n}/cancel`, who: "rina", code: TICKET, body: { version: 1 } },
    { label: "assign", method: "POST", path: (n) => `/tickets/${n}/assign`, who: "admin", code: TICKET, body: { assignee_id: UUID, priority: "high", target_at: "2030-01-01T00:00:00.000Z", start_mode: "now", version: 1 } },
    { label: "reassign", method: "POST", path: (n) => `/tickets/${n}/reassign`, who: "admin", code: TICKET, body: { assignee_id: UUID, version: 1 } },
    { label: "reject", method: "POST", path: (n) => `/tickets/${n}/reject`, who: "admin", code: TICKET, body: { reason: "Duplikat", version: 1 } },
    { label: "change-type", method: "POST", path: (n) => `/tickets/${n}/change-type`, who: "admin", code: TICKET, body: { type: "incident", category_id: UUID, version: 1 } },
    { label: "change-priority", method: "POST", path: (n) => `/tickets/${n}/change-priority`, who: "admin", code: TICKET, body: { priority: "high", version: 1 } },
    { label: "close-without-response", method: "POST", path: (n) => `/tickets/${n}/close-without-response`, who: "admin", code: TICKET, body: { reason: "Selesai", version: 1 } },
    { label: "start", method: "POST", path: (n) => `/tickets/${n}/start`, who: "staff", code: TICKET, body: { version: 1 } },
    { label: "close", method: "POST", path: (n) => `/tickets/${n}/close`, who: "admin", code: TICKET, body: { version: 1 } },
    { label: "request-info", method: "POST", path: (n) => `/tickets/${n}/request-info`, who: "staff", code: TICKET, multipart: { body: "Tolong jelaskan", version: 1, idempotency_key: UUID } },
    { label: "resolve", method: "POST", path: (n) => `/tickets/${n}/resolve`, who: "staff", code: TICKET, multipart: { body: "Sudah diperbaiki", version: 1, idempotency_key: UUID } },
    { label: "reopen", method: "POST", path: (n) => `/tickets/${n}/reopen`, who: "rina", code: TICKET, multipart: { body: "Masih rusak", version: 1, idempotency_key: UUID } },
    { label: "replies list", method: "GET", path: (n) => `/tickets/${n}/replies`, who: "rina", code: TICKET },
    { label: "replies post", method: "POST", path: (n) => `/tickets/${n}/replies`, who: "rina", code: TICKET, multipart: { body: "Halo", version: 1, idempotency_key: UUID } },
    { label: "reply delete", method: "DELETE", path: (n) => `/tickets/${n}/replies/${UUID}`, who: "rina", code: "REPLY_NOT_FOUND", body: { version: 1 } },
    { label: "attachment delete", method: "DELETE", path: (n) => `/tickets/${n}/attachments/${UUID}`, who: "rina", code: "ATTACHMENT_NOT_FOUND", body: { version: 1 } },
    { label: "attachment link", method: "POST", path: (n) => `/tickets/${n}/attachments/${UUID}/links`, who: "rina", code: "ATTACHMENT_NOT_FOUND" },
];

const request = (row: Pick<Row, "method" | "body" | "multipart">, path: string, token: string) => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (row.multipart) return app.request(`${BASE}${path}`, { method: row.method, headers, body: multipartBody(row.multipart) });
    if (row.body) return app.request(`${BASE}${path}`, { method: row.method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(row.body) });
    return app.request(`${BASE}${path}`, { method: row.method, headers });
};
const answer = async (res: Response) => ({ status: res.status, code: ((await res.json()) as { code?: string }).code });

// The tokens of the world for `admin` and `staff` have no person row (the gate tests need none). A 404 test needs a person.
const tokens = {} as Record<Who, string>;

beforeAll(async () => {
    world = await createRouteWorld(PREFIX);
    category = await seedCategory();
    Object.assign(tokens, world.tokens);
    for (const [who, preset] of [["admin", { it_admin: true }], ["staff", { it_staff: true }]] as const) {
        const person = await createPerson(PREFIX, who, { keys: preset });
        tokens[who] = (await createSessionToken({ sub: person.sub, email: `${person.sub}@test.local`, permissions: presetKeys(preset), is_system: false })).accessToken;
    }
});
afterEach(async () => {
    await clearTickets(PREFIX);
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("a ticket number above the integer maximum answers like a missing ticket (BR12, AC22)", () => {
    test.each(ROUTES.map((row) => [row.label, row] as const))("%s: the maximum and the value above it give the same 404", async (_label, row) => {
        const token = tokens[row.who];
        const atMax = await answer(await request(row, row.path(MAX_INT), token));
        const above = await answer(await request(row, row.path(OVER_INT), token));

        expect(atMax).toEqual({ status: 404, code: row.code });
        expect(above).toEqual(atMax);
    });
});

describe("a notification id above the integer maximum (BR18, AC37)", () => {
    test("read: the maximum and the value above it give the same 404 NOTIFICATION_NOT_FOUND", async () => {
        const row = { method: "POST", body: undefined, multipart: undefined } as const;
        const atMax = await answer(await request(row, `/notifications/${MAX_INT}/read`, world.tokens.rina));
        const above = await answer(await request(row, `/notifications/${OVER_INT}/read`, world.tokens.rina));

        expect(atMax).toEqual({ status: 404, code: "NOTIFICATION_NOT_FOUND" });
        expect(above).toEqual(atMax);
    });

    test.each([MAX_INT, OVER_INT])("seen: up_to_id %d gives 200 and marks every own unseen row", async (upTo) => {
        const ticket = await insertTicket(world.rina, category);
        await prisma.notification.createMany({
            data: [1, 2].map((v) => ({ recipient_id: world.rina.person.id, ticket_number: ticket.number, type: "work_started" as const, audience: "requester" as const, dedupe_key: `work_started:${ticket.number}:v${v}` })),
        });

        const res = await request({ method: "POST", body: { up_to_id: upTo } }, "/notifications/seen", world.tokens.rina);

        expect(res.status).toBe(200);
        expect(((await res.json()) as { data: { unseen_count: number } }).data.unseen_count).toBe(0);
        expect(await prisma.notification.count({ where: { recipient_id: world.rina.person.id, seen_at: null } })).toBe(0);
    });
});
