import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketRejectDTO } from "../../modules/application/ticket/ticket.schema.js";
import { cancelTicket, editTicket, getTicket, listTickets, rejectTicket as rejectTicketAs } from "../../modules/application/ticket/ticket.service.js";
import type { SessionActor } from "../../modules/application/ticket/ticket.utils.js";
import {
    ADMIN_SESSION, addHelpers, cleanupTickets, createPerson, helperIdsOf, insertTicket, raceOnHeldLock, REQUESTER_SESSION, seedCategory, sessionOf, staffKeys, withFailingChangeInsert,
    type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `trj-`: cleanup deletes only these rows.
const PREFIX = "trj-";
const BASE_NUMBER = 830_000;

let admin: TestPerson;
let rina: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

/** The call of the tests: the IT Admin session unless a test names another session. */
const rejectTicket = (sub: string, number: number, input: ParsedTicketRejectDTO, session: SessionActor = ADMIN_SESSION) =>
    rejectTicketAs(sub, number, input, session);
const body = (overrides: Partial<ParsedTicketRejectDTO> = {}): ParsedTicketRejectDTO => ({ reason: "Di luar lingkup layanan IT", version: 1, ...overrides });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: staffKeys });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("rejectTicket: the write", () => {
    test("AC30: rejects a new ticket: status rejected, version +1, the reason in the history row, the Requester reads it", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await rejectTicket(admin.sub, ticket.number, body());

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "rejected", version: 2, reject_reason: "Di luar lingkup layanan IT", allowed_actions: [] });
        const rows = await history(ticket.number);
        expect(rows.map((row) => row.type)).toEqual(["created", "rejected"]);
        expect(rows[1]).toMatchObject({
            version: 2, actor_id: admin.person.id,
            before: { status: "new" }, after: { status: "rejected", reason: "Di luar lingkup layanan IT" },
        });
        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).reject_reason).toBe("Di luar lingkup layanan IT");
    });

    test("AC31 and A9: an assigned new ticket is rejected and keeps its assignee, priority, and target", async () => {
        const target = new Date("2027-01-12T03:00:00.000Z");
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, priority: "medium", target_at: target, version: 2 });

        const result = await rejectTicket(admin.sub, ticket.number, body({ version: 2 }));

        expect(result).toMatchObject({ status: "rejected", version: 3, assignee: { id: staff.person.id }, priority: "medium" });
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: staff.person.id, priority: "medium", target_at: target });
    });

    test("A15: a reject keeps the helper rows of the ticket and sends no helper notice", async () => {
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: staffKeys });
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, priority: "medium", target_at: new Date("2027-01-12T03:00:00.000Z"), version: 2 });
        await addHelpers(ticket, helper);

        const result = await rejectTicket(admin.sub, ticket.number, body({ version: 2 }));

        expect(result).toMatchObject({ status: "rejected", helpers: [{ id: helper.person.id, name: "Helper" }] });
        expect(await helperIdsOf(ticket.number)).toEqual([helper.person.id]);
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number, recipient_id: helper.person.id } })).toBe(0);
    });

    test("AC63: a reason with a script tag is stored as typed", async () => {
        const ticket = await insertTicket(rina, category);

        await rejectTicket(admin.sub, ticket.number, body({ reason: "<script>alert(1)</script>" }));

        expect((await history(ticket.number)).at(-1)?.after).toEqual({ status: "rejected", reason: "<script>alert(1)</script>" });
        expect((await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).reject_reason).toBe("<script>alert(1)</script>");
    });

    test("AC69: Z (an is_system account with a person row) rejects, and the history names Z as the actor", async () => {
        const z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
        const ticket = await insertTicket(rina, category);

        await rejectTicket(z.sub, ticket.number, body(), sessionOf([], true));

        expect((await history(ticket.number)).at(-1)).toMatchObject({ type: "rejected", actor_id: z.person.id });
    });
});

describe("rejectTicket: the validator (AC33, AB7)", () => {
    test.each(TICKET_STATUS)("a reject from %s", async (status) => {
        const version = status === "new" ? 1 : 2;
        const ticket = await insertTicket(rina, category, { status, version });

        const outcome = await failure(rejectTicket(admin.sub, ticket.number, body({ version })));

        if (status === "new") {
            expect(outcome).toBeNull();
            expect(await stored(ticket.number)).toMatchObject({ status: "rejected", version: 2 });
        } else {
            expect(outcome).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(await stored(ticket.number)).toMatchObject({ status, version });
            expect(await history(ticket.number)).toHaveLength(1);
        }
    });

    test("AC34: after a reject, a second reject, a Requester edit, and a Requester cancel give 409, and the ticket stays in the Requester list", async () => {
        const ticket = await insertTicket(rina, category);
        await rejectTicket(admin.sub, ticket.number, body());

        await expect(rejectTicket(admin.sub, ticket.number, body({ version: 2 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        await expect(editTicket(rina.sub, ticket.number, { title: "Edited", type: "incident", category_id: category.id, description: "Fixture description", version: 2 }, REQUESTER_SESSION))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        await expect(cancelTicket(rina.sub, ticket.number, { version: 2 }, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        const list = await listTickets(rina.sub, { page: 1, take: 20 });
        expect(list.items.map((item) => [item.number, item.status])).toEqual([[ticket.number, "rejected"]]);
    });

    test("AC67: an assigned ticket has no Requester cancel, the reject works, and the Requester reads the reason", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        await expect(cancelTicket(rina.sub, ticket.number, { version: 2 }, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        await rejectTicket(admin.sub, ticket.number, body({ version: 2, reason: "Duplikat tiket" }));

        expect(await getTicket(rina.sub, ticket.number, REQUESTER_SESSION)).toMatchObject({ status: "rejected", reject_reason: "Duplikat tiket" });
    });

    test("AB4: a stale version gives 409 STALE_VERSION and wins over a wrong status", async () => {
        const stale = await insertTicket(rina, category, { version: 3 });
        const wrongStatus = await insertTicket(rina, category, { status: "closed", version: 4 });

        await expect(rejectTicket(admin.sub, stale.number, body({ version: 1 }))).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        await expect(rejectTicket(admin.sub, wrongStatus.number, body({ version: 1 }))).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect((await stored(stale.number)).status).toBe("new");
    });

    test("a missing number gives 404 and a session with no person row gives 403 with no history row", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(rejectTicket(admin.sub, BASE_NUMBER + 999, body())).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(rejectTicket(`${PREFIX}nobody`, ticket.number, body())).rejects.toMatchObject({ statusCode: 403 });
        expect(await history(ticket.number)).toHaveLength(1);
        expect((await stored(ticket.number)).status).toBe("new");
    });
});

describe("rejectTicket: integrity", () => {
    test("AC52: a failed history insert leaves the status and the version as they were (N7)", async () => {
        const ticket = await insertTicket(rina, category);

        const error = await failure(withFailingChangeInsert(() => rejectTicket(admin.sub, ticket.number, body())));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AB5 and AB6: two rejects with version 1 at a held lock give one 200, one STALE_VERSION, one rejected row", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            rejectTicket(admin.sub, ticket.number, body({ reason: "First" })),
            rejectTicket(admin.sub, ticket.number, body({ reason: "Second" })),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "rejected")).toHaveLength(1);
    });
});
