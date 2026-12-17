import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema } from "../../modules/application/ticket/ticket.schema.js";
import { changeTicketType, editTicket, getTicket } from "../../modules/application/ticket/ticket.service.js";
import { ADMIN_SESSION, cleanupTickets, createPerson, insertTicket, REQUESTER_SESSION, seedCategory, type TestPerson } from "./ticket.fixture.js";

// C9: after an IT Admin reclassifies a ticket, the Requester edit keeps title and description but not type and category
// (ticket BR33, AC64, AC65; user decision 2026-12-17). Fixture prefix `tel-`.
const PREFIX = "tel-";
let admin: TestPerson;
let rina: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let other: Awaited<ReturnType<typeof seedCategory>>;

const edit = (overrides: Partial<Parameters<typeof editTicket>[2]> = {}): Parameters<typeof editTicket>[2] =>
    ({ title: "Fixture ticket", type: "incident", category_id: category.id, description: "Fixture description", version: 1, ...overrides });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    category = await seedCategory();
    other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
});

/** The ticket of Rina after the IT Admin changed the type and the category: version 2, one `reclassified` row. */
async function reclassifiedTicket() {
    const ticket = await insertTicket(rina, category);
    await changeTicketType(admin.sub, ticket.number, { type: "service", category_id: other.id, version: 1 }, ADMIN_SESSION);
    return ticket;
}

describe("editTicket after a reclassify (BR33)", () => {
    test("AC64: a new type gives 409 TYPE_CATEGORY_LOCKED and the ticket does not change", async () => {
        const ticket = await reclassifiedTicket();

        await expect(editTicket(rina.sub, ticket.number, edit({ type: "incident", category_id: other.id, version: 2 }), REQUESTER_SESSION))
            .rejects.toMatchObject({ statusCode: 409, code: "TYPE_CATEGORY_LOCKED" });

        expect(await stored(ticket.number)).toMatchObject({ type: "service", category_id: other.id, version: 2 });
        expect((await history(ticket.number)).map((row) => row.type)).toEqual(["created", "reclassified"]);
    });

    test("AC64: a new category alone gives 409 TYPE_CATEGORY_LOCKED", async () => {
        const ticket = await reclassifiedTicket();

        await expect(editTicket(rina.sub, ticket.number, edit({ type: "service", category_id: category.id, version: 2 }), REQUESTER_SESSION))
            .rejects.toMatchObject({ statusCode: 409, code: "TYPE_CATEGORY_LOCKED" });

        expect(await stored(ticket.number)).toMatchObject({ category_id: other.id, version: 2 });
    });

    test("AC65: title and description change when the request keeps the stored type and category", async () => {
        const ticket = await reclassifiedTicket();

        const { ticket: result, changed } = await editTicket(rina.sub, ticket.number, edit({ title: "Printer lt 2 rusak", description: "Baru", type: "service", category_id: other.id, version: 2 }), REQUESTER_SESSION);

        expect(changed).toBe(true);
        expect(result).toMatchObject({ title: "Printer lt 2 rusak", description: "Baru", type: "service", category: { id: other.id }, version: 3, type_category_locked: true });
        const rows = await history(ticket.number);
        expect(rows[2]).toMatchObject({ type: "edited", before: { title: "Fixture ticket" }, after: { title: "Printer lt 2 rusak" } });
        expect(rows[2]!.after).not.toHaveProperty("type");
    });

    test("the lock stays after the IT Admin changed the type back to the first value", async () => {
        const ticket = await reclassifiedTicket();
        await changeTicketType(admin.sub, ticket.number, { type: "incident", category_id: category.id, version: 2 }, ADMIN_SESSION);

        await expect(editTicket(rina.sub, ticket.number, edit({ type: "service", category_id: other.id, version: 3 }), REQUESTER_SESSION))
            .rejects.toMatchObject({ statusCode: 409, code: "TYPE_CATEGORY_LOCKED" });
    });

    test("an Admin request that changes nothing writes no row, so the Requester still edits the type", async () => {
        const ticket = await insertTicket(rina, category);
        await changeTicketType(admin.sub, ticket.number, { type: "incident", category_id: category.id, version: 1 }, ADMIN_SESSION);

        const { ticket: result } = await editTicket(rina.sub, ticket.number, edit({ type: "service", category_id: other.id }), REQUESTER_SESSION);

        expect(result).toMatchObject({ type: "service", type_category_locked: false });
    });
});

describe("type_category_locked in the detail (BR33)", () => {
    test("false before a reclassify, true after it, and the answer passes the response schema", async () => {
        const ticket = await insertTicket(rina, category);
        const before = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);
        await changeTicketType(admin.sub, ticket.number, { type: "service", category_id: other.id, version: 1 }, ADMIN_SESSION);
        const after = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);

        expect(before.type_category_locked).toBe(false);
        expect(after.type_category_locked).toBe(true);
        expect(ResponseTicketSchema.safeParse(after).success).toBe(true);
    });
});
