import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketChangePriorityDTO } from "../../modules/application/ticket/ticket.schema.js";
import { changeTicketPriority as changeTicketPriorityAs } from "../../modules/application/ticket/ticket.service.js";
import {
    ADMIN_SESSION, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, seedCategory, staffKeys, withFailingChangeInsert, type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `trp-`: cleanup deletes only these rows. `NOW` is Monday 11 Jan 2027, 10.00 in Asia/Jakarta (N7: a fixed clock).
const PREFIX = "trp-";
const BASE_NUMBER = 810_000;
const NOW = new Date("2027-01-11T03:00:00.000Z");
const STORED_TARGET = new Date("2027-01-12T03:00:00.000Z");
const NEW_TARGET = new Date("2027-01-14T03:00:00.000Z");

let admin: TestPerson;
let rina: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

/** The call of the tests: always the IT Admin session. */
const changeTicketPriority = (sub: string, number: number, input: ParsedTicketChangePriorityDTO, now: Date) =>
    changeTicketPriorityAs(sub, number, input, ADMIN_SESSION, now);
const body = (overrides: Partial<ParsedTicketChangePriorityDTO> = {}): ParsedTicketChangePriorityDTO => ({ priority: "low", version: 2, ...overrides });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const assigned = (overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, { assignee_id: staff.person.id, priority: "high", target_at: STORED_TARGET, version: 2, ...overrides });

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

describe("changeTicketPriority: the write", () => {
    test("AC40: an in_progress ticket changes priority and target together: version +1, the history keeps old and new", async () => {
        const ticket = await assigned({ status: "in_progress", version: 3 });

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, body({ target_at: NEW_TARGET, version: 3 }), NOW);

        expect(changed).toBe(true);
        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "in_progress", version: 4, priority: "low" });
        expect(result.target_at).toEqual(NEW_TARGET);
        expect((await history(ticket.number)).at(-1)).toMatchObject({
            type: "reprioritized", version: 4, actor_id: admin.person.id,
            before: { priority: "high", target_at: STORED_TARGET.toISOString() },
            after: { priority: "low", target_at: NEW_TARGET.toISOString() },
        });
    });

    test("AC43: a new assigned ticket changes its priority only: version +1, the target stays", async () => {
        const ticket = await assigned();

        const { ticket: result } = await changeTicketPriority(admin.sub, ticket.number, body(), NOW);

        expect(result).toMatchObject({ status: "new", priority: "low", version: 3 });
        expect(result.target_at).toEqual(STORED_TARGET);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).toEqual({ priority: "high" });
        expect(row.after).toEqual({ priority: "low" });
    });

    test("a target alone is checked as change_target and stores the value sent", async () => {
        const ticket = await assigned();

        const { ticket: result } = await changeTicketPriority(admin.sub, ticket.number, { target_at: NEW_TARGET, version: 2 }, NOW);

        expect(result.priority).toBe("high");
        expect(result.target_at).toEqual(NEW_TARGET);
        expect((await history(ticket.number)).at(-1)).toMatchObject({ before: { target_at: STORED_TARGET.toISOString() }, after: { target_at: NEW_TARGET.toISOString() } });
    });

    test("a change with no new value gives 200, keeps the version, and writes no row (A1 of S2)", async () => {
        const ticket = await assigned();

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, body({ priority: "high", target_at: STORED_TARGET }), NOW);

        expect(changed).toBe(false);
        expect(result.version).toBe(2);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("BR7: a target equal to the stored one skips the later-than-now check, even when it is already past", async () => {
        const past = new Date("2027-01-10T03:00:00.000Z");
        const ticket = await assigned({ target_at: past });

        const { ticket: result } = await changeTicketPriority(admin.sub, ticket.number, body({ target_at: past }), NOW);

        expect(result).toMatchObject({ priority: "low", version: 3 });
        expect((await history(ticket.number)).at(-1)?.before).toEqual({ priority: "high" });
    });

    test("AB9 and A8: each change writes a row, and a target far in the future has no cap", async () => {
        const ticket = await assigned();

        await changeTicketPriority(admin.sub, ticket.number, { target_at: new Date("2030-01-01T00:00:00.000Z"), version: 2 }, NOW);
        await changeTicketPriority(admin.sub, ticket.number, { target_at: new Date("2031-01-01T00:00:00.000Z"), version: 3 }, NOW);

        expect((await history(ticket.number)).filter((row) => row.type === "reprioritized")).toHaveLength(2);
    });
});

describe("changeTicketPriority: the target rules (BR7, BR13)", () => {
    test("AC41: waiting_requester accepts a priority and refuses a target with 409", async () => {
        const priorityOnly = await assigned({ status: "waiting_requester" });
        const withTarget = await assigned({ status: "waiting_requester" });

        const ok = await failure(changeTicketPriority(admin.sub, priorityOnly.number, body(), NOW));
        const refused = await failure(changeTicketPriority(admin.sub, withTarget.number, body({ target_at: NEW_TARGET }), NOW));

        expect(ok).toBeNull();
        expect(refused).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await stored(withTarget.number)).toMatchObject({ priority: "high", version: 2 });
        expect((await stored(withTarget.number)).target_at).toEqual(STORED_TARGET);
    });

    test("AC42: a target before now gives 422 on target_at and changes nothing, also with a priority in the request", async () => {
        const ticket = await assigned({ status: "in_progress" });

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, body({ target_at: new Date("2027-01-11T02:59:00.000Z") }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["target_at"] })] });
        expect(await stored(ticket.number)).toMatchObject({ priority: "high", version: 2 });
    });
});

describe("changeTicketPriority: the validator and the version", () => {
    test.each(TICKET_STATUS)("AB7: a priority change from %s", async (status) => {
        const ticket = await assigned({ status });

        const outcome = await failure(changeTicketPriority(admin.sub, ticket.number, body(), NOW));

        if (["new", "in_progress", "waiting_requester"].includes(status)) expect(outcome).toBeNull();
        else expect(outcome).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("a ticket with no assignee gives 409 (change_priority needs an assignee)", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(changeTicketPriority(admin.sub, ticket.number, body({ version: 1 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("a stale version gives STALE_VERSION and wins over the status", async () => {
        const ticket = await assigned({ status: "closed", version: 5 });

        await expect(changeTicketPriority(admin.sub, ticket.number, body({ version: 2 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("a missing number gives 404 and a session with no person row gives 403", async () => {
        const ticket = await assigned();

        await expect(changeTicketPriority(admin.sub, BASE_NUMBER + 999, body(), NOW)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(changeTicketPriority(`${PREFIX}nobody`, ticket.number, body(), NOW)).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("changeTicketPriority: integrity", () => {
    test("AC52: a failed history insert leaves the priority, the target, and the version as they were (N7)", async () => {
        const ticket = await assigned();

        const error = await failure(withFailingChangeInsert(() => changeTicketPriority(admin.sub, ticket.number, body({ target_at: NEW_TARGET }), NOW)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ priority: "high", version: 2 });
        expect((await stored(ticket.number)).target_at).toEqual(STORED_TARGET);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("two changes with version 2 at a held lock give one 200 and one STALE_VERSION", async () => {
        const ticket = await assigned();

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            changeTicketPriority(admin.sub, ticket.number, body({ priority: "low" }), NOW),
            changeTicketPriority(admin.sub, ticket.number, body({ priority: "medium" }), NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "reprioritized")).toHaveLength(1);
    });
});
