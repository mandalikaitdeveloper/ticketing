import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { cleanupTickets, createBody, insertTicket, multipartBody, seedCategory } from "./ticket.fixture.js";
import { clearTickets, createRouteWorld, type RouteWorld } from "./reply/reply.route.fixture.js";

// Browser QA r2 (2026-12-17, N4 and N9): a request schema showed a Zod default (English) message, or the label of another field.
// The answer must name the field the user sees. The shared scan test `request-messages.test.ts` covers every schema;
// this file proves the same text through the HTTP route.
const PREFIX = "tvm-";
const BASE = "/api/app";

let world: RouteWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const form = (path: string, token: string, fields: Record<string, string | number>) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: auth(token), body: multipartBody(fields) });
const get = (path: string, token: string) => app.request(`${BASE}${path}`, { headers: auth(token) });

// The message of the first issue on `field` from a 422 answer.
const messageOn = async (res: Response, field: string): Promise<string | undefined> => {
    const body = (await res.json()) as { code: string; details?: { path: unknown[]; message: string }[] };
    expect(res.status).toBe(422);
    expect(body.code).toBe("VALIDATION_ERROR");
    return body.details?.find((item) => item.path[0] === field)?.message;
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

describe("ticket create: an empty submit (N4)", () => {
    test("a missing or empty type and category name a pick to make", async () => {
        const base = createBody(category.id) as unknown as Record<string, string | number>;
        const { type: _type, category_id: _category, ...rest } = base;

        for (const empty of [rest, { ...rest, type: "", category_id: "" }]) {
            const res = await form("/tickets", world.tokens.rina, empty);
            const body = (await res.clone().json()) as { details?: { path: unknown[]; message: string }[] };
            expect(body.details?.find((item) => item.path[0] === "type")?.message).toBe("Jenis permintaan wajib dipilih");
            expect(body.details?.find((item) => item.path[0] === "category_id")?.message).toBe("Kategori wajib dipilih");
            expect(res.status).toBe(422);
        }
        expect(await prisma.ticket.count({ where: { requester: { sub: { startsWith: PREFIX } } } })).toBe(0);
    });

    test("a value outside the list or a malformed category stays 'tidak valid'", async () => {
        const res = await form("/tickets", world.tokens.rina, createBody(category.id, { type: "bogus" as never, category_id: "not-a-guid" }) as unknown as Record<string, string | number>);
        const body = (await res.json()) as { details?: { path: unknown[]; message: string }[] };

        expect(res.status).toBe(422);
        expect(body.details?.find((item) => item.path[0] === "type")?.message).toBe("Jenis permintaan tidak valid");
        expect(body.details?.find((item) => item.path[0] === "category_id")?.message).toBe("Kategori tidak valid");
    });
});

describe("text actions name their own field (N9)", () => {
    test.each([
        ["request-info", "staff", "Pertanyaan"],
        ["resolve", "staff", "Solusi"],
        ["reopen", "rina", "Penjelasan"],
        ["replies", "rina", "Isi balasan"],
    ] as const)("%s: an empty body says '%s wajib diisi'", async (action, who, label) => {
        const ticket = await insertTicket(world.rina, category);
        const fields = { body: "   ", version: 1, idempotency_key: crypto.randomUUID() };

        const res = await form(`/tickets/${ticket.number}/${action}`, world.tokens[who], fields);

        expect(await messageOn(res, "body")).toBe(`${label} wajib diisi`);
        expect(await prisma.ticketReply.count({ where: { ticket: { number: ticket.number } } })).toBe(0);
    });
});

describe("a list query never shows a Zod default message", () => {
    test("page 0, take 0, and a text page give Indonesian messages", async () => {
        const token = world.tokens.rina;

        expect(await messageOn(await get("/tickets?page=0", token), "page")).toBe("Halaman minimal 1");
        expect(await messageOn(await get("/tickets?take=0", token), "take")).toBe("Jumlah data minimal 1");
        expect(await messageOn(await get("/tickets?take=101", token), "take")).toBe("Jumlah data maksimal 100");
        expect(await messageOn(await get("/tickets?page=abc", token), "page")).toBe("Harus berupa angka");
        expect(await messageOn(await get("/tickets?status=bogus", token), "status")).toBe("Status tidak valid");
    });
});
