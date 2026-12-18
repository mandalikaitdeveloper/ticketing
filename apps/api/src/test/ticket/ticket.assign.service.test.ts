import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketAssignDTO } from "../../modules/application/ticket/ticket.schema.js";
import { startSession } from "../../modules/auth/auth.service.js";
import { listPersons } from "../../modules/application/department/person/person.service.js";
import { assignTicket as assignTicketAs, editTicket } from "../../modules/application/ticket/ticket.service.js";
import type { SessionActor } from "../../modules/application/ticket/ticket.utils.js";
import {
    ADMIN_SESSION, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, REQUESTER_SESSION, seedCategory, sessionOf, staffKeys, withFailingChangeInsert,
    type TestPerson,
} from "./ticket.fixture.js";

// Fixture prefix `tas-`: cleanup deletes only these rows. `NOW` is Monday 11 Jan 2027, 10.00 in Asia/Jakarta (N7: a fixed clock).
const PREFIX = "tas-";
const BASE_NUMBER = 850_000;
const NOW = new Date("2027-01-11T03:00:00.000Z");
const TARGET = new Date("2027-01-11T11:00:00.000Z");

let admin: TestPerson;
let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

/** The call of the tests: the IT Admin session unless a test names another session. */
const assignTicket = (sub: string, number: number, input: ParsedTicketAssignDTO, now: Date, session: SessionActor = ADMIN_SESSION) =>
    assignTicketAs(sub, number, input, session, now);
const body = (overrides: Partial<ParsedTicketAssignDTO> = {}): ParsedTicketAssignDTO => ({
    assignee_id: s1.person.id, priority: "high", target_at: TARGET, start_mode: "now", version: 1, ...overrides,
});
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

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

describe("assignTicket: the write", () => {
    test("AC10 and AC51: assigns a new ticket: status stays new, version 2, one assigned row with actor, staff, priority, and target", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await assignTicket(admin.sub, ticket.number, body(), NOW);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({
            status: "new", version: 2, priority: "high", assignee: { id: s1.person.id, name: "Staff One" },
            allowed_actions: ["reply", "reject", "reassign", "change_priority", "change_target"],
        });
        expect(result.target_at).toEqual(TARGET);
        const rows = await history(ticket.number);
        expect(rows.map((row) => row.type)).toEqual(["created", "assigned"]);
        expect(rows[1]).toMatchObject({
            version: 2, actor_id: admin.person.id,
            before: { assignee: null, priority: null, target_at: null },
            after: { assignee: { id: s1.person.id, name: "Staff One" }, priority: "high", target_at: TARGET.toISOString() },
        });
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, priority: "high", version: 2, status: "new" });
    });

    test("AC22: the stored target is the one sent, never recomputed (a Saturday value stays a Saturday value)", async () => {
        const ticket = await insertTicket(rina, category);
        const saturday = new Date("2027-01-16T05:17:00.000Z");

        await assignTicket(admin.sub, ticket.number, body({ target_at: saturday }), NOW);

        expect((await stored(ticket.number)).target_at).toEqual(saturday);
    });

    test("AC12: a second assign with the new version gives 409 INVALID_STATUS_TRANSITION and the assignee stays", async () => {
        const ticket = await insertTicket(rina, category);
        await assignTicket(admin.sub, ticket.number, body(), NOW);

        await expect(assignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id, version: 2 }), NOW))
            .rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, version: 2 });
        expect(await history(ticket.number)).toHaveLength(2);
    });

    test.each(TICKET_STATUS)("AC13 and AB7: an assign from %s", async (status) => {
        const version = status === "new" ? 1 : 2;
        const ticket = await insertTicket(rina, category, { status, version });

        const outcome = await failure(assignTicket(admin.sub, ticket.number, body({ version }), NOW));

        if (status === "new") {
            expect(outcome).toBeNull();
            expect((await stored(ticket.number)).assignee_id).toBe(s1.person.id);
        } else {
            expect(outcome).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, status, version });
        }
    });
});

