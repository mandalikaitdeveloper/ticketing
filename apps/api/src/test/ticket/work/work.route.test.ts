import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ResponseTicketListSchema, ResponseTicketSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { ResponseTicketReplyCreateSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { ResponseTicketWorklistSchema, ResponseTicketWorkResultSchema } from "../../../modules/application/ticket/work/work.schema.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { createSessionToken } from "../../helpers/session.js";
import { cleanupTickets, createPerson, exeBytes, insertAttachment, insertReply, insertTicket, multipartBody, pdfBytes, pngBytes, presetKeys, seedCategory, type TestPerson } from "../ticket.fixture.js";

// S6 T17: the routes, gates, and activity log of the work endpoints (AC1 to AC70, AB1 to AB17). Prefix `twr-`.
const PREFIX = "twr-";
const BASE = "/api/app/tickets";
const P = PERMISSIONS.ticketing;

type Who = "rina" | "dani" | "s1" | "s2" | "eka" | "a1" | "a2" | "z" | "norole" | "lost";
const tokens = {} as Record<Who, string>;
const people = {} as Record<Who, TestPerson>;
const emails = (who: Who) => `${PREFIX}${who}@test.local`;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

// Fixed dates (the route has no test clock): the grace period of `PAST` ended long ago, and `FUTURE` ends in 2099.
const PAST = new Date("2020-01-08T03:00:00.000Z");
const FUTURE = new Date("2099-01-08T03:00:00.000Z");

const call = (method: string, path: string, token?: string, body?: unknown) =>
    app.request(`${BASE}${path}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body instanceof FormData || body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
    });
const dataOf = async (res: Response) => (await res.json()).data;
const errorOf = async (res: Response) => (await res.json()) as { code: string; details?: { path: unknown[] }[] };
const form = (version: number, body = "Isi teks", files: Parameters<typeof multipartBody>[1] = [], extra: Record<string, string> = {}) =>
    multipartBody({ body, version, idempotency_key: crypto.randomUUID(), ...extra }, files);

beforeAll(async () => {
    const spec: Record<Who, { keys: string[]; person: Parameters<typeof createPerson>[2]; system?: boolean }> = {
        rina: { keys: presetKeys({ requester: true }), person: { name: "Rina", departmentSlug: `${PREFIX}gudang` } },
        dani: { keys: presetKeys({ requester: true }), person: { name: "Dani", departmentSlug: `${PREFIX}gudang` } },
        s1: { keys: presetKeys({ it_staff: true }), person: { name: "S1", keys: { it_staff: true } } },
        s2: { keys: presetKeys({ it_staff: true }), person: { name: "S2", keys: { it_staff: true } } },
        eka: { keys: presetKeys({ requester: true, it_staff: true }), person: { name: "Eka", keys: { requester: true, it_staff: true } } },
        a1: { keys: presetKeys({ it_admin: true }), person: { name: "A1", keys: { it_admin: true } } },
        a2: { keys: presetKeys({ it_admin: true, it_staff: true }), person: { name: "A2", keys: { it_admin: true, it_staff: true } } },
        z: { keys: [], person: { name: "Z", isSystem: true, keys: {} }, system: true },
        norole: { keys: [P.activityLogRead], person: { name: "NoRole", keys: {} } },
        lost: { keys: [], person: { name: "Lost", keys: {} } },
    };
    for (const [who, item] of Object.entries(spec) as [Who, (typeof spec)[Who]][]) {
        people[who] = await createPerson(PREFIX, who, item.person);
        tokens[who] = (await createSessionToken({ sub: people[who].sub, email: emails(who), permissions: item.keys, is_system: item.system ?? false })).accessToken;
    }
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await prisma.ticketAttachmentLink.deleteMany({ where: { attachment: { ticket: { requester: { sub: { startsWith: PREFIX } } } } } });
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

const assigned = (to: Who, overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(people.rina, category, { assignee_id: people[to].person.id, status: "in_progress", version: 3, ...overrides });
const resolved = (to: Who, closeAt: Date, overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(people.rina, category, {
        assignee_id: people[to].person.id, status: "resolved", version: 7, resolved_at: new Date(closeAt.getTime() - 7 * 86_400_000), close_allowed_at: closeAt, ...overrides,
    });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const logs = (who: Who, activity: "UPDATE" | "CREATE") => prisma.loggingActivity.count({ where: { email: emails(who), activity } });

describe("401: every new endpoint needs a session", () => {
    test.each([
        ["GET", "/worklist"], ["POST", "/1/start"], ["POST", "/1/request-info"], ["POST", "/1/resolve"], ["POST", "/1/reopen"], ["POST", "/1/close"],
    ])("%s %s gives 401 with no token", async (method, path) => {
        expect((await call(method, path)).status).toBe(401);
    });
});

describe("a helper on the work routes (AC95, AC100, AB22)", () => {
    test("AB22: a helper with the work and close keys gets 404 on the five work endpoints, and nothing changes", async () => {
        const live = await assigned("s1", { status: "in_progress", version: 3 });
        const fresh = await assigned("s1", { status: "new", version: 2 });
        const done = await resolved("s1", PAST);
        const waiting = await assigned("s1", { status: "waiting_requester", version: 4, waiting_since: new Date("2020-01-01T03:00:00.000Z") });
        for (const ticket of [live, fresh, done, waiting]) await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: people.s2.person.id } });

        const results = [
            await call("POST", `/${fresh.number}/start`, tokens.s2, { version: 2 }),
            await call("POST", `/${live.number}/request-info`, tokens.s2, form(3)),
            await call("POST", `/${live.number}/resolve`, tokens.s2, form(3)),
            await call("POST", `/${done.number}/close`, tokens.s2, { version: 7 }),
            await call("POST", `/${waiting.number}/close-without-response`, tokens.s2, { reason: "Tidak ada jawaban", version: 4 }),
        ];

        for (const res of results) {
            expect(res.status).toBe(404);
            expect((await errorOf(res)).code).toBe("TICKET_NOT_FOUND");
        }
        expect(await stored(fresh.number)).toMatchObject({ status: "new", version: 2 });
        expect(await stored(live.number)).toMatchObject({ status: "in_progress", version: 3 });
        expect(await stored(done.number)).toMatchObject({ status: "resolved", version: 7 });
        expect(await stored(waiting.number)).toMatchObject({ status: "waiting_requester", version: 4 });
        expect(await logs("s2", "UPDATE")).toBe(0);
    });

    test("AC100: the worklist of a helper lists the ticket with role helper and the reply action only; the PIC sees role pic", async () => {
        const ticket = await assigned("s1", { title: "Tim" });
        await prisma.ticketHelper.create({ data: { ticket_number: ticket.number, person_id: people.s2.person.id } });

        const asHelper = await dataOf(await call("GET", "/worklist", tokens.s2));
        const asPic = await dataOf(await call("GET", "/worklist", tokens.s1));

        expect(ResponseTicketWorklistSchema.safeParse(asHelper).success).toBe(true);
        expect(asHelper.items).toMatchObject([{ title: "Tim", role: "helper", allowed_actions: ["reply"] }]);
        expect(asPic.items).toMatchObject([{ title: "Tim", role: "pic" }]);
    });
});

describe("GET /worklist (AC1, AC3, AC5)", () => {
    test("AC1: S1 gets the tabs in the shared schema; the ticket of S2 shows in no tab", async () => {
        const mine = await assigned("s1", { title: "Mine" });
        await assigned("s2", { title: "Theirs" });
        await resolved("s1", PAST, { title: "To close" });

        const active = await call("GET", "/worklist", tokens.s1);
        const toClose = await call("GET", "/worklist?tab=to_close", tokens.s1);

        expect(active.status).toBe(200);
        const activeData = ResponseTicketWorklistSchema.parse(await dataOf(active));
        expect(activeData.items.map((item) => item.number)).toEqual([mine.number]);
        expect(ResponseTicketWorklistSchema.parse(await dataOf(toClose)).items.map((item) => item.title)).toEqual(["To close"]);
    });

    test.each(["rina", "a1", "z", "norole", "lost", "dani"] as const)("AC3: %s gets 403", async (who) => {
        expect((await call("GET", "/worklist", tokens[who])).status).toBe(403);
    });

    test.each(["s1", "eka", "a2"] as const)("AC3: %s (a real IT Staff key) gets 200", async (who) => {
        expect((await call("GET", "/worklist", tokens[who])).status).toBe(200);
    });

    test.each(["?take=10000", "?take=101", "?page=0", "?bogus=1", "?tab=nope", "?tab=to_close&status=resolved", "?tab=active&status=closed"])("AC5: %s gives 422", async (query) => {
        expect((await call("GET", `/worklist${query}`, tokens.s1)).status).toBe(422);
    });

    test("the literal `worklist` never reaches the ticket lookup", async () => {
        const res = await call("GET", "/worklist", tokens.s1);

        expect((await dataOf(res)).items).toBeArray();
    });
});

describe("the reader routes admit the IT roles with a scope (AC7, AC8, AC9)", () => {
    test("AC7: S1 gets 404 on the detail, the history, the thread, and the file link of a ticket of S2", async () => {
        const theirs = await assigned("s2");

        const responses = [
            await call("GET", `/${theirs.number}`, tokens.s1),
            await call("GET", `/${theirs.number}/changes`, tokens.s1),
            await call("GET", `/${theirs.number}/replies`, tokens.s1),
            await call("POST", `/${theirs.number}/attachments/${crypto.randomUUID()}/links`, tokens.s1),
        ];

        expect(responses.map((res) => res.status)).toEqual([404, 404, 404, 404]);
        const missing = await call("GET", "/999999999", tokens.s1);
        expect(await errorOf(responses[0]!)).toMatchObject({ code: "TICKET_NOT_FOUND" });
        expect((await errorOf(missing)).code).toBe("TICKET_NOT_FOUND");
    });

    test("S1 reads the detail, the history, and the thread of the own assigned ticket", async () => {
        const mine = await assigned("s1");

        const detail = await call("GET", `/${mine.number}`, tokens.s1);

        expect(ResponseTicketSchema.parse(await dataOf(detail))).toMatchObject({ number: mine.number, allowed_actions: ["reply", "request_info", "resolve"] });
        expect((await call("GET", `/${mine.number}/changes`, tokens.s1)).status).toBe(200);
        expect((await call("GET", `/${mine.number}/replies`, tokens.s1)).status).toBe(200);
    });

    test("AC9: A1 reads any ticket, and Z (is_system) too", async () => {
        const open = await insertTicket(people.rina, category);

        expect((await call("GET", `/${open.number}`, tokens.a1)).status).toBe(200);
        expect((await call("GET", `/${open.number}`, tokens.z)).status).toBe(200);
    });

    test("a person with no role key and a person that lost the keys get 403 on every reader route", async () => {
        const open = await insertTicket(people.rina, category);

        for (const who of ["norole", "lost"] as const) {
            expect((await call("GET", `/${open.number}`, tokens[who])).status).toBe(403);
            expect((await call("GET", `/${open.number}/changes`, tokens[who])).status).toBe(403);
            expect((await call("GET", `/${open.number}/replies`, tokens[who])).status).toBe(403);
        }
    });

    test("the list of own requests follows `ticket:read-own`: 403 for S1, 200 for Eka who also holds the Requester preset (AC13)", async () => {
        expect((await call("GET", "", tokens.s1)).status).toBe(403);
        expect((await call("GET", "", tokens.eka)).status).toBe(200);
    });

    // reply AC36: S1 (assignee), A1, and Z ask for the link; an IT Staff that is not the assignee gets 404.
    test("reply AC36: the assignee, A1, and Z (is_system) get a link; another IT Staff gets 404 and no link row", async () => {
        const mine = await assigned("s1");
        const file = await insertAttachment(mine, { kind: "png", name: "foto.png" });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        for (const who of ["s1", "a1", "z"] as const) {
            const res = await call("POST", `/${mine.number}/attachments/${file.id}/links`, tokens[who]);
            expect({ who, status: res.status }).toEqual({ who, status: 201 });
        }
        expect(await prisma.ticketAttachmentLink.count({ where: { attachment_id: file.id } })).toBe(3);

        expect((await call("POST", `/${mine.number}/attachments/${file.id}/links`, tokens.s2)).status).toBe(404);
        expect(await prisma.ticketAttachmentLink.count({ where: { attachment_id: file.id } })).toBe(3);
    });

    test("rbac AC4: Eka (read-own and read-assigned) lists the own tickets at GET /tickets and the assigned tickets at GET /worklist", async () => {
        const own = await insertTicket(people.eka, category, { title: "Own of Eka" });
        const given = await assigned("eka", { title: "Assigned to Eka" });

        const list = (await dataOf(await call("GET", "", tokens.eka))).items.map((item: { number: number }) => item.number);
        const worklist = (await dataOf(await call("GET", "/worklist", tokens.eka))).items.map((item: { number: number }) => item.number);

        expect(list).toContain(own.number);
        expect(list).not.toContain(given.number);
        expect(worklist).toContain(given.number);
        expect(worklist).not.toContain(own.number);
    });

    // rbac AC5: a holder of reply-own and reply-all replies on the ticket of Rina; reply-own alone gets 404 there.
    test("rbac AC5: a person with reply-own and reply-all replies on a ticket of Rina (201); Dani with reply-own only gets 404", async () => {
        const both = await createPerson(PREFIX, "both", { name: "Both", keys: { requester: true } });
        const token = (await createSessionToken({
            sub: both.sub, email: `${PREFIX}both@test.local`, permissions: [...presetKeys({ requester: true }), P.ticketReplyAll, P.ticketReadAll],
        })).accessToken;
        const open = await insertTicket(people.rina, category);

        expect((await call("POST", `/${open.number}/replies`, tokens.dani, form(1))).status).toBe(404);
        const res = await call("POST", `/${open.number}/replies`, token, form(1, "Dari pemegang dua kunci"));

        expect(res.status).toBe(201);
        expect(await prisma.ticketReply.count({ where: { ticket_number: open.number } })).toBe(1);
    });

    test("a link of a file of the assigned ticket works for the assignee (AC24 to AC26 reader gate)", async () => {
        const mine = await assigned("s1");
        const file = await insertAttachment(mine, { kind: "png", name: "foto.png" });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        const res = await call("POST", `/${mine.number}/attachments/${file.id}/links`, tokens.s1);

        expect(res.status).toBe(201);
        expect(res.headers.get("cache-control")).toBe("no-store");
    });
});

describe("POST /:number/start (AC10, AC11, AC13, AC14, AB4, AB8)", () => {
    test("AC10: S1 starts: 200, in the shared schema, one UPDATE row", async () => {
        const ticket = await assigned("s1", { status: "new", version: 2 });

        const res = await call("POST", `/${ticket.number}/start`, tokens.s1, { version: 2 });

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(res))).toMatchObject({ status: "in_progress", version: 3 });
        expect(await logs("s1", "UPDATE")).toBe(1);
    });

    test("AC11: S2 gets 404, A1 gets 403, Rina gets 403; no activity row; the status stays", async () => {
        const ticket = await assigned("s1", { status: "new" });

        expect((await call("POST", `/${ticket.number}/start`, tokens.s2, { version: 3 })).status).toBe(404);
        expect((await call("POST", `/${ticket.number}/start`, tokens.a1, { version: 3 })).status).toBe(403);
        expect((await call("POST", `/${ticket.number}/start`, tokens.rina, { version: 3 })).status).toBe(403);
        expect((await stored(ticket.number)).status).toBe("new");
        expect(await prisma.loggingActivity.count({ where: { email: { startsWith: PREFIX }, activity: "UPDATE" } })).toBe(0);
    });

    // rbac AC10, BR8: `ticket:work` is an actor key, so the is_system bypass does not grant it.
    test("rbac AC10, BR8: Z (is_system, no key) gets 403 on start, the status stays, and no activity row exists", async () => {
        const ticket = await assigned("s1", { status: "new" });

        const res = await call("POST", `/${ticket.number}/start`, tokens.z, { version: 3 });

        expect(res.status).toBe(403);
        expect((await stored(ticket.number)).status).toBe("new");
        expect(await logs("z", "UPDATE")).toBe(0);
    });

    test("AC13: Eka starts a ticket assigned to Eka", async () => {
        const ticket = await insertTicket(people.rina, category, { assignee_id: people.eka.person.id });

        expect((await call("POST", `/${ticket.number}/start`, tokens.eka, { version: 1 })).status).toBe(200);
    });

    test("AC14, AB17: a session that lost the IT Staff key gets 403 at once and the status stays `new`", async () => {
        const ticket = await insertTicket(people.rina, category, { assignee_id: people.s1.person.id });

        expect((await call("POST", `/${ticket.number}/start`, tokens.lost, { version: 1 })).status).toBe(403);
        expect((await stored(ticket.number)).status).toBe("new");
    });

    test("AB4: the role check runs before the ticket lookup: Rina gets 403 for a number that does not exist", async () => {
        expect((await call("POST", "/999999999/start", tokens.rina, { version: 1 })).status).toBe(403);
        expect((await call("POST", "/999999999/start", tokens.s1, { version: 1 })).status).toBe(404);
    });

    test("AB8: a body with `status`, `assignee_id`, or any other key gives 422; a missing or wrong version gives 422", async () => {
        const ticket = await assigned("s1", { status: "new" });

        for (const body of [{ version: 3, status: "closed" }, { version: 3, assignee_id: people.s1.person.id }, { version: 3, target_at: "2099-01-01T00:00:00Z" }, {}, { version: "x" }, { version: 0 }]) {
            expect((await call("POST", `/${ticket.number}/start`, tokens.s1, body)).status).toBe(422);
        }
        expect((await stored(ticket.number)).status).toBe("new");
    });

    test("S06: a JSON body over 32 KiB gives 413", async () => {
        const ticket = await assigned("s1", { status: "new" });

        const res = await call("POST", `/${ticket.number}/start`, tokens.s1, { version: 3, pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
    });

    test("a stale version gives 409 STALE_VERSION and no activity row", async () => {
        const ticket = await assigned("s1", { status: "new", version: 5 });

        const res = await call("POST", `/${ticket.number}/start`, tokens.s1, { version: 4 });

        expect([res.status, (await errorOf(res)).code]).toEqual([409, "STALE_VERSION"]);
        expect(await logs("s1", "UPDATE")).toBe(0);
    });
});

describe("the three text endpoints (AC16, AC17, AC19, AC21, AC22, AC24, AC25)", () => {
    test("AC16, AC19: S1 asks and then resolves: 200 in the shared result schema; a replay writes no second activity row", async () => {
        const ticket = await assigned("s1");
        const ask = form(3, "Nomor seri?");

        const res = await call("POST", `/${ticket.number}/request-info`, tokens.s1, ask);
        expect(res.status).toBe(200);
        expect(ResponseTicketWorkResultSchema.parse(await dataOf(res))).toMatchObject({ status: "waiting_requester", replayed: false });
        expect(await logs("s1", "UPDATE")).toBe(1);

        await call("POST", `/${ticket.number}/request-info`, tokens.s1, ask);
        expect(await logs("s1", "UPDATE")).toBe(1);

        const back = await insertTicket(people.rina, category, { assignee_id: people.s1.person.id, status: "in_progress", version: 3 });
        const done = await call("POST", `/${back.number}/resolve`, tokens.s1, form(3, "Beres"));
        expect(done.status).toBe(200);
        expect(ResponseTicketWorkResultSchema.parse(await dataOf(done))).toMatchObject({ status: "resolved", replayed: false, solution: { body: "Beres" } });
    });

    test.each([
        ["blank text", { body: "   " }, "body"],
        ["2001 characters", { body: "a".repeat(2001) }, "body"],
        ["a bad key", { idempotency_key: "not-a-uuid" }, "idempotency_key"],
    ])("AC17, AC19: %s gives 422 on the field", async (_label, extra, field) => {
        const ticket = await assigned("s1");
        const body = multipartBody({ body: "Teks", version: 3, idempotency_key: crypto.randomUUID(), ...extra });

        const res = await call("POST", `/${ticket.number}/resolve`, tokens.s1, body);

        expect(res.status).toBe(422);
        expect((await errorOf(res)).details?.some((item) => item.path.includes(field))).toBe(true);
    });

    test("AB8: an authority part (`status`, `sender_role`, `kind`, `resolved_at`) gives 422", async () => {
        const ticket = await assigned("s1");

        for (const part of ["status", "sender_role", "kind", "resolved_at", "first_responded_at", "assignee_id", "target_at"]) {
            const res = await call("POST", `/${ticket.number}/resolve`, tokens.s1, form(3, "Teks", [], { [part]: "x" }));
            expect([part, res.status]).toEqual([part, 422]);
        }
        expect((await stored(ticket.number)).status).toBe("in_progress");
    });

    test("AB8: an authority part on request-info and reopen gives 422, and no reply, no status change, no file", async () => {
        const live = await assigned("s1");
        const done = await resolved("s1", FUTURE);

        for (const part of ["status", "sender_role", "kind", "resolved_at", "first_responded_at", "assignee_id", "target_at"]) {
            const ask = await call("POST", `/${live.number}/request-info`, tokens.s1, form(3, "Teks", [], { [part]: "x" }));
            const again = await call("POST", `/${done.number}/reopen`, tokens.rina, form(7, "Teks", [], { [part]: "x" }));
            expect([part, ask.status, again.status]).toEqual([part, 422, 422]);
        }
        expect(await stored(live.number)).toMatchObject({ status: "in_progress", version: 3 });
        expect(await stored(done.number)).toMatchObject({ status: "resolved", version: 7 });
        expect(await prisma.ticketReply.count({ where: { ticket_number: { in: [live.number, done.number] } } })).toBe(0);
        expect(fake.puts).toEqual([]);
    });

    test("AC21, AC22: Rina reopens a resolved ticket (200); Dani gets 404; S1 and A1 get 403", async () => {
        const ticket = await resolved("s1", FUTURE);

        expect((await call("POST", `/${ticket.number}/reopen`, tokens.dani, form(7))).status).toBe(404);
        expect((await call("POST", `/${ticket.number}/reopen`, tokens.s1, form(7))).status).toBe(403);
        expect((await call("POST", `/${ticket.number}/reopen`, tokens.a1, form(7))).status).toBe(403);
        const res = await call("POST", `/${ticket.number}/reopen`, tokens.rina, form(7, "Masih bermasalah"));
        expect(res.status).toBe(200);
        expect(ResponseTicketWorkResultSchema.parse(await dataOf(res))).toMatchObject({ status: "in_progress", resolved_at: null, close_allowed_at: null });
    });

    test("AC22, AB2: S2 gets 404 and A1 gets 403 on request-info and resolve of the ticket of S1", async () => {
        const ticket = await assigned("s1");

        for (const action of ["request-info", "resolve"]) {
            expect((await call("POST", `/${ticket.number}/${action}`, tokens.s2, form(3))).status).toBe(404);
            expect((await call("POST", `/${ticket.number}/${action}`, tokens.a1, form(3))).status).toBe(403);
            expect((await call("POST", `/${ticket.number}/${action}`, tokens.rina, form(3))).status).toBe(403);
        }
    });

    test("AC24: four files give 422, and a file of 5 MiB + 1 byte gives 413, before any storage put", async () => {
        const ticket = await assigned("s1");
        const four = [1, 2, 3, 4].map((index) => ({ name: `f${index}.png`, bytes: pngBytes() }));

        expect((await call("POST", `/${ticket.number}/resolve`, tokens.s1, form(3, "Teks", four))).status).toBe(422);
        expect((await call("POST", `/${ticket.number}/resolve`, tokens.s1, form(3, "Teks", [{ name: "big.png", bytes: pngBytes(5_242_881) }]))).status).toBe(413);
        expect((await call("POST", `/${ticket.number}/resolve`, tokens.s1, form(3, "Teks", [{ name: "x.png", bytes: exeBytes() }]))).status).toBe(422);
        expect(fake.puts).toEqual([]);
    });

    test("AB16: four files give the same 422 for a missing ticket, a ticket of S2, and an own ticket (the count check is no existence oracle)", async () => {
        const mine = await assigned("s1");
        const theirs = await assigned("s2");
        const four = () => form(3, "Teks", [1, 2, 3, 4].map((index) => ({ name: `f${index}.png`, bytes: pngBytes() })));

        const answers = [
            await call("POST", `/${mine.number}/resolve`, tokens.s1, four()),
            await call("POST", `/${theirs.number}/resolve`, tokens.s1, four()),
            await call("POST", "/999999999/resolve", tokens.s1, four()),
        ];

        expect(answers.map((res) => res.status)).toEqual([422, 422, 422]);
        const bodies = (await Promise.all(answers.map((res) => res.json()))).map((body) => JSON.stringify({ code: body.code, message: body.message, details: body.details }));
        expect(new Set(bodies).size).toBe(1);
        expect(fake.puts).toEqual([]);
    });

    test("AC24, AB16: a body over 16 MiB gives 413 before the parse", async () => {
        const ticket = await assigned("s1");

        const res = await call("POST", `/${ticket.number}/resolve`, tokens.s1, form(3, "Teks", [{ name: "huge.pdf", bytes: pdfBytes(17 * 1024 * 1024) }]));

        expect(res.status).toBe(413);
    });

    test("AC25: Rina reopens with one JPG file", async () => {
        const ticket = await resolved("s1", FUTURE);

        const res = await call("POST", `/${ticket.number}/reopen`, tokens.rina, form(7, "Foto", [{ name: "foto.jpg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) }]));

        expect(res.status).toBe(200);
        expect(fake.puts).toHaveLength(1);
    });

    test("AB4: the role check runs before the ticket lookup on the text routes", async () => {
        for (const action of ["request-info", "resolve"]) {
            expect((await call("POST", `/999999999/${action}`, tokens.rina, form(1))).status).toBe(403);
        }
        expect((await call("POST", "/999999999/reopen", tokens.s1, form(1))).status).toBe(403);
    });
});

describe("the reply post per sender (AC26, AC27, AC29, AC30, AC31)", () => {
    test("AC26: S1 replies with a PDF: 201, sender_role it_staff, and Rina opens the file", async () => {
        const ticket = await assigned("s1");

        const res = await call("POST", `/${ticket.number}/replies`, tokens.s1, form(3, "Sedang dicek", [{ name: "a.pdf", bytes: pdfBytes() }]));

        expect(res.status).toBe(201);
        const reply = ResponseTicketReplyCreateSchema.parse(await dataOf(res));
        expect(reply).toMatchObject({ sender_role: "it_staff", kind: "reply" });
        const link = await call("POST", `/${ticket.number}/attachments/${reply.attachments[0]!.id}/links`, tokens.rina);
        expect(link.status).toBe(201);
    });

    test("AC27: A1 replies on an unassigned new ticket (201, it_admin); S1 gets 404", async () => {
        const open = await insertTicket(people.rina, category);

        expect((await call("POST", `/${open.number}/replies`, tokens.s1, form(1))).status).toBe(404);
        const res = await call("POST", `/${open.number}/replies`, tokens.a1, form(1));
        expect(res.status).toBe(201);
        expect((await dataOf(res)).sender_role).toBe("it_admin");
    });

    // reply AC2 with rbac BR8: `ticket:reply-all` is an actor key, so Z (is_system, no key) gets 403 and no reply (reply README → Actors).
    // The sentence "Z replies, the reply is stored" of the AC2 row dates from before rbac; the module doc row needs the SA fix.
    test("reply AC2, rbac BR8: Z (is_system, no key) gets 403 on a reply to an unassigned new ticket; A1 replies, and an IT Staff gets 404", async () => {
        const open = await insertTicket(people.rina, category);

        expect((await call("POST", `/${open.number}/replies`, tokens.s1, form(1))).status).toBe(404);
        const refused = await call("POST", `/${open.number}/replies`, tokens.z, form(1, "Dari Z"));

        expect(refused.status).toBe(403);
        expect(await prisma.ticketReply.count({ where: { ticket_number: open.number } })).toBe(0);
        expect((await stored(open.number)).version).toBe(1);
        expect((await call("POST", `/${open.number}/replies`, tokens.a1, form(1, "Dari A1"))).status).toBe(201);
    });

    test("AC29: Rina replies in in_progress (201, the status stays) and in resolved (409)", async () => {
        const live = await assigned("s1");
        const done = await resolved("s1", FUTURE);

        expect((await call("POST", `/${live.number}/replies`, tokens.rina, form(3))).status).toBe(201);
        expect((await stored(live.number)).status).toBe("in_progress");
        expect((await call("POST", `/${done.number}/replies`, tokens.rina, form(7))).status).toBe(409);
    });

    test("AC30, AC31: Rina answers on waiting_requester (in_progress); S1 and A1 replies keep it waiting", async () => {
        const target = new Date("2099-01-12T11:00:00Z");
        const waiting = await insertTicket(people.rina, category, {
            assignee_id: people.s1.person.id, status: "waiting_requester", version: 4, target_at: target, waiting_since: new Date(Date.now() - 3_600_000),
        });

        expect((await call("POST", `/${waiting.number}/replies`, tokens.s1, form(4))).status).toBe(201);
        expect((await call("POST", `/${waiting.number}/replies`, tokens.a1, form(5))).status).toBe(201);
        expect((await stored(waiting.number)).status).toBe("waiting_requester");
        expect((await call("POST", `/${waiting.number}/replies`, tokens.rina, form(6, "Ini fotonya"))).status).toBe(201);
        const after = await stored(waiting.number);
        expect(after.status).toBe("in_progress");
        expect(after.waiting_since).toBeNull();
        expect(after.target_at!.getTime()).toBeGreaterThan(target.getTime());
    });

    test("AC32 to AC35 at the route: a wait of about 24 h from Friday 16.00 WIB gives Monday 16.00 WIB (the weekday of Asia/Jakarta)", async () => {
        const friday = new Date("2099-01-02T16:00:00+07:00");
        const waiting = await insertTicket(people.rina, category, {
            assignee_id: people.s1.person.id, status: "waiting_requester", version: 4, target_at: friday, waiting_since: new Date(Date.now() - 86_400_000),
        });

        expect((await call("POST", `/${waiting.number}/replies`, tokens.rina, form(4, "Jawaban"))).status).toBe(201);

        // The wait is 24 h plus the few milliseconds between the fixture and the request, so the target lands on Monday 16.00 plus that drift.
        const monday = new Date("2099-01-05T16:00:00+07:00").getTime();
        const moved = (await stored(waiting.number)).target_at!.getTime();
        expect(moved).toBeGreaterThanOrEqual(monday);
        expect(moved - monday).toBeLessThan(5 * 60_000);
    });

    test("Eka, S2, and Dani get 404 on a reply to the ticket of S1 and Rina", async () => {
        const ticket = await assigned("s1");

        expect((await call("POST", `/${ticket.number}/replies`, tokens.s2, form(3))).status).toBe(404);
        expect((await call("POST", `/${ticket.number}/replies`, tokens.dani, form(3))).status).toBe(404);
        expect((await call("POST", `/${ticket.number}/replies`, tokens.eka, form(3))).status).toBe(404);
        // A refused call leaves no reply, no version change, and no history row.
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(0);
        expect((await stored(ticket.number)).version).toBe(3);
        expect(await prisma.ticketChange.count({ where: { ticket_number: ticket.number, type: "replied" } })).toBe(0);
    });
});

describe("the delete routes keep the Requester gate (AC40, AC41)", () => {
    test("AC40: S1 and A1 get 403 on a delete of a reply and of a file; Rina gets 404 on an IT question", async () => {
        const ticket = await assigned("s1", { version: 3 });
        const question = await insertReply(ticket, people.s1, { body: "Q", version: 3, senderRole: "it_staff", kind: "question" });

        for (const who of ["s1", "a1", "s2"] as const) {
            expect((await call("DELETE", `/${ticket.number}/replies/${question.id}`, tokens[who], { version: 3 })).status).toBe(403);
            expect((await call("DELETE", `/${ticket.number}/attachments/${crypto.randomUUID()}`, tokens[who], { version: 3 })).status).toBe(403);
        }
        expect((await call("DELETE", `/${ticket.number}/replies/${question.id}`, tokens.rina, { version: 3 })).status).toBe(404);
    });

    test("AC41: Rina deletes her plain reply (200) and her explanation gives 409", async () => {
        const ticket = await assigned("s1", { version: 4 });
        const plain = await insertReply(ticket, people.rina, { body: "Plain", version: 3 });
        const explanation = await insertReply(ticket, people.rina, { body: "Explain", version: 4, senderRole: "requester", kind: "explanation" });

        const refused = await call("DELETE", `/${ticket.number}/replies/${explanation.id}`, tokens.rina, { version: 4 });
        expect([refused.status, (await errorOf(refused)).code]).toEqual([409, "INVALID_STATUS_TRANSITION"]);
        expect((await call("DELETE", `/${ticket.number}/replies/${plain.id}`, tokens.rina, { version: 4 })).status).toBe(200);
    });
});

describe("POST /:number/close (AC47 to AC49, AC55, AB7)", () => {
    test("AC47: S1 closes after the grace period: 200, closed, one UPDATE row", async () => {
        const ticket = await resolved("s1", PAST);

        const res = await call("POST", `/${ticket.number}/close`, tokens.s1, { version: 7 });

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(res))).toMatchObject({ status: "closed", version: 8 });
        expect(await logs("s1", "UPDATE")).toBe(1);
    });

    test("AC48: A1 and Z close a resolved ticket of S1", async () => {
        const first = await resolved("s1", PAST);
        const second = await resolved("s1", PAST);

        expect((await call("POST", `/${first.number}/close`, tokens.a1, { version: 7 })).status).toBe(200);
        expect((await call("POST", `/${second.number}/close`, tokens.z, { version: 7 })).status).toBe(200);
    });

    test("AC49, AB2: S2 gets 404 and Rina gets 403; the status stays", async () => {
        const ticket = await resolved("s1", PAST);

        expect((await call("POST", `/${ticket.number}/close`, tokens.s2, { version: 7 })).status).toBe(404);
        expect((await call("POST", `/${ticket.number}/close`, tokens.rina, { version: 7 })).status).toBe(403);
        expect((await call("POST", `/${ticket.number}/close`, tokens.norole, { version: 7 })).status).toBe(403);
        expect((await stored(ticket.number)).status).toBe("resolved");
    });

    test("AC55, AB7: S1 and A1 get 409 GRACE_PERIOD_ACTIVE with the time, before the grace period ends; no activity row", async () => {
        const ticket = await resolved("s1", FUTURE);

        for (const who of ["s1", "a1"] as const) {
            const res = await call("POST", `/${ticket.number}/close`, tokens[who], { version: 7 });
            const body = await res.json() as { code: string; details?: { close_allowed_at?: string } };
            expect([res.status, body.code]).toEqual([409, "GRACE_PERIOD_ACTIVE"]);
            expect(body.details?.close_allowed_at).toBe(FUTURE.toISOString());
        }
        expect(await prisma.loggingActivity.count({ where: { email: { startsWith: PREFIX }, activity: "UPDATE" } })).toBe(0);
    });

    test("a `new` ticket gives 409 INVALID_STATUS_TRANSITION to A1 (KM-07)", async () => {
        const ticket = await insertTicket(people.rina, category, { assignee_id: people.s1.person.id });

        const res = await call("POST", `/${ticket.number}/close`, tokens.a1, { version: 1 });

        expect([res.status, (await errorOf(res)).code]).toEqual([409, "INVALID_STATUS_TRANSITION"]);
    });

    test("AB8: a close body with another key gives 422", async () => {
        const ticket = await resolved("s1", PAST);

        expect((await call("POST", `/${ticket.number}/close`, tokens.s1, { version: 7, reason: "x" })).status).toBe(422);
    });
});

describe("POST /:number/close-without-response (S10 T16: AC19 to AC23, AC32, AB2 to AB4)", () => {
    const REASON = "Tidak ada jawaban 5 hari kerja";
    // The route has no test clock: a close moment in 2020 is open, one in 2099 is not.
    const waitingTicket = (closeAt: Date, overrides: Parameters<typeof insertTicket>[2] = {}) =>
        insertTicket(people.rina, category, {
            assignee_id: people.s1.person.id, status: "waiting_requester", version: 4, priority: "high", waiting_since: new Date("2019-12-30T03:00:00.000Z"), ...overrides,
        }).then(async (ticket) => {
            await prisma.ticket.update({
                where: { number: ticket.number },
                data: { priority_reminder_at: new Date(closeAt.getTime() - 3 * 86_400_000), next_priority_drop_at: closeAt, no_response_close_at: closeAt },
            });
            return ticket;
        });
    const close = (number: number, who: Who | undefined, body: unknown) => call("POST", `/${number}/close-without-response`, who === undefined ? undefined : tokens[who], body);

    test("401: no token", async () => {
        expect((await close(1, undefined, { reason: REASON, version: 4 })).status).toBe(401);
    });

    test("AC20: S1 closes after the close moment: 200 with the detail, `close_reason`, and one UPDATE row", async () => {
        const ticket = await waitingTicket(PAST);

        const res = await close(ticket.number, "s1", { reason: REASON, version: 4 });

        expect(res.status).toBe(200);
        expect(ResponseTicketSchema.parse(await dataOf(res))).toMatchObject({ status: "closed", version: 5, close_reason: REASON, no_response_close_at: null });
        expect(await logs("s1", "UPDATE")).toBe(1);
        const row = await stored(ticket.number);
        expect(row).toMatchObject({ status: "closed", waiting_since: null, next_priority_drop_at: null, wait_priority_dropped: false });
    });

    test("AC19, AB2: before the close moment the answer is 409 `RESPONSE_WAIT_ACTIVE` in the error envelope with the moment; no activity row", async () => {
        const ticket = await waitingTicket(FUTURE);

        const res = await close(ticket.number, "s1", { reason: REASON, version: 4 });
        const body = await res.json() as { code: string; details?: { no_response_close_at?: string } };

        expect([res.status, body.code]).toEqual([409, "RESPONSE_WAIT_ACTIVE"]);
        expect(body.details?.no_response_close_at).toBe(FUTURE.toISOString());
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
        expect(await prisma.loggingActivity.count({ where: { email: { startsWith: PREFIX }, activity: "UPDATE" } })).toBe(0);
    });

    test("AC21: A1 and Z close; Rina gets 403 and `norole` gets 403", async () => {
        const first = await waitingTicket(PAST);
        const second = await waitingTicket(PAST);
        const third = await waitingTicket(PAST);

        expect((await close(first.number, "a1", { reason: REASON, version: 4 })).status).toBe(200);
        expect((await close(second.number, "z", { reason: REASON, version: 4 })).status).toBe(200);
        expect((await close(third.number, "rina", { reason: REASON, version: 4 })).status).toBe(403);
        expect((await close(third.number, "norole", { reason: REASON, version: 4 })).status).toBe(403);
        expect((await stored(third.number)).status).toBe("waiting_requester");
    });

    test("AC21, AB3: S2, who is not the assignee, gets 404", async () => {
        const ticket = await waitingTicket(PAST);

        expect((await close(ticket.number, "s2", { reason: REASON, version: 4 })).status).toBe(404);
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });

    test("AC22: an `in_progress` ticket gives 409 INVALID_STATUS_TRANSITION", async () => {
        const ticket = await assigned("s1", { version: 4 });

        const res = await close(ticket.number, "s1", { reason: REASON, version: 4 });

        expect([res.status, (await errorOf(res)).code]).toEqual([409, "INVALID_STATUS_TRANSITION"]);
    });

    test.each([["empty", ""], ["spaces", "   "], ["1001 characters", "a".repeat(1001)]])("AC23: a reason that is %s gives 422 and the ticket does not change", async (_label, reason) => {
        const ticket = await waitingTicket(PAST);

        const res = await close(ticket.number, "s1", { reason, version: 4 });

        expect(res.status).toBe(422);
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });

    test("AC23: a reason of 1000 characters gives 200", async () => {
        const ticket = await waitingTicket(PAST);

        expect((await close(ticket.number, "s1", { reason: "a".repeat(1000), version: 4 })).status).toBe(200);
    });

    test.each([{ status: "closed" }, { priority: "low" }, { actor_id: "x" }, { no_response_close_at: "2020-01-01T00:00:00Z" }])("AC32, AB4: the extra key %j gives 422", async (extra) => {
        const ticket = await waitingTicket(PAST);

        expect((await close(ticket.number, "s1", { reason: REASON, version: 4, ...extra })).status).toBe(422);
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });

    test("AC32: a missing or invalid version gives 422, and an old version gives 409 STALE_VERSION", async () => {
        const ticket = await waitingTicket(PAST);

        expect((await close(ticket.number, "s1", { reason: REASON })).status).toBe(422);
        expect((await close(ticket.number, "s1", { reason: REASON, version: 0 })).status).toBe(422);
        const stale = await close(ticket.number, "s1", { reason: REASON, version: 3 });
        expect([stale.status, (await errorOf(stale)).code]).toEqual([409, "STALE_VERSION"]);
    });

    test("a JSON body over 32 KiB gives 413", async () => {
        const ticket = await waitingTicket(PAST);

        const res = await close(ticket.number, "s1", { reason: REASON, version: 4, pad: "x".repeat(33 * 1024) });

        expect(res.status).toBe(413);
    });

    test("a malformed number gives 422", async () => {
        expect((await close(0, "s1", { reason: REASON, version: 4 })).status).toBe(422);
    });
});

describe("GET /tickets keeps the Requester gate and the new order (AC59, AC68)", () => {
    test("AC68: the waiting ticket comes first; AC59: a late in_progress ticket carries `overdue`", async () => {
        await insertTicket(people.rina, category, { title: "newer", status: "in_progress", assignee_id: people.s1.person.id, target_at: new Date(Date.now() - 3_600_000) });
        await insertTicket(people.rina, category, {
            title: "waiting", status: "waiting_requester", assignee_id: people.s1.person.id, updated_at: new Date(Date.now() - 86_400_000),
        });

        const res = await call("GET", "", tokens.rina);

        const data = ResponseTicketListSchema.parse(await dataOf(res));
        expect(data.items.map((item) => item.title)).toEqual(["waiting", "newer"]);
        expect(data.items.map((item) => item.target_mark)).toEqual([null, "overdue"]);
    });
});

describe("the queue of the IT Admin (AC48, AC55, AC57)", () => {
    test("A2 sees `start` on a row assigned to A2 and A1 does not", async () => {
        await insertTicket(people.rina, category, { title: "A2 work", assignee_id: people.a2.person.id });

        const asA2 = await dataOf(await call("GET", "/assignments?view=assigned", tokens.a2));
        const asA1 = await dataOf(await call("GET", "/assignments?view=assigned", tokens.a1));

        expect(asA2.items[0].allowed_actions).toContain("start");
        expect(asA1.items[0].allowed_actions).not.toContain("start");
    });
});
