import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type RequestTicketEditDTO } from "../../modules/application/ticket/ticket.schema.js";
import {
    cancelTicket as cancelTicketAs, editTicket as editTicketAs, getTicket as getTicketAs,
} from "../../modules/application/ticket/ticket.service.js";
import {
    cleanupTickets, REQUESTER_SESSION, createCategory, createPerson, insertTicket, lockWaiters, seedCategory, waitUntil, withFailingChangeInsert,
    type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `tch-`: cleanup deletes only these rows.
const PREFIX = "tch-";

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let other: Awaited<ReturnType<typeof seedCategory>>;

// Every actor of this file is a Requester: the calls pass the Requester session.
const cancelTicket = (sub: string, number: number, input: Parameters<typeof cancelTicketAs>[2]) => cancelTicketAs(sub, number, input, REQUESTER_SESSION);
const editTicket = (sub: string, number: number, input: RequestTicketEditDTO) => editTicketAs(sub, number, input, REQUESTER_SESSION);
const getTicket = (sub: string, number: number) => getTicketAs(sub, number, REQUESTER_SESSION);

// The defaults equal the values of `insertTicket`, so a test names only the field that it changes.
const editBody = (overrides: Partial<RequestTicketEditDTO> = {}): RequestTicketEditDTO => ({
    title: "Fixture ticket",
    type: "incident",
    category_id: category.id,
    description: "Fixture description",
    version: 1,
    ...overrides,
});

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    category = await seedCategory();
    other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

describe("cancelTicket", () => {
    test("AC32: cancels a new ticket: status cancelled, version 2, one cancelled row by the requester, no reason", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await cancelTicket(rina.sub, ticket.number, { version: 1 });

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "cancelled", version: 2, allowed_actions: [] });
        const rows = await history(ticket.number);
        expect(rows.map((row) => row.type)).toEqual(["created", "cancelled"]);
        expect(rows[1]).toMatchObject({ version: 2, actor_id: rina.person.id, before: { status: "new" }, after: { status: "cancelled" } });
    });

    test("AC33, AB3: another person's cancel gives 404 and nothing changes", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(cancelTicket(dani.sub, ticket.number, { version: 1 })).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });

        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("a missing number gives 404", async () => {
        await expect(cancelTicket(rina.sub, 999_999_999, { version: 1 })).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(cancelTicket(`${PREFIX}nobody`, ticket.number, { version: 1 })).rejects.toMatchObject({ statusCode: 403 });
    });

    test("AC34: a second cancel gives 409 INVALID_STATUS_TRANSITION and nothing changes", async () => {
        const ticket = await insertTicket(rina, category);
        await cancelTicket(rina.sub, ticket.number, { version: 1 });

        await expect(cancelTicket(rina.sub, ticket.number, { version: 2 })).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect(await stored(ticket.number)).toMatchObject({ status: "cancelled", version: 2 });
        expect(await history(ticket.number)).toHaveLength(2);
    });

    test("AC33, AC35: an in_progress ticket gives 409 and the status stays", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress" });

        await expect(cancelTicket(rina.sub, ticket.number, { version: 1 })).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect((await stored(ticket.number)).status).toBe("in_progress");
    });

    test("AC53 (cancel): a failed history insert keeps the status and the version", async () => {
        const ticket = await insertTicket(rina, category);

        await withFailingChangeInsert(async () => {
            await expect(cancelTicket(rina.sub, ticket.number, { version: 1 })).rejects.toThrow();
        });

        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 1 });
    });
});

