import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../config/prisma.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ResponseTicketAssignmentListSchema, type QueryTicketAssignmentDTO } from "../../modules/application/ticket/ticket.schema.js";
import { listAssignmentQueue as listQueue, type ReadContext } from "../../modules/application/ticket/ticket.service.js";
import type { SessionActor } from "../../modules/application/ticket/ticket.utils.js";
import { ADMIN_SESSION, addHelpers, cleanupTickets, createPerson, insertTicket, presetKeys, seedCategory, sessionOf, type TestPerson } from "./ticket.fixture.js";

/** The queue as the IT Admin reads it (preset keys only), unless a test passes another session. */
const listAssignmentQueue = (sub: string, queryValue: QueryTicketAssignmentDTO, session: SessionActor = ADMIN_SESSION, context: ReadContext = {}) =>
    listQueue(sub, queryValue, session, context);

// Fixture prefix `tqu-`: cleanup deletes only these rows. Explicit ticket numbers start at 870000 to stay away from the sequence.
const PREFIX = "tqu-";
const BASE_NUMBER = 870_000;

let admin: TestPerson;
let rina: TestPerson;
let dani: TestPerson;
let staffA: TestPerson;
let staffB: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const query = (overrides: Partial<QueryTicketAssignmentDTO> = {}): QueryTicketAssignmentDTO => ({ view: "unassigned", page: 1, take: 20, ...overrides });
const titles = (result: Awaited<ReturnType<typeof listAssignmentQueue>>) => result.items.map((item) => item.title);

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin" });
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}finance` });
    staffA = await createPerson(PREFIX, "staff-a", { name: "Staff A" });
    staffB = await createPerson(PREFIX, "staff-b", { name: "Staff B" });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("listAssignmentQueue: the two views (BR3)", () => {
    test("AC5: the default view lists 5 new unassigned tickets from two Requesters, oldest first", async () => {
        // AC5: Rina has 2 `new` tickets and Dani has 3.
        for (let index = 0; index < 2; index += 1) await insertTicket(rina, category, { number: BASE_NUMBER + index, title: `Rina ${index}` });
        for (let index = 2; index < 5; index += 1) await insertTicket(dani, category, { number: BASE_NUMBER + index, title: `Dani ${index}` });
        // Not in "Belum ditugaskan": an assigned ticket and a cancelled one.
        await insertTicket(rina, category, { number: BASE_NUMBER + 5, title: "Assigned", assignee_id: staffA.person.id });
        await insertTicket(dani, category, { number: BASE_NUMBER + 6, title: "Cancelled", status: "cancelled" });

        const result = await listAssignmentQueue(admin.sub, query());

        expect(ResponseTicketAssignmentListSchema.safeParse(result).success).toBe(true);
        expect(titles(result)).toEqual(["Rina 0", "Rina 1", "Dani 2", "Dani 3", "Dani 4"]);
        expect(result.total).toBe(5);
    });

    test("AC6: each view shows only its own ticket, and the default status of the first view is new", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "T1 new unassigned" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "T2 assigned", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "T3 cancelled unassigned", status: "cancelled" });

        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "unassigned" })))).toEqual(["T1 new unassigned"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "assigned" })))).toEqual(["T2 assigned"]);
    });

    test("A6: a cancelled or rejected ticket with no assignee shows only through the status filter of the first view", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "T1 new" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "T2 cancelled", status: "cancelled" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "T3 rejected", status: "rejected" });

        expect(titles(await listAssignmentQueue(admin.sub, query({ status: "cancelled" })))).toEqual(["T2 cancelled"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ status: "rejected" })))).toEqual(["T3 rejected"]);
    });

    test("the view assigned holds the tickets with an assignee in any status", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "New", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Working", assignee_id: staffA.person.id, status: "in_progress" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Rejected", assignee_id: staffA.person.id, status: "rejected" });

        expect((await listAssignmentQueue(admin.sub, query({ view: "assigned" }))).total).toBe(3);
    });
});

describe("listAssignmentQueue: filters (AC7)", () => {
    test("AC7: filters by staff and by priority in the view assigned", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "A high", assignee_id: staffA.person.id, priority: "high" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "A low", assignee_id: staffA.person.id, priority: "low" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "B high", assignee_id: staffB.person.id, priority: "high" });

        const byStaff = await listAssignmentQueue(admin.sub, query({ view: "assigned", assignee_id: staffA.person.id }));
        const byPriority = await listAssignmentQueue(admin.sub, query({ view: "assigned", priority: "high" }));
        const both = await listAssignmentQueue(admin.sub, query({ view: "assigned", priority: "high", assignee_id: staffB.person.id }));

        expect(titles(byStaff).sort()).toEqual(["A high", "A low"]);
        expect(titles(byPriority).sort()).toEqual(["A high", "B high"]);
        expect(titles(both)).toEqual(["B high"]);
    });

    test("AC7: filters by status in the view assigned", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "New", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Working", assignee_id: staffA.person.id, status: "in_progress" });

        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "assigned", status: "in_progress" })))).toEqual(["Working"]);
    });

    test("filters by type in both views", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Incident", type: "incident" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Project", type: "project" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Assigned project", type: "project", assignee_id: staffA.person.id });

        expect(titles(await listAssignmentQueue(admin.sub, query({ type: "project" })))).toEqual(["Project"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "assigned", type: "project" })))).toEqual(["Assigned project"]);
    });

    test("ticket AC73: the filter procurement shows only procurement tickets (BR41)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Laptop baru", type: "procurement" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Error POS", type: "incident" });

        expect(titles(await listAssignmentQueue(admin.sub, query({ type: "procurement" })))).toEqual(["Laptop baru"]);
    });
});

describe("listAssignmentQueue: paging and order", () => {
    test("AC9: 25 tickets give 20 on page 1, 5 on page 2, total 25", async () => {
        for (let index = 0; index < 25; index += 1) await insertTicket(rina, category, { number: BASE_NUMBER + index, title: `Row ${index}` });

        const first = await listAssignmentQueue(admin.sub, query());
        const second = await listAssignmentQueue(admin.sub, query({ page: 2 }));

        expect([first.items.length, second.items.length, first.total, second.total]).toEqual([20, 5, 25, 25]);
        expect(first.items[0]?.title).toBe("Row 0");
        expect(second.items[4]?.title).toBe("Row 24");
    });

    test("the view assigned is ordered by updated_at descending, then number descending", async () => {
        const old = new Date("2026-12-01T00:00:00.000Z");
        const recent = new Date("2026-12-10T00:00:00.000Z");
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Old", assignee_id: staffA.person.id, updated_at: old });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Recent 2", assignee_id: staffA.person.id, updated_at: recent });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Recent 3", assignee_id: staffA.person.id, updated_at: recent });

        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "assigned" })))).toEqual(["Recent 3", "Recent 2", "Old"]);
    });
});

describe("listAssignmentQueue: the row", () => {
    test("AC66: a Requester with no department gives department null; a department gives its slug and name", async () => {
        const gita = await createPerson(PREFIX, "gita", { name: "Gita", departmentSlug: null });
        await insertTicket(gita, category, { number: BASE_NUMBER + 1, title: "No department" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "With department" });

        const result = await listAssignmentQueue(admin.sub, query());

        expect(result.items.map((item) => [item.title, item.department])).toEqual([
            ["No department", null],
            ["With department", { slug: `${PREFIX}gudang`, display_name: "Gudang" }],
        ]);
    });

    test("each row holds the requester name, the assignee, the version, and the allowed actions of the IT Admin", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Unassigned" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Assigned", assignee_id: staffA.person.id, priority: "medium", version: 3 });

        const unassigned = (await listAssignmentQueue(admin.sub, query())).items[0]!;
        const assigned = (await listAssignmentQueue(admin.sub, query({ view: "assigned" }))).items[0]!;

        expect(unassigned).toMatchObject({
            number: BASE_NUMBER + 1, status: "new", requester: { name: "Rina" }, assignee: null, priority: null, target_at: null,
            version: 1, allowed_actions: ["reply", "assign", "reject", "change_type"],
        });
        expect(assigned).toMatchObject({
            requester: { name: "Rina" }, assignee: { id: staffA.person.id, name: "Staff A" }, priority: "medium", version: 3,
            allowed_actions: ["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers"],
        });
    });

    test("the row returns planned_start_at: null for an older assignment and the stored instant for a scheduled one (BR34)", async () => {
        const start = new Date("2027-01-12T06:00:00.000Z");
        await insertTicket(rina, category, { number: BASE_NUMBER + 230, title: "Older", assignee_id: staffA.person.id, target_at: new Date("2027-01-13T06:00:00.000Z") });
        await insertTicket(rina, category, { number: BASE_NUMBER + 231, title: "Scheduled", assignee_id: staffA.person.id, planned_start_at: start, target_at: new Date("2027-01-13T06:00:00.000Z") });

        const items = (await listAssignmentQueue(admin.sub, query({ view: "assigned" }))).items;

        expect(items.find((item) => item.title === "Older")?.planned_start_at).toBeNull();
        expect(items.find((item) => item.title === "Scheduled")?.planned_start_at).toEqual(start);
    });

    test("change_start is listed for a new ticket with an assignee and not after work begins (AC87)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 232, title: "Not started", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 233, title: "Started", status: "in_progress", assignee_id: staffA.person.id });

        const items = (await listAssignmentQueue(admin.sub, query({ view: "assigned" }))).items;

        expect(items.find((item) => item.title === "Not started")?.allowed_actions).toContain("change_start");
        expect(items.find((item) => item.title === "Started")?.allowed_actions).not.toContain("change_start");
    });

    test("the row never names a requester id, a description, or an idempotency key (H04)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1 });

        const item = (await listAssignmentQueue(admin.sub, query())).items[0]!;

        for (const name of ["requester_id", "description", "idempotency_key", "request_hash"]) expect(item).not.toHaveProperty(name);
        expect(item.requester).toEqual({ name: "Rina" });
    });

    test("the answer echoes the query", async () => {
        const result = await listAssignmentQueue(admin.sub, query({ search: "x", type: "incident" }));

        expect(result).toMatchObject({ page: 1, take: 20, query: { view: "unassigned", search: "x", type: "incident" } });
    });
});

describe("listAssignmentQueue: scope (BR2)", () => {
    test("the IT Admin sees the tickets of every Requester, with no department condition", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Gudang" });
        await insertTicket(dani, category, { number: BASE_NUMBER + 2, title: "Finance" });

        expect(titles(await listAssignmentQueue(admin.sub, query())).sort()).toEqual(["Finance", "Gudang"]);
    });

    test("AB15: a session sub with no person row gives 403 and reads nothing", async () => {
        await expect(listAssignmentQueue(`${PREFIX}nobody`, query())).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("listAssignmentQueue: search (S2 N11 shape)", () => {
    test("finds a title in any case", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Printer Lantai 2" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Jaringan mati" });

        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "printer" })))).toEqual(["Printer Lantai 2"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "LANTAI" })))).toEqual(["Printer Lantai 2"]);
    });

    test("TKT-12, tkt-12, and 12 find number 12", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 12, title: "Number twelve" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 13, title: "Number thirteen" });
        const number = BASE_NUMBER + 12;

        for (const search of [`TKT-${number}`, `tkt-${number}`, String(number)]) {
            expect(titles(await listAssignmentQueue(admin.sub, query({ search })))).toEqual(["Number twelve"]);
        }
    });

    test("%, _, backslash, and SQL text are plain text", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Disk 100% penuh" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Disk penuh" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "file_name error" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 4, title: "fileXname error" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 5, title: "x'; --" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 6, title: String.raw`C:\temp error` });

        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "%" })))).toEqual(["Disk 100% penuh"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "_" })))).toEqual(["file_name error"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "'; --" })))).toEqual(["x'; --"]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ search: "\\" })))).toEqual([String.raw`C:\temp error`]);
    });

    test("the search runs inside the view: an assigned ticket is not found in the first view", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Printer assigned", assignee_id: staffA.person.id });

        expect((await listAssignmentQueue(admin.sub, query({ search: "printer" }))).items).toEqual([]);
        expect(titles(await listAssignmentQueue(admin.sub, query({ view: "assigned", search: "printer" })))).toEqual(["Printer assigned"]);
    });
});

describe("listAssignmentQueue: helpers (AC106, BR46)", () => {
    test("AC106: an item lists its helpers sorted by name; an item with none lists an empty array", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Tim", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Sendiri", assignee_id: staffA.person.id });
        await addHelpers({ number: BASE_NUMBER + 1 }, staffB, dani);

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned" }));

        expect(ResponseTicketAssignmentListSchema.safeParse(result).success).toBe(true);
        const byTitle = new Map(result.items.map((item) => [item.title, item.helpers]));
        expect(byTitle.get("Sendiri")).toEqual([]);
        expect(byTitle.get("Tim")).toEqual([{ id: dani.person.id, name: "Dani" }, { id: staffB.person.id, name: "Staff B" }]);
    });

    test("AC106: the assignee_id filter matches the PIC or a helper, and no other ticket", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Pic A", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Helper A", assignee_id: staffB.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Not A", assignee_id: staffB.person.id });
        await addHelpers({ number: BASE_NUMBER + 2 }, staffA);

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned", assignee_id: staffA.person.id }));

        expect(titles(result).sort()).toEqual(["Helper A", "Pic A"]);
        expect(result.total).toBe(2);
    });

    test("AC106: the filter keeps the other filters: a search and a status narrow the PIC-or-helper match", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Printer A", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Printer B", assignee_id: staffB.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "Laptop B", assignee_id: staffB.person.id });
        await addHelpers({ number: BASE_NUMBER + 2 }, staffA);
        await addHelpers({ number: BASE_NUMBER + 3 }, staffA);

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned", assignee_id: staffA.person.id, search: "printer" }));

        expect(titles(result).sort()).toEqual(["Printer A", "Printer B"]);
    });

    test("AC106: the cost stays constant: 12 rows with helpers add one batched read, not one per row", async () => {
        for (let index = 0; index < 12; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + index, assignee_id: staffA.person.id });
            await addHelpers({ number: BASE_NUMBER + index }, staffB, dani);
        }
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listAssignmentQueue(admin.sub, query({ view: "assigned" }));

            expect(result.items).toHaveLength(12);
            expect(result.items.every((item) => item.helpers.length === 2)).toBe(true);
            expect(statements.filter((sql) => /FROM ticket_helpers/.test(sql))).toHaveLength(1);
            expect(statements.length).toBeLessThanOrEqual(7);
        } finally {
            spy.mockRestore();
        }
    });

    test("AC106: a viewer without reply-all gets reply only on the row where the viewer is a helper, and no PIC action on either row", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "Helper row", status: "in_progress", assignee_id: staffA.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "Other row", status: "in_progress", assignee_id: staffA.person.id });
        await addHelpers({ number: BASE_NUMBER + 1 }, admin);
        const session = sessionOf([PERMISSIONS.ticketing.ticketReadAll, PERMISSIONS.ticketing.ticketReplyAssigned, PERMISSIONS.ticketing.ticketWork]);

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned" }), session);

        const actionsOf = (title: string) => result.items.find((item) => item.title === title)?.allowed_actions ?? [];
        expect(actionsOf("Helper row")).toContain("reply");
        expect(actionsOf("Other row")).not.toContain("reply");
        for (const title of ["Helper row", "Other row"]) {
            expect(actionsOf(title)).not.toContain("request_info");
            expect(actionsOf(title)).not.toContain("resolve");
        }
    });

    test("D09: the unassigned view reads no helper rows", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1 });
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listAssignmentQueue(admin.sub, query({ view: "unassigned" }));

            expect(result.items).toHaveLength(1);
            expect(statements.filter((sql) => /FROM ticket_helpers/.test(sql))).toHaveLength(0);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("listAssignmentQueue: cost (D09, T09)", () => {
    test("12 rows cost a fixed number of statements: the person, one list read, and one count (no N+1)", async () => {
        for (let index = 0; index < 12; index += 1) await insertTicket(rina, category, { number: BASE_NUMBER + index });
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listAssignmentQueue(admin.sub, query());

            expect(result.items).toHaveLength(12);
            expect(statements.filter((sql) => /FROM "public"\."tickets"/.test(sql))).toHaveLength(2); // findMany + count
            // Requester, department, and assignee come with the page: a join or one batched read, never one read per row.
            // The person, the list read, the count, and the one batched read of the helpers (ADR 0025, AC106).
            expect(statements.length).toBeLessThanOrEqual(7);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("listAssignmentQueue: the S10 fields of a row (AC35, BR24)", () => {
    const CLOSE = new Date("2027-01-18T03:00:00.000Z");

    test("AC35: a waiting row carries the close moment and the open flag from one `now`; the action stays in the list", async () => {
        const waiting = await insertTicket(rina, category, { number: BASE_NUMBER + 500, status: "waiting_requester", assignee_id: staffA.person.id });
        await prisma.ticket.update({ where: { number: waiting.number }, data: { no_response_close_at: CLOSE } });
        const assigned = (context: { now: Date }) => listAssignmentQueue(admin.sub, query({ view: "assigned" }), ADMIN_SESSION, context);

        const early = (await assigned({ now: new Date("2027-01-18T02:59:00.000Z") })).items[0]!;
        const open = (await assigned({ now: CLOSE })).items[0]!;

        expect(early).toMatchObject({ no_response_close_at: CLOSE, no_response_close_open: false, close_open: false });
        expect(early.allowed_actions).toContain("close_without_response");
        expect(open).toMatchObject({ no_response_close_at: CLOSE, no_response_close_open: true, close_open: false });
    });

    test("AC35: a resolved row carries `close_open` from `close_allowed_at`", async () => {
        await insertTicket(rina, category, {
            number: BASE_NUMBER + 501, status: "resolved", assignee_id: staffA.person.id, resolved_at: new Date("2027-01-11T03:00:00.000Z"), close_allowed_at: CLOSE,
        });
        const assigned = (now: Date) => listAssignmentQueue(admin.sub, query({ view: "assigned" }), ADMIN_SESSION, { now });

        expect((await assigned(new Date("2027-01-18T02:59:00.000Z"))).items[0]!.close_open).toBe(false);
        expect((await assigned(CLOSE)).items[0]!.close_open).toBe(true);
    });
});

describe("listAssignmentQueue: the S6 fields of a row (AC48, AC55, AC57, AC59)", () => {
    const TARGET = new Date("2027-01-12T11:00:00Z");
    const CLOSE_AT = new Date("2027-01-19T03:00:00Z");

    test("AC57, AC59: each row holds the mark from one `now`; a waiting row and a row with no assignee hold none", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 200, title: "late", status: "in_progress", assignee_id: staffA.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 201, title: "waiting", status: "waiting_requester", assignee_id: staffA.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 202, title: "on time", status: "resolved", assignee_id: staffA.person.id, target_at: TARGET, resolved_at: TARGET, close_allowed_at: CLOSE_AT });

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned" }), ADMIN_SESSION, { now: new Date(TARGET.getTime() + 60_000) });

        const marks = Object.fromEntries(result.items.map((item) => [item.title, item.target_mark]));
        expect(ResponseTicketAssignmentListSchema.safeParse(result).success).toBe(true);
        expect(marks).toEqual({ late: "overdue", waiting: null, "on time": "on_time" });
    });

    test("AC48, AC55: a resolved row holds `close_allowed_at` and the action `close` for the IT Admin, also before that time", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 210, title: "resolved", status: "resolved", assignee_id: staffA.person.id, resolved_at: TARGET, close_allowed_at: CLOSE_AT });

        const result = await listAssignmentQueue(admin.sub, query({ view: "assigned" }), ADMIN_SESSION, { now: TARGET });

        expect(result.items[0]).toMatchObject({ close_allowed_at: CLOSE_AT, allowed_actions: ["close"] });
    });

    test("an IT Admin who holds the IT Staff key and is the assignee sees the worker actions of the row (the union)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 220, title: "own work", status: "in_progress", assignee_id: admin.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 221, title: "other work", status: "in_progress", assignee_id: staffA.person.id });

        const withKey = await listAssignmentQueue(admin.sub, query({ view: "assigned" }), sessionOf(presetKeys({ it_admin: true }, ["ticketing:ticket:work"])));
        const withoutKey = await listAssignmentQueue(admin.sub, query({ view: "assigned" }), ADMIN_SESSION);

        const actionsOf = (result: typeof withKey, title: string) => result.items.find((item) => item.title === title)?.allowed_actions;
        expect(actionsOf(withKey, "own work")).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers", "request_info", "resolve"]);
        expect(actionsOf(withKey, "other work")).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers"]);
        expect(actionsOf(withoutKey, "own work")).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers"]);
    });
});
