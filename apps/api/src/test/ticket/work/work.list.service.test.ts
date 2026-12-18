import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import { ResponseTicketWorklistSchema, type QueryTicketWorklistDTO } from "../../../modules/application/ticket/work/work.schema.js";
import { listWorklist } from "../../../modules/application/ticket/work/work.service.js";
import { ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, addHelpers, cleanupTickets, createPerson, insertTicket, presetKeys, seedCategory, sessionOf, type TestPerson } from "../ticket.fixture.js";

// S6 T13: the worklist "Antrean Saya" (AC1 to AC6, D3). Prefix `twl-`. Explicit numbers start at 860000.
const PREFIX = "twl-";
const BASE_NUMBER = 860_000;

let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a2: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const query = (overrides: Partial<QueryTicketWorklistDTO> = {}): QueryTicketWorklistDTO => ({ tab: "active", page: 1, take: 20, ...overrides });
const staffSession = STAFF_SESSION;
const titles = (result: Awaited<ReturnType<typeof listWorklist>>) => result.items.map((item) => item.title);
const at = (day: number, hour = 3) => new Date(Date.UTC(2027, 0, day, hour, 0, 0));

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a2 = await createPerson(PREFIX, "a2", { name: "A2", keys: { it_admin: true, it_staff: true } });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

/** The 8 fixtures of AC1: T-1 to T-7 assigned to S1, T-8 assigned to S2. */
async function seedAc1() {
    const resolved = { resolved_at: at(5), close_allowed_at: at(12) };
    await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "T-1", status: "new", assignee_id: s1.person.id });
    await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "T-2", status: "in_progress", assignee_id: s1.person.id });
    await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "T-3", status: "waiting_requester", assignee_id: s1.person.id });
    await insertTicket(rina, category, { number: BASE_NUMBER + 4, title: "T-4", status: "resolved", assignee_id: s1.person.id, ...resolved });
    await insertTicket(rina, category, { number: BASE_NUMBER + 5, title: "T-5", status: "closed", assignee_id: s1.person.id, ...resolved });
    await insertTicket(rina, category, { number: BASE_NUMBER + 6, title: "T-6", status: "rejected", assignee_id: s1.person.id });
    await insertTicket(rina, category, { number: BASE_NUMBER + 7, title: "T-7", status: "cancelled", assignee_id: s1.person.id });
    await insertTicket(rina, category, { number: BASE_NUMBER + 8, title: "T-8", status: "in_progress", assignee_id: s2.person.id });
}

