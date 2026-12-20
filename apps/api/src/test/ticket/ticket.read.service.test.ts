import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../config/prisma.js";
import {
    ResponseTicketCategoryListSchema, ResponseTicketChangeListSchema, ResponseTicketListSchema, ResponseTicketSchema,
    type QueryTicketChangeDTO, type QueryTicketDTO,
} from "../../modules/application/ticket/ticket.schema.js";
import { getTicket, listCategories, listTicketChanges, listTickets } from "../../modules/application/ticket/ticket.service.js";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { startSession } from "../../modules/auth/auth.service.js";
import { startTicket } from "../../modules/application/ticket/work/work.service.js";
import {
    ADMIN_SESSION, addHelpers, cleanupTickets, createCategory, createPerson, insertAttachment, insertChange, insertReply, insertTicket, presetKeys,
    REQUESTER_SESSION, seedCategory, sessionOf, STAFF_SESSION, lockWaiters, waitUntil, type TestPerson,
} from "./ticket.fixture.js";

/** An IT Admin who also holds the work key (the ERP admin adds it to a person who also works tickets). */
const ADMIN_WORKER_SESSION = sessionOf(presetKeys({ it_admin: true }, [PERMISSIONS.ticketing.ticketWork]));

// Fixture prefix `trs-`: cleanup deletes only these rows. Explicit ticket numbers start at 880000 to stay away from the sequence.
const PREFIX = "trs-";
const BASE_NUMBER = 880_000;

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const query = (overrides: Partial<QueryTicketDTO> = {}): QueryTicketDTO => ({ page: 1, take: 20, ...overrides });
const changeQuery = (overrides: Partial<QueryTicketChangeDTO> = {}): QueryTicketChangeDTO => ({ page: 1, take: 20, ...overrides });

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    category = await seedCategory();
});
afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("getTicket and listTicketChanges: helpers (AC95, AC96, AC102, AC105, AB23)", () => {
    const TARGET = new Date("2027-01-13T08:00:00.000Z");
    const staffOf = (label: string, name: string) => createPerson(PREFIX, label, { name, keys: { it_staff: true } });
    /** A ticket in progress with a PIC and the given helpers. */
    async function teamTicket(helpers: TestPerson[]) {
        const pic = await staffOf("pic", "Pic");
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, target_at: TARGET, version: 3 });
        await addHelpers(ticket, ...helpers);
        return { ticket, pic };
    }

    test("AC95 and AC96: a helper reads the detail with viewer_relation helper, the reply action, and no work action or remove", async () => {
        const helper = await staffOf("helper", "Helper");
        const { ticket } = await teamTicket([helper]);

        const detail = await getTicket(helper.sub, ticket.number, STAFF_SESSION);

        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(detail.viewer_relation).toBe("helper");
        expect(detail.allowed_actions).toEqual(["reply"]);
        expect(detail.helpers).toEqual([{ id: helper.person.id, name: "Helper" }]);
    });

    test("AC95: viewer_relation is requester, pic, helper, or none by the person of the session", async () => {
        const helper = await staffOf("helper", "Helper");
        const { ticket, pic } = await teamTicket([helper]);

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).viewer_relation).toBe("requester");
        expect((await getTicket(pic.sub, ticket.number, STAFF_SESSION)).viewer_relation).toBe("pic");
        expect((await getTicket(helper.sub, ticket.number, STAFF_SESSION)).viewer_relation).toBe("helper");
        const admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
        expect((await getTicket(admin.sub, ticket.number, ADMIN_SESSION)).viewer_relation).toBe("none");
    });

    test("AB23: another IT Staff who is neither the PIC nor a helper gets 404 on the detail and on the history", async () => {
        const helper = await staffOf("helper", "Helper");
        const other = await staffOf("other", "Other");
        const { ticket } = await teamTicket([helper]);

        await expect(getTicket(other.sub, ticket.number, STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(listTicketChanges(other.sub, ticket.number, changeQuery(), STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("S22, D14: an IT Staff outside the team gets 404 on the history without waiting for a held FOR UPDATE", async () => {
        const helper = await staffOf("helper", "Helper");
        const other = await staffOf("other", "Other");
        const { ticket } = await teamTicket([helper]);
        const holder = new PgClient({ connectionString: process.env["DATABASE_URL"] });
        await holder.connect();
        try {
            await holder.query("BEGIN");
            await holder.query("SELECT number FROM tickets WHERE number = $1 FOR UPDATE", [ticket.number]);
            const call = listTicketChanges(other.sub, ticket.number, changeQuery(), STAFF_SESSION).then(() => "answered", (error: unknown) => error);
            const outcome = await Promise.race([call, Bun.sleep(1_000).then(() => "waiting")]);

            expect(outcome).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        } finally {
            await holder.query("ROLLBACK").catch(() => undefined);
            await holder.end();
        }
    });

    test("AB25: a helper removed while the history read waits for the ticket lock gets 404", async () => {
        const helper = await staffOf("helper", "Helper");
        const { ticket } = await teamTicket([helper]);
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const holder = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${ticket.number} FOR UPDATE`;
            taken();
            await released;
            await tx.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });
        }, { timeout: 20_000 });
        await lockTaken;

        const call = listTicketChanges(helper.sub, ticket.number, changeQuery(), STAFF_SESSION).then(() => null, (error: unknown) => error);
        await waitUntil(async () => (await lockWaiters()) >= 1);
        release();
        await holder;

        expect(await call).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("AC95: a helper without the read-assigned key gets 404", async () => {
        const helper = await createPerson(PREFIX, "nokey", { name: "No Key", keys: { requester: true } });
        const { ticket } = await teamTicket([]);
        await addHelpers(ticket, helper);

        await expect(getTicket(helper.sub, ticket.number, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404 });
    });

    test("AC102: the Requester detail lists the helpers sorted by name", async () => {
        const bima = await staffOf("bima", "Bima");
        const adi = await staffOf("adi", "Adi");
        const { ticket } = await teamTicket([bima, adi]);

        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(detail.helpers).toEqual([{ id: adi.person.id, name: "Adi" }, { id: bima.person.id, name: "Bima" }]);
        expect(detail.allowed_actions).not.toContain("change_helpers");
    });

    test("AC96: a helper reads the history", async () => {
        const helper = await staffOf("helper", "Helper");
        const { ticket } = await teamTicket([helper]);

        const result = await listTicketChanges(helper.sub, ticket.number, changeQuery(), STAFF_SESSION);

        expect(ResponseTicketChangeListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => item.type)).toEqual(["created"]);
    });

    test("AC105: the history shows the current names of the helpers and the PIC in before and after, from one batched read", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const { ticket, pic } = await teamTicket([adi]);
        await insertChange(ticket.number, adi, "reprioritized", 2,
            { helpers: [{ id: adi.person.id, name: "Adi Lama" }], assignee: { id: pic.person.id, name: "Pic Lama" } },
            { helpers: [{ id: adi.person.id, name: "Adi Lama" }, { id: bima.person.id, name: "Bima Lama" }], assignee: { id: pic.person.id, name: "Pic Lama" } });
        await prisma.person.update({ where: { id: bima.person.id }, data: { name: "Bima Baru" } });
        await prisma.person.update({ where: { id: adi.person.id }, data: { name: "Adi Baru" } });

        const result = await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION);

        const row = result.items.find((item) => item.type === "reprioritized");
        expect(row?.before).toMatchObject({ helpers: [{ id: adi.person.id, name: "Adi Baru" }], assignee: { name: "Pic" } });
        expect(row?.after).toMatchObject({ helpers: [{ id: adi.person.id, name: "Adi Baru" }, { id: bima.person.id, name: "Bima Baru" }] });
    });

    // Multi-assignee QA Q3 (CODE be r1 F4): the names of every history row come from one batched persons read, not one per row.
    test("AC105: three history rows with helpers and a PIC read the current names in batched persons queries, not one per row", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const citra = await staffOf("citra", "Citra");
        const { ticket, pic } = await teamTicket([adi]);
        const team = (helpers: { person: { id: string } }[]) => ({
            helpers: helpers.map(({ person }) => ({ id: person.id, name: "Lama" })), assignee: { id: pic.person.id, name: "Lama" },
        });
        await insertChange(ticket.number, adi, "reprioritized", 2, team([adi]), team([adi, bima]));
        await insertChange(ticket.number, adi, "reprioritized", 3, team([adi, bima]), team([bima, citra]));
        await insertChange(ticket.number, adi, "reprioritized", 4, team([bima, citra]), team([citra]));
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION);

            const rows = result.items.filter((item) => item.type === "reprioritized");
            expect(rows).toHaveLength(3);
            for (const side of rows.flatMap((row) => [row.before, row.after])) expect(side).toMatchObject({ assignee: { name: "Pic" } });
            expect(rows[2]?.after).toMatchObject({ helpers: [{ id: citra.person.id, name: "Citra" }] });
            // Every statement that reads persons, in any shape: the caller by sub, the actor relation of the page, and one
            // batched read of the PIC and helper names. One names read per row would give at least five here.
            expect(statements.filter((sql) => /"public"\."persons"/.test(sql))).toHaveLength(3);
        } finally {
            spy.mockRestore();
        }
    });

    test("AC105: a helper id that no person row holds keeps its stored name", async () => {
        const adi = await staffOf("adi", "Adi");
        const { ticket } = await teamTicket([adi]);
        const gone = crypto.randomUUID();
        await insertChange(ticket.number, adi, "reprioritized", 2, null, { helpers: [{ id: gone, name: "Nama Tersimpan" }] });

        const result = await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION);

        expect(result.items.find((item) => item.type === "reprioritized")?.after).toMatchObject({ helpers: [{ id: gone, name: "Nama Tersimpan" }] });
    });
});

describe("getTicket: the planned start (BR29, BR34, BR35)", () => {
    const START = new Date("2027-01-12T06:00:00.000Z");
    const FINISH = new Date("2027-01-13T08:00:00.000Z");

    test("BR34: an older assignment has planned_start_at null; a scheduled one returns the stored instant to the Requester", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: { it_staff: true } });
        const older = await insertTicket(rina, category, { assignee_id: staff.person.id, target_at: FINISH, version: 2 });
        const planned = await insertTicket(rina, category, { assignee_id: staff.person.id, target_at: FINISH, planned_start_at: START, version: 2 });

        const olderDetail = await getTicket(rina.sub, older.number, REQUESTER_SESSION);
        const plannedDetail = await getTicket(rina.sub, planned.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(plannedDetail).success).toBe(true);
        expect(olderDetail.planned_start_at).toBeNull();
        expect(plannedDetail.planned_start_at).toEqual(START);
        expect(plannedDetail.target_at).toEqual(FINISH);
    });

    test("an unassigned ticket has planned_start_at null", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).planned_start_at).toBeNull();
    });

    test("AC85, BR27: after the staff member starts work on 11 Jan the detail keeps the planned start of 12 Jan", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, target_at: FINISH, planned_start_at: START, version: 2 });

        await startTicket(staff.sub, ticket.number, { version: 2 }, STAFF_SESSION, new Date("2027-01-11T03:00:00.000Z"));
        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(detail.status).toBe("in_progress");
        expect(detail.planned_start_at).toEqual(START);
        expect(detail.target_at).toEqual(FINISH);
    });
});

describe("getTicket: the assignee after a login (department AC20, BR13, A6)", () => {
    test("department AC20: a staff without the key shows the old name until the login, then the new name", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
        const staff = await createPerson(PREFIX, "staff", { name: "Rani Pratama", keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        // ERP removed the IT Staff key; the person row and its name stay (the keys of the last login are replaced at the next login).
        await prisma.personPermission.deleteMany({ where: { person_id: staff.person.id } });
        expect((await getTicket(admin.sub, ticket.number, ADMIN_SESSION)).assignee).toEqual({ id: staff.person.id, name: "Rani Pratama" });

        // ERP renames S1 and S1 logs in with no Ticketing key: the person row is updated, not deleted.
        await startSession({
            sub: staff.sub, sid: `${PREFIX}sid-${crypto.randomUUID()}`, email: staff.person.email, name: "Rani P.", is_system: false,
            division: null, position: "staff", permissions: [], id_token: "t",
        }, { ip: "127.0.0.1", userAgent: "bun-test" });
        const after = await getTicket(admin.sub, ticket.number, ADMIN_SESSION);

        expect(after.assignee).toEqual({ id: staff.person.id, name: "Rani P." });
        expect(await prisma.person.count({ where: { id: staff.person.id } })).toBe(1);
    });
});

describe("listTickets", () => {
    test("AC13 and AC17: the list holds the ticket, with an empty priority and target, in the shared list schema", async () => {
        const gita = await createPerson(PREFIX, "gita", { departmentSlug: null });
        await insertTicket(gita, category, { title: "Gita ticket" });

        const result = await listTickets(gita.sub, query());

        expect(ResponseTicketListSchema.safeParse(result).success).toBe(true);
        expect(result.items).toHaveLength(1);
        expect(result.items[0]).toMatchObject({ title: "Gita ticket", status: "new", priority: null, target_at: null, target_mark: null });
        expect(Object.keys(result.items[0]!).sort()).toEqual(["number", "priority", "status", "target_at", "target_mark", "title", "type", "updated_at"]);
    });

    test("AC21: only the own rows", async () => {
        await insertTicket(rina, category, { title: "Rina one" });
        await insertTicket(dani, category, { title: "Dani one" });

        const result = await listTickets(rina.sub, query());

        expect(result.items.map((item) => item.title)).toEqual(["Rina one"]);
        expect(result.total).toBe(1);
    });

    test("AC24: 25 rows give 20 on page 1, 5 on page 2, total 25", async () => {
        for (let index = 0; index < 25; index += 1) await insertTicket(rina, category, { title: `Row ${index}` });

        const first = await listTickets(rina.sub, query());
        const second = await listTickets(rina.sub, query({ page: 2 }));

        expect([first.items.length, second.items.length, first.total, second.total]).toEqual([20, 5, 25, 25]);
        expect(new Set([...first.items, ...second.items].map((item) => item.number)).size).toBe(25);
    });

    test("AC26: order by updated_at descending, then number descending", async () => {
        const same = new Date("2026-12-01T10:00:00Z");
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "old", updated_at: new Date("2026-11-01T10:00:00Z") });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "same low number", updated_at: same });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "same high number", updated_at: same });
        await insertTicket(rina, category, { number: BASE_NUMBER + 4, title: "newest", updated_at: new Date("2026-12-10T10:00:00Z") });

        const result = await listTickets(rina.sub, query());

        expect(result.items.map((item) => item.title)).toEqual(["newest", "same high number", "same low number", "old"]);
    });

    test("AC27: filter by type and by status", async () => {
        await insertTicket(rina, category, { title: "incident new", type: "incident", status: "new" });
        await insertTicket(rina, category, { title: "service new", type: "service", status: "new" });
        await insertTicket(rina, category, { title: "incident cancelled", type: "incident", status: "cancelled", version: 2 });

        expect((await listTickets(rina.sub, query({ type: "service" }))).items.map((item) => item.title)).toEqual(["service new"]);
        expect((await listTickets(rina.sub, query({ status: "cancelled" }))).items.map((item) => item.title)).toEqual(["incident cancelled"]);
        expect((await listTickets(rina.sub, query({ type: "incident", status: "new" }))).items.map((item) => item.title)).toEqual(["incident new"]);
    });

    test("AC27: search by title in any case", async () => {
        await insertTicket(rina, category, { title: "Printer lantai 2 mati" });
        await insertTicket(rina, category, { title: "Akun email terkunci" });

        expect((await listTickets(rina.sub, query({ search: "PRINTER" }))).items.map((item) => item.title)).toEqual(["Printer lantai 2 mati"]);
        expect((await listTickets(rina.sub, query({ search: "email" }))).items.map((item) => item.title)).toEqual(["Akun email terkunci"]);
    });

    test("AC27 (N11): search by TKT-<n>, tkt-<n>, and <n> finds the number", async () => {
        const target = await insertTicket(rina, category, { number: BASE_NUMBER + 12, title: "Target" });
        await insertTicket(rina, category, { number: BASE_NUMBER + 13, title: "Other" });

        for (const search of [`TKT-${target.number}`, `tkt-${target.number}`, `${target.number}`]) {
            expect((await listTickets(rina.sub, query({ search }))).items.map((item) => item.number)).toEqual([target.number]);
        }
    });

    test("AC27 (A3): TKT-<n> also finds a title that holds <n>, because the title and number matches are joined with OR", async () => {
        const target = await insertTicket(rina, category, { number: BASE_NUMBER + 14, title: "Target" });
        const titled = await insertTicket(rina, category, { number: BASE_NUMBER + 15, title: `Ana ${target.number}` });
        await insertTicket(rina, category, { number: BASE_NUMBER + 16, title: "Other" });

        const found = (await listTickets(rina.sub, query({ search: `TKT-${target.number}` }))).items.map((item) => item.number);

        expect([...found].sort((a, b) => a - b)).toEqual([target.number, titled.number]);
    });

    test("a search for a number of another person finds nothing", async () => {
        const theirs = await insertTicket(dani, category, { number: BASE_NUMBER + 20, title: "Dani private" });

        expect((await listTickets(rina.sub, query({ search: `TKT-${theirs.number}` }))).items).toEqual([]);
    });

    test("AC28 (N11): %, _, quotes, and SQL text are plain text", async () => {
        await insertTicket(rina, category, { title: "Disk 100% penuh" });
        await insertTicket(rina, category, { title: "Disk penuh" });
        await insertTicket(rina, category, { title: "file_name error" });
        await insertTicket(rina, category, { title: "fileXname error" });
        await insertTicket(rina, category, { title: "x'; --" });
        await insertTicket(rina, category, { title: String.raw`C:\temp error` });

        expect((await listTickets(rina.sub, query({ search: "\\" }))).items.map((item) => item.title)).toEqual([String.raw`C:\temp error`]);
        expect((await listTickets(rina.sub, query({ search: "%" }))).items.map((item) => item.title)).toEqual(["Disk 100% penuh"]);
        expect((await listTickets(rina.sub, query({ search: "_" }))).items.map((item) => item.title)).toEqual(["file_name error"]);
        expect((await listTickets(rina.sub, query({ search: "'; --" }))).items.map((item) => item.title)).toEqual(["x'; --"]);
    });

    test("a number that does not fit the column does not break the search", async () => {
        await insertTicket(rina, category, { title: "plain" });

        expect((await listTickets(rina.sub, query({ search: "99999999999999999999" }))).items).toEqual([]);
    });

    test("AC45: a session sub with no person row gives 403", async () => {
        await expect(listTickets(`${PREFIX}nobody`, query())).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("getTicket", () => {
    test("AC13, AC16, AC17: own ticket in the shared schema, priority and target null, department as copied", async () => {
        const ticket = await insertTicket(rina, category, { title: "Detail" });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({
            number: ticket.number, status: "new", priority: null, target_at: null, version: 1, allowed_actions: ["edit", "cancel", "reply", "remove"],
            requester: { id: rina.person.id, name: "Rina" }, department: { slug: `${PREFIX}gudang` }, category: { id: category.id },
        });
    });

    test("the detail never names idempotency_key, request_hash, requester_id, or the sub (H04)", async () => {
        const ticket = await insertTicket(rina, category);

        const text = JSON.stringify(await getTicket(rina.sub, ticket.number, REQUESTER_SESSION));

        for (const secret of ["idempotency_key", "request_hash", "requester_id", "sub", rina.sub]) expect(text).not.toContain(secret);
    });

    test("AC28: the detail holds the files of the create request with name, kind, and size, in position order", async () => {
        const ticket = await insertTicket(rina, category);
        await insertAttachment(ticket, { position: 2, kind: "pdf", name: "scan.pdf", size: 2048 });
        await insertAttachment(ticket, { position: 1, kind: "png", name: "foto.png", size: 1024 });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result.attachments.map((item) => [item.kind, item.original_name, item.size_bytes, item.deleted_at])).toEqual([
            ["png", "foto.png", 1024, null],
            ["pdf", "scan.pdf", 2048, null],
        ]);
        expect(JSON.stringify(result)).not.toContain("object_key");
    });

    test("AC28: no file of another ticket and no file of a reply shows in the detail", async () => {
        const ticket = await insertTicket(rina, category);
        const other = await insertTicket(rina, category);
        const reply = await insertReply(ticket, rina);
        await insertAttachment(other, { name: "other.png" });
        await insertAttachment(ticket, { replyId: reply.id, name: "reply.png" });
        await insertAttachment(ticket, { name: "own.png" });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(result.attachments.map((item) => item.original_name)).toEqual(["own.png"]);
    });

    test("AC45 read side: a deleted create file shows deleted_at and no name", async () => {
        const ticket = await insertTicket(rina, category);
        await insertAttachment(ticket, { deleted: true });

        const [item] = (await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).attachments;

        expect(item).toMatchObject({ original_name: null, kind: "png" });
        expect(item?.deleted_at).toBeInstanceOf(Date);
    });

    test.each([
        ["new", ["edit", "cancel", "reply", "remove"]],
        ["in_progress", ["reply", "remove"]],
        ["waiting_requester", ["reply", "remove"]],
        ["resolved", []], ["closed", []], ["rejected", []], ["cancelled", []],
    ] as const)("allowed_actions of a %s ticket follows the validator (T11)", async (status, expected) => {
        const ticket = await insertTicket(rina, category, { status, version: 2 });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).allowed_actions).toEqual([...expected]);
    });

    test.each([
        ["new", true], ["in_progress", true], ["waiting_requester", true],
        ["resolved", false], ["closed", false], ["rejected", false], ["cancelled", false],
    ] as const)("removable of a live create file in %s is %s; a deleted create file is never removable", async (status, expected) => {
        const ticket = await insertTicket(rina, category, { status, version: 2 });
        await insertAttachment(ticket, { position: 1 });
        await insertAttachment(ticket, { position: 2, deleted: true });

        const [live, gone] = (await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).attachments;

        expect(live?.removable).toBe(expected);
        expect(gone?.removable).toBe(false);
    });

    test("a ticket with no file gives an empty list", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).attachments).toEqual([]);
    });

    test("AC34: allowed_actions is empty for a cancelled ticket", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).allowed_actions).toEqual([]);
    });

    test("AC22, AB2, AB10: another person's number and a missing number give the same 404", async () => {
        const theirs = await insertTicket(dani, category);

        const foreign = await getTicket(rina.sub, theirs.number, REQUESTER_SESSION).catch((error: unknown) => error);
        const missing = await getTicket(rina.sub, BASE_NUMBER + 999, REQUESTER_SESSION).catch((error: unknown) => error);

        expect(foreign).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((foreign as Error).message).toBe((missing as Error).message);
    });

    test("AC45: a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(getTicket(`${PREFIX}nobody`, ticket.number, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("listTicketChanges", () => {
    const addEdits = async (ticketNumber: number, actorId: string, count: number) => {
        for (let version = 2; version < 2 + count; version += 1) {
            await prisma.ticketChange.create({
                data: { ticket_number: ticketNumber, type: "edited", version, actor_id: actorId, before: { title: `t${version - 1}` }, after: { title: `t${version}` } },
            });
        }
    };

    test("AC29: oldest first, with the actor name, in the shared list schema", async () => {
        const ticket = await insertTicket(rina, category);
        await addEdits(ticket.number, rina.person.id, 2);

        const result = await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION);

        expect(ResponseTicketChangeListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => [item.type, item.version])).toEqual([["created", 1], ["edited", 2], ["edited", 3]]);
        expect(result.items[0]).toMatchObject({ actor: { name: "Rina" }, before: null, after: { status: "new" } });
        expect(result.items[1]).toMatchObject({ before: { title: "t1" }, after: { title: "t2" } });
        expect(result.total).toBe(3);
    });

    test("AC29: paged", async () => {
        const ticket = await insertTicket(rina, category);
        await addEdits(ticket.number, rina.person.id, 4);

        const second = await listTicketChanges(rina.sub, ticket.number, changeQuery({ page: 2, take: 2 }), REQUESTER_SESSION);

        expect(second.items.map((item) => item.version)).toEqual([3, 4]);
        expect(second).toMatchObject({ total: 5, page: 2, take: 2 });
    });

    test("the actor shows the current name of the person (S1 A6)", async () => {
        const ticket = await insertTicket(rina, category);
        await prisma.person.update({ where: { id: rina.person.id }, data: { name: "Rina Baru" } });

        expect((await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION)).items[0]!.actor).toEqual({ name: "Rina Baru" });
    });

    test("AC22, AB2: the history of another person's ticket and of a missing ticket gives 404", async () => {
        const theirs = await insertTicket(dani, category);

        await expect(listTicketChanges(rina.sub, theirs.number, changeQuery(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(listTicketChanges(rina.sub, BASE_NUMBER + 999, changeQuery(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("AC45: a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(listTicketChanges(`${PREFIX}nobody`, ticket.number, changeQuery(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("listCategories", () => {
    test("holds only active categories, ordered by sort order then name, as id and name", async () => {
        await createCategory(`${PREFIX}active`, true);
        await createCategory(`${PREFIX}inactive`, false);

        const result = await listCategories(rina.sub);

        expect(ResponseTicketCategoryListSchema.safeParse(result).success).toBe(true);
        const names = result.items.map((item) => item.name);
        expect(names).toContain(`${PREFIX}active`);
        expect(names).not.toContain(`${PREFIX}inactive`);
        expect(names.slice(0, 5)).toEqual(["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Lainnya"]);
        expect(Object.keys(result.items[0]!).sort()).toEqual(["id", "name"]);
    });

    test("holds at most 100 rows", async () => {
        await prisma.category.createMany({
            data: Array.from({ length: 105 }, (_, index) => ({ name: `${PREFIX}bulk-${String(index).padStart(3, "0")}`, sort_order: 950, is_active: true })),
        });

        expect((await listCategories(rina.sub)).items.length).toBe(100);
    });

    test("AC45: a session sub with no person row gives 403 (flow.md → Access gate, step 6)", async () => {
        await expect(listCategories(`${PREFIX}nobody`)).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("getTicket: assignee and reject_reason (S5 T7)", () => {
    test("AC61: the detail names the assignee with the current name", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Rina Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id });
        await prisma.person.update({ where: { id: staff.person.id }, data: { name: "Rina Renamed" } });

        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(detail.assignee).toEqual({ id: staff.person.id, name: "Rina Renamed" });
        expect(detail.priority).toBe("high");
        expect(detail.target_at).not.toBeNull();
    });

    test("AC14: a ticket with no assignee gives assignee, priority, target, and reject_reason as null", async () => {
        const ticket = await insertTicket(rina, category);

        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect([detail.assignee, detail.priority, detail.target_at, detail.reject_reason]).toEqual([null, null, null, null]);
    });

    test("AC30: the detail holds reject_reason from the rejected history row", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(rina, category, { status: "rejected", version: 2 });
        await insertChange(ticket.number, admin, "rejected", 2, { status: "new" }, { status: "rejected", reason: "Di luar lingkup\nlayanan IT" });

        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(detail.status).toBe("rejected");
        expect(detail.reject_reason).toBe("Di luar lingkup\nlayanan IT");
    });

    test("AC30: reject_reason is null for a status other than rejected, also when an old rejected row exists", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(rina, category, { status: "new", version: 2 });
        await insertChange(ticket.number, admin, "rejected", 2, { status: "new" }, { status: "rejected", reason: "stale row" });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).reject_reason).toBeNull();
    });

    test("AC63: a reason with a script tag returns as typed", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(rina, category, { status: "rejected", version: 2 });
        await insertChange(ticket.number, admin, "rejected", 2, { status: "new" }, { status: "rejected", reason: "<script>alert(1)</script>" });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).reject_reason).toBe("<script>alert(1)</script>");
    });

    test("the fixture refuses a priority or a target without an assignee (tickets_assignment_complete)", async () => {
        await expect(insertTicket(rina, category, { priority: "high" })).rejects.toThrow("needs an assignee_id");
    });
});

describe("reader scope by role (S5 T13, BR2, AB18)", () => {
    test("AC64: the IT Admin reads a ticket of any Requester, with the actions of the IT Admin", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(dani, category, { title: "Dani ticket" });

        const detail = await getTicket(admin.sub, ticket.number, ADMIN_SESSION);

        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(detail).toMatchObject({ title: "Dani ticket", requester: { name: "Dani" }, allowed_actions: ["reply", "assign", "reject", "change_type"] });
    });

    test("AC64: a missing number gives 404 for the IT Admin", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });

        await expect(getTicket(admin.sub, BASE_NUMBER + 999, ADMIN_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("AB18: a Requester reads another person's ticket and history as 404; the IT Admin gets 200", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const theirs = await insertTicket(dani, category);

        await expect(getTicket(rina.sub, theirs.number, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404 });
        await expect(listTicketChanges(rina.sub, theirs.number, changeQuery(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404 });
        expect((await getTicket(admin.sub, theirs.number, ADMIN_SESSION)).number).toBe(theirs.number);
        expect((await listTicketChanges(admin.sub, theirs.number, changeQuery(), ADMIN_SESSION)).total).toBe(1);
    });

    test("allowed_actions differs by viewer on one assigned new ticket", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        // BR17 ends edit and cancel with the assignment. The S3 rows reply and remove stay for the Requester.
        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).allowed_actions).toEqual(["reply", "remove"]);
        expect((await getTicket(admin.sub, ticket.number, ADMIN_SESSION)).allowed_actions)
            .toEqual(["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers"]);
    });

    test("a session with no key reads no ticket, the least privilege (no role default exists)", async () => {
        const own = await insertTicket(rina, category);

        await expect(getTicket(rina.sub, own.number, sessionOf([]))).rejects.toMatchObject({ statusCode: 404 });
    });
});

// S11 T8 (ADR 0019 decision 4): the detail and history scope follow the shared predicate `canOpenTicketDetail`. One case per role.
describe("detail and history scope: the shared predicate (S11 T8)", () => {
    test("a Requester reads the own ticket (200) and the own history", async () => {
        const own = await insertTicket(rina, category, { title: "Own" });

        expect((await getTicket(rina.sub, own.number, REQUESTER_SESSION)).title).toBe("Own");
        expect((await listTicketChanges(rina.sub, own.number, changeQuery(), REQUESTER_SESSION)).total).toBe(1);
    });

    test("a Requester gets 404 on the detail and on the history of another person's ticket", async () => {
        const theirs = await insertTicket(dani, category);

        await expect(getTicket(rina.sub, theirs.number, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(listTicketChanges(rina.sub, theirs.number, changeQuery(), REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("the IT Admin reads any ticket and history (200)", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const theirs = await insertTicket(dani, category);

        expect((await getTicket(admin.sub, theirs.number, ADMIN_SESSION)).number).toBe(theirs.number);
        expect((await listTicketChanges(admin.sub, theirs.number, changeQuery(), ADMIN_SESSION)).total).toBe(1);
    });

    test("the IT Staff reads a ticket assigned to that person (200)", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const assigned = await insertTicket(dani, category, { assignee_id: staff.person.id, version: 2 });

        expect((await getTicket(staff.sub, assigned.number, STAFF_SESSION)).number).toBe(assigned.number);
        expect((await listTicketChanges(staff.sub, assigned.number, changeQuery(), STAFF_SESSION)).total).toBe(1);
    });

    test("the IT Staff gets 404 on a ticket that is unassigned or assigned to another person", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const other = await createPerson(PREFIX, "other", { name: "Other" });
        const unassigned = await insertTicket(dani, category);
        const foreign = await insertTicket(dani, category, { assignee_id: other.person.id, version: 2 });

        for (const ticket of [unassigned, foreign]) {
            await expect(getTicket(staff.sub, ticket.number, STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
            await expect(listTicketChanges(staff.sub, ticket.number, changeQuery(), STAFF_SESSION)).rejects.toMatchObject({ statusCode: 404 });
        }
    });
});

describe("listTicketChanges: current names and the S5 rows (S5 T13)", () => {
    const rowOf = (items: Awaited<ReturnType<typeof listTicketChanges>>["items"], type: string) => items.find((item) => item.type === type)!;

    test("AC53: a renamed actor and a renamed staff show the new name", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Old Admin" });
        const staff = await createPerson(PREFIX, "staff", { name: "Old Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });
        await insertChange(ticket.number, admin, "assigned", 2,
            { assignee: null, priority: null, target_at: null },
            { assignee: { id: staff.person.id, name: "Old Staff" }, priority: "high", target_at: "2027-01-11T11:00:00.000Z" });
        await prisma.person.update({ where: { id: admin.person.id }, data: { name: "New Admin" } });
        await prisma.person.update({ where: { id: staff.person.id }, data: { name: "New Staff" } });

        const result = await listTicketChanges(admin.sub, ticket.number, changeQuery(), ADMIN_SESSION);

        const row = rowOf(result.items, "assigned");
        expect(row.actor).toEqual({ name: "New Admin" });
        expect(row.after).toMatchObject({ assignee: { id: staff.person.id, name: "New Staff" }, priority: "high" });
        expect(row.before).toEqual({ assignee: null, priority: null, target_at: null });
    });

    test("a reassign row names both staff with the current names", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const first = await createPerson(PREFIX, "first", { name: "First Old" });
        const second = await createPerson(PREFIX, "second", { name: "Second Old" });
        const ticket = await insertTicket(rina, category, { assignee_id: second.person.id, version: 3 });
        await insertChange(ticket.number, admin, "reassigned", 3,
            { assignee: { id: first.person.id, name: "First Old" } }, { assignee: { id: second.person.id, name: "Second Old" } });
        await prisma.person.update({ where: { id: first.person.id }, data: { name: "First New" } });

        const row = rowOf((await listTicketChanges(admin.sub, ticket.number, changeQuery(), ADMIN_SESSION)).items, "reassigned");

        expect(row.before).toEqual({ assignee: { id: first.person.id, name: "First New" } });
        expect(row.after).toEqual({ assignee: { id: second.person.id, name: "Second Old" } });
    });

    test("the stored name stays when the person no longer exists", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(rina, category, { version: 2 });
        await insertChange(ticket.number, admin, "reassigned", 2,
            { assignee: { id: crypto.randomUUID(), name: "Gone Person" } }, { assignee: { id: crypto.randomUUID(), name: "Other Gone" } });

        const row = rowOf((await listTicketChanges(admin.sub, ticket.number, changeQuery(), ADMIN_SESSION)).items, "reassigned");

        expect(row.before).toMatchObject({ assignee: { name: "Gone Person" } });
        expect(row.after).toMatchObject({ assignee: { name: "Other Gone" } });
    });

    test("AC63: a reject reason with a script tag returns as typed", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const ticket = await insertTicket(rina, category, { status: "rejected", version: 2 });
        await insertChange(ticket.number, admin, "rejected", 2, { status: "new" }, { status: "rejected", reason: "<script>alert(1)</script>" });

        const row = rowOf((await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION)).items, "rejected");

        expect(row.after).toEqual({ status: "rejected", reason: "<script>alert(1)</script>" });
    });

    test("D09: the number of person reads does not grow with the number of assignment rows", async () => {
        const admin = await createPerson(PREFIX, "admin", { name: "Admin" });
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const personReads = async (ticketNumber: number): Promise<number> => {
            const statements: string[] = [];
            const original = PgClient.prototype.query;
            const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
                const first = args[0];
                statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
                return (original as (...a: unknown[]) => unknown).apply(this, args);
            } as never);
            try {
                await listTicketChanges(admin.sub, ticketNumber, changeQuery(), ADMIN_SESSION);
            } finally {
                spy.mockRestore();
            }
            return statements.filter((sql) => /FROM "public"\."persons"/.test(sql)).length;
        };
        const small = await insertTicket(rina, category, { version: 3 });
        for (let version = 2; version <= 3; version += 1) {
            await insertChange(small.number, admin, "reassigned", version, { assignee: { id: staff.person.id, name: "S" } }, { assignee: { id: staff.person.id, name: "S" } });
        }
        const large = await insertTicket(rina, category, { version: 13 });
        for (let version = 2; version <= 13; version += 1) {
            await insertChange(large.number, admin, "reassigned", version, { assignee: { id: staff.person.id, name: "S" } }, { assignee: { id: staff.person.id, name: "S" } });
        }

        expect(await personReads(large.number)).toBe(await personReads(small.number));
    });
});

describe("getTicket: the S6 columns (S6 T7)", () => {
    test("the detail names the stored first response, resolve, and close times; the mark and the solution stay null until T11 and T12", async () => {
        const staff = await createPerson(PREFIX, "staf", { keys: { it_staff: true } });
        const firstResponse = new Date("2027-01-12T03:00:00Z");
        const resolvedAt = new Date("2027-01-13T03:00:00Z");
        const closeAllowedAt = new Date("2027-01-20T03:00:00Z");
        const ticket = await insertTicket(rina, category, {
            status: "resolved", assignee_id: staff.person.id,
            first_responded_at: firstResponse, resolved_at: resolvedAt, close_allowed_at: closeAllowedAt,
        });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result.first_responded_at).toEqual(firstResponse);
        expect(result.resolved_at).toEqual(resolvedAt);
        expect(result.close_allowed_at).toEqual(closeAllowedAt);
    });

    test("a waiting fixture holds `waiting_since` through the helper, so the CHECK accepts the row", async () => {
        const staff = await createPerson(PREFIX, "staf2", { keys: { it_staff: true } });
        const waitingSince = new Date("2027-01-12T03:00:00Z");

        const ticket = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id, waiting_since: waitingSince });

        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).waiting_since).toEqual(waitingSince);
    });
});

describe("S6 T12: the reader scope of the IT Staff role (AC7, AC8, AC9, AB1, AB3)", () => {
    let s1: TestPerson;
    let s2: TestPerson;
    let eka: TestPerson;
    let admin: TestPerson;

    beforeEach(async () => {
        s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
        eka = await createPerson(PREFIX, "eka", { name: "Eka", keys: { requester: true, it_staff: true } });
        admin = await createPerson(PREFIX, "adm", { name: "Admin", keys: { it_admin: true } });
    });

    const notFound = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });

    test("AC7, AB1: S1 reads a ticket that is not assigned to S1 as 404 on the detail and the history; the body equals a missing number", async () => {
        const theirs = await insertTicket(rina, category, { assignee_id: s2.person.id });

        await notFound(getTicket(s1.sub, theirs.number, STAFF_SESSION));
        await notFound(listTicketChanges(s1.sub, theirs.number, changeQuery(), STAFF_SESSION));
        const foreign = await getTicket(s1.sub, theirs.number, STAFF_SESSION).catch((error: Error) => error.message);
        const missing = await getTicket(s1.sub, 999_999_901, STAFF_SESSION).catch((error: Error) => error.message);
        expect(foreign).toBe(missing);
    });

    test("AC7: an unassigned ticket is out of the scope of the IT Staff", async () => {
        const open = await insertTicket(rina, category);

        await notFound(getTicket(s1.sub, open.number, STAFF_SESSION));
    });

    test("S1 reads the detail and the history of an own assigned ticket", async () => {
        const mine = await insertTicket(rina, category, { assignee_id: s1.person.id });

        const detail = await getTicket(s1.sub, mine.number, STAFF_SESSION);
        const history = await listTicketChanges(s1.sub, mine.number, changeQuery(), STAFF_SESSION);

        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(detail).toMatchObject({ number: mine.number, requester: { name: "Rina" }, assignee: { name: "S1" } });
        expect(history.total).toBe(1);
    });

    test("AC8, AB3: after a reassign the old assignee gets 404 and the new one reads the ticket", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: s1.person.id });
        expect((await getTicket(s1.sub, ticket.number, STAFF_SESSION)).number).toBe(ticket.number);

        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: s2.person.id } });

        await notFound(getTicket(s1.sub, ticket.number, STAFF_SESSION));
        await notFound(listTicketChanges(s1.sub, ticket.number, changeQuery(), STAFF_SESSION));
        expect((await getTicket(s2.sub, ticket.number, STAFF_SESSION)).number).toBe(ticket.number);
    });

    test("Eka (a session of the IT Staff preset keys only) reads only assigned tickets: an own request is 404", async () => {
        const own = await insertTicket(eka, category);
        const assigned = await insertTicket(rina, category, { assignee_id: eka.person.id });

        await notFound(getTicket(eka.sub, own.number, STAFF_SESSION));
        expect((await getTicket(eka.sub, assigned.number, STAFF_SESSION)).number).toBe(assigned.number);
    });

    test("AC9: the IT Admin reads any ticket, assigned or not", async () => {
        const open = await insertTicket(rina, category);
        const assigned = await insertTicket(dani, category, { assignee_id: s1.person.id });

        expect((await getTicket(admin.sub, open.number, ADMIN_SESSION)).number).toBe(open.number);
        expect((await getTicket(admin.sub, assigned.number, ADMIN_SESSION)).number).toBe(assigned.number);
    });

    test("a Requester still reads only own tickets", async () => {
        const theirs = await insertTicket(dani, category);

        await notFound(getTicket(rina.sub, theirs.number, REQUESTER_SESSION));
    });
});

describe("S6 T12: the answer fields (AC39, AC59, S6 BR16, BR23)", () => {
    let s1: TestPerson;
    let a1: TestPerson;
    let a2: TestPerson;

    beforeEach(async () => {
        s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
        a2 = await createPerson(PREFIX, "a2", { name: "A2", keys: { it_admin: true, it_staff: true } });
    });

    const TARGET = new Date("2027-01-12T11:00:00Z");

    test("AC39: `solution` is the latest solution entry while resolved, and the body, the sender name, and the time of that entry", async () => {
        const ticket = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, version: 6 });
        await insertReply(ticket, s1, { senderRole: "it_staff", kind: "solution", body: "Solusi lama", version: 3 });
        await insertReply(ticket, rina, { senderRole: "requester", kind: "explanation", body: "Masih bermasalah", version: 4 });
        const latest = await insertReply(ticket, s1, { senderRole: "it_staff", kind: "solution", body: "Solusi baru", version: 6 });

        const detail = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(detail).success).toBe(true);
        expect(detail.solution).toEqual({ body: "Solusi baru", sender: { name: "S1" }, created_at: latest.created_at });
    });

    test("AC39: `solution` stays while closed and is null for in_progress after a reopen, though the old solution is in the thread", async () => {
        const closed = await insertTicket(rina, category, { status: "closed", assignee_id: s1.person.id, version: 4, resolved_at: new Date("2027-01-12T03:00:00Z"), close_allowed_at: new Date("2027-01-19T03:00:00Z") });
        await insertReply(closed, s1, { senderRole: "it_staff", kind: "solution", body: "Selesai", version: 3 });
        const reopened = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 5 });
        await insertReply(reopened, s1, { senderRole: "it_staff", kind: "solution", body: "Pernah selesai", version: 3 });
        await insertReply(reopened, rina, { senderRole: "requester", kind: "explanation", body: "Belum", version: 4 });

        expect((await getTicket(rina.sub, closed.number, REQUESTER_SESSION)).solution?.body).toBe("Selesai");
        expect((await getTicket(rina.sub, reopened.number, REQUESTER_SESSION)).solution).toBeNull();
    });

    test("AC39: a deleted-looking or missing solution gives null when the ticket has none", async () => {
        const ticket = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, version: 2 });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).solution).toBeNull();
    });

    test("AC59: `target_mark` of the detail follows `now`: the target time gives none, one minute later overdue", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, target_at: TARGET });

        const onTime = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: TARGET });
        const late = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: new Date(TARGET.getTime() + 60_000) });

        expect([onTime.target_mark, late.target_mark]).toEqual([null, "overdue"]);
    });

    test("AC58: a resolved ticket resolved after the target is overdue, and on time when resolved at the target", async () => {
        const lateOne = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, target_at: TARGET, resolved_at: new Date(TARGET.getTime() + 60_000), close_allowed_at: new Date(TARGET.getTime() + 7 * 86_400_000) });
        const onTimeOne = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, target_at: TARGET, resolved_at: TARGET, close_allowed_at: new Date(TARGET.getTime() + 7 * 86_400_000) });

        expect((await getTicket(rina.sub, lateOne.number, REQUESTER_SESSION)).target_mark).toBe("overdue");
        expect((await getTicket(rina.sub, onTimeOne.number, REQUESTER_SESSION)).target_mark).toBe("on_time");
    });

    test("allowed_actions: the assignee S1 gets reply and start; Rina gets reply and remove; A1, who is not the assignee, gets the admin actions", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: s1.person.id });

        expect((await getTicket(s1.sub, ticket.number, STAFF_SESSION)).allowed_actions).toEqual(["reply", "start"]);
        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).allowed_actions).toEqual(["reply", "remove"]);
        expect((await getTicket(a1.sub, ticket.number, ADMIN_SESSION)).allowed_actions)
            .toEqual(["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers"]);
    });

    test("allowed_actions: A2 (IT Admin and IT Staff key) who is the assignee gets the union; without the key the worker actions are absent", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: a2.person.id });

        expect((await getTicket(a2.sub, ticket.number, ADMIN_WORKER_SESSION)).allowed_actions)
            .toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers", "request_info", "resolve"]);
        expect((await getTicket(a2.sub, ticket.number, ADMIN_SESSION)).allowed_actions)
            .toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers"]);
    });

    test("allowed_actions: Rina gets reopen for a resolved ticket and the worker and the IT Admin get close", async () => {
        const ticket = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, version: 3 });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).allowed_actions).toEqual(["reopen"]);
        expect((await getTicket(s1.sub, ticket.number, STAFF_SESSION)).allowed_actions).toEqual(["close"]);
        expect((await getTicket(a1.sub, ticket.number, ADMIN_SESSION)).allowed_actions).toEqual(["close"]);
    });
});

describe("S10 T11: the open flags and the close reason of the detail (AC26, AC27, AC34)", () => {
    const CLOSE = new Date("2027-01-18T03:00:00.000Z");
    const BEFORE = new Date("2027-01-18T02:59:00.000Z");

    test("AC34: `no_response_close_open` is false at 09:59 and true at 10:00 WIB, from one `now`", async () => {
        const staff = await createPerson(PREFIX, "staf20", { keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { no_response_close_at: CLOSE } });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: BEFORE })).no_response_close_open).toBe(false);
        const open = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: CLOSE });
        expect(open.no_response_close_open).toBe(true);
        expect(open.close_open).toBe(false);
        expect(open.no_response_close_at).toEqual(CLOSE);
    });

    test("AC34: `close_open` is true from `close_allowed_at` on a resolved ticket", async () => {
        const staff = await createPerson(PREFIX, "staf21", { keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, {
            status: "resolved", assignee_id: staff.person.id, resolved_at: new Date("2027-01-11T03:00:00.000Z"), close_allowed_at: CLOSE,
        });

        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: BEFORE })).close_open).toBe(false);
        const open = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION, { now: CLOSE });
        expect(open.close_open).toBe(true);
        expect(open.no_response_close_open).toBe(false);
    });

    test("AC20: `close_reason` is the reason of the latest `closed_no_response` row, in the same query as `reject_reason`", async () => {
        const staff = await createPerson(PREFIX, "staf22", { keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "closed", assignee_id: staff.person.id, version: 3 });
        await insertChange(ticket.number, staff, "closed_no_response", 3, { status: "waiting_requester" }, { status: "closed", reason: "Pemohon tidak menjawab" });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result.close_reason).toBe("Pemohon tidak menjawab");
        expect(result.reject_reason).toBeNull();
    });

    test("`close_reason` is null for a ticket closed by the normal close and for a ticket that waits", async () => {
        const staff = await createPerson(PREFIX, "staf23", { keys: { it_staff: true } });
        const closed = await insertTicket(rina, category, { status: "closed", assignee_id: staff.person.id, version: 3 });
        await insertChange(closed.number, staff, "closed", 3, { status: "resolved" }, { status: "closed" });
        const waiting = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id });

        expect((await getTicket(rina.sub, closed.number, REQUESTER_SESSION)).close_reason).toBeNull();
        expect((await getTicket(rina.sub, waiting.number, REQUESTER_SESSION)).close_reason).toBeNull();
    });

    test("`reject_reason` still reads the latest `rejected` row", async () => {
        const admin = await createPerson(PREFIX, "adm20", { keys: { it_admin: true } });
        const ticket = await insertTicket(rina, category, { status: "rejected", version: 2 });
        await insertChange(ticket.number, admin, "rejected", 2, { status: "new" }, { status: "rejected", reason: "Bukan tugas IT" });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(result.reject_reason).toBe("Bukan tugas IT");
        expect(result.close_reason).toBeNull();
    });
});

describe("S10 T7: the stored wait moments and the system actor", () => {
    test("the detail names the stored drop and close moments; the flags and the reason stay neutral until T11", async () => {
        const staff = await createPerson(PREFIX, "staf10", { keys: { it_staff: true } });
        const drop = new Date("2027-01-18T03:00:00Z");
        const reminder = new Date("2027-01-15T03:00:00Z");
        const close = new Date("2027-01-18T03:00:00Z");
        const ticket = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id });
        await prisma.ticket.update({
            where: { number: ticket.number },
            data: { priority_reminder_at: reminder, next_priority_drop_at: drop, no_response_close_at: close },
        });

        const result = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result.priority_drop_at).toEqual(drop);
        expect(result.no_response_close_at).toEqual(close);
        expect(result.no_response_close_open).toBe(false);
        expect(result.close_open).toBe(false);
        expect(result.close_reason).toBeNull();
    });

    test("the history shows a row without an actor as `actor: null` and keeps the row in the list", async () => {
        const staff = await createPerson(PREFIX, "staf11", { keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "waiting_requester", assignee_id: staff.person.id });
        await prisma.ticketChange.create({
            data: {
                ticket_number: ticket.number, type: "priority_dropped", version: 2, actor_id: null,
                before: { priority: "high" }, after: { priority: "medium", next_priority_drop_at: null },
            },
        });

        const result = await listTicketChanges(rina.sub, ticket.number, changeQuery(), REQUESTER_SESSION);

        expect(ResponseTicketChangeListSchema.safeParse(result).success).toBe(true);
        expect(result.total).toBe(2);
        expect(result.items.map((item) => item.type)).toEqual(["created", "priority_dropped"]);
        expect(result.items[1]!.actor).toBeNull();
        expect(result.items[0]!.actor).toEqual({ name: "Rina" });
    });
});
