import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ResponseTicketReplyCreateSchema, ResponseTicketReplyListSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { createSessionToken } from "../../helpers/session.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import {
    cleanupTickets, createPerson, exeBytes, insertAttachment, insertReply, insertTicket, multipartBody, pdfBytes, pngBytes, presetKeys, seedCategory,
    type TestPerson,
} from "../ticket.fixture.js";

// T18: the thread and the post through the router (AC2, AC3, AC4, AC6, AC10, AC11, AC15 to AC17, AC21, AC25, AC28, AC29, AC31, AB4, AB9).
const PREFIX = "trr2-";
const BASE = "/api/app/tickets";

type Who = "rina" | "dani" | "admin" | "staff" | "eka" | "z" | "norole" | "lost" | "ghost";
const tokens = {} as Record<Who, string>;
const emails = (who: Who) => `${PREFIX}${who}@test.local`;

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

type Fields = Record<string, string | number | readonly (string | number)[]>;
const auth = (token?: string): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});
const get = (path: string, token?: string) => app.request(`${BASE}${path}`, { method: "GET", headers: auth(token) });
const post = (number: number, token: string | undefined, fields: Fields, files: Parameters<typeof multipartBody>[1] = []) =>
    app.request(`${BASE}/${number}/replies`, { method: "POST", headers: auth(token), body: multipartBody(fields, files) });
const fieldsOf = (version: number, overrides: Fields = {}): Fields => ({ body: "Printer masih mati", version, idempotency_key: crypto.randomUUID(), ...overrides });
const dataOf = async (res: Response) => (await res.json()).data;
const errorOf = async (res: Response) => res.json() as Promise<{ code: string; details?: { path: unknown[] }[] }>;

beforeAll(async () => {
    const make = async (who: Who, sub: string, permissions: string[], isSystem = false) => {
        tokens[who] = (await createSessionToken({ sub, email: emails(who), permissions, is_system: isSystem })).accessToken;
    };
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    const lost = await createPerson(PREFIX, "lost", { name: "Lost" });
    await make("rina", rina.sub, presetKeys({ requester: true }));
    await make("dani", dani.sub, presetKeys({ requester: true }));
    await make("admin", `${PREFIX}admin-sub`, presetKeys({ it_admin: true }));
    await make("staff", `${PREFIX}staff-sub`, presetKeys({ it_staff: true }));
    await make("eka", `${PREFIX}eka-sub`, presetKeys({ requester: true, it_staff: true }));
    await make("z", `${PREFIX}z-sub`, [], true);
    await make("norole", `${PREFIX}norole-sub`, [PERMISSIONS.ticketing.activityLogRead]);
    await make("lost", lost.sub, []);
    await make("ghost", `${PREFIX}ghost-sub`, presetKeys({ requester: true }));
});

beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
    // The persons and their tokens stay for the whole file (as in ticket.route.test.ts): delete the tickets and what restricts them.
    const ofPrefix = { ticket: { requester: { sub: { startsWith: PREFIX } } } };
    await prisma.ticketAttachmentLink.deleteMany({ where: { attachment: ofPrefix } });
    await prisma.ticketAttachment.deleteMany({ where: ofPrefix });
    await prisma.ticketReply.deleteMany({ where: ofPrefix });
    await prisma.ticketChange.deleteMany({ where: ofPrefix });
    await prisma.notification.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticketHelper.deleteMany({ where: ofPrefix });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: PREFIX } } } });
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("a helper on the thread and the post (AC95, AC96, AB23)", () => {
    let pic: TestPerson;
    let helper: TestPerson;
    let outsider: TestPerson;
    let helperToken: string;
    let outsiderToken: string;

    beforeAll(async () => {
        pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", keys: { it_staff: true } });
        helperToken = (await createSessionToken({ sub: helper.sub, email: `${PREFIX}helper@test.local`, permissions: presetKeys({ it_staff: true }) })).accessToken;
        outsiderToken = (await createSessionToken({ sub: outsider.sub, email: `${PREFIX}outsider@test.local`, permissions: presetKeys({ it_staff: true }) })).accessToken;
    });

    const teamTicket = async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: helper.person.id } });
        return ticket;
    };

    test("AC96: a helper reads the thread (200 in the shared schema) and another IT Staff gets 404", async () => {
        const ticket = await teamTicket();
        await insertReply(ticket, rina, { body: "Satu", version: 2 });

        const mine = await get(`/${ticket.number}/replies`, helperToken);
        const other = await get(`/${ticket.number}/replies`, outsiderToken);

        expect(mine.status).toBe(200);
        expect(ResponseTicketReplyListSchema.safeParse(await dataOf(mine)).success).toBe(true);
        expect(other.status).toBe(404);
        expect((await errorOf(other)).code).toBe("TICKET_NOT_FOUND");
    });

    test("AC96: a helper posts a reply with a file (201 in the shared schema); another IT Staff gets 404 and no row", async () => {
        const ticket = await teamTicket();

        const ok = await post(ticket.number, helperToken, fieldsOf(3), [{ name: "log.pdf", bytes: pdfBytes() }]);
        const refused = await post(ticket.number, outsiderToken, fieldsOf(4));

        expect(ok.status).toBe(201);
        const created = await dataOf(ok);
        expect(ResponseTicketReplyCreateSchema.safeParse(created).success).toBe(true);
        expect(created).toMatchObject({ sender: { name: "Helper" }, sender_role: "it_staff" });
        expect(created.attachments).toHaveLength(1);
        expect(refused.status).toBe(404);
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(1);
    });

    test("AC95: a helper removed from the ticket gets 404 on the thread and on a post", async () => {
        const ticket = await teamTicket();
        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });

        expect((await get(`/${ticket.number}/replies`, helperToken)).status).toBe(404);
        expect((await post(ticket.number, helperToken, fieldsOf(3))).status).toBe(404);
    });
});