describe("listWorklist: helpers (AC100, AC95, BR45)", () => {
    const resolved = { resolved_at: at(5), close_allowed_at: at(12) };
    const rolesOf = (result: Awaited<ReturnType<typeof listWorklist>>) => result.items.map((item) => [item.title, item.role]).sort();

    test("AC100: the active tab lists the tickets of the PIC and of the helper, with the role of the viewer on each row", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Own", status: "in_progress", assignee_id: s2.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Team", status: "new", assignee_id: s1.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Other", status: "new", assignee_id: s1.person.id });
        await addHelpers({ number: BASE_NUMBER + 2 }, s2);

        const result = await listWorklist(s2.sub, query(), staffSession);

        expect(ResponseTicketWorklistSchema.safeParse(result).success).toBe(true);
        expect(rolesOf(result)).toEqual([["Own", "pic"], ["Team", "helper"]]);
        expect(result.total).toBe(2);
    });

    test("AC100: the history tab lists a closed ticket of a helper, and Perlu Ditutup never lists a ticket of a helper", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Closed team", status: "closed", assignee_id: s1.person.id, ...resolved });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Resolved team", status: "resolved", assignee_id: s1.person.id, ...resolved });
        await addHelpers({ number: BASE_NUMBER + 1 }, s2);
        await addHelpers({ number: BASE_NUMBER + 2 }, s2);

        const history = await listWorklist(s2.sub, query({ tab: "history" }), staffSession);
        const toClose = await listWorklist(s2.sub, query({ tab: "to_close" }), staffSession);
        const picToClose = await listWorklist(s1.sub, query({ tab: "to_close" }), staffSession);

        expect(rolesOf(history)).toEqual([["Closed team", "helper"]]);
        expect(toClose.items).toEqual([]);
        expect(titles(picToClose)).toEqual(["Resolved team"]);
        expect(picToClose.items[0]?.role).toBe("pic");
    });

    test("AC95 and AC100: a row of a helper offers reply only; the row of the PIC keeps the work actions", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Team", status: "in_progress", assignee_id: s1.person.id });
        await addHelpers({ number: BASE_NUMBER + 1 }, s2);

        const asHelper = await listWorklist(s2.sub, query(), staffSession);
        const asPic = await listWorklist(s1.sub, query(), staffSession);

        expect(asHelper.items[0]?.allowed_actions).toEqual(["reply"]);
        expect(asPic.items[0]?.allowed_actions).toEqual(["reply", "request_info", "resolve"]);
    });

    test("AC100: the status and priority filters, the search, and the paging apply to helper rows too", async () => {
        for (let index = 1; index <= 25; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + index, title: `Printer ${index}`, status: "in_progress", priority: index % 2 === 0 ? "high" : "low", assignee_id: s1.person.id });
            await addHelpers({ number: BASE_NUMBER + index }, s2);
        }

        const first = await listWorklist(s2.sub, query(), staffSession);
        const second = await listWorklist(s2.sub, query({ page: 2 }), staffSession);
        const high = await listWorklist(s2.sub, query({ priority: "high" }), staffSession);
        const found = await listWorklist(s2.sub, query({ search: "Printer 7" }), staffSession);

        expect([first.items.length, second.items.length, first.total]).toEqual([20, 5, 25]);
        expect(high.total).toBe(12);
        expect(titles(found)).toEqual(["Printer 7"]);
    });

    test("AC100: a helper removed from the ticket loses the row at once", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Team", status: "in_progress", assignee_id: s1.person.id });
        await addHelpers({ number: BASE_NUMBER + 1 }, s2);
        expect((await listWorklist(s2.sub, query(), staffSession)).total).toBe(1);

        await prisma.ticketHelper.deleteMany({ where: { ticket_number: BASE_NUMBER + 1 } });

        expect((await listWorklist(s2.sub, query(), staffSession)).total).toBe(0);
    });

    test("D09: a page with helper rows costs the same statements as a page without: one list read and one count", async () => {
        for (let index = 1; index <= 12; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + index, status: "in_progress", assignee_id: s1.person.id });
            await addHelpers({ number: BASE_NUMBER + index }, s2);
        }
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listWorklist(s2.sub, query(), staffSession);

            expect(result.items).toHaveLength(12);
            expect(statements.filter((sql) => /FROM "public"\."tickets"/.test(sql))).toHaveLength(2);
            expect(statements.length).toBeLessThanOrEqual(6);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("listWorklist: the tabs (AC1, AC2)", () => {
    test("AC1: Aktif holds T-1, T-2, T-3; Perlu Ditutup holds T-4; Riwayat holds T-5, T-6, T-7; T-8 of S2 shows in no tab", async () => {
        await seedAc1();

        const active = await listWorklist(s1.sub, query({ tab: "active" }), staffSession);
        const toClose = await listWorklist(s1.sub, query({ tab: "to_close" }), staffSession);
        const history = await listWorklist(s1.sub, query({ tab: "history" }), staffSession);

        expect(titles(active).sort()).toEqual(["T-1", "T-2", "T-3"]);
        expect(titles(toClose)).toEqual(["T-4"]);
        expect(titles(history).sort()).toEqual(["T-5", "T-6", "T-7"]);
        expect([active.total, toClose.total, history.total]).toEqual([3, 1, 3]);
        for (const result of [active, toClose, history]) expect(titles(result)).not.toContain("T-8");
    });

    test("AC2: an unassigned `new` ticket shows in no tab", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 20, title: "open" });

        for (const tab of ["active", "to_close", "history"] as const) {
            expect((await listWorklist(s1.sub, query({ tab }), staffSession)).total).toBe(0);
        }
    });

    test("the answer parses with the shared schema, and a row holds the fields of the item and nothing else (H04)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 21, title: "T", status: "in_progress", assignee_id: s1.person.id, version: 4, priority: "high", target_at: at(11) });

        const result = await listWorklist(s1.sub, query(), staffSession, at(10));

        expect(ResponseTicketWorklistSchema.safeParse(result).success).toBe(true);
        expect(Object.keys(result.items[0]!).sort()).toEqual([
            "allowed_actions", "close_allowed_at", "close_open", "created_at", "department", "no_response_close_at", "no_response_close_open",
            "number", "priority", "requester", "role", "status", "target_at", "target_mark", "title", "updated_at", "version",
        ]);
        expect(result.items[0]).toMatchObject({
            requester: { name: "Rina" }, department: { slug: `${PREFIX}gudang` }, version: 4, priority: "high",
            target_mark: null, close_allowed_at: null, allowed_actions: ["reply", "request_info", "resolve"],
        });
    });
});