describe("assignTicket: the staff check (BR5, AB3)", () => {
    const expectRefused = async (assigneeId: string) => {
        const ticket = await insertTicket(rina, category);
        const error = await failure(assignTicket(admin.sub, ticket.number, body({ assignee_id: assigneeId }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["assignee_id"] })] });
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, priority: null, target_at: null, version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    };

    test("AC15: S3 never logged in (no person row) gives 422 on assignee_id", async () => {
        await expectRefused(crypto.randomUUID());
    });

    test("AC15: Tono (the IT Staff key was removed before the last login) gives 422", async () => {
        const tono = await createPerson(PREFIX, "tono", { name: "Tono", keys: { requester: true } });
        await expectRefused(tono.person.id);
    });

    test("AC15: Dani with only the Requester key gives 422", async () => {
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        await expectRefused(dani.person.id);
    });

    test("Q2: Staff One logs in again without any key, then the assign path gives 422", async () => {
        await startSession(
            { sub: s1.sub, sid: `${PREFIX}sid-${crypto.randomUUID()}`, email: s1.person.email, name: s1.person.name, is_system: false,
              division: null, position: null, permissions: [], id_token: "t" },
            { ip: "127.0.0.1", userAgent: "bun-test" },
        );
        await expectRefused(s1.person.id);
        await prisma.ssoSession.deleteMany({ where: { sub: s1.sub } });
    });

    test("AC15, AB3: the id of another table (a ticket id) gives 422", async () => {
        const other = await insertTicket(rina, category);
        await expectRefused(String(other.number));
    });

    test("AC70: Z (is_system, no IT Staff key) gives 422", async () => {
        const z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
        await expectRefused(z.person.id);
    });

    test("AC16: A1, who holds the IT Admin and the IT Staff key, and Eka, who holds the Requester and IT Staff key, are valid", async () => {
        const a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true, it_staff: true } });
        const eka = await createPerson(PREFIX, "eka", { name: "Eka", keys: { requester: true, it_staff: true } });
        const first = await insertTicket(rina, category);
        const second = await insertTicket(rina, category);

        const forA1 = await assignTicket(admin.sub, first.number, body({ assignee_id: a1.person.id }), NOW);
        const forEka = await assignTicket(admin.sub, second.number, body({ assignee_id: eka.person.id }), NOW);

        expect([forA1.assignee?.name, forEka.assignee?.name]).toEqual(["A1", "Eka"]);
    });

    test("the picker list of S1 and this check agree for S1, S2, S3, Tono, Eka, A1, Z, and Dani", async () => {
        const tono = await createPerson(PREFIX, "tono", { name: "Tono", keys: { requester: true } });
        const eka = await createPerson(PREFIX, "eka", { name: "Eka", keys: { requester: true, it_staff: true } });
        const a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true, it_staff: true } });
        const z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        const candidates = [s1, s2, tono, eka, a1, z, dani];
        const listed = await listPersons({ page: 1, take: 100, it_staff: true, search: PREFIX });
        const listedIds = new Set(listed.items.map((item) => item.id));

        for (const candidate of candidates) {
            const ticket = await insertTicket(rina, category);
            const outcome = await failure(assignTicket(admin.sub, ticket.number, body({ assignee_id: candidate.person.id }), NOW));

            expect({ name: candidate.person.name, accepted: outcome === null }).toEqual({ name: candidate.person.name, accepted: listedIds.has(candidate.person.id) });
        }
        // S3 never logged in: no row, so the list cannot hold the person and the check refuses the id.
        const ghost = await insertTicket(rina, category);
        expect(await failure(assignTicket(admin.sub, ghost.number, body({ assignee_id: crypto.randomUUID() }), NOW))).toMatchObject({ statusCode: 422 });
    });
});