describe("the gate of the thread and the post", () => {
    test("AC3: 401 without a token on both endpoints", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await get(`/${ticket.number}/replies`)).status).toBe(401);
        expect((await post(ticket.number, undefined, fieldsOf(1))).status).toBe(401);
    });

    // S6 widens the reader gate to the IT Staff and the IT Admin (N2 item 6): their access and their 404 by scope are in work.route.test.ts.
    test.each([
        ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
        ["a Requester key with no person row", "ghost"],
    ] as const)("AC2: 403 for %s on the thread and the post, and no reply", async (_label, who) => {
        const ticket = await insertTicket(rina, category);

        expect((await get(`/${ticket.number}/replies`, tokens[who])).status).toBe(403);
        expect((await post(ticket.number, tokens[who], fieldsOf(1), [{ name: "a.png", bytes: pngBytes() }])).status).toBe(403);
        expect(await prisma.ticketReply.count()).toBe(0);
        expect(fake.puts).toEqual([]);
    });

    test("AC4: another person's ticket and a missing ticket give the same 404 on both endpoints", async () => {
        const theirs = await insertTicket(dani, category);

        for (const number of [theirs.number, 999_999_010]) {
            const thread = await get(`/${number}/replies`, tokens.rina);
            const created = await post(number, tokens.rina, fieldsOf(1));
            expect(thread.status).toBe(404);
            expect((await errorOf(thread)).code).toBe("TICKET_NOT_FOUND");
            expect(created.status).toBe(404);
            expect((await errorOf(created)).code).toBe("TICKET_NOT_FOUND");
        }
    });

    test("AC11: a PATCH, a PUT, and a POST on a reply id give 404 from the router", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const reply = await insertReply(ticket, rina, { version: 2 });

        for (const method of ["PATCH", "PUT", "POST"]) {
            const res = await app.request(`${BASE}/${ticket.number}/replies/${reply.id}`, { method, headers: { ...auth(tokens.rina), "Content-Type": "application/json" }, body: "{}" });
            expect({ method, status: res.status }).toEqual({ method, status: 404 });
        }
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).body).toBe("Fixture reply");
    });

    test("/replies is not read as a :number: the thread answer has items, not a ticket", async () => {
        const ticket = await insertTicket(rina, category);

        const body = await dataOf(await get(`/${ticket.number}/replies`, tokens.rina));

        expect(body).toHaveProperty("items");
        expect(body).not.toHaveProperty("title");
    });
});

