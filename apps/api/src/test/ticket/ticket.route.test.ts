import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { PERMISSIONS } from "../../lib/permissions.js";
import {
    ResponseTicketAssignmentListSchema, ResponseTicketCategoryListSchema, ResponseTicketChangeListSchema, ResponseTicketCreateSchema,
    ResponseTicketListSchema, ResponseTicketSchema, ResponseTicketTargetSuggestionSchema,
} from "../../modules/application/ticket/ticket.schema.js";
import { createSessionToken } from "../helpers/session.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import {
    cleanupTickets, createBody, createPerson, exeBytes, insertTicket, multipartBody, pdfBytes, pngBytes, seedCategory, staffKeys,
    type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `trt-` (subs and emails): cleanup deletes only these rows.
const PREFIX = "trt-";
const BASE = "/api/app/tickets";
// The last start_at the proposal accepts: the anchor plus 400 days must stay at or before 9999-12-31T23:59:59.999Z (ticket.service.ts).
const LAST_ACCEPTED_ANCHOR_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999) - 400 * 86_400_000;

type Who = "rina" | "dani" | "admin" | "staff" | "eka" | "z" | "norole" | "lost" | "ghost";
const tokens = {} as Record<Who, string>;
const emails = (who: Who) => `${PREFIX}${who}@test.local`;

let rina: TestPerson;
let dani: TestPerson;
let admin: TestPerson;
let zPerson: TestPerson;
let assignable: TestPerson;
let ekaPerson: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const headers = (token?: string) => ({ ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });
// A FormData body goes as it is, with no Content-Type header, so the boundary comes from the body.
const call = (method: string, path: string, token?: string, body?: unknown) =>
    app.request(`${BASE}${path}`, {
        method,
        headers: body instanceof FormData ? { ...(token ? { Authorization: `Bearer ${token}` } : {}) } : headers(token),
        ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
    });
/** The create is `multipart/form-data` since S3 (N2, H06). No Content-Type header: the boundary comes from the body. */
const createAs = (token: string | undefined) =>
    (fields: Record<string, string | number | readonly (string | number)[]>, files: Parameters<typeof multipartBody>[1] = []) =>
        app.request(BASE, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: multipartBody(fields, files) });
const dataOf = async (res: Response) => (await res.json()).data;
const errorOf = async (res: Response) => res.json() as Promise<{ code: string; details?: { path: unknown[]; message?: string }[] }>;

beforeAll(async () => {
    const make = async (who: Who, sub: string, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
        tokens[who] = (await createSessionToken({ sub, email: emails(who), ...options })).accessToken;
    };
    // Requester accounts need a person row (the service reads it by sub). The others fail at the gate.
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    const lost = await createPerson(PREFIX, "lost", { name: "Lost" });
    await make("rina", rina.sub, { permissions: [...PRESET_REQUESTER] });
    await make("dani", dani.sub, { permissions: [...PRESET_REQUESTER] });
    // The IT Admin and Z act through the person row of their session (S5 N6, AB15): both have one.
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    zPerson = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
    assignable = await createPerson(PREFIX, "assignable", { name: "Staff One", keys: staffKeys });
    await make("admin", admin.sub, { permissions: [...PRESET_IT_ADMIN] });
    // The IT Staff and Eka have a person row too: a real session has one after the login (the categories read needs it).
    const staffPerson = await createPerson(PREFIX, "staff", { name: "Staff", keys: staffKeys });
    ekaPerson = await createPerson(PREFIX, "eka", { name: "Eka", keys: staffKeys });
    await make("staff", staffPerson.sub, { permissions: [...PRESET_IT_STAFF] });
    await make("eka", ekaPerson.sub, { permissions: [...new Set([...PRESET_REQUESTER, ...PRESET_IT_STAFF])] });
    await make("z", zPerson.sub, { is_system: true, permissions: [] });
    await make("norole", `${PREFIX}norole-sub`, { permissions: [PERMISSIONS.ticketing.activityLogRead] });
    // A person that lost the Requester key in ERP: the person row and the tickets stay, the new session has no key (BR27).
    await make("lost", lost.sub, { permissions: [] });
    // A Requester key with no person row (a session from before the directory existed).
    await make("ghost", `${PREFIX}ghost-sub`, { permissions: [...PRESET_REQUESTER] });
});

let fake: FakeStorage;

beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await prisma.ticketAttachment.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticketReply.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticketChange.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.notification.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticketHelper.deleteMany({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: PREFIX } } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
});
afterAll(async () => {
    await cleanupTickets(PREFIX);
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

type Request = [string, string, string, unknown?];

// The Requester gate (S2): the four endpoints of the Requester only. Z and the IT Admin get 403 here (AC68).
const REQUESTER_REQUESTS = (): Request[] => [
    ["list", "GET", ""],
    ["create", "POST", "", multipartBody(createBody(category.id))],
    ["edit", "PATCH", "/1", { title: "T", type: "incident", category_id: category.id, description: "D", version: 1 }],
    ["cancel", "POST", "/1/cancel", { version: 1 }],
];

// The ticket reader gate (S5 N6): the Requester and the IT Admin read. IT Staff and Eka get 403.
const READER_REQUESTS = (number: number): Request[] => [
    ["categories", "GET", "/categories"],
    ["detail", "GET", `/${number}`],
    ["changes", "GET", `/${number}/changes`],
];

const FUTURE = "2099-01-01T03:00:00.000Z";
// The IT Admin gate (S5): the nine S5 endpoints of the ticket route.
const ADMIN_REQUESTS = (number: number): Request[] => [
    ["queue", "GET", "/assignments"],
    ["suggestion", "GET", `/${number}/target-suggestion?priority=high`],
    ["assign", "POST", `/${number}/assign`, { assignee_id: assignable.person.id, priority: "high", target_at: FUTURE, start_mode: "now", version: 1 }],
    ["reassign", "POST", `/${number}/reassign`, { assignee_id: assignable.person.id, version: 1 }],
    ["reject", "POST", `/${number}/reject`, { reason: "Alasan", version: 1 }],
    ["change-type", "POST", `/${number}/change-type`, { type: "service", category_id: category.id, version: 1 }],
    ["change-priority", "POST", `/${number}/change-priority`, { priority: "low", version: 1 }],
];

const ALL_REQUESTS = (number: number): Request[] => [...REQUESTER_REQUESTS(), ...READER_REQUESTS(number), ...ADMIN_REQUESTS(number)];

describe("the gate of the ticket endpoints", () => {
    test("AC4, AC3: 401 without a token on each endpoint", async () => {
        const ticket = await insertTicket(rina, category);
        for (const [name, method, path, body] of ALL_REQUESTS(ticket.number)) {
            const res = await call(method, path, undefined, body);
            expect({ name, status: res.status }).toEqual({ name, status: 401 });
        }
    });

    test.each([
        ["an IT Admin", "admin"], ["an IT Staff", "staff"],
        ["Z (is_system, no key)", "z"], ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
    ] as const)("AC2, AC3, AC68, AB16: 403 for %s on each Requester endpoint, and no change", async (_label, who) => {
        const ticket = await insertTicket(rina, category);
        for (const [name, method, path, body] of REQUESTER_REQUESTS()) {
            const res = await call(method, path, tokens[who], body);
            expect({ name, status: res.status }).toEqual({ name, status: 403 });
        }
        expect(await prisma.ticket.count({ where: { requester: { sub: { startsWith: PREFIX } } } })).toBe(1);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "new", version: 1 });
    });

    // rbac BR7: the registry has no conflict rule. Eka holds the Requester keys and the IT Staff keys, so the Requester endpoints admit Eka.
    test("AC9: Eka (Requester and IT Staff keys) lists own tickets and creates a ticket: 200 and 201", async () => {
        const own = await insertTicket(ekaPerson, category, { title: "Own of Eka" });
        await insertTicket(rina, category, { title: "Of Rina" });
        const list = await call("GET", "", tokens.eka);
        expect(list.status).toBe(200);
        expect((await dataOf(list)).items.map((item: { number: number }) => item.number)).toEqual([own.number]);
        const res = await createAs(tokens.eka)(createBody(category.id));
        expect(res.status).toBe(201);
    });

    // rbac AC11: an is_system account that holds the actor key acts through it.
    test("AC11: Y (is_system, holds ticket:create) creates a ticket: 201", async () => {
        const y = await createPerson(PREFIX, "y", { name: "Y", isSystem: true });
        const token = (await createSessionToken({
            sub: y.sub, email: emails("rina"), is_system: true, permissions: [PERMISSIONS.ticketing.ticketCreate],
        })).accessToken;

        const res = await createAs(token)(createBody(category.id));

        expect(res.status).toBe(201);
    });

    // department AC24, BR15: Ticketing makes no division check; the Requester key alone passes the guard, whatever the division.
    test("department AC24: Fira holds only the Requester key and her division is `it`: she lists and creates (200 and 201)", async () => {
        const fira = await createPerson(PREFIX, "fira", { name: "Fira" });
        const token = (await createSessionToken({
            sub: fira.sub, email: emails("rina"), division: "it", position: "staff", permissions: [...PRESET_REQUESTER],
        })).accessToken;

        expect((await call("GET", "", token)).status).toBe(200);
        expect((await createAs(token)(createBody(category.id))).status).toBe(201);
    });

    // S6 widens the reader gate to the IT Staff (N2 item 6): their 200 and 404 by scope are in work.route.test.ts.
    test.each([
        ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
    ] as const)("AC2, AB18: 403 for %s on each reader endpoint", async (_label, who) => {
        const ticket = await insertTicket(rina, category);
        for (const [name, method, path, body] of READER_REQUESTS(ticket.number)) {
            const res = await call(method, path, tokens[who], body);
            expect({ name, status: res.status }).toEqual({ name, status: 403 });
        }
    });

    // rbac BR13: all three presets hold `ticketing:category:read`, so the options read is open to the IT Staff (AC18).
    test.each([["an IT Staff", "staff"], ["Eka (Requester and IT Staff keys)", "eka"]] as const)(
        "AC18: %s reads the categories: 200",
        async (_label, who) => {
            const res = await call("GET", "/categories", tokens[who]);
            expect(res.status).toBe(200);
            expect(ResponseTicketCategoryListSchema.safeParse(await dataOf(res)).success).toBe(true);
        },
    );

    // The person has a row, so only the key guard can refuse (L203).
    test("AC18: a person with a person row and no category key gets 403 naming the key on the categories read", async () => {
        const noa = await createPerson(PREFIX, "noa", { name: "Noa" });
        const token = (await createSessionToken({ sub: noa.sub, email: emails("rina"), permissions: [PERMISSIONS.ticketing.ticketReadOwn] })).accessToken;

        const res = await call("GET", "/categories", token);

        expect(res.status).toBe(403);
        expect(JSON.stringify(await res.json())).toContain("ticketing:category:read");
    });

    test.each([["the IT Admin", "admin"], ["Z (is_system, no key)", "z"]] as const)(
        "AC64: %s reads the categories, the detail, and the history of any ticket (reader gate)",
        async (_label, who) => {
            const ticket = await insertTicket(rina, category);
            for (const [name, method, path] of READER_REQUESTS(ticket.number)) {
                const res = await call(method, path, tokens[who]);
                expect({ name, status: res.status }).toEqual({ name, status: 200 });
            }
        },
    );

    test.each([
        ["a Requester", "rina"], ["an IT Staff", "staff"], ["Eka (Requester and IT Staff keys)", "eka"],
        ["a person with no role key", "norole"], ["a person that lost the Requester key", "lost"],
    ] as const)("AC2, AB1: 403 for %s on each IT Admin endpoint, and no change", async (_label, who) => {
        const ticket = await insertTicket(rina, category);
        for (const [name, method, path, body] of ADMIN_REQUESTS(ticket.number)) {
            const res = await call(method, path, tokens[who], body);
            expect({ name, status: res.status }).toEqual({ name, status: 403 });
        }
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "new", version: 1, assignee_id: null });
    });

    test("AB1: the role check runs before the ticket lookup: a Requester gets 403, not 404, for a missing number", async () => {
        const res = await call("POST", "/999999999/assign", tokens.rina, { assignee_id: assignable.person.id, priority: "high", target_at: FUTURE, start_mode: "now", version: 1 });

        expect(res.status).toBe(403);
    });

    test("AC45: a Requester key with no person row gives 403 on each Requester and reader endpoint", async () => {
        const ticket = await insertTicket(rina, category);
        for (const [name, method, path, body] of [...REQUESTER_REQUESTS(), ...READER_REQUESTS(ticket.number)]) {
            const res = await call(method, path, tokens.ghost, body);
            expect({ name, status: res.status }).toEqual({ name, status: 403 });
        }
    });

    test("AB16: the tickets of a person that lost the key stay and do not change", async () => {
        const ticket = await insertTicket(rina, category);
        await prisma.personPermission.deleteMany({ where: { person_id: rina.person.id } });
        const staleRina = (await createSessionToken({ sub: rina.sub, email: emails("rina"), permissions: [] })).accessToken;

        try {
            expect((await call("GET", `/${ticket.number}`, staleRina)).status).toBe(403);
            expect((await call("POST", `/${ticket.number}/cancel`, staleRina, { version: 1 })).status).toBe(403);
            expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "new", version: 1 });
        } finally {
            await prisma.personPermission.createMany({ data: PRESET_REQUESTER.map((permission_key) => ({ person_id: rina.person.id, permission_key })) });
        }
    });

    test("AC20: a delete request gets 404 from the router", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("DELETE", `/${ticket.number}`, tokens.rina)).status).toBe(404);
        expect(await prisma.ticket.count({ where: { number: ticket.number } })).toBe(1);
    });
});

