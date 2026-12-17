import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createBody, insertTicket, multipartBody, seedCategory } from "./ticket.fixture.js";
import { clearTickets, createRouteWorld, type RouteWorld } from "./reply/reply.route.fixture.js";

// Browser QA r2 (2026-12-17, F2): after the NUL check, a one-line field still took a newline, BEL, ESC, C1 (U+0085), and the bidi
// controls (U+202E). U+0085 looked "stripped" only because it draws nothing: the API stored it. L202 sets the rule:
// - one-line field (an input): refuses C0, DEL, C1, and the bidi controls;
// - multi-line field (a textarea): refuses the same set except tab, LF, and CR.
// The `trim()` of a schema runs first, so a tab or newline at the edge of a one-line value is trimmed. Each case puts the character inside the value.
const PREFIX = "tctl-";
const BASE = "/api/app";

const ONE_LINE_REFUSED = [
    ["a newline", "\n"], ["a tab", "\t"], ["BEL", "\u0007"], ["ESC", "\u001b"], ["DEL", "\u007f"],
    ["C1 U+0085", "\u0085"], ["bidi U+202E", "‮"], ["bidi U+2066", "⁦"],
] as const;
const MULTI_LINE_REFUSED = [["BEL", "\u0007"], ["ESC", "\u001b"], ["DEL", "\u007f"], ["C1 U+0085", "\u0085"], ["bidi U+202E", "‮"], ["bidi U+200F", "‏"]] as const;

const oneLine = (label: string) => `${label} tidak boleh memuat karakter kontrol.`;
const multiLine = (label: string) => `${label} tidak boleh memuat karakter kontrol selain baris baru dan tab.`;
// The message names the field of the dialog the user sees (N9).
const BODY_LABEL = { replies: "Isi balasan", "request-info": "Pertanyaan", resolve: "Solusi", reopen: "Penjelasan" } as const;

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const json = (method: string, path: string, token: string, body: unknown) =>
    app.request(`${BASE}${path}`, { method, headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) });
const form = (path: string, token: string, fields: Record<string, string | number>) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: auth(token), body: multipartBody(fields) });
// The status, the error code, and the exact message of the issue on `field`.
const refusedOn = async (res: Response, field: string, message: string) => {
    const body = (await res.json()) as { code: string; details?: { path: unknown[]; message: string }[] };
    expect(res.status).toBe(422);
    expect(body.code).toBe("VALIDATION_ERROR");
    expect(body.details?.find((item) => item.path[0] === field)?.message).toBe(message);
};
const tokenOf = async (suffix: string, permission: string) =>
    (await createSessionToken({ sub: `${PREFIX}${suffix}-sub`, email: `${PREFIX}${suffix}@test.local`, permissions: [permission] })).accessToken;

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

describe("a one-line field refuses control characters", () => {
    test.each(ONE_LINE_REFUSED)("ticket create: %s in the title gives 422 on title and writes no ticket", async (_label, character) => {
        const res = await form("/tickets", world.tokens.rina, createBody(category.id, { title: `Judul${character}x` }) as Record<string, string | number>);

        await refusedOn(res, "title", oneLine("Judul"));
        expect(await prisma.ticket.count({ where: { requester: { sub: { startsWith: PREFIX } } } })).toBe(0);
    });

    test.each(ONE_LINE_REFUSED)("ticket edit: %s in the title gives 422 on title and keeps the ticket", async (_label, character) => {
        const ticket = await insertTicket(world.rina, category);
        const body = { title: `Baru${character}x`, type: "incident", category_id: category.id, description: "Baru", version: 1 };

        await refusedOn(await json("PATCH", `/tickets/${ticket.number}`, world.tokens.rina, body), "title", oneLine("Judul"));
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).title).toBe(ticket.title);
    });

    test.each(ONE_LINE_REFUSED)("department rename: %s in display_name gives 422 and keeps the name", async (_label, character) => {
        const slug = `${PREFIX}gudang`;
        await prisma.department.upsert({ where: { slug }, create: { slug }, update: {} });
        const before = (await prisma.department.findUniqueOrThrow({ where: { slug } })).display_name;

        await refusedOn(await json("PATCH", `/departments/${slug}`, world.tokens.admin, { display_name: `Gu${character}dang` }), "display_name", oneLine("Nama tampilan"));
        expect((await prisma.department.findUniqueOrThrow({ where: { slug } })).display_name).toBe(before);
    });

    test.each(ONE_LINE_REFUSED)("integration client: %s in name, domain, and key label gives 422", async (_label, character) => {
        const token = await tokenOf("integration", PERMISSIONS.ticketing.integrationManage);
        const add = { code: "tctl_client", name: "Klien", domain: null, description: null, scopes: [] };

        await refusedOn(await json("POST", "/integration-clients", token, { ...add, name: `Klien${character}x` }), "name", oneLine("Nama"));
        await refusedOn(await json("POST", "/integration-clients", token, { ...add, domain: `a${character}.test` }), "domain", oneLine("Domain"));
        await refusedOn(await json("POST", "/integration-clients/tctl_none/keys", token, { label: `Kunci${character}x` }), "label", oneLine("Label"));
        expect(await prisma.integrationClient.count({ where: { code: "tctl_client" } })).toBe(0);
    });

    test.each(ONE_LINE_REFUSED)("category add: %s in the name gives 422 on name and writes no category", async (_label, character) => {
        const token = await tokenOf("category", PERMISSIONS.ticketing.categoryManage);
        const name = `Kat${character}egori`;

        await refusedOn(await json("POST", "/categories", token, { name }), "name", oneLine("Nama Kategori"));
        expect(await prisma.category.count({ where: { name } })).toBe(0);
    });

    test.each(ONE_LINE_REFUSED)("holiday add: %s in the name gives 422 on name", async (_label, character) => {
        const token = await tokenOf("holiday", PERMISSIONS.ticketing.holidayManage);

        await refusedOn(await json("POST", "/holidays", token, { start_date: "2027-01-05", name: `Libur${character}x` }), "name", oneLine("Nama Hari Libur"));
    });

    test.each([["a newline", "%0A"], ["C1 U+0085", "%C2%85"], ["bidi U+202E", "%E2%80%AE"]])("department slug path: %s gives 422 on slug", async (_label, encoded) => {
        await refusedOn(await json("PATCH", `/departments/a${encoded}b`, world.tokens.admin, { display_name: "X" }), "slug", oneLine("Slug"));
    });
});