describe("assignTicket: the target check (BR7, AC18)", () => {
    test("AC18: a target one minute before now gives 422 on target_at, and 10.01 gives 200", async () => {
        const ticket = await insertTicket(rina, category);

        const before = await failure(assignTicket(admin.sub, ticket.number, body({ target_at: new Date("2027-01-11T02:59:00.000Z") }), NOW));
        expect(before).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["target_at"] })] });
        expect(await stored(ticket.number)).toMatchObject({ target_at: null, version: 1 });

        const after = await assignTicket(admin.sub, ticket.number, body({ target_at: new Date("2027-01-11T03:01:00.000Z") }), NOW);
        expect(after.version).toBe(2);
    });

    test("AB10: a target equal to now gives 422 (it must be later)", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(assignTicket(admin.sub, ticket.number, body({ target_at: NOW }), NOW)).rejects.toMatchObject({ statusCode: 422 });
    });

    test("the staff check runs before the target check (flow.md → Order of checks, 4a before 4b)", async () => {
        const ticket = await insertTicket(rina, category);

        const error = await failure(assignTicket(admin.sub, ticket.number, body({ assignee_id: crypto.randomUUID(), target_at: new Date("2020-01-01T00:00:00.000Z") }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["assignee_id"] })] });
    });
});

describe("assignTicket: version, ticket, and actor", () => {
    test("AB4: a stale version gives 409 STALE_VERSION and changes nothing", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });

        await expect(assignTicket(admin.sub, ticket.number, body({ version: 2 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });

        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, version: 3 });
    });

    test("AC48: a stale version wins over a wrong status", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        await expect(assignTicket(admin.sub, ticket.number, body({ version: 1 }), NOW)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("a missing number gives 404", async () => {
        await expect(assignTicket(admin.sub, BASE_NUMBER + 999, body(), NOW)).rejects.toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
    });

    test("AB15: a session sub with no person row gives 403 and writes no history row", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(assignTicket(`${PREFIX}nobody`, ticket.number, body(), NOW)).rejects.toMatchObject({ statusCode: 403 });

        expect(await history(ticket.number)).toHaveLength(1);
        expect((await stored(ticket.number)).assignee_id).toBeNull();
    });

    test("AC69: an is_system account that has a person row assigns, and the history names it as the actor", async () => {
        const z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
        const ticket = await insertTicket(rina, category);

        await assignTicket(z.sub, ticket.number, body(), NOW, sessionOf([], true));

        expect((await history(ticket.number))[1]).toMatchObject({ type: "assigned", actor_id: z.person.id });
    });

    test("AC52: a failed history insert leaves the ticket and the version as they were (N7)", async () => {
        const ticket = await insertTicket(rina, category);

        const error = await failure(withFailingChangeInsert(() => assignTicket(admin.sub, ticket.number, body(), NOW)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: null, priority: null, target_at: null, version: 1 });
        expect(await history(ticket.number)).toHaveLength(1);
    });
});

describe("assignTicket: races on one version (T07, T08)", () => {
    test("AC47 and AB5: two assigns with version 1 at a held lock give one 200, one STALE_VERSION, one assigned row", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            assignTicket(admin.sub, ticket.number, body({ assignee_id: s1.person.id }), NOW),
            assignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id }), NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "assigned")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(2);
    });

    test("AC50 and AB6: the same assign sent twice gives one effect and one STALE_VERSION", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await Promise.allSettled([
            assignTicket(admin.sub, ticket.number, body(), NOW),
            assignTicket(admin.sub, ticket.number, body(), NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { statusCode: 409, code: "STALE_VERSION" } });
        expect((await history(ticket.number)).filter((row) => row.type === "assigned")).toHaveLength(1);
    });

    test("AC57 and AB8: a Requester edit and an assign with version 1 at a held lock give one winner and one 409", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            assignTicket(admin.sub, ticket.number, body(), NOW),
            editTicket(rina.sub, ticket.number, { title: "Edited", type: "incident", category_id: category.id, description: "Fixture description", version: 1 }, REQUESTER_SESSION),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { statusCode: 409 } });
        expect((await stored(ticket.number)).version).toBe(2);
        expect(await history(ticket.number)).toHaveLength(2);
    });
});