describe("POST /api/app/tickets", () => {
    test("ticket AC68: a procurement ticket is 201 and starts as new (BR35, BR39)", async () => {
        const res = await createAs(tokens.rina)(createBody(category.id, { type: "procurement" }));

        expect(res.status).toBe(201);
        expect(ResponseTicketCreateSchema.parse(await dataOf(res))).toMatchObject({ type: "procurement", status: "new", priority: null });
    });

    test.each([["an unknown key", "purchase"], ["the label", "Pengadaan"]])("ticket AC68, AB17: %s as type is 422 on type and creates no ticket", async (_label, type) => {
        const before = await prisma.ticket.count({ where: { requester_id: rina.person.id } });

        const res = await createAs(tokens.rina)({ ...createBody(category.id), type });

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["type"]);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(before);
    });

    test("AC1: 201 on a first create, in the shared schema, with replayed false", async () => {
        const res = await createAs(tokens.rina)(createBody(category.id));

        expect(res.status).toBe(201);
        const data = ResponseTicketCreateSchema.parse(await dataOf(res));
        expect(data).toMatchObject({ status: "new", version: 1, priority: null, replayed: false, requester: { name: "Rina" } });
    });

    test("AC40: 200 with replayed true on a replay, with the same number", async () => {
        const body = createBody(category.id);
        const first = await dataOf(await createAs(tokens.rina)(body));

        const res = await createAs(tokens.rina)(body);

        expect(res.status).toBe(200);
        expect(await dataOf(res)).toMatchObject({ replayed: true, number: first.number });
    });

    test("AC42: 409 IDEMPOTENCY_CONFLICT for the same key with another body", async () => {
        const body = createBody(category.id);
        await createAs(tokens.rina)(body);

        const res = await createAs(tokens.rina)({ ...body, title: "Another" });

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("IDEMPOTENCY_CONFLICT");
    });

    test("BR10, AB9: a script title returns as typed", async () => {
        const title = "<script>alert(1)</script>";

        const res = await createAs(tokens.rina)(createBody(category.id, { title, description: "<b>bold</b>" }));

        expect(await dataOf(res)).toMatchObject({ title, description: "<b>bold</b>" });
    });

    test.each([
        ["AC6: a blank title", { title: "   " }],
        ["AC6: a title of 121 characters (AB11)", { title: "a".repeat(121) }],
        ["AC7: a blank description", { description: " \n " }],
        ["AC7: a description of 4001 characters (AB11)", { description: "b".repeat(4001) }],
        ["AC10: a type that is not in the list", { type: "other" }],
        ["AC43: a key that is not a UUID", { idempotency_key: "not-a-uuid" }],
        ["AC11: a category id that is not a UUID", { category_id: "abc" }],
        ["AC12, AB1: an extra field status", { status: "closed" }],
        ["AC12, AB1: an extra field requester_id", { requester_id: "x" }],
        ["AC12, AB1: extra fields priority, number, department_id, version", { priority: "high", number: 1, department_id: "x", version: 1 }],
    ])("422: %s", async (_label, change) => {
        const res = await createAs(tokens.rina)({ ...createBody(category.id), ...change });

        expect(res.status).toBe(422);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AC43: 422 when the key is missing", async () => {
        const { idempotency_key: _omitted, ...withoutKey } = createBody(category.id);

        expect((await createAs(tokens.rina)(withoutKey)).status).toBe(422);
    });

    test("AC11, AB14: 422 on category_id for an unknown category", async () => {
        const res = await createAs(tokens.rina)(createBody(crypto.randomUUID()));

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["category_id"]);
    });

    test("S3 N2, H06: a JSON body gives 422 and creates nothing", async () => {
        const res = await call("POST", "", tokens.rina, createBody(category.id));

        expect(res.status).toBe(422);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AB4: 413 above 16 MiB, while the body streams, and nothing is stored", async () => {
        const res = await createAs(tokens.rina)(createBody(category.id), [{ name: "besar.pdf", bytes: pdfBytes(17 * 1024 * 1024) }]);

        expect(res.status).toBe(413);
        expect((await errorOf(res)).code).toBe("PAYLOAD_TOO_LARGE");
        expect(fake.puts).toEqual([]);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AB4: 413 for one file of 5,242,881 bytes inside the 16 MiB bound, nothing stored", async () => {
        const res = await createAs(tokens.rina)(createBody(category.id), [{ name: "terlalu.pdf", bytes: pdfBytes(5_242_881) }]);

        expect(res.status).toBe(413);
        expect(fake.puts).toEqual([]);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AC28, AC29: a create with 2 files lists them in the answer; a create with none works as before", async () => {
        const withFiles = await createAs(tokens.rina)(createBody(category.id), [{ name: "a.png", bytes: pngBytes() }, { name: "b.pdf", bytes: pdfBytes() }]);
        const without = await createAs(tokens.rina)(createBody(category.id));

        expect(withFiles.status).toBe(201);
        const data = ResponseTicketCreateSchema.parse(await dataOf(withFiles));
        expect(data.attachments.map((item) => [item.kind, item.original_name])).toEqual([["png", "a.png"], ["pdf", "b.pdf"]]);
        expect(ResponseTicketCreateSchema.parse(await dataOf(without)).attachments).toEqual([]);
    });

    test("AC25: 4 files give 422 with `files` in details and nothing stored", async () => {
        const four = [1, 2, 3, 4].map((index) => ({ name: `f${index}.png`, bytes: pngBytes() }));

        const res = await createAs(tokens.rina)(createBody(category.id), four);

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["files"]);
        expect(fake.puts).toEqual([]);
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("AC31: a refused file gives 422 with the index in details, and a new key after the fix creates the ticket", async () => {
        const res = await createAs(tokens.rina)(createBody(category.id), [{ name: "a.png", bytes: pngBytes() }, { name: "virus.pdf", bytes: exeBytes() }]);

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["files", 1]);
        expect(fake.puts).toEqual([]);
        expect((await createAs(tokens.rina)(createBody(category.id), [{ name: "a.png", bytes: pngBytes() }])).status).toBe(201);
    });

    test("AB9: a repeated text part, a file under another part name, and a text value under files give 422", async () => {
        const body = createBody(category.id);
        const repeated = multipartBody({ ...body, title: [body.title, "Dua"] });
        const other = multipartBody(body);
        other.append("lampiran", new File([pngBytes() as BlobPart], "a.png"));
        const text = multipartBody(body);
        text.append("files", "bukan file");

        for (const form of [repeated, other, text]) {
            const res = await app.request(BASE, { method: "POST", headers: { Authorization: `Bearer ${tokens.rina}` }, body: form });
            expect(res.status).toBe(422);
        }
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("502 STORAGE_ERROR when the storage refuses the put, and no ticket exists", async () => {
        fake.failPut = true;

        const res = await createAs(tokens.rina)(createBody(category.id), [{ name: "a.png", bytes: pngBytes() }]);

        expect(res.status).toBe(502);
        expect((await errorOf(res)).code).toBe("STORAGE_ERROR");
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(0);
    });

    test("S02, BR21: the CREATE activity row names the ticket and holds no file name and no link", async () => {
        await createAs(tokens.rina)(createBody(category.id), [{ name: "RAHASIA-NAMA.png", bytes: pngBytes() }]);

        const rows = await prisma.loggingActivity.findMany({ where: { email: emails("rina"), activity: "CREATE" } });
        expect(rows).toHaveLength(1);
        expect(JSON.stringify(rows)).not.toContain("RAHASIA");
        expect(JSON.stringify(rows)).not.toContain("ticket-attachments");
    });

    test("AC30: a multipart PATCH of the ticket gives 422 and the ticket does not change", async () => {
        const ticket = await insertTicket(rina, category);
        const form = multipartBody({ title: "Baru", type: "incident", category_id: category.id, description: "Baru", version: 1 });

        const res = await app.request(`${BASE}/${ticket.number}`, { method: "PATCH", headers: { Authorization: `Bearer ${tokens.rina}` }, body: form });

        expect(res.status).toBe(422);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ title: "Fixture ticket", version: 1 });
    });

    test("S02: writes one CREATE activity row on a first create and none on a replay", async () => {
        const body = createBody(category.id);
        await createAs(tokens.rina)(body);
        await createAs(tokens.rina)(body);

        const rows = await prisma.loggingActivity.findMany({ where: { email: emails("rina"), activity: "CREATE" } });
        expect(rows).toHaveLength(1);
    });
});

