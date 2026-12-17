import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketReassignDTO } from "../../modules/application/ticket/ticket.schema.js";
import { reassignTicket as reassignTicketAs } from "../../modules/application/ticket/ticket.service.js";
import {
    ADMIN_SESSION, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, seedCategory, staffKeys, withFailingChangeInsert, type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `tra-`: cleanup deletes only these rows. `NOW` is Monday 11 Jan 2027, 10.00 in Asia/Jakarta (N7: a fixed clock).
const PREFIX = "tra-";
const BASE_NUMBER = 840_000;
const NOW = new Date("2027-01-11T03:00:00.000Z");
const STORED_TARGET = new Date("2027-01-12T03:00:00.000Z");

let admin: TestPerson;
let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

/** The call of the tests: always the IT Admin session. */
const reassignTicket = (sub: string, number: number, input: ParsedTicketReassignDTO, now: Date) => reassignTicketAs(sub, number, input, ADMIN_SESSION, now);
const body = (overrides: Partial<ParsedTicketReassignDTO> = {}): ParsedTicketReassignDTO => ({ assignee_id: s2.person.id, version: 2, ...overrides });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
/** A ticket that S1 holds: the assign made version 2, with priority high and the stored target. */
const assigned = (overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, { assignee_id: s1.person.id, priority: "high", target_at: STORED_TARGET, version: 2, ...overrides });

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    s1 = await createPerson(PREFIX, "s1", { name: "Staff One", keys: staffKeys });
    s2 = await createPerson(PREFIX, "s2", { name: "Staff Two", keys: staffKeys });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("reassignTicket: the write", () => {
    test("AC35: moves the ticket to another staff: status unchanged, version 3, the history names both staff", async () => {
        const ticket = await assigned();

        const result = await reassignTicket(admin.sub, ticket.number, body(), NOW);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "new", version: 3, assignee: { id: s2.person.id, name: "Staff Two" }, priority: "high" });
        expect(result.target_at).toEqual(STORED_TARGET);
        const rows = await history(ticket.number);
        expect(rows.at(-1)).toMatchObject({
            type: "reassigned", version: 3, actor_id: admin.person.id,
            before: { assignee: { id: s1.person.id, name: "Staff One" } },
            after: { assignee: { id: s2.person.id, name: "Staff Two" } },
        });
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s2.person.id, version: 3 });
    });

    test("A2: a reassign that sends a new priority and a new target stores both and records old and new values", async () => {
        const ticket = await assigned();
        const target = new Date("2027-01-13T03:00:00.000Z");

        const result = await reassignTicket(admin.sub, ticket.number, body({ priority: "low", target_at: target }), NOW);

        expect(result).toMatchObject({ priority: "low", version: 3 });
        expect(result.target_at).toEqual(target);
        expect((await history(ticket.number)).at(-1)).toMatchObject({
            before: { assignee: { id: s1.person.id }, priority: "high", target_at: STORED_TARGET.toISOString() },
            after: { assignee: { id: s2.person.id }, priority: "low", target_at: target.toISOString() },
        });
    });

    test("a priority equal to the stored one is not recorded as a change", async () => {
        const ticket = await assigned();

        await reassignTicket(admin.sub, ticket.number, body({ priority: "high" }), NOW);

        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).not.toHaveProperty("priority");
        expect(row.after).not.toHaveProperty("priority");
    });

    test("BR7: a target equal to the stored one skips the later-than-now check; another past target gives 422", async () => {
        const past = new Date("2027-01-10T03:00:00.000Z");
        const ticket = await assigned({ target_at: past });

        const same = await reassignTicket(admin.sub, ticket.number, body({ target_at: past }), NOW);
        expect(same.version).toBe(3);

        const other = await failure(reassignTicket(admin.sub, ticket.number, body({ assignee_id: s1.person.id, target_at: new Date("2027-01-09T03:00:00.000Z"), version: 3 }), NOW));
        expect(other).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["target_at"] })] });
    });

    test("AB12: each move writes a history row and the same staff is refused", async () => {
        const ticket = await assigned();

        await reassignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id, version: 2 }), NOW);
        await reassignTicket(admin.sub, ticket.number, body({ assignee_id: s1.person.id, version: 3 }), NOW);
        const same = await failure(reassignTicket(admin.sub, ticket.number, body({ assignee_id: s1.person.id, version: 4 }), NOW));

        expect((await history(ticket.number)).filter((row) => row.type === "reassigned")).toHaveLength(2);
        expect(same).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["assignee_id"] })] });
        expect((await stored(ticket.number)).version).toBe(4);
    });
});