describe("listWorklist: the gate of the service (AC3)", () => {
    test.each([
        ["Rina (Requester)", () => REQUESTER_SESSION],
        ["A1 (IT Admin, no IT Staff key)", () => ADMIN_SESSION],
        ["Z (is_system, no key)", () => sessionOf([], true)],
    ])("AC3: %s gives 403 and reads no ticket", async (_label, session) => {
        await seedAc1();

        await expect(listWorklist(s1.sub, query(), session())).rejects.toMatchObject({ statusCode: 403 });
    });

    test("a session sub with no person row gives 403", async () => {
        await expect(listWorklist(`${PREFIX}nobody`, query(), staffSession)).rejects.toMatchObject({ statusCode: 403 });
    });

    test("A2 (IT Admin and IT Staff key) reads own assigned tickets with the union of the actions", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 22, title: "A2 work", status: "in_progress", assignee_id: a2.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 23, title: "S1 work", status: "in_progress", assignee_id: s1.person.id });

        const result = await listWorklist(a2.sub, query(), sessionOf(presetKeys({ it_admin: true, it_staff: true })));

        expect(titles(result)).toEqual(["A2 work"]);
        expect(result.items[0]?.allowed_actions).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers", "request_info", "resolve"]);
    });
});

describe("listWorklist: the order and the pages (AC4, AC5, AC6)", () => {
    test("AC4: Aktif orders by the nearest target first, then by number", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 31, title: "Tue", status: "in_progress", assignee_id: s1.person.id, target_at: new Date("2027-01-12T03:00:00Z") });
        await insertTicket(rina, category, { number: BASE_NUMBER + 32, title: "Mon", status: "in_progress", assignee_id: s1.person.id, target_at: new Date("2027-01-11T11:00:00Z") });
        await insertTicket(rina, category, { number: BASE_NUMBER + 33, title: "Wed", status: "new", assignee_id: s1.person.id, target_at: new Date("2027-01-13T03:00:00Z") });
        await insertTicket(rina, category, { number: BASE_NUMBER + 35, title: "Tue later number", status: "in_progress", assignee_id: s1.person.id, target_at: new Date("2027-01-12T03:00:00Z") });

        expect(titles(await listWorklist(s1.sub, query(), staffSession))).toEqual(["Mon", "Tue", "Tue later number", "Wed"]);
    });

    test("AC5: 25 Aktif rows give 20 on page 1, 5 on page 2, total 25, and no row twice", async () => {
        for (let index = 0; index < 25; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + 100 + index, title: `Row ${index}`, status: "in_progress", assignee_id: s1.person.id });
        }

        const first = await listWorklist(s1.sub, query(), staffSession);
        const second = await listWorklist(s1.sub, query({ page: 2 }), staffSession);

        expect([first.items.length, second.items.length, first.total, second.total]).toEqual([20, 5, 25, 25]);
        expect(new Set([...first.items, ...second.items].map((item) => item.number)).size).toBe(25);
        expect(first.query).toEqual({ tab: "active", page: 1, take: 20 });
    });

    test("AC6: Riwayat orders by the latest change first, then by number descending", async () => {
        const closed = { resolved_at: at(5), close_allowed_at: at(12) };
        await insertTicket(rina, category, { number: BASE_NUMBER + 41, title: "T-5 Monday", status: "closed", assignee_id: s1.person.id, updated_at: at(11), ...closed });
        await insertTicket(rina, category, { number: BASE_NUMBER + 42, title: "T-9 Tuesday", status: "closed", assignee_id: s1.person.id, updated_at: at(12), ...closed });
        await insertTicket(rina, category, { number: BASE_NUMBER + 43, title: "T-10 Tuesday", status: "rejected", assignee_id: s1.person.id, updated_at: at(12) });

        expect(titles(await listWorklist(s1.sub, query({ tab: "history" }), staffSession))).toEqual(["T-10 Tuesday", "T-9 Tuesday", "T-5 Monday"]);
    });
});