describe("GET /api/app/tickets", () => {
    test("ticket AC73: the filter procurement shows only the procurement ticket of Rina (BR41)", async () => {
        await insertTicket(rina, category, { title: "Lisensi software", type: "procurement" });
        await insertTicket(rina, category, { title: "Transaksi POS gagal", type: "incident" });

        const byType = ResponseTicketListSchema.parse(await dataOf(await call("GET", "?type=procurement", tokens.rina)));

        expect(byType.items.map((item) => [item.title, item.type])).toEqual([["Lisensi software", "procurement"]]);
    });

    test("AC21, AC27: own rows only, in the shared list schema, with filters and search", async () => {
        await insertTicket(rina, category, { title: "Printer rusak", type: "incident" });
        await insertTicket(rina, category, { title: "Minta akses VPN", type: "access" });
        await insertTicket(dani, category, { title: "Dani private", type: "incident" });

        const all = ResponseTicketListSchema.parse(await dataOf(await call("GET", "", tokens.rina)));
        const byType = ResponseTicketListSchema.parse(await dataOf(await call("GET", "?type=access", tokens.rina)));
        const bySearch = ResponseTicketListSchema.parse(await dataOf(await call("GET", "?search=PRINTER", tokens.rina)));

        expect(all.items.map((item) => item.title).sort()).toEqual(["Minta akses VPN", "Printer rusak"]);
        expect(byType.items.map((item) => item.title)).toEqual(["Minta akses VPN"]);
        expect(bySearch.items.map((item) => item.title)).toEqual(["Printer rusak"]);
    });

    test("AC24: page and take cut the list", async () => {
        for (let index = 0; index < 5; index += 1) await insertTicket(rina, category, { title: `Row ${index}` });

        const data = await dataOf(await call("GET", "?take=2&page=3", tokens.rina));

        expect(data).toMatchObject({ total: 5, page: 3, take: 2 });
        expect(data.items).toHaveLength(1);
    });

    test.each([
        "?unknown=1", "?page=0", "?take=0", "?take=101", "?take=10000", "?take=abc", "?status=bogus", "?type=other", `?search=${"x".repeat(101)}`,
    ])("AC25, AC28, AB11: 422 for the query %s", async (qs) => {
        expect((await call("GET", qs, tokens.rina)).status).toBe(422);
    });

    test("AC28: SQL text and wildcards in the search are plain text", async () => {
        await insertTicket(rina, category, { title: "plain" });

        for (const search of ["%", "_", "'; DROP TABLE tickets; --"]) {
            const res = await call("GET", `?search=${encodeURIComponent(search)}`, tokens.rina);
            expect(res.status).toBe(200);
            expect((await dataOf(res)).items).toEqual([]);
        }
        expect(await prisma.ticket.count({ where: { requester_id: rina.person.id } })).toBe(1);
    });
});

describe("GET /api/app/tickets/categories", () => {
    test("200 in the shared schema, and /categories is not read as a :number", async () => {
        const res = await call("GET", "/categories", tokens.rina);

        expect(res.status).toBe(200);
        expect(ResponseTicketCategoryListSchema.parse(await dataOf(res)).items.length).toBeGreaterThanOrEqual(5);
    });
});

describe("GET /api/app/tickets/:number and /changes", () => {
    test("AC13, AC30: the detail parses with the shared schema; the history parses too", async () => {
        const ticket = await insertTicket(rina, category);

        const detail = await call("GET", `/${ticket.number}`, tokens.rina);
        const changes = await call("GET", `/${ticket.number}/changes`, tokens.rina);

        expect(detail.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(detail))).toMatchObject({ number: ticket.number, allowed_actions: ["edit", "cancel", "reply", "remove"] });
        expect(ResponseTicketChangeListSchema.parse(await dataOf(changes)).items).toHaveLength(1);
    });

    test("AC22, AB2, AB10: another person's ticket and a missing number give the same 404 on detail and changes", async () => {
        const theirs = await insertTicket(dani, category);

        for (const path of [`/${theirs.number}`, `/${theirs.number}/changes`, "/999999999", "/999999999/changes"]) {
            const res = await call("GET", path, tokens.rina);
            expect({ path, status: res.status, code: (await errorOf(res)).code }).toEqual({ path, status: 404, code: "TICKET_NOT_FOUND" });
        }
    });

    test.each(["abc", "0", "-1", "1.5"])("422 for the number %s", async (value) => {
        expect((await call("GET", `/${value}`, tokens.rina)).status).toBe(422);
    });

    test("AC29: the history query is strict and bounded", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("GET", `/${ticket.number}/changes?take=101`, tokens.rina)).status).toBe(422);
        expect((await call("GET", `/${ticket.number}/changes?sort=asc`, tokens.rina)).status).toBe(422);
    });
});

describe("PATCH /api/app/tickets/:number", () => {
    const edit = (version = 1) => ({ title: "Printer lt 2 rusak", type: "incident", category_id: category.id, description: "Fixture description", version });

    test("AC46: 200, version 2, in the shared schema; one UPDATE activity row", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("PATCH", `/${ticket.number}`, tokens.rina, edit());

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(res))).toMatchObject({ title: "Printer lt 2 rusak", version: 2 });
        expect(await prisma.loggingActivity.count({ where: { email: emails("rina"), activity: "UPDATE" } })).toBe(1);
    });

    test("AC64: after the IT Admin changed the type, a new type gives 409 TYPE_CATEGORY_LOCKED and the detail says locked; a title edit gives 200", async () => {
        const ticket = await insertTicket(rina, category);
        const other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
        await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "service", category_id: other.id, version: 1 });

        const refused = await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(2), type: "incident", category_id: category.id });
        const titleOnly = await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(2), type: "service", category_id: other.id });

        expect(refused.status).toBe(409);
        expect(await refused.json()).toMatchObject({ code: "TYPE_CATEGORY_LOCKED" });
        expect(titleOnly.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(titleOnly))).toMatchObject({ title: "Printer lt 2 rusak", type: "service", type_category_locked: true, version: 3 });
    });

    test("AC54, S02: an edit with no change gives 200, keeps the version, and writes no activity row", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(), title: "Fixture ticket" });

        expect(res.status).toBe(200);
        expect(await dataOf(res)).toMatchObject({ version: 1 });
        expect(await prisma.loggingActivity.count({ where: { email: emails("rina") } })).toBe(0);
    });

    test("AC51: 409 STALE_VERSION; AC50: 409 INVALID_STATUS_TRANSITION on a cancelled ticket", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const cancelled = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        const stale = await call("PATCH", `/${ticket.number}`, tokens.rina, edit(1));
        const wrong = await call("PATCH", `/${cancelled.number}`, tokens.rina, edit(2));

        expect([stale.status, (await errorOf(stale)).code]).toEqual([409, "STALE_VERSION"]);
        expect([wrong.status, (await errorOf(wrong)).code]).toEqual([409, "INVALID_STATUS_TRANSITION"]);
    });

    test("AC22, AC49, AB3: 404 for another person's ticket and the ticket does not change", async () => {
        const theirs = await insertTicket(dani, category);

        const res = await call("PATCH", `/${theirs.number}`, tokens.rina, edit());

        expect(res.status).toBe(404);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: theirs.number } })).title).toBe("Fixture ticket");
    });

    test.each([
        ["AC48: a title of 121 characters", { title: "a".repeat(121) }],
        ["AC48: a description of 4001 characters", { description: "b".repeat(4001) }],
        ["AC48: a type that is not in the list", { type: "other" }],
        ["AC52, AB1: an extra field status", { status: "closed" }],
        ["AC52, AB1: an extra field priority", { priority: "high" }],
        ["AC52, AB1: an extra field requester_id", { requester_id: "x" }],
        ["AC52, AB1: an extra field department_id", { department_id: "x" }],
        ["AC36: version 0", { version: 0 }],
    ])("422: %s", async (_label, change) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(), ...change });

        expect(res.status).toBe(422);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ title: "Fixture ticket", version: 1 });
    });

    test("AC36: 422 when the version is missing", async () => {
        const ticket = await insertTicket(rina, category);
        const { version: _omitted, ...withoutVersion } = edit();

        expect((await call("PATCH", `/${ticket.number}`, tokens.rina, withoutVersion)).status).toBe(422);
    });

    test("AC48, AB14: 422 on category_id for an unknown category", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(), category_id: crypto.randomUUID() });

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.[0]?.path).toEqual(["category_id"]);
    });

    test("AB11: 413 above 32 KiB", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("PATCH", `/${ticket.number}`, tokens.rina, { ...edit(), description: "x".repeat(40_000) })).status).toBe(413);
    });
});

