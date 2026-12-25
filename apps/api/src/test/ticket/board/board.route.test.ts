import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { logger } from "../../../lib/logger.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ResponseTicketBoardSchema } from "../../../modules/application/ticket/board/board.schema.js";
import { createSessionToken } from "../../helpers/session.js";
import type { TestPerson } from "../ticket.fixture.js";
import {
    cleanupBoards, createBoardWorld, insertBoard, insertBoardTicket, insertCard, insertCards, storedBoard, withFailingLogInsert, type BoardWorld,
} from "./board.fixture.js";

// T10: the routes, gates, error matrix, and activity log of the board endpoints (AC2 to AC44, AB1 to AB12, N5, N6). Prefix `tbo-`.
const PREFIX = "tbo-";
const BASE = "/api/app/tickets";
const P = PERMISSIONS.ticketing;

let world: BoardWorld;
const WHO = ["budi", "sari", "andi", "dodi", "viewer", "wanda", "rina"] as const;
const tokens = {} as Record<(typeof WHO)[number], string>;

const keysOf = (who: keyof typeof tokens): readonly string[] => world.sessions[who].keys;
const login = async (person: TestPerson, permissions: readonly string[], isSystem = false) =>
    (await createSessionToken({ sub: person.sub, email: person.person.email, permissions: [...permissions], is_system: isSystem })).accessToken;