describe("a multi-line field refuses control characters except tab, LF, and CR", () => {
    test.each(MULTI_LINE_REFUSED)("ticket create: %s in the description gives 422 on description", async (_label, character) => {
        const res = await form("/tickets", world.tokens.rina, createBody(category.id, { description: `Isi${character}x` }) as Record<string, string | number>);

        await refusedOn(res, "description", multiLine("Deskripsi"));
        expect(await prisma.ticket.count({ where: { requester: { sub: { startsWith: PREFIX } } } })).toBe(0);
    });

    // A multipart body turns each LF into CRLF, so the test compares after that change. The shared test covers CR.
    test("ticket create: a newline and a tab in the description are stored as typed", async () => {
        const description = "Baris satu\nBaris dua\n\tBaris tiga";
        const res = await form("/tickets", world.tokens.rina, createBody(category.id, { description }) as Record<string, string | number>);

        expect(res.status).toBe(201);
        expect((await prisma.ticket.findFirstOrThrow({ where: { requester: { sub: { startsWith: PREFIX } } } })).description.replace(/\r\n/g, "\n")).toBe(description);
    });

    test.each(MULTI_LINE_REFUSED)("reject: %s in the reason gives 422 on reason and keeps the status", async (_label, character) => {
        const ticket = await insertTicket(world.rina, category);

        await refusedOn(await json("POST", `/tickets/${ticket.number}/reject`, world.tokens.admin, { reason: `Duplikat${character}`, version: 1 }), "reason", multiLine("Alasan penolakan"));
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe(ticket.status);
    });

    test.each(MULTI_LINE_REFUSED)("close without response: %s in the reason gives 422 on reason and keeps the status", async (_label, character) => {
        const ticket = await insertTicket(world.rina, category);

        await refusedOn(await json("POST", `/tickets/${ticket.number}/close-without-response`, world.tokens.admin, { reason: `Selesai${character}`, version: 1 }), "reason", multiLine("Alasan"));
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe(ticket.status);
    });

    test.each(MULTI_LINE_REFUSED.flatMap(([label, character]) => (["replies", "request-info", "resolve", "reopen"] as const).map((action) => [action, label, character] as const)))(
        "%s: %s in the body gives 422 on body and writes no reply",
        async (action, _label, character) => {
            const ticket = await insertTicket(world.rina, category);
            const path = action === "replies" ? `/tickets/${ticket.number}/replies` : `/tickets/${ticket.number}/${action}`;
            const fields = { body: `Isi${character}x`, version: 1, idempotency_key: crypto.randomUUID() };
            // request-info and resolve need the `ticket:work` key; the others are Requester actions.
            const who = action === "request-info" || action === "resolve" ? "staff" : "rina";

            await refusedOn(await form(path, world.tokens[who], fields), "body", multiLine(BODY_LABEL[action]));
            expect(await prisma.ticketReply.count({ where: { ticket: { number: ticket.number } } })).toBe(0);
        },
    );

    test("integration client add: a newline in the description is accepted, ESC is refused", async () => {
        const token = await tokenOf("integration", PERMISSIONS.ticketing.integrationManage);
        const add = { code: "tctl_client", name: "Klien", domain: null, scopes: [] };

        await refusedOn(await json("POST", "/integration-clients", token, { ...add, description: "a\u001bb" }), "description", multiLine("Deskripsi"));
        expect((await json("POST", "/integration-clients", token, { ...add, description: "a\nb" })).status).not.toBe(422);
        await prisma.integrationClient.deleteMany({ where: { code: "tctl_client" } });
    });
});