describe("listWorklist: the filters (D3, search)", () => {
    test("D3: status inside the tab and priority narrow the rows", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 51, title: "high new", status: "new", assignee_id: s1.person.id, priority: "high" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 52, title: "low progress", status: "in_progress", assignee_id: s1.person.id, priority: "low" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 53, title: "high progress", status: "in_progress", assignee_id: s1.person.id, priority: "high" });

        expect(titles(await listWorklist(s1.sub, query({ status: "in_progress" }), staffSession)).sort()).toEqual(["high progress", "low progress"]);
        expect(titles(await listWorklist(s1.sub, query({ priority: "high" }), staffSession)).sort()).toEqual(["high new", "high progress"]);
        expect(titles(await listWorklist(s1.sub, query({ status: "in_progress", priority: "high" }), staffSession))).toEqual(["high progress"]);
    });

    test("the search matches the title, `TKT-12`, and `12`, and treats `%` and `'; --` as plain text", async () => {
        await insertTicket(rina, category, { number: 12, title: "Printer rusak", status: "in_progress", assignee_id: s1.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 61, title: "Diskon 50% promo", status: "in_progress", assignee_id: s1.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 62, title: "Kata '; -- aneh", status: "in_progress", assignee_id: s1.person.id });
        expect(titles(await listWorklist(s1.sub, query({ search: "printer" }), staffSession))).toEqual(["Printer rusak"]);
        expect(titles(await listWorklist(s1.sub, query({ search: "TKT-12" }), staffSession))).toEqual(["Printer rusak"]);
        expect(titles(await listWorklist(s1.sub, query({ search: "12" }), staffSession))).toEqual(["Printer rusak"]);
        expect(titles(await listWorklist(s1.sub, query({ search: "%" }), staffSession))).toEqual(["Diskon 50% promo"]);
        expect(titles(await listWorklist(s1.sub, query({ search: "'; --" }), staffSession))).toEqual(["Kata '; -- aneh"]);
    });

    test("a search never reaches the tickets of another assignee", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 71, title: "Rahasia S2", status: "in_progress", assignee_id: s2.person.id });

        expect((await listWorklist(s1.sub, query({ search: "Rahasia" }), staffSession)).total).toBe(0);
    });
});

