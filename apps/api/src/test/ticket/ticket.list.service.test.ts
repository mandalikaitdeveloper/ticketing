import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ResponseTicketListSchema, type QueryTicketDTO } from "../../modules/application/ticket/ticket.schema.js";
import { listTickets } from "../../modules/application/ticket/ticket.service.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "./ticket.fixture.js";

// S6 T12: "Tiket Saya" order and the lateness mark of a list row (AC59, AC68). Prefix `tls-`.
// Explicit ticket numbers start at 870000 to stay away from the sequence.
const PREFIX = "tls-";
const BASE_NUMBER = 870_000;

let rina: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const query = (overrides: Partial<QueryTicketDTO> = {}): QueryTicketDTO => ({ page: 1, take: 20, ...overrides });
const day = (offset: number) => new Date(Date.UTC(2027, 0, 1 + offset, 3, 0, 0));

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    staff = await createPerson(PREFIX, "staf", { name: "Staf", keys: { it_staff: true } });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("listTickets: the order of Tiket Saya (AC68)", () => {
    test("AC68: waiting_requester first, then the S2 order (updated_at descending, then number descending)", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 1, title: "new newest", updated_at: day(9) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 2, title: "waiting old", status: "waiting_requester", assignee_id: staff.person.id, updated_at: day(1) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 3, title: "progress", status: "in_progress", assignee_id: staff.person.id, updated_at: day(5) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 4, title: "waiting tie low", status: "waiting_requester", assignee_id: staff.person.id, updated_at: day(3) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 5, title: "waiting tie high", status: "waiting_requester", assignee_id: staff.person.id, updated_at: day(3) });

        const result = await listTickets(rina.sub, query());

        expect(ResponseTicketListSchema.safeParse(result).success).toBe(true);
        expect(result.items.map((item) => item.title)).toEqual(["waiting tie high", "waiting tie low", "waiting old", "new newest", "progress"]);
        expect(result.total).toBe(5);
    });

    test("AC68: a page boundary inside the waiting group, and one across the two groups, keep the order and repeat no row", async () => {
        for (let index = 0; index < 5; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + 10 + index, title: `waiting ${index}`, status: "waiting_requester", assignee_id: staff.person.id, updated_at: day(index) });
        }
        for (let index = 0; index < 7; index += 1) {
            await insertTicket(rina, category, { number: BASE_NUMBER + 30 + index, title: `other ${index}`, updated_at: day(20 + index) });
        }

        const pages = [] as string[][];
        for (const page of [1, 2, 3, 4]) pages.push((await listTickets(rina.sub, query({ page, take: 4 }))).items.map((item) => item.title));

        expect(pages[0]).toEqual(["waiting 4", "waiting 3", "waiting 2", "waiting 1"]);
        expect(pages[1]).toEqual(["waiting 0", "other 6", "other 5", "other 4"]);
        expect(pages[2]).toEqual(["other 3", "other 2", "other 1", "other 0"]);
        expect(pages[3]).toEqual([]);
        expect(new Set(pages.flat()).size).toBe(12);
    });

    test("AC68: a page that starts after the waiting group holds only the rest, and the total counts both groups", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 50, title: "waiting", status: "waiting_requester", assignee_id: staff.person.id });
        for (let index = 0; index < 3; index += 1) await insertTicket(rina, category, { number: BASE_NUMBER + 60 + index, title: `other ${index}`, updated_at: day(index) });

        const second = await listTickets(rina.sub, query({ page: 2, take: 2 }));

        expect(second.items.map((item) => item.title)).toEqual(["other 1", "other 0"]);
        expect(second.total).toBe(4);
    });

    test("the filters of S2 still apply: a status filter and a search keep the group order", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 70, title: "printer waiting", status: "waiting_requester", assignee_id: staff.person.id, updated_at: day(1) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 71, title: "printer new", updated_at: day(8) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 72, title: "monitor new", updated_at: day(9) });

        const searched = await listTickets(rina.sub, query({ search: "printer" }));
        const waitingOnly = await listTickets(rina.sub, query({ status: "waiting_requester" }));
        const newOnly = await listTickets(rina.sub, query({ status: "new" }));

        expect(searched.items.map((item) => item.title)).toEqual(["printer waiting", "printer new"]);
        expect(waitingOnly.items.map((item) => item.title)).toEqual(["printer waiting"]);
        expect(newOnly.items.map((item) => item.title)).toEqual(["monitor new", "printer new"]);
        expect([searched.total, waitingOnly.total, newOnly.total]).toEqual([2, 1, 2]);
    });

    test("another Requester's rows never appear", async () => {
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        await insertTicket(dani, category, { number: BASE_NUMBER + 80, status: "waiting_requester", assignee_id: staff.person.id });
        await insertTicket(rina, category, { number: BASE_NUMBER + 81, title: "mine" });

        expect((await listTickets(rina.sub, query())).items.map((item) => item.title)).toEqual(["mine"]);
    });
});

describe("listTickets: the lateness mark of a row (AC59)", () => {
    const TARGET = new Date("2027-01-12T11:00:00Z");

    test("AC59: every row takes its mark from the one `now` of the page", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 90, title: "late progress", status: "in_progress", assignee_id: staff.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 91, title: "early progress", status: "in_progress", assignee_id: staff.person.id, target_at: new Date(TARGET.getTime() + 86_400_000) });
        await insertTicket(rina, category, { number: BASE_NUMBER + 92, title: "waiting", status: "waiting_requester", assignee_id: staff.person.id, target_at: TARGET });
        await insertTicket(rina, category, { number: BASE_NUMBER + 93, title: "no assignee" });
        await insertTicket(rina, category, {
            number: BASE_NUMBER + 94, title: "resolved on time", status: "resolved", assignee_id: staff.person.id, target_at: TARGET,
            resolved_at: TARGET, close_allowed_at: new Date(TARGET.getTime() + 7 * 86_400_000),
        });
        await insertTicket(rina, category, { number: BASE_NUMBER + 95, title: "cancelled", status: "cancelled" });

        const result = await listTickets(rina.sub, query(), new Date(TARGET.getTime() + 60_000));

        const marks = Object.fromEntries(result.items.map((item) => [item.title, item.target_mark]));
        expect(marks).toEqual({
            "late progress": "overdue", "early progress": null, waiting: null, "no assignee": null, "resolved on time": "on_time", cancelled: null,
        });
    });

    test("a list item names no field outside the shared schema", async () => {
        await insertTicket(rina, category, { number: BASE_NUMBER + 99, status: "in_progress", assignee_id: staff.person.id });

        const result = await listTickets(rina.sub, query());

        expect(Object.keys(result.items[0]!).sort()).toEqual(["number", "priority", "status", "target_at", "target_mark", "title", "type", "updated_at"]);
    });
});