describe("POST /api/app/tickets/:number/cancel", () => {
    test("AC32: 200 with status cancelled and version 2; one UPDATE activity row", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 1 });

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(res))).toMatchObject({ status: "cancelled", version: 2, allowed_actions: [] });
        expect(await prisma.loggingActivity.count({ where: { email: emails("rina"), activity: "UPDATE" } })).toBe(1);
    });

    test("AC33: 404 for another person's ticket; 409 for an in_progress ticket", async () => {
        const theirs = await insertTicket(dani, category);
        const working = await insertTicket(rina, category, { status: "in_progress" });

        expect((await call("POST", `/${theirs.number}/cancel`, tokens.rina, { version: 1 })).status).toBe(404);
        const res = await call("POST", `/${working.number}/cancel`, tokens.rina, { version: 1 });
        expect([res.status, (await errorOf(res)).code]).toEqual([409, "INVALID_STATUS_TRANSITION"]);
        expect(await prisma.loggingActivity.count({ where: { email: emails("rina") } })).toBe(0);
    });

    test("AC34: a second cancel gives 409 and writes no second activity row", async () => {
        const ticket = await insertTicket(rina, category);
        await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 1 });

        const res = await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 2 });

        expect(res.status).toBe(409);
        expect(await prisma.loggingActivity.count({ where: { email: emails("rina"), activity: "UPDATE" } })).toBe(1);
    });

    test.each([
        ["AC36: a missing version", {}],
        ["BR20: a reason is not part of the body", { version: 1, reason: "x" }],
        ["a version of 0", { version: 0 }],
    ])("422: %s", async (_label, body) => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/cancel`, tokens.rina, body)).status).toBe(422);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe("new");
    });

    test("AB11: 413 above 32 KiB", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 1, pad: "x".repeat(40_000) })).status).toBe(413);
    });
});

// ---- S5: the IT Admin endpoints (T18) ----

const assignBody = (overrides: Record<string, unknown> = {}) => ({ assignee_id: assignable.person.id, priority: "high", target_at: FUTURE, start_mode: "now", version: 1, ...overrides });
const adminRows = (who: Who = "admin") => prisma.loggingActivity.findMany({ where: { email: emails(who), activity: "UPDATE" } });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
/** A new ticket that the assign made: assignee `assignable`, priority high, a target, version 2. */
const assignedTicket = (overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, { assignee_id: assignable.person.id, priority: "high", target_at: new Date(FUTURE), version: 2, ...overrides });
const pathsOf = async (res: Response) => ((await errorOf(res)).details ?? []).map((detail) => String(detail.path[0]));

describe("GET /api/app/tickets/assignments", () => {
    test("AC1, AC5, AC6: 200 for the IT Admin in the shared schema; the default view holds the new unassigned ticket only", async () => {
        const open = await insertTicket(rina, category, { title: "Open one" });
        await assignedTicket({ title: "Assigned one" });
        await insertTicket(rina, category, { title: "Cancelled one", status: "cancelled", version: 2 });

        const res = await call("GET", "/assignments", tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketAssignmentListSchema.safeParse(data).success).toBe(true);
        expect(data.items.map((item: { number: number }) => item.number)).toEqual([open.number]);
        expect(data.items[0]).toMatchObject({ requester: { name: "Rina" }, allowed_actions: ["reply", "assign", "reject", "change_type"] });
    });

    test("AC6: the view assigned holds the assigned ticket with its staff", async () => {
        const mine = await assignedTicket({ title: "Assigned one" });

        const data = await dataOf(await call("GET", "/assignments?view=assigned", tokens.admin));

        expect(data.items.map((item: { number: number }) => item.number)).toContain(mine.number);
        expect(data.items.find((item: { number: number }) => item.number === mine.number)).toMatchObject({ assignee: { name: "Staff One" }, priority: "high" });
    });

    test("AC4: Z opens the queue", async () => {
        expect((await call("GET", "/assignments", tokens.z)).status).toBe(200);
    });

    test.each([
        ["AC8: an unknown query key", "?foo=1"],
        ["AC8: take 101", "?take=101"],
        ["AB14: take 10000", "?take=10000"],
        ["AC8: page 0", "?page=0"],
        ["a priority in the view unassigned", "?priority=high"],
        ["a staff in the view unassigned", `?assignee_id=${crypto.randomUUID()}`],
        ["a status that no unassigned ticket holds", "?status=in_progress"],
        ["an unknown view", "?view=all"],
    ])("422: %s", async (_label, query) => {
        expect((await call("GET", `/assignments${query}`, tokens.admin)).status).toBe(422);
    });

    test("the path /assignments is not read as a :number", async () => {
        expect((await call("GET", "/assignments", tokens.admin)).status).not.toBe(422);
    });
});

describe("GET /api/app/tickets/:number/target-suggestion", () => {
    test("ticket AC71: a procurement ticket gives suggested_at null (BR40)", async () => {
        const ticket = await insertTicket(rina, category, { type: "procurement" });

        expect(await dataOf(await call("GET", `/${ticket.number}/target-suggestion?priority=high`, tokens.admin))).toMatchObject({ hours: 8, suggested_at: null });
    });

    test("AC20: 200 in the shared schema with the default hours of the priority", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("GET", `/${ticket.number}/target-suggestion?priority=medium`, tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketTargetSuggestionSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ priority: "medium", hours: 24 });
        expect(data.suggested_at).not.toBeNull();
    });

    test("AC21: a project ticket gives suggested_at null and still names the hours", async () => {
        const ticket = await insertTicket(rina, category, { type: "project" });

        expect(await dataOf(await call("GET", `/${ticket.number}/target-suggestion?priority=high`, tokens.admin))).toMatchObject({ hours: 8, suggested_at: null });
    });

    test.each([
        ["AC17: a priority that is not in the list", "?priority=urgent"],
        ["a missing priority", ""],
        ["an unknown key", "?priority=high&foo=1"],
    ])("422: %s", async (_label, query) => {
        const ticket = await insertTicket(rina, category);

        expect((await call("GET", `/${ticket.number}/target-suggestion${query}`, tokens.admin)).status).toBe(422);
    });

    test("404 for a missing number", async () => {
        expect((await call("GET", "/999999999/target-suggestion?priority=high", tokens.admin)).status).toBe(404);
    });
});

describe("POST /api/app/tickets/:number/assign", () => {
    test("ticket AC71: a procurement ticket without a target is 422 on target_at and stays unassigned (BR40)", async () => {
        const ticket = await insertTicket(rina, category, { type: "procurement" });
        const { target_at: _omitted, ...body } = assignBody();

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, body);

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["target_at"]);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number }, select: { assignee_id: true, version: true } })).toEqual({ assignee_id: null, version: 1 });
    });

    test("AC10, AC22: 200 in the shared schema, version 2, the target as sent; one UPDATE activity row", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody());

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ status: "new", version: 2, priority: "high", assignee: { name: "Staff One" } });
        expect(new Date(data.target_at).toISOString()).toBe(FUTURE);
        expect(await adminRows()).toHaveLength(1);
        expect((await history(ticket.number)).at(-1)).toMatchObject({ type: "assigned", actor_id: admin.person.id });
    });

    test("AC4, AC69: Z assigns, and the history names Z as the actor", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/assign`, tokens.z, assignBody())).status).toBe(200);

        expect((await history(ticket.number)).at(-1)).toMatchObject({ type: "assigned", actor_id: zPerson.person.id });
    });

    test("AC11: an empty body gives 422 with one message for each field", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, {});

        expect(res.status).toBe(422);
        const paths = await pathsOf(res);
        expect([...paths].sort()).toEqual(["assignee_id", "priority", "start_mode", "target_at", "version"]);
    });

    test.each([
        ["AC17: priority urgent", { priority: "urgent" }],
        ["AC19, AB10: a date only", { target_at: "2099-01-01" }],
        ["AC19, AB10, AB17: a time without an offset", { target_at: "2099-01-01T10:00:00" }],
        ["AC49: version 0", { version: 0 }],
        ["AB2: an extra field status", { status: "closed" }],
        ["AB2: an extra field requester_id", { requester_id: "x" }],
        ["AB2: an extra field number", { number: 1 }],
        ["AB2: an assignee name in place of the staff", { assignee_id: undefined, assignee: "Staff One" }],
    ])("422: %s, and nothing changes", async (_label, change) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody(change));

        expect(res.status).toBe(422);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, version: 1 });
        expect(await adminRows()).toHaveLength(0);
    });

    test.each([
        ["assign", (): Record<string, unknown> => ({ assignee_id: assignable.person.id, priority: "high", target_at: FUTURE })],
        ["reassign", () => ({ assignee_id: assignable.person.id })],
        ["reject", () => ({ reason: "Alasan" })],
        ["change-type", () => ({ type: "service", category_id: category.id })],
        ["change-priority", () => ({ priority: "low" })],
    ])("AC49: a request to %s without a version gives 422 on version, and the ticket does not change", async (action, body) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/${action}`, tokens.admin, body());

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toContain("version");
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, status: "new", version: 1 });
    });

    test("AC19: a target with an offset or Z is accepted", async () => {
        const first = await insertTicket(rina, category);
        const second = await insertTicket(rina, category);

        expect((await call("POST", `/${first.number}/assign`, tokens.admin, assignBody({ target_at: "2099-01-01T10:00:00+07:00" }))).status).toBe(200);
        expect((await call("POST", `/${second.number}/assign`, tokens.admin, assignBody({ target_at: "2099-01-01T03:00:00Z" }))).status).toBe(200);
    });

    test("AC18: a target in the past gives 422 on target_at and writes no activity row", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ target_at: "2020-01-01T00:00:00.000Z" }));

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["target_at"]);
        expect(await adminRows()).toHaveLength(0);
    });

    test("AC15, AB3: a person with no IT Staff key gives 422 on assignee_id", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ assignee_id: dani.person.id }));

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["assignee_id"]);
    });

    test("AC70: Z as the assignee gives 422", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ assignee_id: zPerson.person.id }))).status).toBe(422);
    });

    test("AC12 and AB6: a second assign gives 409, the assignee stays, and the 409 writes no activity row", async () => {
        const ticket = await insertTicket(rina, category);
        await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody());

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ version: 2 }));

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("INVALID_STATUS_TRANSITION");
        expect(await adminRows()).toHaveLength(1);
    });

    test("AB4: a stale version gives 409 STALE_VERSION", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody());

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("STALE_VERSION");
    });

    test("404 for a missing number", async () => {
        expect((await call("POST", "/999999999/assign", tokens.admin, assignBody())).status).toBe(404);
    });
});

describe("POST /api/app/tickets/:number/reassign", () => {
    test("AC35: 200, status unchanged, version 3, one UPDATE activity row", async () => {
        const other = await createPerson(PREFIX, "other", { name: "Staff Two", keys: staffKeys });
        const ticket = await assignedTicket();

        const res = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: other.person.id, version: 2 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ status: "new", version: 3, assignee: { name: "Staff Two" } });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC36: the same staff gives 422 on assignee_id", async () => {
        const ticket = await assignedTicket();

        const res = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: assignable.person.id, version: 2 });

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["assignee_id"]);
    });

    test("AC37: a ticket with no assignee gives 409", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: assignable.person.id, version: 1 })).status).toBe(409);
    });

    test("AC39: a person that never logged in gives 422", async () => {
        const ticket = await assignedTicket();

        expect((await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: crypto.randomUUID(), version: 2 })).status).toBe(422);
    });

    test("AC71: waiting_requester with target_at gives 409, without it gives 200", async () => {
        const other = await createPerson(PREFIX, "other", { name: "Staff Two", keys: staffKeys });
        const refused = await assignedTicket({ status: "waiting_requester" });
        const allowed = await assignedTicket({ status: "waiting_requester" });

        const withTarget = await call("POST", `/${refused.number}/reassign`, tokens.admin, { assignee_id: other.person.id, target_at: "2099-06-01T03:00:00Z", version: 2 });
        const without = await call("POST", `/${allowed.number}/reassign`, tokens.admin, { assignee_id: other.person.id, version: 2 });

        expect(withTarget.status).toBe(409);
        expect(without.status).toBe(200);
    });
});

describe("POST /api/app/tickets/:number/reject", () => {
    test("AC30, AC63: 200, status rejected, the reason as typed, one UPDATE activity row; the Requester reads the reason", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "<script>alert(1)</script>", version: 1 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ status: "rejected", version: 2, reject_reason: "<script>alert(1)</script>", allowed_actions: [] });
        expect(await adminRows()).toHaveLength(1);
        expect(await dataOf(await call("GET", `/${ticket.number}`, tokens.rina))).toMatchObject({ reject_reason: "<script>alert(1)</script>" });
        const changes = await dataOf(await call("GET", `/${ticket.number}/changes`, tokens.rina));
        expect(changes.items.at(-1)).toMatchObject({ type: "rejected", after: { reason: "<script>alert(1)</script>" } });
    });

    test("AC31, AC67: an assigned ticket is rejected and keeps its assignee", async () => {
        const ticket = await assignedTicket();

        const res = await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "Duplikat", version: 2 });

        expect(await dataOf(res)).toMatchObject({ status: "rejected", assignee: { name: "Staff One" } });
    });

    test.each([
        ["AC32, AB11: an empty reason", { reason: "" }],
        ["AC32, AB11: a reason of spaces", { reason: "   \n\t " }],
        ["AC32, AB14: a reason of 1001 characters", { reason: "a".repeat(1001) }],
        ["a missing reason", { reason: undefined }],
        ["AB2: an extra field status", { status: "closed" }],
    ])("422: %s, and nothing is written", async (_label, change) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "Alasan", version: 1, ...change });

        expect(res.status).toBe(422);
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC32: a reason of 1000 characters is accepted", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "a".repeat(1000), version: 1 })).status).toBe(200);
    });

    test("AC34: a second reject gives 409 and the Requester edit and cancel give 409 too", async () => {
        const ticket = await insertTicket(rina, category);
        await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "Alasan", version: 1 });

        expect((await call("POST", `/${ticket.number}/reject`, tokens.admin, { reason: "Lagi", version: 2 })).status).toBe(409);
        expect((await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 2 })).status).toBe(409);
        expect((await call("PATCH", `/${ticket.number}`, tokens.rina, { title: "T", type: "incident", category_id: category.id, description: "D", version: 2 })).status).toBe(409);
    });
});

describe("POST /api/app/tickets/:number/change-type", () => {
    test("ticket AC72: service to procurement keeps the status new; the history row holds both keys (BR39)", async () => {
        const ticket = await insertTicket(rina, category, { type: "service" });

        const res = await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "procurement", category_id: category.id, version: 1 });

        expect(res.status).toBe(200);
        expect(await dataOf(res)).toMatchObject({ status: "new", type: "procurement", version: 2 });
        const row = (await history(ticket.number)).at(-1);
        expect(row).toMatchObject({ type: "reclassified", before: { type: "service" }, after: { type: "procurement" } });
    });

    test("AC44: 200, the type and the category change, one UPDATE activity row", async () => {
        const other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "service", category_id: other.id, version: 1 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ status: "new", type: "service", version: 2, category: { id: other.id } });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC65, BR33: the answer of the first reclassify already holds type_category_locked true, as the next read does (Q1)", async () => {
        const other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
        const ticket = await insertTicket(rina, category);

        const answer = await dataOf(await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "service", category_id: other.id, version: 1 }));
        const read = await dataOf(await call("GET", `/${ticket.number}`, tokens.admin));

        expect(answer.type_category_locked).toBe(true);
        expect(read.type_category_locked).toBe(true);
    });

    test("a change with no new value gives 200, keeps the version, and writes no activity row (S02)", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "incident", category_id: category.id, version: 1 });

        expect(res.status).toBe(200);
        expect((await dataOf(res)).version).toBe(1);
        expect(await adminRows()).toHaveLength(0);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC46: an unknown category gives 422 on category_id; an in_progress ticket gives 409", async () => {
        const open = await insertTicket(rina, category);
        const working = await assignedTicket({ status: "in_progress" });

        const unknown = await call("POST", `/${open.number}/change-type`, tokens.admin, { type: "service", category_id: crypto.randomUUID(), version: 1 });
        const refused = await call("POST", `/${working.number}/change-type`, tokens.admin, { type: "service", category_id: category.id, version: 2 });

        expect(unknown.status).toBe(422);
        expect(await pathsOf(unknown)).toEqual(["category_id"]);
        expect(refused.status).toBe(409);
    });

    test("422 for a missing field and for an extra field", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "service", version: 1 })).status).toBe(422);
        expect((await call("POST", `/${ticket.number}/change-type`, tokens.admin, { type: "service", category_id: category.id, version: 1, status: "closed" })).status).toBe(422);
    });
});

describe("POST /api/app/tickets/:number/change-priority", () => {
    test("AC43: 200, a new assigned ticket changes its priority, version +1, one UPDATE activity row", async () => {
        const ticket = await assignedTicket();

        const res = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", version: 2 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ priority: "low", version: 3 });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC40: an in_progress ticket changes priority and target together", async () => {
        const ticket = await assignedTicket({ status: "in_progress", version: 3 });

        const res = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "medium", target_at: "2099-03-01T03:00:00Z", version: 3 });

        expect(await dataOf(res)).toMatchObject({ priority: "medium", version: 4 });
        expect((await history(ticket.number)).at(-1)).toMatchObject({ type: "reprioritized" });
    });

    test("AC41: waiting_requester accepts a priority and refuses a target with 409", async () => {
        const ticket = await assignedTicket({ status: "waiting_requester" });

        expect((await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { target_at: "2099-03-01T03:00:00Z", version: 2 })).status).toBe(409);
        expect((await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", version: 2 })).status).toBe(200);
    });

    test("AC42: a target before now gives 422 on target_at", async () => {
        const ticket = await assignedTicket({ status: "in_progress" });

        const res = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { target_at: "2020-01-01T00:00:00Z", version: 2 });

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["target_at"]);
    });

    test("a request with neither the priority nor the target gives 422, and a no-op change writes no activity row", async () => {
        const ticket = await assignedTicket();

        expect((await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { version: 2 })).status).toBe(422);
        expect((await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "high", version: 2 })).status).toBe(200);
        expect(await adminRows()).toHaveLength(0);
    });

    test("F2: the activity text follows the changed fields (priority, schedule, or both)", async () => {
        const ticket = await assignedTicket();

        const responses = [
            await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", version: 2 }),
            await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { start_mode: "scheduled", planned_start_at: START, target_at: FINISH, version: 3 }),
            await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "medium", target_at: "2099-01-07T08:00:00.000Z", version: 4 }),
        ];

        expect(responses.map((res) => res.status)).toEqual([200, 200, 200]);
        const texts = (await adminRows()).sort((a, b) => a.id - b.id).map((row) => row.description);
        expect(texts).toEqual([
            `Ubah prioritas tiket TKT-${ticket.number}`,
            `Ubah jadwal tiket TKT-${ticket.number}`,
            `Ubah prioritas dan jadwal tiket TKT-${ticket.number}`,
        ]);
    });

    test("AB9: each change writes a history row, with no cap", async () => {
        const ticket = await assignedTicket();

        await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", version: 2 });
        await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "medium", version: 3 });
        await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { target_at: "2099-09-01T03:00:00Z", version: 4 });

        expect((await history(ticket.number)).filter((row) => row.type === "reprioritized")).toHaveLength(3);
        expect(await adminRows()).toHaveLength(3);
    });
});

// ---- Planned start and finish (ADR 0024, N9): the real routes with real dates. The clock is the real one, so every date is in 2099. ----
const START = "2099-01-05T06:00:00.000Z";
const FINISH = "2099-01-06T08:00:00.000Z";
const withStart = (overrides: Record<string, unknown> = {}) => assignBody({ target_at: FINISH, start_mode: "scheduled", planned_start_at: START, ...overrides });
const untouched = async (number: number) =>
    expect(await prisma.ticket.findUniqueOrThrow({ where: { number }, select: { assignee_id: true, planned_start_at: true, target_at: true, version: true } }))
        .toEqual({ assignee_id: null, planned_start_at: null, target_at: null, version: 1 });

describe("the planned start on the write routes (N9)", () => {
    test.each(["incident", "service", "access", "project", "procurement"] as const)("AC77: assign succeeds for a %s ticket with both targets, and the detail returns them", async (type) => {
        const ticket = await insertTicket(rina, category, { type });

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, withStart());

        expect(res.status).toBe(200);
        const detail = await dataOf(await call("GET", `/${ticket.number}`, tokens.admin));
        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(new Date(detail.planned_start_at).toISOString()).toBe(START);
        expect(new Date(detail.target_at).toISOString()).toBe(FINISH);
        expect(detail).toMatchObject({ status: "new", version: 2 });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC79: start_mode now gives a start equal to the server time of the request, and the Requester reads it", async () => {
        const ticket = await insertTicket(rina, category);
        const before = Date.now();

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ target_at: FINISH }));

        expect(res.status).toBe(200);
        const start = new Date((await dataOf(await call("GET", `/${ticket.number}`, tokens.rina))).planned_start_at).getTime();
        expect(start).toBeGreaterThanOrEqual(before - 1000);
        expect(start).toBeLessThanOrEqual(Date.now() + 1000);
    });

    const without = (key: string): Record<string, unknown> => Object.fromEntries(Object.entries(withStart()).filter(([name]) => name !== key));
    test.each<[string, () => Record<string, unknown>, string]>([
        ["AC78: a missing start_mode", () => without("start_mode"), "start_mode"],
        ["AC78: scheduled without planned_start_at", () => without("planned_start_at"), "planned_start_at"],
        ["AC78: a missing target_at", () => without("target_at"), "target_at"],
        ["now with planned_start_at", () => withStart({ start_mode: "now" }), "planned_start_at"],
        ["planned_start_at without start_mode", () => without("start_mode"), "start_mode"],
        ["planned_start_at null", () => withStart({ planned_start_at: null }), "planned_start_at"],
        ["a start without an offset", () => withStart({ planned_start_at: "2099-01-05T13:00:00" }), "planned_start_at"],
        ["an unknown start_mode", () => withStart({ start_mode: "later" }), "start_mode"],
    ])("%s gives 422 on the field of the rule and saves nothing", async (_label, build, field) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, build());

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toContain(field);
        await untouched(ticket.number);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC80: a scheduled start in the past gives 422 on planned_start_at and saves nothing", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, withStart({ planned_start_at: "2020-01-05T06:00:00.000Z" }));

        expect(res.status).toBe(422);
        const details = (await errorOf(res)).details ?? [];
        expect(details.map((detail) => String(detail.path[0]))).toEqual(["planned_start_at"]);
        expect(details[0]?.message).toBe("Pilih waktu mulai setelah waktu sekarang.");
        await untouched(ticket.number);
    });

    test("AC81: a finish equal to the start gives 422 on target_at, one minute later gives 200", async () => {
        const ticket = await insertTicket(rina, category);

        const equal = await call("POST", `/${ticket.number}/assign`, tokens.admin, withStart({ target_at: START }));
        expect(equal.status).toBe(422);
        expect(await pathsOf(equal)).toEqual(["target_at"]);
        await untouched(ticket.number);

        const later = await call("POST", `/${ticket.number}/assign`, tokens.admin, withStart({ target_at: "2099-01-05T06:01:00.000Z" }));
        expect(later.status).toBe(200);
    });

    test("reassign with a new scheduled start: 200, both starts in the history, one UPDATE activity row", async () => {
        const other = await createPerson(PREFIX, "other", { name: "Staff Two", keys: staffKeys });
        const ticket = await assignedTicket({ planned_start_at: new Date(START), target_at: new Date(FINISH) });

        const res = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: other.person.id, start_mode: "scheduled", planned_start_at: "2099-01-05T08:00:00.000Z", version: 2 });

        expect(res.status).toBe(200);
        expect((await history(ticket.number)).at(-1)).toMatchObject({
            type: "reassigned", before: { planned_start_at: START }, after: { planned_start_at: "2099-01-05T08:00:00.000Z" },
        });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC87: a start inside a reassign of an in_progress ticket gives 409 and keeps the staff, the version, and the history", async () => {
        const other = await createPerson(PREFIX, "other", { name: "Staff Two", keys: staffKeys });
        const ticket = await assignedTicket({ status: "in_progress", planned_start_at: new Date(START), target_at: new Date(FINISH), version: 3 });

        const res = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: other.person.id, start_mode: "now", version: 3 });

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("INVALID_STATUS_TRANSITION");
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: assignable.person.id, version: 3 });
        expect(await history(ticket.number)).toHaveLength(1);
        expect(await adminRows()).toHaveLength(0);
        expect((await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: other.person.id, version: 3 })).status).toBe(200);
    });

    test("AC87: a start in change-priority on an in_progress ticket gives 409; a priority alone gives 200", async () => {
        const ticket = await assignedTicket({ status: "in_progress", planned_start_at: new Date(START), target_at: new Date(FINISH), version: 3 });

        const refused = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { start_mode: "scheduled", planned_start_at: "2099-01-05T08:00:00.000Z", version: 3 });
        const allowed = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", version: 3 });

        expect(refused.status).toBe(409);
        expect(allowed.status).toBe(200);
        expect(await stored(ticket.number)).toMatchObject({ planned_start_at: new Date(START), priority: "low" });
    });

    test("change-priority with a start alone: 200, planned_start_at null gives 422", async () => {
        const ticket = await assignedTicket({ planned_start_at: new Date(START), target_at: new Date(FINISH) });

        const bad = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { planned_start_at: null, version: 2 });
        const ok = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { start_mode: "scheduled", planned_start_at: "2099-01-05T08:00:00.000Z", version: 2 });

        expect(bad.status).toBe(422);
        expect(ok.status).toBe(200);
        expect(new Date((await dataOf(ok)).planned_start_at).toISOString()).toBe("2099-01-05T08:00:00.000Z");
    });

    test("AB19: a Requester with valid targets gets 403 on assign, reassign, and change-priority; the dates and the history stay", async () => {
        const fresh = await insertTicket(rina, category);
        const planned = await assignedTicket({ planned_start_at: new Date(START), target_at: new Date(FINISH) });

        const assign = await call("POST", `/${fresh.number}/assign`, tokens.rina, withStart());
        const reassign = await call("POST", `/${planned.number}/reassign`, tokens.rina, { assignee_id: assignable.person.id, start_mode: "now", version: 2 });
        const change = await call("POST", `/${planned.number}/change-priority`, tokens.rina, { start_mode: "now", version: 2 });

        expect([assign.status, reassign.status, change.status]).toEqual([403, 403, 403]);
        await untouched(fresh.number);
        expect(await history(fresh.number)).toHaveLength(1);
        expect(await stored(planned.number)).toMatchObject({ planned_start_at: new Date(START), target_at: new Date(FINISH), version: 2 });
        expect(await history(planned.number)).toHaveLength(1);
    });

    test("401 on assign, reassign, change-priority, and the suggestion, also with a start in the request", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("POST", `/${ticket.number}/assign`, undefined, withStart())).status).toBe(401);
        expect((await call("POST", `/${ticket.number}/reassign`, undefined, { assignee_id: assignable.person.id, start_mode: "now", version: 1 })).status).toBe(401);
        expect((await call("POST", `/${ticket.number}/change-priority`, undefined, { start_mode: "now", version: 1 })).status).toBe(401);
        expect((await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent(START)}`)).status).toBe(401);
        await untouched(ticket.number);
    });
});