describe("reassignTicket: the checks", () => {
    test("AC36: the same staff gives 422 on assignee_id and changes nothing", async () => {
        const ticket = await assigned();

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ assignee_id: s1.person.id }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["assignee_id"] })] });
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, version: 2 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC37: a ticket with no assignee gives 409 INVALID_STATUS_TRANSITION", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(reassignTicket(admin.sub, ticket.number, body({ version: 1 }), NOW))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test.each(TICKET_STATUS)("AC38 and AB7: a reassign from %s", async (status) => {
        const ticket = await assigned({ status });

        const outcome = await failure(reassignTicket(admin.sub, ticket.number, body(), NOW));

        if (["new", "in_progress", "waiting_requester"].includes(status)) {
            expect(outcome).toBeNull();
            expect(await stored(ticket.number)).toMatchObject({ assignee_id: s2.person.id, status, version: 3 });
        } else {
            expect(outcome).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, status, version: 2 });
        }
    });

    test("AC39: S3, who never logged in, gives 422", async () => {
        const ticket = await assigned();

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ assignee_id: crypto.randomUUID() }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["assignee_id"] })] });
    });

    test("a person with no IT Staff key gives 422", async () => {
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        const ticket = await assigned();

        await expect(reassignTicket(admin.sub, ticket.number, body({ assignee_id: dani.person.id }), NOW)).rejects.toMatchObject({ statusCode: 422 });
    });

    test("AC71: waiting_requester with target_at gives 409, without it gives 200; a priority alone is allowed", async () => {
        const withTarget = await assigned({ status: "waiting_requester" });
        const withoutTarget = await assigned({ status: "waiting_requester" });
        const priorityOnly = await assigned({ status: "waiting_requester" });

        const refused = await failure(reassignTicket(admin.sub, withTarget.number, body({ target_at: new Date("2027-01-14T03:00:00.000Z") }), NOW));
        const plain = await failure(reassignTicket(admin.sub, withoutTarget.number, body(), NOW));
        const priority = await failure(reassignTicket(admin.sub, priorityOnly.number, body({ priority: "low" }), NOW));

        expect(refused).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await stored(withTarget.number)).toMatchObject({ assignee_id: s1.person.id, version: 2 });
        expect([plain, priority]).toEqual([null, null]);
    });

    test("AC48 and AB4: a stale version gives STALE_VERSION and wins over a wrong status", async () => {
        const stale = await assigned({ version: 5 });
        const wrongStatus = await assigned({ status: "closed", version: 5 });

        await expect(reassignTicket(admin.sub, stale.number, body({ version: 2 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        await expect(reassignTicket(admin.sub, wrongStatus.number, body({ version: 2 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("a missing number gives 404 and a session with no person row gives 403", async () => {
        const ticket = await assigned();

        await expect(reassignTicket(admin.sub, BASE_NUMBER + 999, body(), NOW)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(reassignTicket(`${PREFIX}nobody`, ticket.number, body(), NOW)).rejects.toMatchObject({ statusCode: 403 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC52: a failed history insert leaves the assignee and the version as they were (N7)", async () => {
        const ticket = await assigned();

        const error = await failure(withFailingChangeInsert(() => reassignTicket(admin.sub, ticket.number, body(), NOW)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, version: 2 });
        expect(await history(ticket.number)).toHaveLength(1);
    });
});

describe("reassignTicket: races on one version (T07)", () => {
    test("AC47: two reassigns with version 2 at a held lock give one 200, one STALE_VERSION, one reassigned row", async () => {
        const s3 = await createPerson(PREFIX, "s3", { name: "Staff Three", keys: staffKeys });
        const ticket = await assigned();

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            reassignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id }), NOW),
            reassignTicket(admin.sub, ticket.number, body({ assignee_id: s3.person.id }), NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "reassigned")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(3);
    });
});