beforeEach(async () => {
    world = await createBoardWorld(PREFIX);
    for (const who of WHO) tokens[who] = await login(world[who], keysOf(who));
});
afterEach(async () => {
    await cleanupBoards(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

const call = (method: string, path: string, token?: string, body?: unknown, raw?: string): Promise<Response> =>
    Promise.resolve(app.request(`${BASE}${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}) },
        ...(raw !== undefined ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) }),
    }));
const dataOf = async (res: Response) => (await res.json()).data;
const errorOf = async (res: Response) => (await res.json()) as { code: string; message: string; details?: { path: unknown[]; message: string }[] };
/** A parsed answer without the metadata that changes between two requests (`generated_at`, `requestId`). */
const stripVolatile = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(stripVolatile)
        : typeof value === "object" && value !== null
            ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== "generated_at" && key !== "requestId").map(([key, item]) => [key, stripVolatile(item)]))
            : value;
/** The status and the code of an error answer (T10 N6: both are asserted). The guard answers 403 `FORBIDDEN`; `validate()` answers 422 `VALIDATION_ERROR`. */
const expectCode = async (res: Response, status: number, code: string) => {
    expect({ status: res.status, code: (await errorOf(res)).code }).toEqual({ status, code });
};
const logsOf = (who: keyof typeof tokens) => prisma.loggingActivity.findMany({ where: { email: world[who].person.email }, orderBy: { created_at: "asc" } });

/** A ticket with the default board: `[ticket, todo, doing, done]`. */
async function openBoard(overrides: Parameters<typeof insertBoardTicket>[1] = {}) {
    const ticket = await insertBoardTicket(world, overrides);
    const [todo, doing, done] = await insertBoard(ticket, world.budi);
    return { ticket, todo: todo!, doing: doing!, done: done! };
}

describe("401 and the key guard (AB1, AB12, AC8, AC10)", () => {
    test.each([
        ["GET", "/1/board"], ["POST", "/1/board"], ["POST", "/1/board/columns"], ["PATCH", `/1/board/columns/${crypto.randomUUID()}`],
        ["POST", `/1/board/columns/${crypto.randomUUID()}/move`], ["POST", `/1/board/columns/${crypto.randomUUID()}/done`],
        ["DELETE", `/1/board/columns/${crypto.randomUUID()}`], ["POST", "/1/board/cards"], ["PATCH", `/1/board/cards/${crypto.randomUUID()}`],
        ["POST", `/1/board/cards/${crypto.randomUUID()}/move`], ["DELETE", `/1/board/cards/${crypto.randomUUID()}`],
    ])("%s %s gives 401 with no token", async (method, path) => {
        await expectCode(await call(method, path), 401, "UNAUTHORIZED");
    });

    test("AC6, AB1: Rina, who holds only the read-own key, gets 403 on a direct board request", async () => {
        const { ticket } = await openBoard();

        const res = await call("GET", `/${ticket.number}/board`, tokens.rina);

        await expectCode(res, 403, "FORBIDDEN");
    });

    test("AC8, AB12: a token with read-all only gets 403 on every write (the guard), and nothing changes", async () => {
        const { ticket, todo } = await openBoard();
        const id = crypto.randomUUID();
        const base = `/${ticket.number}/board`;
        const results = await Promise.all([
            call("POST", base, tokens.viewer, {}),
            call("POST", `${base}/columns`, tokens.viewer, { name: "Baru" }),
            call("PATCH", `${base}/columns/${todo.id}`, tokens.viewer, { name: "Baru" }),
            call("POST", `${base}/columns/${todo.id}/move`, tokens.viewer, { position: 0 }),
            call("POST", `${base}/columns/${todo.id}/done`, tokens.viewer, {}),
            call("DELETE", `${base}/columns/${todo.id}`, tokens.viewer),
            call("POST", `${base}/cards`, tokens.viewer, { column_id: todo.id, title: "Baru" }),
            call("PATCH", `${base}/cards/${id}`, tokens.viewer, { title: "Baru" }),
            call("POST", `${base}/cards/${id}/move`, tokens.viewer, { column_id: todo.id, position: 0 }),
            call("DELETE", `${base}/cards/${id}`, tokens.viewer),
        ]);

        for (const res of results) await expectCode(res, 403, "FORBIDDEN");
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(3);
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC10: Sari with the read-assigned key and no work key gets 403 on a card move", async () => {
        const { ticket, todo, doing } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Kartu", 0);
        const token = await login(world.sari, ["ticketing:ticket:read-assigned"]);

        const res = await call("POST", `/${ticket.number}/board/cards/${card.id}/move`, token, { column_id: doing.id, position: 0 });

        await expectCode(res, 403, "FORBIDDEN");
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: todo.id });
    });

    test("a Requester with a write key but no IT read key gets 404 on an own ticket (AC44)", async () => {
        const { ticket, todo } = await openBoard();
        const token = await login(world.rina, ["ticketing:ticket:read-own", P.ticketAssign]);

        const res = await call("POST", `/${ticket.number}/board/cards`, token, { column_id: todo.id, title: "Tidak boleh" });

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("TICKET_NOT_FOUND");
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC44: Budi (PIC) with the work key and no read-assigned key gets 404", async () => {
        const { ticket, todo } = await openBoard();
        const token = await login(world.budi, [P.ticketWork]);

        const res = await call("POST", `/${ticket.number}/board/cards`, token, { column_id: todo.id, title: "Tidak boleh" });

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("TICKET_NOT_FOUND");
    });
});

describe("scope: 404 outside the board family, 403 for a reader who is not an editor (N5, AC5, AC9, AB2)", () => {
    test("AC5, AB2: Dodi gets 404 TICKET_NOT_FOUND on the read, the same body as a missing ticket", async () => {
        const { ticket } = await openBoard();

        const denied = await call("GET", `/${ticket.number}/board`, tokens.dodi);
        const missing = await call("GET", "/2000000000/board", tokens.dodi);

        expect(denied.status).toBe(404);
        expect(missing.status).toBe(404);
        const [deniedBody, missingBody] = [await errorOf(denied), await errorOf(missing)];
        expect({ code: deniedBody.code, message: deniedBody.message }).toEqual({ code: missingBody.code, message: missingBody.message });
    });

    test("AC9: Dodi with the work key, off the ticket, gets 404 on a write, and nothing changes", async () => {
        const { ticket, todo } = await openBoard();

        const res = await call("POST", `/${ticket.number}/board/cards`, tokens.dodi, { column_id: todo.id, title: "Tidak boleh" });

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("TICKET_NOT_FOUND");
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("N5: a person with read-all and work, off the ticket and without assign, gets 403 BOARD_EDIT_FORBIDDEN and reads the board", async () => {
        const { ticket, todo } = await openBoard();

        const write = await call("POST", `/${ticket.number}/board/cards`, tokens.wanda, { column_id: todo.id, title: "Tidak boleh" });
        const read = await call("GET", `/${ticket.number}/board`, tokens.wanda);

        expect(write.status).toBe(403);
        expect((await errorOf(write)).code).toBe("BOARD_EDIT_FORBIDDEN");
        expect(read.status).toBe(200);
        expect((await dataOf(read)).can_edit).toBe(false);
    });

    test("the is_system account passes the non-actor keys: it reads and edits every board (README → Actors)", async () => {
        const { ticket, todo } = await openBoard();
        const token = await login(world.andi, [], true);

        const read = await call("GET", `/${ticket.number}/board`, token);
        const write = await call("POST", `/${ticket.number}/board/cards`, token, { column_id: todo.id, title: "Dari sistem" });

        expect(read.status).toBe(200);
        expect(write.status).toBe(201);
    });
});

describe("GET /board (AC1, AC4, AC12, AC42, AC43)", () => {
    test("200 with `board` null and `can_edit` for a ticket without a board (AC1)", async () => {
        const ticket = await insertBoardTicket(world);

        const res = await call("GET", `/${ticket.number}/board`, tokens.budi);

        const data = await dataOf(res);
        expect(res.status).toBe(200);
        expect(ResponseTicketBoardSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ can_edit: true, board: null });
    });

    test("200 with the board for Andi, Budi, and Sari (AC4); the JSON carries `target_date` as a string and times as ISO text", async () => {
        const { ticket, todo } = await openBoard();
        await insertCard(ticket, todo, world.budi, "Kartu", 0, { target_date: "2026-12-24", assignee: world.sari });

        for (const who of ["andi", "budi", "sari"] as const) {
            const res = await call("GET", `/${ticket.number}/board`, tokens[who]);
            const data = await dataOf(res);

            expect(res.status).toBe(200);
            expect(ResponseTicketBoardSchema.safeParse(data).success).toBe(true);
            expect(data.board.columns[0].cards[0]).toMatchObject({ title: "Kartu", target_date: "2026-12-24", assignee: { name: "Sari", is_member: true } });
            expect(typeof data.board.columns[0].cards[0].created_at).toBe("string");
        }
    });

    test.each(["resolved", "closed"] as const)("AC12, AC42: a %s ticket loads the board read only", async (status) => {
        const { ticket } = await openBoard({ status });

        const data = await dataOf(await call("GET", `/${ticket.number}/board`, tokens.budi));

        expect(data.can_edit).toBe(false);
        expect(data.board.columns).toHaveLength(3);
    });

    test("AC43: 10 columns and 200 cards load in one answer", async () => {
        const ticket = await insertBoardTicket(world);
        const columns = await insertBoard(ticket, world.budi, Array.from({ length: 10 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 9 })));
        for (const column of columns) await insertCards(ticket, column, world.budi, 20);

        const data = await dataOf(await call("GET", `/${ticket.number}/board`, tokens.andi));

        expect(data.board.columns).toHaveLength(10);
        expect(data.board.progress).toEqual({ done: 20, total: 200 });
    });

    test.each(["0", "-1", "abc", "1.5"])("a ticket number `%s` gives 422", async (number) => {
        const res = await call("GET", `/${number}/board`, tokens.andi);

        await expectCode(res, 422, "VALIDATION_ERROR");
    });

    test("a ticket number above the Postgres int maximum gives 404 TICKET_NOT_FOUND", async () => {
        const res = await call("GET", "/2147483648/board", tokens.andi);

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("TICKET_NOT_FOUND");
    });
});

describe("POST /board (AC2, AC3, AC12, AC13)", () => {
    test("AC2: 201 with the three columns, and the board row holds the creator", async () => {
        const ticket = await insertBoardTicket(world);

        const res = await call("POST", `/${ticket.number}/board`, tokens.budi, {});
        const data = await dataOf(res);

        expect(res.status).toBe(201);
        expect(ResponseTicketBoardSchema.safeParse(data).success).toBe(true);
        expect(data.board.columns.map((column: { name: string; is_done: boolean }) => [column.name, column.is_done])).toEqual([
            ["Belum mulai", false], ["Dikerjakan", false], ["Selesai", true],
        ]);
    });

    test("a create with no body and no content type also gives 201", async () => {
        const ticket = await insertBoardTicket(world);

        const res = await call("POST", `/${ticket.number}/board`, tokens.budi);

        expect(res.status).toBe(201);
    });

    test("AC3: a second create gives 409 BOARD_EXISTS", async () => {
        const { ticket } = await openBoard();

        const res = await call("POST", `/${ticket.number}/board`, tokens.sari, {});

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("BOARD_EXISTS");
    });

    test("AC12, AC13: a resolved ticket (with a board too) and a `new` ticket without a PIC give 409 BOARD_READ_ONLY", async () => {
        const resolved = await openBoard({ status: "resolved" });
        const bare = await insertBoardTicket(world, { assignee_id: null, status: "new" }, []);

        const first = await call("POST", `/${resolved.ticket.number}/board`, tokens.andi, {});
        const second = await call("POST", `/${bare.number}/board`, tokens.andi, {});

        expect(first.status).toBe(409);
        expect((await errorOf(first)).code).toBe("BOARD_READ_ONLY");
        expect(second.status).toBe(409);
        expect((await errorOf(second)).code).toBe("BOARD_READ_ONLY");
    });

    test("AB11: a body with a server field gives 422", async () => {
        const ticket = await insertBoardTicket(world);

        const res = await call("POST", `/${ticket.number}/board`, tokens.budi, { created_by_id: world.andi.person.id });

        await expectCode(res, 422, "VALIDATION_ERROR");
        expect(await prisma.ticketBoard.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });
});

describe("columns (AC14 to AC22)", () => {
    test("AC14: `dikerjakan ` with a trailing space gives 409 BOARD_COLUMN_NAME_TAKEN; `Uji coba` gives 201", async () => {
        const { ticket } = await openBoard();

        const taken = await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: "dikerjakan " });
        const ok = await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: "Uji coba" });

        expect(taken.status).toBe(409);
        expect((await errorOf(taken)).code).toBe("BOARD_COLUMN_NAME_TAKEN");
        expect(ok.status).toBe(201);
        expect((await dataOf(ok)).board.columns).toHaveLength(4);
    });

    test("AC15: a blank name, a name of 41 characters, and a name that is not a string give 422; 40 characters pass", async () => {
        const { ticket } = await openBoard();
        const post = (name: unknown) => call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name });

        await expectCode(await post("   "), 422, "VALIDATION_ERROR");
        await expectCode(await post("x".repeat(41)), 422, "VALIDATION_ERROR");
        await expectCode(await post(7), 422, "VALIDATION_ERROR");
        expect((await post("x".repeat(40))).status).toBe(201);
    });

    test("AC16: an eleventh column gives 409 BOARD_COLUMN_LIMIT, also with a name in use", async () => {
        const ticket = await insertBoardTicket(world);
        await insertBoard(ticket, world.budi, Array.from({ length: 10 }, (_, index) => ({ name: `Kolom ${index}`, is_done: index === 9 })));

        const fresh = await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: "Baru" });
        const used = await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: "kolom 2" });

        expect(fresh.status).toBe(409);
        expect((await errorOf(fresh)).code).toBe("BOARD_COLUMN_LIMIT");
        expect((await errorOf(used)).code).toBe("BOARD_COLUMN_LIMIT");
    });

    test("PATCH a column: 200 with the new name; 409 for a name in use; 404 BOARD_COLUMN_NOT_FOUND; 422 for a blank name", async () => {
        const { ticket, todo } = await openBoard();
        const path = (id: string) => `/${ticket.number}/board/columns/${id}`;

        const ok = await call("PATCH", path(todo.id), tokens.budi, { name: "Antrean" });
        const taken = await call("PATCH", path(todo.id), tokens.budi, { name: "selesai" });
        const missing = await call("PATCH", path(crypto.randomUUID()), tokens.budi, { name: "Baru" });
        const blank = await call("PATCH", path(todo.id), tokens.budi, { name: " " });

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.columns[0].name).toBe("Antrean");
        expect(taken.status).toBe(409);
        expect((await errorOf(taken)).code).toBe("BOARD_COLUMN_NAME_TAKEN");
        expect(missing.status).toBe(404);
        expect((await errorOf(missing)).code).toBe("BOARD_COLUMN_NOT_FOUND");
        await expectCode(blank, 422, "VALIDATION_ERROR");
    });

    test("AC22: POST move puts Selesai first; a position of 10 gives 422; an unknown column gives 404", async () => {
        const { ticket, done } = await openBoard();
        const path = (id: string) => `/${ticket.number}/board/columns/${id}/move`;

        const ok = await call("POST", path(done.id), tokens.budi, { position: 0 });
        const range = await call("POST", path(done.id), tokens.budi, { position: 10 });
        const missing = await call("POST", path(crypto.randomUUID()), tokens.budi, { position: 0 });

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.columns.map((column: { name: string }) => column.name)).toEqual(["Selesai", "Belum mulai", "Dikerjakan"]);
        await expectCode(range, 422, "VALIDATION_ERROR");
        expect(missing.status).toBe(404);
        expect((await errorOf(missing)).code).toBe("BOARD_COLUMN_NOT_FOUND");
    });

    test("AC17: POST done moves the done mark; an unknown column gives 404 BOARD_COLUMN_NOT_FOUND", async () => {
        const { ticket, doing } = await openBoard();

        const ok = await call("POST", `/${ticket.number}/board/columns/${doing.id}/done`, tokens.budi, {});
        const missing = await call("POST", `/${ticket.number}/board/columns/${crypto.randomUUID()}/done`, tokens.budi, {});

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.columns.map((column: { name: string; is_done: boolean }) => [column.name, column.is_done])).toEqual([
            ["Belum mulai", false], ["Dikerjakan", true], ["Selesai", false],
        ]);
        expect(missing.status).toBe(404);
    });

    test("AC18, AC20: DELETE the done column gives 409 BOARD_DONE_COLUMN (also with cards); a column with a card gives 409 BOARD_COLUMN_NOT_EMPTY; an empty one gives 200", async () => {
        const { ticket, todo, doing, done } = await openBoard();
        await insertCard(ticket, done, world.budi, "Selesai", 0);
        await insertCard(ticket, doing, world.budi, "Jalan", 0);
        const path = (id: string) => `/${ticket.number}/board/columns/${id}`;

        const doneRes = await call("DELETE", path(done.id), tokens.budi);
        const full = await call("DELETE", path(doing.id), tokens.budi);
        const empty = await call("DELETE", path(todo.id), tokens.budi);

        expect(doneRes.status).toBe(409);
        expect((await errorOf(doneRes)).code).toBe("BOARD_DONE_COLUMN");
        expect(full.status).toBe(409);
        expect((await errorOf(full)).code).toBe("BOARD_COLUMN_NOT_EMPTY");
        expect(empty.status).toBe(200);
        expect((await dataOf(empty)).board.columns.map((column: { name: string }) => column.name)).toEqual(["Dikerjakan", "Selesai"]);
    });

    test("a non-UUID column id gives 422 on every column route", async () => {
        const { ticket } = await openBoard();
        const base = `/${ticket.number}/board/columns/not-a-uuid`;
        const results = await Promise.all([
            call("PATCH", base, tokens.budi, { name: "Baru" }),
            call("POST", `${base}/move`, tokens.budi, { position: 0 }),
            call("POST", `${base}/done`, tokens.budi, {}),
            call("DELETE", base, tokens.budi),
        ]);

        for (const res of results) await expectCode(res, 422, "VALIDATION_ERROR");
    });
});

describe("cards (AC23 to AC31, AB3, AB4, AB8, AB11)", () => {
    test("AC23: 201 with an empty-notes card at the bottom of the column; a title with HTML is stored and answered as typed (AB8)", async () => {
        const { ticket, todo } = await openBoard();

        const res = await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: "<script>alert(1)</script>" });
        const card = (await dataOf(res)).board.columns[0].cards[0];

        expect(res.status).toBe(201);
        expect(card).toMatchObject({ title: "<script>alert(1)</script>", notes: "", target_date: null, assignee: null, position: 0 });
    });

    test("AC24: a blank title, a title of 121 characters, and notes of 2001 characters give 422; 120 and 2000 pass; the notes keep their value on 422", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0, { notes: "Awal" });
        const add = (title: string) => call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title });
        const patch = (body: unknown) => call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, body);

        const before = await storedBoard(ticket.number);
        await expectCode(await add("  "), 422, "VALIDATION_ERROR");
        await expectCode(await add("x".repeat(121)), 422, "VALIDATION_ERROR");
        expect(await storedBoard(ticket.number)).toEqual(before);
        expect((await add("x".repeat(120))).status).toBe(201);
        await expectCode(await patch({ notes: "n".repeat(2001) }), 422, "VALIDATION_ERROR");
        expect((await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).notes).toBe("Awal");
        expect((await patch({ notes: "n".repeat(2000) })).status).toBe(200);
    });

    test("AC26: a card beyond 200 gives 409 BOARD_CARD_LIMIT; an unknown column gives 404 BOARD_COLUMN_NOT_FOUND", async () => {
        const { ticket, todo } = await openBoard();
        await insertCards(ticket, todo, world.budi, 200);

        const full = await call("POST", `/${ticket.number}/board/cards`, tokens.sari, { column_id: todo.id, title: "Ke 201" });
        const missing = await call("POST", `/${ticket.number}/board/cards`, tokens.sari, { column_id: crypto.randomUUID(), title: "Baru" });

        expect(full.status).toBe(409);
        expect((await errorOf(full)).code).toBe("BOARD_CARD_LIMIT");
        expect(missing.status).toBe(404);
        expect((await errorOf(missing)).code).toBe("BOARD_COLUMN_NOT_FOUND");
    });

    test("AC27: POST move puts card C first in Dikerjakan; a position of 200 gives 422; an unknown card gives 404 BOARD_CARD_NOT_FOUND", async () => {
        const { ticket, todo, doing } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "C", 0);
        await insertCard(ticket, doing, world.budi, "D", 0);
        const path = (id: string) => `/${ticket.number}/board/cards/${id}/move`;

        const ok = await call("POST", path(card.id), tokens.budi, { column_id: doing.id, position: 0 });
        const range = await call("POST", path(card.id), tokens.budi, { column_id: doing.id, position: 200 });
        const missing = await call("POST", path(crypto.randomUUID()), tokens.budi, { column_id: doing.id, position: 0 });

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.columns[1].cards.map((item: { title: string }) => item.title)).toEqual(["C", "D"]);
        await expectCode(range, 422, "VALIDATION_ERROR");
        expect(missing.status).toBe(404);
        expect((await errorOf(missing)).code).toBe("BOARD_CARD_NOT_FOUND");
    });

    test("AC28, AB3: a move to a column of the board of another ticket gives 404 BOARD_COLUMN_NOT_FOUND, and the card stays", async () => {
        const { ticket, todo } = await openBoard();
        const other = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);

        const res = await call("POST", `/${ticket.number}/board/cards/${card.id}/move`, tokens.budi, { column_id: other.todo.id, position: 0 });

        expect(res.status).toBe(404);
        expect((await errorOf(res)).code).toBe("BOARD_COLUMN_NOT_FOUND");
        expect(await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).toMatchObject({ column_id: todo.id });
    });

    test("AC29, AC30, AB4: PATCH sets Sari as card assignee (200); Dodi gives 422 BOARD_CARD_ASSIGNEE_INVALID and the card keeps Sari", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);
        const path = `/${ticket.number}/board/cards/${card.id}`;

        const ok = await call("PATCH", path, tokens.budi, { assignee_id: world.sari.person.id });
        const bad = await call("PATCH", path, tokens.budi, { assignee_id: world.dodi.person.id });

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.columns[0].cards[0].assignee).toEqual({ id: world.sari.person.id, name: "Sari", is_member: true });
        expect(bad.status).toBe(422);
        expect((await errorOf(bad)).code).toBe("BOARD_CARD_ASSIGNEE_INVALID");
        expect((await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).assignee_id).toBe(world.sari.person.id);
    });

    test("PATCH: an empty body, a timestamp `target_date`, an unknown card, and a non-UUID assignee give 422 or 404; `null` clears the date", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0, { target_date: "2026-12-24" });
        const path = `/${ticket.number}/board/cards/${card.id}`;

        const empty = await call("PATCH", path, tokens.budi, {});
        const timestamp = await call("PATCH", path, tokens.budi, { target_date: "2026-12-24T00:00:00.000Z" });
        const unknown = await call("PATCH", `/${ticket.number}/board/cards/${crypto.randomUUID()}`, tokens.budi, { title: "Baru" });
        const badId = await call("PATCH", path, tokens.budi, { assignee_id: "bukan-uuid" });
        const cleared = await call("PATCH", path, tokens.budi, { target_date: null });
        const set = await call("PATCH", path, tokens.budi, { target_date: "2026-12-24" });

        await expectCode(empty, 422, "VALIDATION_ERROR");
        await expectCode(timestamp, 422, "VALIDATION_ERROR");
        expect(unknown.status).toBe(404);
        expect((await errorOf(unknown)).code).toBe("BOARD_CARD_NOT_FOUND");
        await expectCode(badId, 422, "VALIDATION_ERROR");
        expect((await dataOf(cleared)).board.columns[0].cards[0].target_date).toBeNull();
        expect((await dataOf(set)).board.columns[0].cards[0].target_date).toBe("2026-12-24");
    });

    test("AB11: a server field on a request gives 422 and writes nothing", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);
        const bodies: Array<[string, string, unknown]> = [
            ["POST", `/${ticket.number}/board/cards`, { column_id: todo.id, title: "B", created_by_id: world.andi.person.id }],
            ["POST", `/${ticket.number}/board/cards`, { column_id: todo.id, title: "B", ticket_number: 9 }],
            ["PATCH", `/${ticket.number}/board/cards/${card.id}`, { title: "B", is_done: true }],
            ["POST", `/${ticket.number}/board/columns`, { name: "Baru", is_done: true }],
            ["POST", `/${ticket.number}/board/columns/${todo.id}/done`, { id: todo.id }],
            ["POST", `/${ticket.number}/board/cards/${card.id}/move`, { column_id: todo.id, position: 0, board_id: 1 }],
        ];

        for (const [method, path, body] of bodies) await expectCode(await call(method, path, tokens.budi, body), 422, "VALIDATION_ERROR");
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(1);
        expect(await prisma.ticketBoardColumn.count({ where: { ticket_number: ticket.number } })).toBe(3);
    });

    test("DELETE a card: 200 and the card is gone; an unknown or foreign card gives 404 BOARD_CARD_NOT_FOUND", async () => {
        const { ticket, todo } = await openBoard();
        const other = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "A", 0);
        const foreign = await insertCard(other.ticket, other.todo, world.budi, "Asing", 0);

        const ok = await call("DELETE", `/${ticket.number}/board/cards/${card.id}`, tokens.budi);
        const missing = await call("DELETE", `/${ticket.number}/board/cards/${foreign.id}`, tokens.budi);

        expect(ok.status).toBe(200);
        expect((await dataOf(ok)).board.progress.total).toBe(0);
        expect(missing.status).toBe(404);
        expect((await errorOf(missing)).code).toBe("BOARD_CARD_NOT_FOUND");
        expect(await prisma.ticketBoardCard.count({ where: { id: foreign.id } })).toBe(1);
    });

    test("a non-UUID card id gives 422 on every card route", async () => {
        const { ticket } = await openBoard();
        const base = `/${ticket.number}/board/cards/not-a-uuid`;
        const results = await Promise.all([
            call("PATCH", base, tokens.budi, { title: "Baru" }),
            call("POST", `${base}/move`, tokens.budi, { column_id: crypto.randomUUID(), position: 0 }),
            call("DELETE", base, tokens.budi),
        ]);

        for (const res of results) await expectCode(res, 422, "VALIDATION_ERROR");
    });
});

describe("control characters in board text (security F1, L201, L202)", () => {
    const BAD = [["NUL", "a\u0000b"], ["line feed", "a\nb"], ["U+202E", "a\u202eb"]] as const;

    test.each(BAD)("a %s in a column name gives 422 on create and rename, and nothing changes", async (_label, value) => {
        const { ticket, todo } = await openBoard();
        const before = await storedBoard(ticket.number);

        const created = await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: value });
        const renamed = await call("PATCH", `/${ticket.number}/board/columns/${todo.id}`, tokens.budi, { name: value });

        for (const res of [created, renamed]) {
            const body = await errorOf(res);
            expect({ status: res.status, code: body.code }).toEqual({ status: 422, code: "VALIDATION_ERROR" });
            expect(body.details?.find((item) => item.path[0] === "name")?.message).toMatch(/karakter kontrol/);
        }
        expect(await storedBoard(ticket.number)).toEqual(before);
    });

    test.each(BAD)("a %s in a card title gives 422 on create and PATCH, and nothing changes", async (_label, value) => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Awal", 0);

        const created = await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: value });
        const patched = await call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, { title: value });

        for (const res of [created, patched]) {
            const body = await errorOf(res);
            expect({ status: res.status, code: body.code }).toEqual({ status: 422, code: "VALIDATION_ERROR" });
            expect(body.details?.find((item) => item.path[0] === "title")?.message).toMatch(/karakter kontrol/);
        }
        expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number } })).toBe(1);
        expect((await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).title).toBe("Awal");
    });

    test.each([["NUL", "a\u0000b"], ["U+202E", "a\u202eb"]] as const)("a %s in notes gives 422, and the notes stay", async (_label, value) => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Awal", 0, { notes: "Catatan lama" });

        const res = await call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, { notes: value });

        const body = await errorOf(res);
        expect({ status: res.status, code: body.code }).toEqual({ status: 422, code: "VALIDATION_ERROR" });
        expect(body.details?.find((item) => item.path[0] === "notes")?.message).toMatch(/karakter kontrol/);
        expect((await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).notes).toBe("Catatan lama");
    });

    test("a line feed and a tab in notes are accepted and stored", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Awal", 0);

        const res = await call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, { notes: "baris satu\n\tbaris dua" });

        expect(res.status).toBe(200);
        expect((await prisma.ticketBoardCard.findUniqueOrThrow({ where: { id: card.id } })).notes).toBe("baris satu\n\tbaris dua");
    });
});

/** The N6 matrix of the plan: status and code per endpoint and error, with valid payloads (CODE r1 C2 F1). */
describe("N6 error matrix", () => {
    type Ids = { n: number; todo: string; doing: string; done: string; card: string };
    type Endpoint = { name: string; method: string; path: (ids: Ids) => string; body?: (ids: Ids) => unknown };
    const board = (ids: Ids) => `/${ids.n}/board`;
    const WRITES: Endpoint[] = [
        { name: "POST /board", method: "POST", path: board, body: () => ({}) },
        { name: "POST /board/columns", method: "POST", path: (ids) => `${board(ids)}/columns`, body: () => ({ name: "Baru" }) },
        { name: "PATCH /board/columns/:id", method: "PATCH", path: (ids) => `${board(ids)}/columns/${ids.doing}`, body: () => ({ name: "Baru" }) },
        { name: "POST /board/columns/:id/move", method: "POST", path: (ids) => `${board(ids)}/columns/${ids.doing}/move`, body: () => ({ position: 0 }) },
        { name: "POST /board/columns/:id/done", method: "POST", path: (ids) => `${board(ids)}/columns/${ids.doing}/done`, body: () => ({}) },
        { name: "DELETE /board/columns/:id", method: "DELETE", path: (ids) => `${board(ids)}/columns/${ids.doing}` },
        { name: "POST /board/cards", method: "POST", path: (ids) => `${board(ids)}/cards`, body: (ids) => ({ column_id: ids.todo, title: "Baru" }) },
        { name: "PATCH /board/cards/:id", method: "PATCH", path: (ids) => `${board(ids)}/cards/${ids.card}`, body: () => ({ title: "Baru" }) },
        { name: "POST /board/cards/:id/move", method: "POST", path: (ids) => `${board(ids)}/cards/${ids.card}/move`, body: (ids) => ({ column_id: ids.doing, position: 0 }) },
        { name: "DELETE /board/cards/:id", method: "DELETE", path: (ids) => `${board(ids)}/cards/${ids.card}` },
    ];
    const byName = (name: string): Endpoint => WRITES.find((item) => item.name === name)!;

    /** A ticket with a board and one card, or a ticket without a board (random ids). */
    async function scenario(kind: "board" | "resolved" | "none"): Promise<Ids> {
        if (kind === "none") {
            const ticket = await insertBoardTicket(world);
            return { n: ticket.number, todo: crypto.randomUUID(), doing: crypto.randomUUID(), done: crypto.randomUUID(), card: crypto.randomUUID() };
        }
        const { ticket, todo, doing, done } = await openBoard(kind === "resolved" ? { status: "resolved" } : {});
        const card = await insertCard(ticket, todo, world.budi, "Kartu", 0);
        return { n: ticket.number, todo: todo.id, doing: doing.id, done: done.id, card: card.id };
    }
    const send = (endpoint: Endpoint, ids: Ids, who: keyof typeof tokens = "budi") =>
        call(endpoint.method, endpoint.path(ids), tokens[who], endpoint.body?.(ids));
    const expectError = expectCode;

    for (const endpoint of WRITES) {
        test(`${endpoint.name}: TICKET_NOT_FOUND for a missing ticket and for a person outside the board scope`, async () => {
            const ids = await scenario("board");
            await expectError(await send(endpoint, { ...ids, n: 2_000_000_000 }), 404, "TICKET_NOT_FOUND");
            await expectError(await send(endpoint, ids, "dodi"), 404, "TICKET_NOT_FOUND");
        });

        test(`${endpoint.name}: BOARD_EDIT_FORBIDDEN for a reader who is not an editor`, async () => {
            await expectError(await send(endpoint, await scenario("board"), "wanda"), 403, "BOARD_EDIT_FORBIDDEN");
        });

        test(`${endpoint.name}: BOARD_READ_ONLY on a resolved ticket that has a board`, async () => {
            await expectError(await send(endpoint, await scenario("resolved")), 409, "BOARD_READ_ONLY");
        });

        if (endpoint.name !== "POST /board") {
            test(`${endpoint.name}: BOARD_NOT_FOUND on a ticket without a board`, async () => {
                await expectError(await send(endpoint, await scenario("none")), 404, "BOARD_NOT_FOUND");
            });
        }
    }

    test("POST /board: BOARD_EXISTS", async () => {
        await expectError(await send(byName("POST /board"), await scenario("board")), 409, "BOARD_EXISTS");
    });

    test("POST /board/columns: BOARD_COLUMN_LIMIT (also with a used name) and BOARD_COLUMN_NAME_TAKEN", async () => {
        const ids = await scenario("board");
        const taken = await call("POST", `${board(ids)}/columns`, tokens.budi, { name: "Dikerjakan" });
        await expectError(taken, 409, "BOARD_COLUMN_NAME_TAKEN");
        for (let index = 0; index < 7; index += 1) expect((await call("POST", `${board(ids)}/columns`, tokens.budi, { name: `Tambahan ${index}` })).status).toBe(201);
        await expectError(await call("POST", `${board(ids)}/columns`, tokens.budi, { name: "Kolom baru" }), 409, "BOARD_COLUMN_LIMIT");
        await expectError(await call("POST", `${board(ids)}/columns`, tokens.budi, { name: "Dikerjakan" }), 409, "BOARD_COLUMN_LIMIT");
    });

    test("PATCH /board/columns/:id: BOARD_COLUMN_NOT_FOUND and BOARD_COLUMN_NAME_TAKEN", async () => {
        const ids = await scenario("board");
        await expectError(await call("PATCH", `${board(ids)}/columns/${crypto.randomUUID()}`, tokens.budi, { name: "Baru" }), 404, "BOARD_COLUMN_NOT_FOUND");
        await expectError(await call("PATCH", `${board(ids)}/columns/${ids.doing}`, tokens.budi, { name: "Selesai" }), 409, "BOARD_COLUMN_NAME_TAKEN");
    });

    test("POST /board/columns/:id/move and /done: BOARD_COLUMN_NOT_FOUND", async () => {
        const ids = await scenario("board");
        const missing = crypto.randomUUID();
        await expectError(await call("POST", `${board(ids)}/columns/${missing}/move`, tokens.budi, { position: 0 }), 404, "BOARD_COLUMN_NOT_FOUND");
        await expectError(await call("POST", `${board(ids)}/columns/${missing}/done`, tokens.budi, {}), 404, "BOARD_COLUMN_NOT_FOUND");
    });

    test("DELETE /board/columns/:id: BOARD_COLUMN_NOT_FOUND, BOARD_DONE_COLUMN (also with cards), and BOARD_COLUMN_NOT_EMPTY", async () => {
        const ids = await scenario("board");
        await expectError(await call("DELETE", `${board(ids)}/columns/${crypto.randomUUID()}`, tokens.budi), 404, "BOARD_COLUMN_NOT_FOUND");
        await expectError(await call("DELETE", `${board(ids)}/columns/${ids.done}`, tokens.budi), 409, "BOARD_DONE_COLUMN");
        const inDone = await call("POST", `${board(ids)}/cards`, tokens.budi, { column_id: ids.done, title: "Kartu selesai" });
        expect(inDone.status).toBe(201);
        expect((await dataOf(inDone)).board.columns.find((column: { id: string }) => column.id === ids.done).cards.map((card: { title: string }) => card.title)).toEqual(["Kartu selesai"]);
        await expectError(await call("DELETE", `${board(ids)}/columns/${ids.done}`, tokens.budi), 409, "BOARD_DONE_COLUMN");
        const inDoing = await call("POST", `${board(ids)}/cards`, tokens.budi, { column_id: ids.doing, title: "Kartu jalan" });
        expect(inDoing.status).toBe(201);
        expect((await dataOf(inDoing)).board.columns.find((column: { id: string }) => column.id === ids.doing).cards.map((card: { title: string }) => card.title)).toEqual(["Kartu jalan"]);
        await expectError(await call("DELETE", `${board(ids)}/columns/${ids.doing}`, tokens.budi), 409, "BOARD_COLUMN_NOT_EMPTY");
    });

    test("POST /board/cards: BOARD_COLUMN_NOT_FOUND and BOARD_CARD_LIMIT", async () => {
        const ids = await scenario("board");
        await expectError(await call("POST", `${board(ids)}/cards`, tokens.budi, { column_id: crypto.randomUUID(), title: "Baru" }), 404, "BOARD_COLUMN_NOT_FOUND");
        await insertCards({ number: ids.n }, { id: ids.todo }, world.budi, 199, 1);
        await expectError(await call("POST", `${board(ids)}/cards`, tokens.budi, { column_id: ids.todo, title: "Ke 201" }), 409, "BOARD_CARD_LIMIT");
    });

    test("PATCH /board/cards/:id: BOARD_CARD_NOT_FOUND and BOARD_CARD_ASSIGNEE_INVALID (422)", async () => {
        const ids = await scenario("board");
        await expectError(await call("PATCH", `${board(ids)}/cards/${crypto.randomUUID()}`, tokens.budi, { title: "Baru" }), 404, "BOARD_CARD_NOT_FOUND");
        await expectError(await call("PATCH", `${board(ids)}/cards/${ids.card}`, tokens.budi, { assignee_id: world.dodi.person.id }), 422, "BOARD_CARD_ASSIGNEE_INVALID");
    });

    test("POST /board/cards/:id/move: BOARD_CARD_NOT_FOUND and BOARD_COLUMN_NOT_FOUND", async () => {
        const ids = await scenario("board");
        await expectError(await call("POST", `${board(ids)}/cards/${crypto.randomUUID()}/move`, tokens.budi, { column_id: ids.doing, position: 0 }), 404, "BOARD_CARD_NOT_FOUND");
        await expectError(await call("POST", `${board(ids)}/cards/${ids.card}/move`, tokens.budi, { column_id: crypto.randomUUID(), position: 0 }), 404, "BOARD_COLUMN_NOT_FOUND");
    });

    test("DELETE /board/cards/:id: BOARD_CARD_NOT_FOUND", async () => {
        const ids = await scenario("board");
        await expectError(await call("DELETE", `${board(ids)}/cards/${crypto.randomUUID()}`, tokens.budi), 404, "BOARD_CARD_NOT_FOUND");
    });

    test("GET /board: the guard (403), TICKET_NOT_FOUND, and 422 for the number", async () => {
        const ids = await scenario("board");
        await expectCode(await call("GET", `${board(ids)}`, tokens.rina), 403, "FORBIDDEN");
        await expectError(await call("GET", `${board(ids)}`, tokens.dodi), 404, "TICKET_NOT_FOUND");
        await expectCode(await call("GET", "/0/board", tokens.budi), 422, "VALIDATION_ERROR");
    });
});

describe("BOARD_NOT_FOUND and the window on every write (N6)", () => {
    test("every write but create gives 404 BOARD_NOT_FOUND on a ticket without a board", async () => {
        const ticket = await insertBoardTicket(world);
        const base = `/${ticket.number}/board`;
        const id = crypto.randomUUID();
        const results = await Promise.all([
            call("POST", `${base}/columns`, tokens.budi, { name: "Baru" }),
            call("PATCH", `${base}/columns/${id}`, tokens.budi, { name: "Baru" }),
            call("POST", `${base}/columns/${id}/move`, tokens.budi, { position: 0 }),
            call("POST", `${base}/columns/${id}/done`, tokens.budi, {}),
            call("DELETE", `${base}/columns/${id}`, tokens.budi),
            call("POST", `${base}/cards`, tokens.budi, { column_id: id, title: "Baru" }),
            call("PATCH", `${base}/cards/${id}`, tokens.budi, { title: "Baru" }),
            call("POST", `${base}/cards/${id}/move`, tokens.budi, { column_id: id, position: 0 }),
            call("DELETE", `${base}/cards/${id}`, tokens.budi),
        ]);

        for (const res of results) {
            expect(res.status).toBe(404);
            expect((await errorOf(res)).code).toBe("BOARD_NOT_FOUND");
        }
    });

    test("AB9: a closed ticket gives 409 BOARD_READ_ONLY on every write, and nothing changes", async () => {
        const { ticket, todo, doing } = await openBoard({ status: "closed" });
        const card = await insertCard(ticket, todo, world.budi, "Kartu", 0);
        const before = await storedBoard(ticket.number);
        const base = `/${ticket.number}/board`;
        const results = await Promise.all([
            call("POST", `${base}/columns`, tokens.budi, { name: "Baru" }),
            call("PATCH", `${base}/columns/${doing.id}`, tokens.budi, { name: "Baru" }),
            call("POST", `${base}/columns/${doing.id}/move`, tokens.budi, { position: 0 }),
            call("POST", `${base}/columns/${doing.id}/done`, tokens.budi, {}),
            call("DELETE", `${base}/columns/${doing.id}`, tokens.budi),
            call("POST", `${base}/cards`, tokens.budi, { column_id: todo.id, title: "Baru" }),
            call("PATCH", `${base}/cards/${card.id}`, tokens.budi, { title: "Baru" }),
            call("POST", `${base}/cards/${card.id}/move`, tokens.budi, { column_id: doing.id, position: 0 }),
            call("DELETE", `${base}/cards/${card.id}`, tokens.budi),
        ]);

        for (const res of results) {
            expect(res.status).toBe(409);
            expect((await errorOf(res)).code).toBe("BOARD_READ_ONLY");
        }
        expect(await storedBoard(ticket.number)).toEqual(before);
    });

    test("S06: a body above 32 KiB gives 413 before any work", async () => {
        const { ticket, todo } = await openBoard();

        const res = await call("POST", `/${ticket.number}/board/cards`, tokens.budi, undefined, JSON.stringify({ column_id: todo.id, title: "x".repeat(40 * 1024) }));

        await expectCode(res, 413, "PAYLOAD_TOO_LARGE");
    });
});

describe("activity log (BR21, AC38, Q17, Q18)", () => {
    test("each changing write adds one row with the actor email, the action, and `Papan TKT-<n>: <change>`", async () => {
        const ticket = await insertBoardTicket(world);
        const base = `/${ticket.number}/board`;

        await call("POST", base, tokens.budi, {});
        const { board } = await dataOf(await call("POST", `${base}/columns`, tokens.budi, { name: "Uji coba" }));
        const [todo, doing, , extra] = board.columns;
        await call("PATCH", `${base}/columns/${extra.id}`, tokens.budi, { name: "Review" });
        await call("POST", `${base}/columns/${extra.id}/move`, tokens.budi, { position: 0 });
        await call("POST", `${base}/columns/${doing.id}/done`, tokens.budi, {});
        const created = await dataOf(await call("POST", `${base}/cards`, tokens.budi, { column_id: todo.id, title: "Siapkan server staging" }));
        const card = created.board.columns.find((column: { id: string }) => column.id === todo.id).cards[0];
        await call("PATCH", `${base}/cards/${card.id}`, tokens.budi, { title: "Siapkan server" });
        await call("POST", `${base}/cards/${card.id}/move`, tokens.budi, { column_id: doing.id, position: 0 });
        await call("DELETE", `${base}/cards/${card.id}`, tokens.budi);
        await call("DELETE", `${base}/columns/${extra.id}`, tokens.budi);

        const rows = (await logsOf("budi")).map((row) => [row.activity, row.description]);
        const n = ticket.number;
        expect(rows).toEqual([
            ["CREATE", `Papan TKT-${n}: buat papan`],
            ["CREATE", `Papan TKT-${n}: tambah kolom`],
            ["UPDATE", `Papan TKT-${n}: ubah nama kolom`],
            ["UPDATE", `Papan TKT-${n}: geser kolom`],
            ["UPDATE", `Papan TKT-${n}: pindahkan tanda kolom selesai`],
            ["CREATE", `Papan TKT-${n}: tambah kartu`],
            ["UPDATE", `Papan TKT-${n}: ubah kartu`],
            ["UPDATE", `Papan TKT-${n}: pindahkan kartu`],
            ["DELETE", `Papan TKT-${n}: hapus kartu "Siapkan server"`],
            ["DELETE", `Papan TKT-${n}: hapus kolom`],
        ]);
    });

    test("AC38: a card delete row holds the ticket number, the card title, and the email of Budi", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Siapkan server staging", 0);

        await call("DELETE", `/${ticket.number}/board/cards/${card.id}`, tokens.budi);

        const [row] = await logsOf("budi");
        expect(row).toMatchObject({ email: world.budi.person.email, activity: "DELETE", description: `Papan TKT-${ticket.number}: hapus kartu "Siapkan server staging"` });
    });

    test("S26: control characters in a card title never reach the log row", async () => {
        const { ticket, todo } = await openBoard();
        const card = await insertCard(ticket, todo, world.budi, "Judul\nINFO forged\r\u0001baris", 0);

        await call("DELETE", `/${ticket.number}/board/cards/${card.id}`, tokens.budi);

        const [row] = await logsOf("budi");
        expect(row?.description).toBe(`Papan TKT-${ticket.number}: hapus kartu "JudulINFO forgedbaris"`);
    });

    test("the done mark on the done column answers 200 with the same board and adds no log row", async () => {
        const { ticket, done } = await openBoard();
        const before = await dataOf(await call("GET", `/${ticket.number}/board`, tokens.budi));

        const res = await call("POST", `/${ticket.number}/board/columns/${done.id}/done`, tokens.budi, {});

        expect(res.status).toBe(200);
        expect(await dataOf(res)).toEqual(before);
        expect(await logsOf("budi")).toHaveLength(0);
    });

    test("a refused write adds no log row", async () => {
        const { ticket, doing } = await openBoard();
        await call("POST", `/${ticket.number}/board/columns`, tokens.budi, { name: "dikerjakan" });
        await call("DELETE", `/${ticket.number}/board/columns/${doing.id}`, tokens.dodi);

        expect(await logsOf("budi")).toHaveLength(0);
        expect(await logsOf("dodi")).toHaveLength(0);
    });

    test("Q18: a failed log insert keeps the change, answers 2xx, and writes the description to the server log", async () => {
        const { ticket, todo } = await openBoard();
        const error = spyOn(logger, "error").mockImplementation(() => logger);
        try {
            const res = await withFailingLogInsert(() =>
                call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: "Tetap tersimpan" }));

            expect(res.status).toBe(201);
            expect(await prisma.ticketBoardCard.count({ where: { ticket_number: ticket.number, title: "Tetap tersimpan" } })).toBe(1);
            expect(await logsOf("budi")).toHaveLength(0);
            expect(error).toHaveBeenCalledWith("Failed to write activity log", expect.objectContaining({
                email: world.budi.person.email, activity: "CREATE", description: `Papan TKT-${ticket.number}: tambah kartu`,
            }));
        } finally {
            error.mockRestore();
        }
    });
});

describe("the Requester sees no trace of the board (AC6, AB1, AB10, BR4, BR20, AC33)", () => {
    const SECRET = "Rahasia-tim-IT-7f3a";

    test("AC6, AB10: after board writes, Rina's list, detail, history, thread, and notifications are unchanged and hold no board data", async () => {
        // No board exists yet: the first snapshot is taken before the board is created.
        const ticket = await insertBoardTicket(world);
        const reads = () => Promise.all([
            call("GET", "", tokens.rina),
            call("GET", `/${ticket.number}`, tokens.rina),
            call("GET", `/${ticket.number}/changes`, tokens.rina),
            call("GET", `/${ticket.number}/replies`, tokens.rina),
            Promise.resolve(app.request("/api/app/notifications", { headers: { Authorization: `Bearer ${tokens.rina}` } })),
        ]);
        const snapshot = async () => {
            const responses = await reads();
            for (const res of responses) expect(res.status).toBe(200);
            return Promise.all(responses.map(async (res) => stripVolatile(await res.json())));
        };
        const before = await snapshot();
        const listBefore = before[0] as { data: { items: Array<{ number: number }> } };
        expect(listBefore.data.items.map((item) => item.number)).toContain(ticket.number);
        const ticketBefore = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });

        const boardRes = await call("POST", `/${ticket.number}/board`, tokens.budi, {});
        expect(boardRes.status).toBe(201);
        const todo = (await dataOf(boardRes)).board.columns[0];
        const created = await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: SECRET });
        expect(created.status).toBe(201);
        const card = (await dataOf(created)).board.columns[0].cards[0];
        const patched = await call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, { notes: SECRET, assignee_id: world.sari.person.id, target_date: "2026-12-24" });
        expect(patched.status).toBe(200);
        expect((await dataOf(patched)).board.columns[0].cards[0]).toMatchObject({ notes: SECRET, target_date: "2026-12-24", assignee: { name: "Sari" } });
        expect((await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: "Kartu dua" })).status).toBe(201);

        const after = await snapshot();
        expect(after).toEqual(before);
        const BOARD_KEY = /^(board|boards|columns|cards|card|progress|can_edit|is_done|target_date|is_member)$/;
        const keys = (value: unknown): string[] =>
            Array.isArray(value) ? value.flatMap(keys)
                : typeof value === "object" && value !== null ? Object.entries(value).flatMap(([key, item]) => [key, ...keys(item)]) : [];
        for (const body of after) {
            expect(keys(body).filter((key) => BOARD_KEY.test(key))).toEqual([]);
            const text = JSON.stringify(body);
            for (const word of [SECRET, "Belum mulai", "Dikerjakan", "Kartu dua", "Papan"]) expect(text).not.toContain(word);
        }
        const ticketAfter = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });
        expect(ticketAfter.updated_at.getTime()).toBe(ticketBefore.updated_at.getTime());
        expect(ticketAfter.version).toBe(ticketBefore.version);
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number, type: { not: "created" } } })).toBe(0);
    });

    test("AC6: Rina's direct board request gets 403, and her notification table holds no row of the ticket", async () => {
        const { ticket, todo } = await openBoard();
        await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: SECRET });

        const res = await call("GET", `/${ticket.number}/board`, tokens.rina);

        await expectCode(res, 403, "FORBIDDEN");
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC33: a late card and a card assignee create no notification and leave the Dasbor IT answers and the counters unchanged", async () => {
        const { ticket, todo } = await openBoard();
        const dashboard = async () => {
            const responses = await Promise.all([
                call("GET", "/dashboard/late", tokens.andi), call("GET", "/dashboard/workload", tokens.andi),
                call("GET", "/dashboard/status-counts", tokens.andi), call("GET", "/dashboard/priority-counts", tokens.andi), call("GET", "/counters", tokens.budi),
            ]);
            for (const res of responses) expect(res.status).toBe(200);
            return Promise.all(responses.map(async (res) => stripVolatile((await res.json()).data)));
        };
        const before = await dashboard();

        const createdRes = await call("POST", `/${ticket.number}/board/cards`, tokens.budi, { column_id: todo.id, title: "Lewat" });
        expect(createdRes.status).toBe(201);
        const card = (await dataOf(createdRes)).board.columns[0].cards[0];
        const patched = await call("PATCH", `/${ticket.number}/board/cards/${card.id}`, tokens.budi, { target_date: "2020-01-01", assignee_id: world.sari.person.id });

        expect(patched.status).toBe(200);
        expect((await dataOf(patched)).board.columns[0].cards[0]).toMatchObject({
            target_date: "2020-01-01", is_late: true, assignee: { id: world.sari.person.id, name: "Sari" },
        });
        expect(await dashboard()).toEqual(before);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("the ticket detail of an IT reader has no board field either (L034)", async () => {
        const { ticket } = await openBoard();

        const res = await call("GET", `/${ticket.number}`, tokens.budi);

        expect(Object.keys((await dataOf(res)) as Record<string, unknown>)).not.toContain("board");
    });
});

describe("the keys of the guard stay in the registry", () => {
    test("the write guard accepts work or assign, and the read guard accepts read-all or read-assigned (api.md → Gate)", async () => {
        const { ticket } = await openBoard();
        const workOnly = await login(world.budi, [P.ticketWork, P.ticketReadAssigned]);
        const assignOnly = await login(world.andi, [P.ticketAssign, P.ticketReadAll]);
        const readAssigned = await login(world.budi, [P.ticketReadAssigned]);

        expect((await call("POST", `/${ticket.number}/board/columns`, workOnly, { name: "Satu" })).status).toBe(201);
        expect((await call("POST", `/${ticket.number}/board/columns`, assignOnly, { name: "Dua" })).status).toBe(201);
        expect((await call("GET", `/${ticket.number}/board`, readAssigned)).status).toBe(200);
    });
});