describe("GET /api/app/tickets/:number/target-suggestion with start_at (N9)", () => {
    test("AC82: 200 with the anchor echoed in UTC for an offset input (13.00+07:00 gives 06.00Z)", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent("2099-01-05T13:00:00+07:00")}`, tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketTargetSuggestionSchema.safeParse(data).success).toBe(true);
        expect(data.start_at).toBe("2099-01-05T06:00:00.000Z");
        expect(data.suggested_at).not.toBeNull();
    });

    test("a project ticket with a start gives suggested_at null and still echoes the start", async () => {
        const ticket = await insertTicket(rina, category, { type: "project" });

        const data = await dataOf(await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent(START)}`, tokens.admin));

        expect(data).toMatchObject({ hours: 8, start_at: START, suggested_at: null });
    });

    test("without start_at the answer echoes the server time", async () => {
        const ticket = await insertTicket(rina, category);
        const before = Date.now();

        const data = await dataOf(await call("GET", `/${ticket.number}/target-suggestion?priority=high`, tokens.admin));

        expect(new Date(data.start_at).getTime()).toBeGreaterThanOrEqual(before - 1000);
        expect(new Date(data.start_at).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    });

    test.each([
        ["not a date", "start_at=tomorrow"],
        ["a date only", "start_at=2099-01-05"],
        ["a time without an offset", `start_at=${encodeURIComponent("2099-01-05T13:00:00")}`],
        ["an impossible date", `start_at=${encodeURIComponent("2099-02-31T13:00:00+07:00")}`],
        ["an empty value", "start_at="],
    ])("422 for a bad start_at: %s", async (_label, query) => {
        const ticket = await insertTicket(rina, category);

        expect((await call("GET", `/${ticket.number}/target-suggestion?priority=high&${query}`, tokens.admin)).status).toBe(422);
    });

    test.each([
        ["a nonproject ticket, 16.00Z on the last day of year 9999", {}, "9999-12-31T16:00:00Z"],
        ["a project ticket, an offset that moves the instant into year 10000", { type: "project" as const }, "9999-12-31T23:59:59-01:00"],
        ["a nonproject ticket, the end of year 9999", {}, "9999-12-31T23:59:59Z"],
        ["a project ticket, the end of year 9999", { type: "project" as const }, "9999-12-31T23:59:59Z"],
        ["a procurement ticket, the last day of year 9999", { type: "procurement" as const }, "9999-12-31T00:00:00Z"],
        // Target-start QA Q3 (CODE be r3 F1): one millisecond after the last accepted anchor, so `<=` cannot become `<` unseen.
        ["one millisecond after the last accepted anchor, nonproject", {}, new Date(LAST_ACCEPTED_ANCHOR_MS + 1).toISOString()],
        ["one millisecond after the last accepted anchor, project", { type: "project" as const }, new Date(LAST_ACCEPTED_ANCHOR_MS + 1).toISOString()],
    ])("F1, F2: %s gives 422 on start_at (anchor + 400 days passes year 9999)", async (_label, overrides, startAt) => {
        const ticket = await insertTicket(rina, category, overrides);

        const res = await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent(startAt)}`, tokens.admin);

        expect(res.status).toBe(422);
        expect(await pathsOf(res)).toEqual(["start_at"]);
    });

    test.each([
        ["a normal anchor, nonproject", {}, "2099-01-05T13:00:00+07:00"],
        ["a normal anchor, project", { type: "project" as const }, "2099-01-05T13:00:00+07:00"],
        ["an anchor near the limit, nonproject", {}, "9998-11-01T00:00:00Z"],
        ["an anchor near the limit, project", { type: "project" as const }, "9998-11-01T00:00:00Z"],
        ["the last accepted anchor (limit minus 400 days), nonproject", {}, new Date(LAST_ACCEPTED_ANCHOR_MS).toISOString()],
        ["the last accepted anchor (limit minus 400 days), project", { type: "project" as const }, new Date(LAST_ACCEPTED_ANCHOR_MS).toISOString()],
    ])("F1, F2: %s gives 200 and the whole answer parses with the shared schema", async (_label, overrides, startAt) => {
        const ticket = await insertTicket(rina, category, overrides);

        const res = await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent(startAt)}`, tokens.admin);

        expect(res.status).toBe(200);
        const parsed = ResponseTicketTargetSuggestionSchema.safeParse(await dataOf(res));
        expect(parsed.success).toBe(true);
    });

    test("403 for a Requester", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("GET", `/${ticket.number}/target-suggestion?priority=high&start_at=${encodeURIComponent(START)}`, tokens.rina)).status).toBe(403);
    });
});

