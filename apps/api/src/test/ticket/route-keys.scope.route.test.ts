import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { createSessionToken } from "../helpers/session.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import {
    cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, multipartBody, seedCategory, type TestPerson,
} from "./ticket.fixture.js";
import { ROUTE_KEY_TABLE, type RouteKeyRow } from "./ticket-route-keys.table.js";

// rbac BR18, AC23, the scope part: every route of the table that is addressed by a ticket number and whose scope can refuse a row
// (`own rows`, `assigned rows`, `union of the held keys`) has a scope case. A holder of the key of the row, who is neither the
// Requester nor the assignee of the ticket, gets 403 or 404, and the ticket, its replies, and its files stay as they were.
// The two list rows (`GET /tickets`, `GET /tickets/worklist`) filter the rows instead; the first describe covers them. The 401 and 403
// cases of every row live in `route-keys.route.test.ts`. A row with the scope `all rows`, `none`, `own person`, or `per card` has no
// row to refuse, so it has no scope case. Fixture prefix `rks-`.

const PREFIX = "rks-";
const BASE = "/api/app";
const SCOPE_REFUSES: ReadonlySet<RouteKeyRow["scope"]> = new Set(["own rows", "assigned rows", "union of the held keys"]);

const keyOf = (leaf: string): string => (PERMISSIONS.ticketing as Record<string, string>)[leaf] as string;

let rina: TestPerson;
let s1: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;
let ticketNumber: number;
let replyId: string;
let attachmentId: string;

const subjects = (): RouteKeyRow[] => ROUTE_KEY_TABLE.filter((row) => row.path.includes(":number") && SCOPE_REFUSES.has(row.scope));

const urlOf = (row: RouteKeyRow): string =>
    `${BASE}${row.prefix}${row.path.replace(":number", String(ticketNumber)).replace(":reply_id", replyId).replace(":attachment_id", attachmentId)
        .replace(":column_id", crypto.randomUUID()).replace(":card_id", crypto.randomUUID())}`;

/** A valid board body for each board write path. */
function boardBody(path: string): Record<string, unknown> {
    if (path.endsWith("/move")) return path.includes("/cards/") ? { column_id: crypto.randomUUID(), position: 0 } : { position: 0 };
    if (path.endsWith("/board/cards")) return { column_id: crypto.randomUUID(), title: "Uji" };
    if (path.includes("/cards/")) return { title: "Uji" };
    if (path.endsWith("/board/columns") || path.endsWith("/columns/:column_id")) return { name: "Uji" };
    return {};
}

/** A valid request for each method and path, so the guard and the validation pass and only the scope can refuse. */
function init(row: RouteKeyRow, token: string): RequestInit {
    const headers = { Authorization: `Bearer ${token}` };
    if (row.method === "GET" || row.path.endsWith("/links")) return { method: row.method, headers };
    const text = (extra: Record<string, string> = {}) => multipartBody({ body: "Isi teks", version: 3, idempotency_key: crypto.randomUUID(), ...extra });
    const multipart = ["/replies", "/request-info", "/resolve", "/reopen"].some((tail) => row.path === `/:number${tail}`);
    if (multipart) return { method: row.method, headers, body: text() };
    // The board bodies are strict and carry no version (docs/modules/ticket/board/api.md). A board DELETE has no body.
    if (row.path.includes("/board")) {
        if (row.method === "DELETE") return { method: row.method, headers };
        const board = boardBody(row.path);
        return { method: row.method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(board) };
    }
    const json: Record<string, unknown> = { version: 3 };
    if (row.path === "/:number") Object.assign(json, { title: "Judul baru", type: "incident", category_id: category.id, description: "Deskripsi baru" });
    if (row.path.endsWith("/close-without-response")) json["reason"] = "Tidak ada jawaban";
    return { method: row.method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(json) };
}

beforeAll(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    category = await seedCategory();
    const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, priority: "medium", version: 3 });
    ticketNumber = ticket.number;
    replyId = (await insertReply(ticket, rina, { version: 3 })).id;
    attachmentId = (await insertAttachment(ticket, { replyId })).id;
});

afterAll(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany();
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
    await cleanupTickets(PREFIX);
});

describe("the list routes of the table: the scope filters the rows (BR18, AC23)", () => {
    test("`GET /tickets` lists only the own tickets and `GET /tickets/worklist` only the assigned tickets", async () => {
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        const s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
        const tokenOf = async (person: TestPerson, leaf: string) =>
            (await createSessionToken({ sub: person.sub, email: person.person.email, permissions: [keyOf(leaf)], is_system: false })).accessToken;
        const numbers = async (path: string, token: string) => {
            const res = await app.request(`${BASE}/tickets${path}`, { headers: { Authorization: `Bearer ${token}` } });
            expect(res.status).toBe(200);
            return ((await res.json()).data.items as Array<{ number: number }>).map((item) => item.number);
        };

        expect(await numbers("", await tokenOf(dani, "ticketReadOwn"))).not.toContain(ticketNumber);
        expect(await numbers("", await tokenOf(rina, "ticketReadOwn"))).toContain(ticketNumber);
        expect(await numbers("/worklist", await tokenOf(s2, "ticketReadAssigned"))).not.toContain(ticketNumber);
        expect(await numbers("/worklist", await tokenOf(s1, "ticketReadAssigned"))).toContain(ticketNumber);
    });
});

describe("every ticket route of the table whose scope can refuse (BR18, AC23)", () => {
    test("the subjects are the ticket-addressed rows with a refusing scope", () => {
        expect(subjects().length).toBeGreaterThanOrEqual(15);
        expect(subjects().every((row) => row.keys.length > 0)).toBe(true);
    });

    test("a holder of the key of the row, who is not the Requester and not the assignee, is refused and nothing changes", async () => {
        const stateBefore = async () => ({
            ticket: await prisma.ticket.findUniqueOrThrow({ where: { number: ticketNumber }, select: { status: true, version: true, assignee_id: true, title: true } }),
            replies: await prisma.ticketReply.count({ where: { ticket_number: ticketNumber } }),
            deletedReplies: await prisma.ticketReply.count({ where: { ticket_number: ticketNumber, deleted_at: { not: null } } }),
            files: await prisma.ticketAttachment.count({ where: { ticket_number: ticketNumber, deleted_at: null } }),
            changes: await prisma.ticketChange.count({ where: { ticket_number: ticketNumber } }),
            boards: await prisma.ticketBoard.count({ where: { ticket_number: ticketNumber } }),
        });
        const before = await stateBefore();

        for (const row of subjects()) {
            // A key of the scope `all` reaches every ticket by design; only the keys of the scope `own` and `assigned` can refuse a row.
            for (const leaf of row.keys.filter((name) => !name.endsWith("All"))) {
                const outsider = await createPerson(PREFIX, `out-${leaf}`, { keys: {}, extraKeys: [keyOf(leaf)] });
                const { accessToken } = await createSessionToken({ sub: outsider.sub, email: outsider.person.email, permissions: [keyOf(leaf)], is_system: false });

                const res = await app.request(urlOf(row), init(row, accessToken));

                expect({ route: `${row.method} ${row.path} with ${leaf}`, refused: res.status === 403 || res.status === 404 }).toEqual({
                    route: `${row.method} ${row.path} with ${leaf}`,
                    refused: true,
                });
            }
        }

        expect(await stateBefore()).toEqual(before);
    });
});
