import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createBody, insertTicket, multipartBody, seedCategory } from "./ticket.fixture.js";
import { clearTickets, createRouteWorld, type RouteWorld } from "./reply/reply.route.fixture.js";

// A NUL byte in typed text made Postgres refuse the write: 500 INTERNAL_SERVER_ERROR (browser QA 2026-12-17, F2).
// Every free-text request field of the wire schemas now gives 422 VALIDATION_ERROR on its own field, and writes no row.
const PREFIX = "tnul-";
const BASE = "/api/app";
const NUL = "\u0000";

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const json = (method: string, path: string, token: string, body: unknown) =>
    app.request(`${BASE}${path}`, { method, headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) });
const form = (path: string, token: string, fields: Record<string, string | number>) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: auth(token), body: multipartBody(fields) });
const get = (path: string, token: string) => app.request(`${BASE}${path}`, { headers: auth(token) });
const refusedOn = async (res: Response, field: string) => {
    const body = (await res.json()) as { code: string; details?: { path: unknown[]; message: string }[] };
    expect(res.status).toBe(422);
    expect(body.code).toBe("VALIDATION_ERROR");
    const issue = body.details?.find((item) => item.path[0] === field);
    expect(issue?.message).toMatch(/karakter kontrol/);
};

beforeAll(async () => {
    world = await createRouteWorld(PREFIX);
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await clearTickets(PREFIX);
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("a NUL byte in a ticket text field", () => {
    test.each([["title", { title: `Judul${NUL}x` }], ["description", { description: `Isi${NUL}x` }]] as const)(
        "create: a NUL in %s gives 422 on that field and writes no ticket",
        async (field, override) => {
            const res = await form("/tickets", world.tokens.rina, createBody(category.id, override) as Record<string, string | number>);

            await refusedOn(res, field);
            expect(await prisma.ticket.count({ where: { requester: { sub: { startsWith: PREFIX } } } })).toBe(0);
        },
    );

    test.each([["title", { title: `Judul${NUL}x` }], ["description", { description: `Isi${NUL}x` }]] as const)(
        "edit: a NUL in %s gives 422 on that field and keeps the ticket",
        async (field, override) => {
            const ticket = await insertTicket(world.rina, category);
            const body = { title: "Baru", type: "incident", category_id: category.id, description: "Baru", version: 1, ...override };

            await refusedOn(await json("PATCH", `/tickets/${ticket.number}`, world.tokens.rina, body), field);
            expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).title).toBe(ticket.title);
        },
    );

    test("reject: a NUL in the reason gives 422 on reason and keeps the status", async () => {
        const ticket = await insertTicket(world.rina, category);

        await refusedOn(await json("POST", `/tickets/${ticket.number}/reject`, world.tokens.admin, { reason: `Duplikat${NUL}`, version: 1 }), "reason");
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe(ticket.status);
    });

    test("close without response: a NUL in the reason gives 422 on reason", async () => {
        const ticket = await insertTicket(world.rina, category);

        await refusedOn(await json("POST", `/tickets/${ticket.number}/close-without-response`, world.tokens.admin, { reason: `Selesai${NUL}`, version: 1 }), "reason");
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe(ticket.status);
    });

    test.each(["replies", "request-info", "resolve", "reopen"])("%s: a NUL in the body gives 422 on body and writes no reply", async (action) => {
        const ticket = await insertTicket(world.rina, category);
        const path = action === "replies" ? `/tickets/${ticket.number}/replies` : `/tickets/${ticket.number}/${action}`;
        const fields = { body: `Isi${NUL}x`, version: 1, idempotency_key: crypto.randomUUID() };

        // The reply is a Requester or IT Staff action; request-info and resolve need the `ticket:work` key.
        const who = action === "request-info" || action === "resolve" ? "staff" : "rina";

        await refusedOn(await form(path, world.tokens[who], fields), "body");
        expect(await prisma.ticketReply.count({ where: { ticket: { number: ticket.number } } })).toBe(0);
    });
});