describe("the Requester after the assignment (S2 guard, BR17)", () => {
    test("AC54, AC55: an edit and a cancel of an assigned new ticket give 409 INVALID_STATUS_TRANSITION", async () => {
        const ticket = await assignedTicket();

        const edit = await call("PATCH", `/${ticket.number}`, tokens.rina, { title: "T", type: "incident", category_id: category.id, description: "D", version: 2 });
        const cancel = await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 2 });

        expect([edit.status, cancel.status]).toEqual([409, 409]);
        expect((await errorOf(edit)).code).toBe("INVALID_STATUS_TRANSITION");
        expect((await errorOf(cancel)).code).toBe("INVALID_STATUS_TRANSITION");
        expect(await stored(ticket.number)).toMatchObject({ title: "Fixture ticket", status: "new", version: 2 });
    });

    test("AC56: a stale version after the assignment gives STALE_VERSION", async () => {
        const ticket = await assignedTicket();

        const res = await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 1 });

        expect((await errorOf(res)).code).toBe("STALE_VERSION");
    });

    test("AC58: an unassigned ticket still edits and cancels", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await call("PATCH", `/${ticket.number}`, tokens.rina, { title: "Edited", type: "incident", category_id: category.id, description: "D", version: 1 })).status).toBe(200);
        expect((await call("POST", `/${ticket.number}/cancel`, tokens.rina, { version: 2 })).status).toBe(200);
    });

    test("BR17: the detail of an assigned ticket shows the Requester the priority, the target, the staff, and no edit or cancel", async () => {
        const ticket = await assignedTicket();

        const data = await dataOf(await call("GET", `/${ticket.number}`, tokens.rina));

        // S3 reply and remove stay: only edit and cancel end with the assignment.
        expect(data).toMatchObject({ assignee: { name: "Staff One" }, priority: "high", allowed_actions: ["reply", "remove"] });
        expect(data.target_at).not.toBeNull();
    });
});