describe("listWorklist: the S10 fields of a row (AC35, BR24)", () => {
    const CLOSE = new Date("2027-01-18T03:00:00.000Z");

    test("AC35: a waiting row carries the close moment, the open flag from one `now`, and the action `close_without_response`", async () => {
        const waiting = await insertTicket(rina, category, { number: BASE_NUMBER + 600, status: "waiting_requester", assignee_id: s1.person.id });
        await prisma.ticket.update({ where: { number: waiting.number }, data: { no_response_close_at: CLOSE } });

        const early = (await listWorklist(s1.sub, query(), staffSession, new Date("2027-01-18T02:59:00.000Z"))).items[0]!;
        const open = (await listWorklist(s1.sub, query(), staffSession, CLOSE)).items[0]!;

        expect(early).toMatchObject({ no_response_close_at: CLOSE, no_response_close_open: false, close_open: false });
        expect(early.allowed_actions).toContain("close_without_response");
        expect(open).toMatchObject({ no_response_close_at: CLOSE, no_response_close_open: true, close_open: false });
    });

    test("AC35: a resolved row carries `close_open` from `close_allowed_at`", async () => {
        await insertTicket(rina, category, {
            number: BASE_NUMBER + 601, status: "resolved", assignee_id: s1.person.id, resolved_at: at(5), close_allowed_at: CLOSE,
        });

        expect((await listWorklist(s1.sub, query({ tab: "to_close" }), staffSession, new Date("2027-01-18T02:59:00.000Z"))).items[0]!.close_open).toBe(false);
        expect((await listWorklist(s1.sub, query({ tab: "to_close" }), staffSession, CLOSE)).items[0]!.close_open).toBe(true);
    });
});

describe("listWorklist: the S6 fields of a row (BR21, BR23, D1)", () => {
    test("each row holds the target mark from one `now`, `close_allowed_at`, and the actions of the caller by status", async () => {
        const TARGET = new Date("2027-01-12T11:00:00Z");
        await insertTicket(rina, category, { number: BASE_NUMBER + 81, title: "late", status: "in_progress", assignee_id: s1.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 82, title: "fresh", status: "new", assignee_id: s1.person.id, target_at: new Date(TARGET.getTime() + 86_400_000) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 83, title: "waiting", status: "waiting_requester", assignee_id: s1.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 84, title: "to close", status: "resolved", assignee_id: s1.person.id, target_at: TARGET, resolved_at: TARGET, close_allowed_at: at(19) });

        const now = new Date(TARGET.getTime() + 60_000);
        const active = await listWorklist(s1.sub, query(), staffSession, now);
        const toClose = await listWorklist(s1.sub, query({ tab: "to_close" }), staffSession, now);

        const byTitle = Object.fromEntries(active.items.map((item) => [item.title, item]));
        expect(byTitle["late"]).toMatchObject({ target_mark: "overdue", allowed_actions: ["reply", "request_info", "resolve"] });
        expect(byTitle["fresh"]).toMatchObject({ target_mark: null, allowed_actions: ["reply", "start"] });
        expect(byTitle["waiting"]).toMatchObject({ target_mark: null, allowed_actions: ["reply", "close_without_response"] });
        expect(toClose.items[0]).toMatchObject({ target_mark: "on_time", close_allowed_at: at(19), allowed_actions: ["close"] });
    });

    test("one page costs one list query and one count (D09, T09): no query per row", async () => {
        for (let index = 0; index < 12; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + 200 + index, status: "in_progress", assignee_id: s1.person.id });
        }
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : typeof first === "object" && first !== null && "text" in first ? String(first.text) : "");
            return (original as (...inner: unknown[]) => unknown).apply(this, args);
        } as never);
        try {
            const result = await listWorklist(s1.sub, query(), staffSession);

            expect(result.items).toHaveLength(12);
            expect(statements.filter((sql) => /FROM "public"\."tickets"/.test(sql))).toHaveLength(2);
            expect(statements.length).toBeLessThanOrEqual(6);
        } finally {
            spy.mockRestore();
        }
    });
});