// The gate runs before the validation: a caller without the key gets 403, never the field detail.
describe("a NUL byte from a caller without the key", () => {
    test.each([
        ["a Requester renames a department", "PATCH", "/departments/tnul-any", { display_name: `A${NUL}` }, "rina"],
        ["IT Staff rejects a ticket", "POST", "/tickets/1/reject", { reason: `A${NUL}`, version: 1 }, "staff"],
        ["IT Staff edits a ticket", "PATCH", "/tickets/1", { title: `A${NUL}`, type: "incident", category_id: crypto.randomUUID(), description: "D", version: 1 }, "staff"],
    ] as const)("%s: 403", async (_label, method, path, body, who) => {
        expect((await json(method, path, world.tokens[who], body)).status).toBe(403);
    });
});

// The sanitizer middleware refuses a NUL in any query param before the schema runs (400 INVALID_INPUT): it never gave 500.
describe("a NUL byte in a query param", () => {
    test.each([
        ["the ticket list", "/tickets?search=a%00b", "rina"],
        ["the assignment queue", "/tickets/assignments?search=a%00b", "admin"],
        ["the worklist", "/tickets/worklist?search=a%00b", "staff"],
        ["the department list", "/departments?search=a%00b", "admin"],
        ["the person list", "/persons?search=a%00b", "admin"],
        ["the person list by department", "/persons?department=a%00b", "admin"],
        ["the integration client list", "/integration-clients?search=a%00b", "admin"],
        ["the activity log (search)", "/activity-logs?search=a%00b", "admin"],
        ["the activity log (email)", "/activity-logs?email=a%00b", "admin"],
    ] as const)("%s gives 400 INVALID_INPUT, not 500", async (_label, path, who) => {
        const res = await get(path, world.tokens[who]);

        expect(res.status).toBe(400);
        expect(((await res.json()) as { code: string }).code).toBe("INVALID_INPUT");
    });
});

describe("a NUL byte in a department, an integration client, and a path", () => {
    test("department rename: a NUL in display_name gives 422 on display_name", async () => {
        const slug = `${PREFIX}gudang`;
        await prisma.department.upsert({ where: { slug }, create: { slug }, update: {} });
        const before = (await prisma.department.findUniqueOrThrow({ where: { slug } })).display_name;

        await refusedOn(await json("PATCH", `/departments/${slug}`, world.tokens.admin, { display_name: `Gudang${NUL}` }), "display_name");
        expect((await prisma.department.findUniqueOrThrow({ where: { slug } })).display_name).toBe(before);
    });

    test("department rename: a NUL in the slug path gives 422 on slug, not 500", async () => {
        const res = await json("PATCH", "/departments/a%00b", world.tokens.admin, { display_name: "X" });

        await refusedOn(res, "slug");
    });

    test.each([["name", { name: `Klien${NUL}` }], ["domain", { domain: `a${NUL}.test` }], ["description", { description: `Isi${NUL}` }]] as const)(
        "integration client add: a NUL in %s gives 422 on that field",
        async (field, override) => {
            const body = { code: "tnul_client", name: "Klien", domain: null, description: null, scopes: [], ...override };

            const manager = (await createSessionToken({ sub: `${PREFIX}integration-sub`, email: `${PREFIX}integration@test.local`, permissions: [PERMISSIONS.ticketing.integrationManage] })).accessToken;

            await refusedOn(await json("POST", "/integration-clients", manager, body), field);
            expect(await prisma.integrationClient.count({ where: { code: "tnul_client" } })).toBe(0);
        },
    );

    // Validation runs before the service, so the client code needs no row.
    test.each([["PUT", "", { name: `Klien${NUL}` }, "name"], ["POST", "/keys", { label: `Kunci${NUL}` }, "label"]] as const)(
        "integration client %s%s: a NUL in %s gives 422 on that field",
        async (method, suffix, body, field) => {
            const manager = (await createSessionToken({ sub: `${PREFIX}integration-sub`, email: `${PREFIX}integration@test.local`, permissions: [PERMISSIONS.ticketing.integrationManage] })).accessToken;

            await refusedOn(await json(method, `/integration-clients/tnul_none${suffix}`, manager, body), field);
        },
    );
});