describe("the reader gate scope and the missing routes", () => {
    test("AC64: a missing number gives 404 for the IT Admin", async () => {
        expect((await call("GET", "/999999999", tokens.admin)).status).toBe(404);
    });

    test("AB18: the Requester gets 404 for another person's ticket and history; the IT Admin gets 200", async () => {
        const theirs = await insertTicket(dani, category);

        expect((await call("GET", `/${theirs.number}`, tokens.rina)).status).toBe(404);
        expect((await call("GET", `/${theirs.number}/changes`, tokens.rina)).status).toBe(404);
        expect((await call("GET", `/${theirs.number}`, tokens.admin)).status).toBe(200);
        expect((await call("GET", `/${theirs.number}/changes`, tokens.admin)).status).toBe(200);
    });

    test("the detail shows the IT Admin its own actions and the Requester none after the assignment", async () => {
        const ticket = await assignedTicket();

        expect((await dataOf(await call("GET", `/${ticket.number}`, tokens.admin))).allowed_actions).toEqual(["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers"]);
    });

    test.each([
        ["DELETE", ""], ["DELETE", "/assignee"], ["PATCH", "/assignee"], ["POST", "/unassign"], ["POST", "/remove-assignee"],
    ])("AC62: %s /:number%s gives 404 and changes nothing", async (method, suffix) => {
        const ticket = await assignedTicket();

        const res = await call(method, `/${ticket.number}${suffix}`, tokens.admin, { version: 2 });

        expect(res.status).toBe(404);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: assignable.person.id, version: 2 });
    });

    test.each(["assign", "reassign", "reject", "change-type", "change-priority"])("AB14: 413 above 32 KiB on /%s", async (action) => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/${action}`, tokens.admin, { ...assignBody(), reason: "x", pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, version: 1 });
    });
});

// ---- RBAC: one person holds the keys of several presets (README BR7, AC9, AB2) ----

describe("the union of keys of one person (BR7)", () => {
    const tokenFor = async (person: TestPerson, permissions: string[]) =>
        (await createSessionToken({ sub: person.sub, email: emails("rina"), permissions })).accessToken;

    test("AC9: a person that holds ticket:create and ticket:work creates a ticket with 201", async () => {
        const eka = await createPerson(PREFIX, "eka-union", { name: "Eka", keys: { requester: true, it_staff: true } });
        const token = await tokenFor(eka, [...new Set([...PRESET_REQUESTER, ...PRESET_IT_STAFF])]);

        const res = await createAs(token)(createBody(category.id));

        expect(res.status).toBe(201);
        expect(await prisma.ticket.count({ where: { requester_id: eka.person.id } })).toBe(1);
    });

    test("AB2: a person that holds the Requester and the IT Admin preset creates a ticket and assigns another ticket", async () => {
        const mix = await createPerson(PREFIX, "mix", { name: "Mix", keys: { requester: true, it_admin: true } });
        const token = await tokenFor(mix, [...new Set([...PRESET_REQUESTER, ...PRESET_IT_ADMIN])]);
        const other = await insertTicket(rina, category);

        const created = await createAs(token)(createBody(category.id));
        const assigned = await call("POST", `/${other.number}/assign`, token, assignBody());

        expect(created.status).toBe(201);
        expect(assigned.status).toBe(200);
        expect(await stored(other.number)).toMatchObject({ assignee_id: assignable.person.id, version: 2 });
    });
});

describe("the helpers of a ticket on the routes (AC93 to AC99, AC102, AC106, AB19, AB23, AB24)", () => {
    let adi: TestPerson;
    let bima: TestPerson;
    let adiToken: string;
    const helperRows = async (number: number) =>
        (await prisma.ticketHelper.findMany({ where: { ticket_number: number }, select: { person_id: true } })).map((row) => row.person_id).sort();

    beforeAll(async () => {
        adi = await createPerson(PREFIX, "adi", { name: "Adi", keys: staffKeys });
        bima = await createPerson(PREFIX, "bima", { name: "Bima", keys: staffKeys });
        adiToken = (await createSessionToken({ sub: adi.sub, email: `${PREFIX}adi@test.local`, permissions: [...PRESET_IT_STAFF] })).accessToken;
    });

    test("AB19 and the gate: a Requester, IT Staff, and a missing token cannot send helper_ids on the three writes (401, 403)", async () => {
        const ticket = await insertTicket(rina, category);
        const writes: Request[] = [
            ["assign", "POST", `/${ticket.number}/assign`, assignBody({ helper_ids: [adi.person.id] })],
            ["reassign", "POST", `/${ticket.number}/reassign`, { assignee_id: assignable.person.id, helper_ids: [adi.person.id], version: 1 }],
            ["change-priority", "POST", `/${ticket.number}/change-priority`, { helper_ids: [adi.person.id], version: 1 }],
        ];
        for (const [name, method, path, body] of writes) {
            expect((await call(method, path, undefined, body)).status, `${name} without a token`).toBe(401);
            expect((await call(method, path, tokens.rina, body)).status, `${name} as a Requester`).toBe(403);
            expect((await call(method, path, tokens.staff, body)).status, `${name} as IT Staff`).toBe(403);
        }
        expect(await helperRows(ticket.number)).toEqual([]);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, version: 1 });
    });

    test("AC93 and AC102: assign with helpers answers 200 with the helpers by name, the Requester reads them, and one UPDATE row is written", async () => {
        const ticket = await insertTicket(rina, category);

        const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ helper_ids: [bima.person.id, adi.person.id] }));

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseTicketSchema.safeParse(data).success).toBe(true);
        expect(data.helpers).toEqual([{ id: adi.person.id, name: "Adi" }, { id: bima.person.id, name: "Bima" }]);
        expect(data.viewer_relation).toBe("none");
        expect(await helperRows(ticket.number)).toEqual([adi.person.id, bima.person.id].sort());
        const detail = await dataOf(await call("GET", `/${ticket.number}`, tokens.rina));
        expect(detail).toMatchObject({ viewer_relation: "requester", helpers: [{ name: "Adi" }, { name: "Bima" }] });
        expect(await adminRows()).toHaveLength(1);
    });

    test("AC94 and AB24: a non-IT helper, the PIC as helper, and a repeated id give 422 on helper_ids and save nothing", async () => {
        const ticket = await insertTicket(rina, category);
        const lists = [[dani.person.id], [assignable.person.id], [adi.person.id, adi.person.id.toUpperCase()]];

        for (const helperIds of lists) {
            const res = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ helper_ids: helperIds }));

            expect(res.status).toBe(422);
            expect(await pathsOf(res)).toEqual(["helper_ids"]);
        }
        expect(await helperRows(ticket.number)).toEqual([]);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, version: 1 });
        expect(await adminRows()).toHaveLength(0);
    });

    test("S22: 100 helper ids pass the shape check and 101 give 422 before any lookup", async () => {
        const ticket = await insertTicket(rina, category);
        const make = (count: number) => Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);

        const over = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ helper_ids: make(101) }));
        const exactly = await call("POST", `/${ticket.number}/assign`, tokens.admin, assignBody({ helper_ids: make(100) }));

        expect(over.status).toBe(422);
        expect(await pathsOf(over)).toEqual(["helper_ids"]);
        // 100 unknown people: the shape is fine and the service refuses them, still as 422 on helper_ids.
        expect(exactly.status).toBe(422);
        const details = (await errorOf(exactly)).details ?? [];
        expect(details.map((detail) => String(detail.path[0]))).toEqual(["helper_ids"]);
        expect(details[0]?.message).toBe("Pendamping tidak valid");
    });

    test("AC98 and AC105: change priority with helper_ids alone replaces the helpers; the activity subject names the part", async () => {
        const ticket = await assignedTicket({ status: "in_progress", version: 3 });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: adi.person.id } });

        const res = await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { helper_ids: [bima.person.id], version: 3 });

        expect(res.status).toBe(200);
        expect((await dataOf(res)).helpers).toEqual([{ id: bima.person.id, name: "Bima" }]);
        expect(await helperRows(ticket.number)).toEqual([bima.person.id]);
        expect((await adminRows()).map((row) => row.description)).toEqual([`Ubah pendamping tiket TKT-${ticket.number}`]);
        const changes = await dataOf(await call("GET", `/${ticket.number}/changes`, tokens.admin));
        expect(changes.items.at(-1)).toMatchObject({
            type: "reprioritized", before: { helpers: [{ name: "Adi" }] }, after: { helpers: [{ name: "Bima" }] },
        });
    });

    test("N7: the activity subject names priority and helpers, then priority, schedule, and helpers", async () => {
        const ticket = await assignedTicket({ status: "in_progress", version: 3 });

        const responses = [
            await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "low", helper_ids: [adi.person.id], version: 3 }),
            await call("POST", `/${ticket.number}/change-priority`, tokens.admin, { priority: "medium", target_at: "2099-01-07T08:00:00.000Z", helper_ids: [bima.person.id], version: 4 }),
        ];

        expect(responses.map((res) => res.status)).toEqual([200, 200]);
        const texts = (await adminRows()).sort((a, b) => a.id - b.id).map((row) => row.description);
        expect(texts).toEqual([
            `Ubah prioritas dan pendamping tiket TKT-${ticket.number}`,
            `Ubah prioritas, jadwal, dan pendamping tiket TKT-${ticket.number}`,
        ]);
    });

    test("AC98: helper_ids on a resolved ticket gives 409, and an empty body keeps its own 422 message", async () => {
        const resolved = await assignedTicket({ status: "resolved", version: 4 });
        const live = await assignedTicket({ status: "in_progress", version: 3 });

        const refused = await call("POST", `/${resolved.number}/change-priority`, tokens.admin, { helper_ids: [], version: 4 });
        const empty = await call("POST", `/${live.number}/change-priority`, tokens.admin, { version: 3 });

        expect(refused.status).toBe(409);
        expect((await errorOf(refused)).code).toBe("INVALID_STATUS_TRANSITION");
        expect(empty.status).toBe(422);
        expect((await errorOf(empty)).details?.[0]?.message).toBe("Isi prioritas, target, waktu mulai, atau pendamping");
    });

    test("AC99: reassign keeps the helpers minus the new PIC; a list with the new PIC gives 422", async () => {
        const next = await createPerson(PREFIX, "next", { name: "Next", keys: staffKeys });
        const ticket = await assignedTicket({ status: "new", version: 2 });
        await prisma.ticketHelper.createMany({ data: [adi, next].map((helper) => ({ ticket_number: ticket.number, person_id: helper.person.id })) });

        const refused = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: next.person.id, helper_ids: [next.person.id], version: 2 });
        const res = await call("POST", `/${ticket.number}/reassign`, tokens.admin, { assignee_id: next.person.id, version: 2 });

        expect(refused.status).toBe(422);
        expect(await pathsOf(refused)).toEqual(["helper_ids"]);
        expect(res.status).toBe(200);
        expect((await dataOf(res)).helpers).toEqual([{ id: adi.person.id, name: "Adi" }]);
        expect(await helperRows(ticket.number)).toEqual([adi.person.id]);
    });

    test("AC95, AC96, AB23: a helper reads the detail and the history with the reply action only; another IT Staff gets 404 on both", async () => {
        const ticket = await assignedTicket({ status: "in_progress", version: 3 });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: adi.person.id } });

        const detail = await call("GET", `/${ticket.number}`, adiToken);
        const changes = await call("GET", `/${ticket.number}/changes`, adiToken);
        const outsider = await call("GET", `/${ticket.number}`, tokens.staff);
        const outsiderChanges = await call("GET", `/${ticket.number}/changes`, tokens.staff);

        expect(detail.status).toBe(200);
        expect(await dataOf(detail)).toMatchObject({ viewer_relation: "helper", allowed_actions: ["reply"], helpers: [{ name: "Adi" }] });
        expect(changes.status).toBe(200);
        expect(ResponseTicketChangeListSchema.safeParse(await dataOf(changes)).success).toBe(true);
        expect(outsider.status).toBe(404);
        expect(outsiderChanges.status).toBe(404);
    });

    test("AC106: the queue item lists the helpers, and the assignee_id filter finds the ticket by a helper", async () => {
        const ticket = await assignedTicket({ status: "in_progress", version: 3 });
        await insertTicket(rina, category, { assignee_id: assignable.person.id, priority: "high", target_at: new Date(FUTURE), version: 2, title: "Without helper" });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: adi.person.id } });

        const byHelper = await dataOf(await call("GET", `/assignments?view=assigned&assignee_id=${adi.person.id}`, tokens.admin));
        const all = await dataOf(await call("GET", "/assignments?view=assigned", tokens.admin));

        expect(ResponseTicketAssignmentListSchema.safeParse(byHelper).success).toBe(true);
        expect(byHelper.items.map((item: { number: number }) => item.number)).toEqual([ticket.number]);
        expect(byHelper.items[0].helpers).toEqual([{ id: adi.person.id, name: "Adi" }]);
        expect(all.items.every((item: { helpers: unknown[] }) => Array.isArray(item.helpers))).toBe(true);
    });
});