describe("POST /api/app/tickets/:number/replies", () => {
    test("AC1: 201 on a first post, in the shared schema, with replayed false, and the ticket version moves", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await post(ticket.number, tokens.rina, fieldsOf(1));

        expect(res.status).toBe(201);
        const data = ResponseTicketReplyCreateSchema.parse(await dataOf(res));
        expect(data).toMatchObject({ body: "Printer masih mati", sender: { name: "Rina" }, sender_role: "requester", replayed: false });
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(2);
    });

    test("AC15, AC16: 200 with replayed true on a replay, 409 IDEMPOTENCY_CONFLICT for another text", async () => {
        const ticket = await insertTicket(rina, category);
        const fields = fieldsOf(1);
        const first = await dataOf(await post(ticket.number, tokens.rina, fields));

        const replay = await post(ticket.number, tokens.rina, fields);
        const conflict = await post(ticket.number, tokens.rina, { ...fields, body: "Lain" });

        expect(replay.status).toBe(200);
        expect(await dataOf(replay)).toMatchObject({ replayed: true, id: first.id });
        expect(conflict.status).toBe(409);
        expect((await errorOf(conflict)).code).toBe("IDEMPOTENCY_CONFLICT");
        expect(await prisma.ticketReply.count()).toBe(1);
    });

    test.each([
        ["AC6: a missing text", { body: undefined }],
        ["AC6: a blank text", { body: "  \n " }],
        ["AC6: a text of 2001 characters", { body: "a".repeat(2001) }],
        ["AC10, AB9: an extra field sender_id", { sender_id: "x" }],
        ["AC10, AB9: extra fields role, created_at, status, ticket_number", { role: "it_staff", created_at: "2020-01-01", status: "closed", ticket_number: 1 }],
        ["AC17: a key that is not a UUID", { idempotency_key: "not-a-uuid" }],
        ["AC17: a missing key", { idempotency_key: undefined }],
        ["AC21: a missing version", { version: undefined }],
        ["AC21: version 0", { version: "0" }],
        ["AC21: version 1.5", { version: "1.5" }],
        ["AC21: a version that is not a number", { version: "abc" }],
    ] as [string, Record<string, string | undefined>][])("422: %s", async (_label, change) => {
        const ticket = await insertTicket(rina, category);
        const fields = Object.fromEntries(Object.entries({ ...fieldsOf(1), ...change }).filter(([, value]) => value !== undefined)) as Fields;

        const res = await post(ticket.number, tokens.rina, fields);

        expect(res.status).toBe(422);
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("AC21: the text part \"3\" passes the boundary as the version 3", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });

        expect((await post(ticket.number, tokens.rina, fieldsOf(3))).status).toBe(201);
    });

    test("AC10, AB9: a repeated text part and a file under another part name give 422, one message each", async () => {
        const ticket = await insertTicket(rina, category);
        const repeated = multipartBody({ ...fieldsOf(1), body: ["Satu", "Dua"] });
        const other = multipartBody(fieldsOf(1));
        other.append("lampiran", new File([pngBytes() as BlobPart], "a.png"));

        for (const form of [repeated, other]) {
            const res = await app.request(`${BASE}/${ticket.number}/replies`, { method: "POST", headers: auth(tokens.rina), body: form });
            expect(res.status).toBe(422);
            expect((await errorOf(res)).details?.length).toBeGreaterThan(0);
        }
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("a JSON body gives 422", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await app.request(`${BASE}/${ticket.number}/replies`, {
            method: "POST", headers: { ...auth(tokens.rina), "Content-Type": "application/json" }, body: JSON.stringify(fieldsOf(1)),
        });

        expect(res.status).toBe(422);
    });

    test("AC28: a reply with 2 files lists them; AC29: a reply with a file and no text gives 422", async () => {
        const ticket = await insertTicket(rina, category);

        const ok = await post(ticket.number, tokens.rina, fieldsOf(1), [{ name: "a.png", bytes: pngBytes() }, { name: "b.pdf", bytes: pdfBytes() }]);
        const noText = await post(ticket.number, tokens.rina, { ...fieldsOf(2), body: "" }, [{ name: "c.png", bytes: pngBytes() }]);

        expect(ok.status).toBe(201);
        const data = ResponseTicketReplyCreateSchema.parse(await dataOf(ok));
        expect(data.attachments.map((item) => [item.kind, item.original_name])).toEqual([["png", "a.png"], ["pdf", "b.pdf"]]);
        expect(noText.status).toBe(422);
        expect(fake.puts).toHaveLength(2);
    });

    test("AC25: 4 files give 422 with `files` in details and nothing stored", async () => {
        const ticket = await insertTicket(rina, category);
        const four = [1, 2, 3, 4].map((index) => ({ name: `f${index}.png`, bytes: pngBytes() }));

        const res = await post(ticket.number, tokens.rina, fieldsOf(1), four);

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["files"]);
        expect(fake.puts).toEqual([]);
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("AC31: a refused file gives 422 with the index and no object is stored", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await post(ticket.number, tokens.rina, fieldsOf(1), [{ name: "a.png", bytes: pngBytes() }, { name: "virus.pdf", bytes: exeBytes() }]);

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["files", 1]);
        expect(fake.puts).toEqual([]);
    });

    test("AB4: 413 above 16 MiB while the body streams, and 413 for one file of 5,242,881 bytes inside the bound", async () => {
        const ticket = await insertTicket(rina, category);

        const huge = await post(ticket.number, tokens.rina, fieldsOf(1), [{ name: "besar.pdf", bytes: pdfBytes(17 * 1024 * 1024) }]);
        const big = await post(ticket.number, tokens.rina, fieldsOf(1), [{ name: "terlalu.pdf", bytes: pdfBytes(5_242_881) }]);

        for (const res of [huge, big]) {
            expect(res.status).toBe(413);
            expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
        }
        expect(fake.puts).toEqual([]);
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("N11: a request near 16 MiB (3 files of 5 MiB) works, and the growth of the process memory is recorded", async () => {
        const ticket = await insertTicket(rina, category);
        const files = [1, 2, 3].map((index) => ({ name: `f${index}.pdf`, bytes: pdfBytes(5_242_880 - index) }));
        Bun.gc(true);
        const before = process.memoryUsage().rss;

        const res = await post(ticket.number, tokens.rina, fieldsOf(1), files);
        const peak = process.memoryUsage().rss;

        expect(res.status).toBe(201);
        const bodyBytes = files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
        // The growth is a measurement for the ledger (plan T18), not a threshold of this test.
        console.info(`N11 rss before=${before} after=${peak} growth=${peak - before} body=${bodyBytes} ratio=${((peak - before) / bodyBytes).toFixed(2)}`);
    });

    test("502 STORAGE_ERROR when the storage refuses a put, and no reply exists", async () => {
        const ticket = await insertTicket(rina, category);
        fake.failPut = true;

        const res = await post(ticket.number, tokens.rina, fieldsOf(1), [{ name: "a.png", bytes: pngBytes() }]);

        expect(res.status).toBe(502);
        expect((await errorOf(res)).code).toBe("STORAGE_ERROR");
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("409 for a stale version and for a wrong status, through the route", async () => {
        const open = await insertTicket(rina, category, { version: 4 });
        const closed = await insertTicket(rina, category, { status: "closed", version: 2 });

        const stale = await post(open.number, tokens.rina, fieldsOf(1));
        const wrong = await post(closed.number, tokens.rina, fieldsOf(2));

        expect(stale.status).toBe(409);
        expect((await errorOf(stale)).code).toBe("STALE_VERSION");
        expect(wrong.status).toBe(409);
        expect((await errorOf(wrong)).code).toBe("INVALID_STATUS_TRANSITION");
    });

    test("S02, BR21: the activity log writes CREATE on a first post only, and never a text, a name, or a link", async () => {
        const ticket = await insertTicket(rina, category);
        const fields = fieldsOf(1, { body: "RAHASIA-ISI" });
        const files = [{ name: "RAHASIA-NAMA.png", bytes: pngBytes() }];

        await post(ticket.number, tokens.rina, fields, files);
        await post(ticket.number, tokens.rina, fields, files);

        const rows = await prisma.loggingActivity.findMany({ where: { email: emails("rina"), activity: "CREATE" } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.description).toContain(`TKT-${ticket.number}`);
        expect(JSON.stringify(rows)).not.toMatch(/RAHASIA|ticket-attachments|X-Amz/);
    });
});

describe("GET /api/app/tickets/:number/replies", () => {
    test("AC12 to AC14: 200 in the shared list schema, oldest first, with the files and the paging", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        const first = await insertReply(ticket, rina, { body: "Satu", version: 2 });
        await insertReply(ticket, rina, { body: "Dua", version: 3 });
        await insertAttachment(ticket, { replyId: first.id, name: "a.png" });

        const res = await get(`/${ticket.number}/replies?take=1&page=1`, tokens.rina);

        expect(res.status).toBe(200);
        const data = ResponseTicketReplyListSchema.parse(await dataOf(res));
        expect(data).toMatchObject({ total: 2, page: 1, take: 1 });
        expect(data.items.map((item) => item.body)).toEqual(["Satu"]);
        expect(data.items[0]?.attachments[0]?.original_name).toBe("a.png");
    });

    test.each([["take=101"], ["take=0"], ["page=0"], ["sort=asc"], ["take=abc"]])("422 for the query %s", async (query) => {
        const ticket = await insertTicket(rina, category);

        expect((await get(`/${ticket.number}/replies?${query}`, tokens.rina)).status).toBe(422);
    });

    test("the answer never names a sender id, a hash, a key, or an object key (H04)", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const reply = await insertReply(ticket, rina, { version: 2 });
        await insertAttachment(ticket, { replyId: reply.id });

        const text = JSON.stringify(await dataOf(await get(`/${ticket.number}/replies`, tokens.rina)));

        for (const secret of ["sender_id", "request_hash", "idempotency_key", "object_key", "ticket-attachments/"]) expect(text).not.toContain(secret);
    });
});