describe("editTicket", () => {
    test("AC46: a changed title gives version 2, one edited row with old and new value, and a newer updated_at", async () => {
        const ticket = await insertTicket(rina, category, { title: "Printer lantai 2 mati", updated_at: new Date("2026-01-01T00:00:00Z") });

        const { ticket: result, changed } = await editTicket(rina.sub, ticket.number, editBody({ title: "Printer lt 2 rusak" }));

        expect(changed).toBe(true);
        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ title: "Printer lt 2 rusak", version: 2, status: "new" });
        const rows = await history(ticket.number);
        expect(rows[1]).toMatchObject({
            type: "edited", version: 2, actor_id: rina.person.id, before: { title: "Printer lantai 2 mati" }, after: { title: "Printer lt 2 rusak" },
        });
        expect((await stored(ticket.number)).updated_at.getTime()).toBeGreaterThan(new Date("2026-01-01T00:00:00Z").getTime());
    });

    test("AC47: type, category, and description change together; the row holds the old and new value of each", async () => {
        const ticket = await insertTicket(rina, category, { description: "Old text" });

        const { ticket: result } = await editTicket(rina.sub, ticket.number, editBody({ type: "access", category_id: other.id, description: "New text" }));

        expect(result).toMatchObject({ type: "access", description: "New text", category: { id: other.id }, status: "new", version: 2 });
        const row = (await history(ticket.number))[1]!;
        expect(row.before).toEqual({ type: "incident", category: { id: category.id, name: category.name }, description: "Old text" });
        expect(row.after).toEqual({ type: "access", category: { id: other.id, name: other.name }, description: "New text" });
    });

    test("a changed field only: an unchanged field does not appear in the row", async () => {
        const ticket = await insertTicket(rina, category);

        await editTicket(rina.sub, ticket.number, editBody({ title: "Only the title" }));

        const row = (await history(ticket.number))[1]!;
        expect(Object.keys(row.before as object)).toEqual(["title"]);
        expect(Object.keys(row.after as object)).toEqual(["title"]);
    });

    test("AC54 (A1): an edit with the stored values gives the unchanged ticket, keeps version 1, and writes no row", async () => {
        const ticket = await insertTicket(rina, category, { title: "Same", description: "Same text" });

        const { ticket: result, changed } = await editTicket(rina.sub, ticket.number, editBody({ title: "Same", description: "Same text" }));

        expect(changed).toBe(false);
        expect(result).toMatchObject({ title: "Same", version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC54: the text compares after trim", async () => {
        const ticket = await insertTicket(rina, category, { title: "Same", description: "Same text" });

        const { changed } = await editTicket(rina.sub, ticket.number, editBody({ title: "  Same ", description: "Same text\n" }));

        expect(changed).toBe(false);
    });

    test("AC51 and AB6: a stale version gives 409 STALE_VERSION and the ticket does not change", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        await prisma.ticketChange.create({ data: { ticket_number: ticket.number, type: "edited", version: 2, actor_id: rina.person.id, before: { title: "a" }, after: { title: "b" } } });

        await expect(editTicket(rina.sub, ticket.number, editBody({ title: "Late", version: 1 }))).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });

        expect(await stored(ticket.number)).toMatchObject({ title: "Fixture ticket", version: 2 });
    });

    test("AC51: a stale version with no change also gives 409 (the version check runs first)", async () => {
        const ticket = await insertTicket(rina, category, { version: 2, title: "Same" });

        await expect(editTicket(rina.sub, ticket.number, editBody({ title: "Same", version: 1 }))).rejects.toMatchObject({ code: "STALE_VERSION" });
    });

    test("AC36: the version walk 1, 2, 3 and the stale cancel", async () => {
        const ticket = await insertTicket(rina, category);

        expect((await editTicket(rina.sub, ticket.number, editBody({ title: "First edit" }))).ticket.version).toBe(2);
        await expect(cancelTicket(rina.sub, ticket.number, { version: 1 })).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 2 });

        expect(await cancelTicket(rina.sub, ticket.number, { version: 2 })).toMatchObject({ status: "cancelled", version: 3 });
    });

    test("AC50 and AB5: a cancelled ticket and an in_progress ticket give 409 INVALID_STATUS_TRANSITION", async () => {
        const cancelled = await insertTicket(rina, category, { status: "cancelled", version: 2 });
        const working = await insertTicket(rina, category, { status: "in_progress" });

        await expect(editTicket(rina.sub, cancelled.number, editBody({ title: "X", version: 2 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        await expect(editTicket(rina.sub, working.number, editBody({ title: "X" }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect((await stored(cancelled.number)).title).toBe("Fixture ticket");
        expect((await stored(working.number)).title).toBe("Fixture ticket");
    });

    test("the 409 precedence: a stale version on a cancelled ticket gives STALE_VERSION", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        await expect(cancelTicket(rina.sub, ticket.number, { version: 1 })).rejects.toMatchObject({ code: "STALE_VERSION" });
        await expect(editTicket(rina.sub, ticket.number, editBody({ version: 1 }))).rejects.toMatchObject({ code: "STALE_VERSION" });
    });

    test("the 409 precedence: a stale version with a bad category gives 409, not 422 (N4)", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });

        await expect(editTicket(rina.sub, ticket.number, editBody({ category_id: crypto.randomUUID(), version: 1 }))).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("the 409 precedence: the wrong status with a bad category gives 409, not 422", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        await expect(editTicket(rina.sub, ticket.number, editBody({ category_id: crypto.randomUUID(), version: 2 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("AC22, AB3: another person's edit gives 404 and nothing changes", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(editTicket(dani.sub, ticket.number, editBody({ title: "Hijack" }))).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });

        expect(await stored(ticket.number)).toMatchObject({ title: "Fixture ticket", version: 1 });
    });

    test("AB14: an unknown category and another inactive category give 422 on category_id; the ticket does not change", async () => {
        const ticket = await insertTicket(rina, category);
        const inactive = await createCategory(`${PREFIX}inactive`, false);

        for (const category_id of [crypto.randomUUID(), inactive.id]) {
            await expect(editTicket(rina.sub, ticket.number, editBody({ category_id }))).rejects.toMatchObject({
                statusCode: 422, details: [expect.objectContaining({ path: ["category_id"] })],
            });
        }
        expect(await stored(ticket.number)).toMatchObject({ category_id: category.id, version: 1 });
    });

    test("AC62 (A7): the current category may stay inactive; another inactive category gives 422", async () => {
        const current = await createCategory(`${PREFIX}current`, true);
        const ticket = await insertTicket(rina, current, { title: "Before" });
        await prisma.category.update({ where: { id: current.id }, data: { is_active: false } });
        const inactive = await createCategory(`${PREFIX}other-inactive`, false);

        const { ticket: result } = await editTicket(rina.sub, ticket.number, editBody({ title: "After", category_id: current.id }));
        expect(result).toMatchObject({ title: "After", category: { id: current.id, is_active: false }, version: 2 });

        await expect(editTicket(rina.sub, ticket.number, editBody({ title: "Third", category_id: inactive.id, version: 2 }))).rejects.toMatchObject({ statusCode: 422 });
        expect(await stored(ticket.number)).toMatchObject({ title: "After", category_id: current.id, version: 2 });
    });

    test("AC53 (N10): a failed history insert keeps the old values and the version", async () => {
        const ticket = await insertTicket(rina, category, { title: "Old title" });

        await withFailingChangeInsert(async () => {
            await expect(editTicket(rina.sub, ticket.number, editBody({ title: "New title" }))).rejects.toThrow();
        });

        expect(await stored(ticket.number)).toMatchObject({ title: "Old title", version: 1 });
    });
});

describe("the status of the ticket decides the action (AC35)", () => {
    test.each(TICKET_STATUS)("an edit and a cancel from %s", async (status) => {
        const forEdit = await insertTicket(rina, category, { status, version: status === "new" ? 1 : 2 });
        const forCancel = await insertTicket(rina, category, { status, version: status === "new" ? 1 : 2 });
        const version = status === "new" ? 1 : 2;

        const edit = await failure(editTicket(rina.sub, forEdit.number, editBody({ title: "Changed", version })));
        const cancel = await failure(cancelTicket(rina.sub, forCancel.number, { version }));

        if (status === "new") {
            expect([edit, cancel]).toEqual([null, null]);
            expect((await stored(forEdit.number)).title).toBe("Changed");
            expect((await stored(forCancel.number)).status).toBe("cancelled");
        } else {
            expect(edit).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(cancel).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect((await stored(forEdit.number)).title).toBe("Fixture ticket");
            expect((await stored(forCancel.number)).status).toBe(status);
        }
    });
});

describe("the guard no assignee on edit and cancel (S5 T11, BR17)", () => {
    test("AC54: an edit of an assigned new ticket gives 409 INVALID_STATUS_TRANSITION and nothing changes", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        await expect(editTicket(rina.sub, ticket.number, editBody({ title: "Edited", version: 2 })))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect(await stored(ticket.number)).toMatchObject({ title: "Fixture ticket", version: 2, status: "new" });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC55: a cancel of an assigned new ticket gives 409 INVALID_STATUS_TRANSITION and nothing changes", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        await expect(cancelTicket(rina.sub, ticket.number, { version: 2 }))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 2 });
    });

    test("AC56: a stale version after the assignment gives STALE_VERSION, which wins over the status", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        await expect(editTicket(rina.sub, ticket.number, editBody({ version: 1 }))).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        await expect(cancelTicket(rina.sub, ticket.number, { version: 1 })).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("AC58: an unassigned ticket edits and cancels as in S2", async () => {
        const ticket = await insertTicket(rina, category);

        const edited = await editTicket(rina.sub, ticket.number, editBody({ title: "Edited" }));
        const cancelled = await cancelTicket(rina.sub, ticket.number, { version: 2 });

        expect(edited.ticket).toMatchObject({ title: "Edited", version: 2, allowed_actions: ["edit", "cancel", "reply", "remove"] });
        expect(cancelled).toMatchObject({ status: "cancelled", version: 3 });
    });

    test("BR17: the detail of an assigned new ticket lists no edit and no cancel for the Requester, and keeps the S3 reply and remove", async () => {
        const staff = await createPerson(PREFIX, "staff", { name: "Staff" });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        const detail = await getTicket(rina.sub, ticket.number);

        expect(detail.allowed_actions).toEqual(["reply", "remove"]);
    });
});

describe("parallel changes of one version (T07)", () => {
    test("AC37 and AB7: ten parallel cancels with version 1 give one success, nine STALE_VERSION, one cancelled row", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await Promise.allSettled(Array.from({ length: 10 }, () => cancelTicket(rina.sub, ticket.number, { version: 1 })));

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        for (const item of results) if (item.status === "rejected") expect(item.reason).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect((await history(ticket.number)).filter((row) => row.type === "cancelled")).toHaveLength(1);
        expect(await stored(ticket.number)).toMatchObject({ status: "cancelled", version: 2 });
    });

    test("AC37: an edit and a cancel with version 1 at the same moment give one success and one 409", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await Promise.allSettled([
            editTicket(rina.sub, ticket.number, editBody({ title: "Edited" })),
            cancelTicket(rina.sub, ticket.number, { version: 1 }),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find((item) => item.status === "rejected");
        expect(rejected).toMatchObject({ reason: { statusCode: 409 } });
        expect(await history(ticket.number)).toHaveLength(2);
        expect((await stored(ticket.number)).version).toBe(2);
    });

    test("AC37: a held row lock makes both callers wait; after the release one wins and one gets STALE_VERSION", async () => {
        const ticket = await insertTicket(rina, category);
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const holder = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${ticket.number} FOR UPDATE`;
            taken();
            await released;
        }, { timeout: 20_000 });
        await lockTaken;

        const first = cancelTicket(rina.sub, ticket.number, { version: 1 }).then((value) => ({ value }), (error: unknown) => ({ error }));
        const second = editTicket(rina.sub, ticket.number, editBody({ title: "Edited" })).then((value) => ({ value }), (error: unknown) => ({ error }));
        await waitUntil(async () => (await lockWaiters()) >= 2);
        release();
        await holder;
        const outcomes = await Promise.all([first, second]);

        expect(outcomes.filter((item) => "value" in item)).toHaveLength(1);
        expect(outcomes.filter((item) => "error" in item)).toMatchObject([{ error: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect(await history(ticket.number)).toHaveLength(2);
    });
});
