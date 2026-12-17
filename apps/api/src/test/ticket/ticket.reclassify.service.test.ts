import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketChangeTypeDTO } from "../../modules/application/ticket/ticket.schema.js";
import { changeTicketType as changeTicketTypeAs } from "../../modules/application/ticket/ticket.service.js";
import {
    ADMIN_SESSION, cleanupTickets, createCategory, createPerson, insertTicket, raceOnHeldLock, seedCategory, staffKeys, withFailingChangeInsert, type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `trc-`: cleanup deletes only these rows.
const PREFIX = "trc-";
const BASE_NUMBER = 820_000;

let admin: TestPerson;
let rina: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let other: Awaited<ReturnType<typeof seedCategory>>;

/** The call of the tests: always the IT Admin session. */
const changeTicketType = (sub: string, number: number, input: ParsedTicketChangeTypeDTO) => changeTicketTypeAs(sub, number, input, ADMIN_SESSION);
// The defaults equal the values of `insertTicket` (type incident, first seed category), so a test names only what it changes.
const body = (overrides: Partial<ParsedTicketChangeTypeDTO> = {}): ParsedTicketChangeTypeDTO => ({ type: "service", category_id: other.id, version: 1, ...overrides });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

beforeEach(async () => {
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: staffKeys });
    category = await seedCategory();
    other = await prisma.category.findFirstOrThrow({ where: { is_active: true, id: { not: category.id } }, orderBy: { sort_order: "asc" } });
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("changeTicketType: the write", () => {
    test("AC44: type and category change, the status stays new, one reclassified row holds old and new values", async () => {
        const ticket = await insertTicket(rina, category);

        const { ticket: result, changed } = await changeTicketType(admin.sub, ticket.number, body());

        expect(changed).toBe(true);
        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "new", type: "service", version: 2, category: { id: other.id } });
        const rows = await history(ticket.number);
        expect(rows.map((row) => row.type)).toEqual(["created", "reclassified"]);
        expect(rows[1]).toMatchObject({
            version: 2, actor_id: admin.person.id,
            before: { type: "incident", category: { id: category.id, name: category.name } },
            after: { type: "service", category: { id: other.id, name: other.name } },
        });
    });

    test("AC45: the type changes back", async () => {
        const ticket = await insertTicket(rina, category);
        await changeTicketType(admin.sub, ticket.number, body());

        const { ticket: result } = await changeTicketType(admin.sub, ticket.number, body({ type: "incident", category_id: category.id, version: 2 }));

        expect(result).toMatchObject({ type: "incident", version: 3, category: { id: category.id } });
        expect((await history(ticket.number)).filter((row) => row.type === "reclassified")).toHaveLength(2);
    });

    test("a change of the type alone keeps the category and records only the type", async () => {
        const ticket = await insertTicket(rina, category);

        await changeTicketType(admin.sub, ticket.number, body({ category_id: category.id }));

        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).toEqual({ type: "incident" });
        expect(row.after).toEqual({ type: "service" });
    });

    test("a change with no new value gives 200, keeps the version, and writes no row (A1 of S2)", async () => {
        const ticket = await insertTicket(rina, category);

        const { ticket: result, changed } = await changeTicketType(admin.sub, ticket.number, body({ type: "incident", category_id: category.id }));

        expect(changed).toBe(false);
        expect(result.version).toBe(1);
        expect(await history(ticket.number)).toHaveLength(1);
    });
});

describe("changeTicketType: the category rule (BR14, AC46)", () => {
    test("AC46: an inactive category gives 422 on category_id and changes nothing", async () => {
        const inactive = await createCategory(`${PREFIX}inactive`, false);
        const ticket = await insertTicket(rina, category);

        const error = await failure(changeTicketType(admin.sub, ticket.number, body({ category_id: inactive.id })));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["category_id"] })] });
        expect(await stored(ticket.number)).toMatchObject({ category_id: category.id, type: "incident", version: 1 });
    });

    test("an unknown category gives 422", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(changeTicketType(admin.sub, ticket.number, body({ category_id: crypto.randomUUID() }))).rejects.toMatchObject({ statusCode: 422 });
    });

    test("AC46 (S2 A7): the current category stays valid when it is inactive now", async () => {
        const inactive = await createCategory(`${PREFIX}inactive`, true);
        const ticket = await insertTicket(rina, inactive);
        await prisma.category.update({ where: { id: inactive.id }, data: { is_active: false } });

        const { ticket: result } = await changeTicketType(admin.sub, ticket.number, body({ category_id: inactive.id }));

        expect(result).toMatchObject({ type: "service", category: { id: inactive.id, is_active: false } });
    });
});

describe("changeTicketType: the validator and the version", () => {
    test("A3 and AC46: an in_progress ticket gives 409 INVALID_STATUS_TRANSITION", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: staff.person.id, version: 3 });

        await expect(changeTicketType(admin.sub, ticket.number, body({ version: 3 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await stored(ticket.number)).toMatchObject({ type: "incident", version: 3 });
    });

    test("A3: a new ticket with an assignee gives 409 (change_type needs no assignee)", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: staff.person.id, version: 2 });

        await expect(changeTicketType(admin.sub, ticket.number, body({ version: 2 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("AB7: a rejected ticket gives 409", async () => {
        const ticket = await insertTicket(rina, category, { status: "rejected", version: 2 });

        await expect(changeTicketType(admin.sub, ticket.number, body({ version: 2 }))).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("a stale version gives STALE_VERSION and wins over the status and over a bad category", async () => {
        const inactive = await createCategory(`${PREFIX}inactive`, false);
        const ticket = await insertTicket(rina, category, { status: "closed", version: 5 });

        await expect(changeTicketType(admin.sub, ticket.number, body({ category_id: inactive.id, version: 1 })))
            .rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("the status error wins over a bad category (409 before 422, flow.md → Order of checks)", async () => {
        const inactive = await createCategory(`${PREFIX}inactive`, false);
        const ticket = await insertTicket(rina, category, { status: "closed", version: 5 });

        await expect(changeTicketType(admin.sub, ticket.number, body({ category_id: inactive.id, version: 5 })))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("a missing number gives 404 and a session with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(changeTicketType(admin.sub, BASE_NUMBER + 999, body())).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        await expect(changeTicketType(`${PREFIX}nobody`, ticket.number, body())).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("changeTicketType: integrity", () => {
    test("AC52: a failed history insert leaves the type, the category, and the version as they were (N7)", async () => {
        const ticket = await insertTicket(rina, category);

        const error = await failure(withFailingChangeInsert(() => changeTicketType(admin.sub, ticket.number, body())));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ type: "incident", category_id: category.id, version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AB9: each change writes its own row, with no cap (A8)", async () => {
        const ticket = await insertTicket(rina, category);

        for (let version = 1; version <= 4; version += 1) {
            await changeTicketType(admin.sub, ticket.number, body(version % 2 === 1 ? { version } : { type: "incident", category_id: category.id, version }));
        }

        expect((await history(ticket.number)).filter((row) => row.type === "reclassified")).toHaveLength(4);
    });

    test("two changes with version 1 at a held lock give one 200 and one STALE_VERSION", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            changeTicketType(admin.sub, ticket.number, body({ type: "service" })),
            changeTicketType(admin.sub, ticket.number, body({ type: "access" })),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "reclassified")).toHaveLength(1);
    });
});
