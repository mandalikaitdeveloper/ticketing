import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { startTicket, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, presetKeys, sessionOf,
    addHelpers, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, seedCategory, withFailingChangeInsert, type TestPerson,
} from "../ticket.fixture.js";

// S6 T14: start (AC10 to AC15, AB2, AB9, AB10, AB17, AC64). Prefix `tws-`. Explicit numbers start at 850000.
const PREFIX = "tws-";
const BASE_NUMBER = 850_000;
const NOW = new Date("2027-01-11T03:00:00.000Z");

let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let eka: TestPerson;
let a1: TestPerson;
let a2: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const WORK_KEY = "ticketing:ticket:work";
const STAFF: WorkSession = STAFF_SESSION;
const ADMIN_WITH_KEY: WorkSession = sessionOf(presetKeys({ it_admin: true }, [WORK_KEY]));
const ADMIN_NO_KEY: WorkSession = ADMIN_SESSION;
const REQUESTER: WorkSession = REQUESTER_SESSION;

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    eka = await createPerson(PREFIX, "eka", { name: "Eka", keys: { requester: true, it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    a2 = await createPerson(PREFIX, "a2", { name: "A2", keys: { it_admin: true, it_staff: true } });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

describe("startTicket: a helper is not the PIC (AC95, AB22)", () => {
    test("AB22: a helper who holds the work key gets 404 on start, and nothing changes", async () => {
        const ticket = await insertTicket(rina, category, { assignee_id: s1.person.id, version: 2 });
        await addHelpers(ticket, s2);

        const error = await failure(startTicket(s2.sub, ticket.number, { version: 2 }, STAFF, NOW));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 2 });
        expect(await history(ticket.number)).toHaveLength(1);
    });
});

describe("startTicket: the happy path (AC10, AC12, AC13)", () => {
    test("AC10: S1 starts an assigned `new` ticket of version 2: in_progress, version 3, one `started` row by S1", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 1, assignee_id: s1.person.id, version: 2 });

        const result = await startTicket(s1.sub, ticket.number, { version: 2 }, STAFF, NOW);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "in_progress", version: 3, allowed_actions: ["reply", "request_info", "resolve"] });
        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", version: 3, assignee_id: s1.person.id });
        const rows = (await history(ticket.number)).filter((row) => row.type === "started");
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ actor_id: s1.person.id, version: 3, before: { status: "new" }, after: { status: "in_progress" } });
    });

    test("AC12: A2 (IT Admin and IT Staff key) starts a ticket assigned to A2", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 2, assignee_id: a2.person.id });

        const result = await startTicket(a2.sub, ticket.number, { version: 1 }, ADMIN_WITH_KEY, NOW);

        expect(result.status).toBe("in_progress");
        expect(result.allowed_actions).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers", "request_info", "resolve"]);
    });

    test("AC13: Eka (Requester and IT Staff key, role IT Staff) starts a ticket assigned to Eka", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 3, assignee_id: eka.person.id });

        expect((await startTicket(eka.sub, ticket.number, { version: 1 }, STAFF, NOW)).status).toBe("in_progress");
    });

    test("the answer never names an authority field of the row (H04)", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 4, assignee_id: s1.person.id });

        const text = JSON.stringify(await startTicket(s1.sub, ticket.number, { version: 1 }, STAFF, NOW));

        for (const name of ["waiting_since", "request_hash", "idempotency_key", "requester_id"]) expect(text).not.toContain(name);
    });
});

describe("startTicket: who may start (AC11, AC14, AB2, AB17)", () => {
    const untouched = async (number: number) => {
        expect(await stored(number)).toMatchObject({ status: "new", version: 2 });
        expect(await history(number)).toHaveLength(1);
    };

    test("AC11, AB2: S2 gets 404, A1 (not the assignee) gets 403, Rina gets 403; the ticket stays `new`", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 10, assignee_id: s1.person.id, version: 2 });

        expect(await failure(startTicket(s2.sub, ticket.number, { version: 2 }, STAFF, NOW))).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await failure(startTicket(a1.sub, ticket.number, { version: 2 }, ADMIN_NO_KEY, NOW))).toMatchObject({ statusCode: 403 });
        expect(await failure(startTicket(rina.sub, ticket.number, { version: 2 }, REQUESTER, NOW))).toMatchObject({ statusCode: 403 });
        await untouched(ticket.number);
    });

    test("AC11: the 404 for S2 has the body of a missing number", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 11, assignee_id: s1.person.id });

        const foreign = await failure(startTicket(s2.sub, ticket.number, { version: 1 }, STAFF, NOW));
        const missing = await failure(startTicket(s2.sub, 999_999_903, { version: 1 }, STAFF, NOW));

        expect((foreign as Error).message).toBe((missing as Error).message);
    });

    test("an IT Admin with `ticket:work` who is not the assignee gets 404: the ticket is outside the assigned scope (BR5)", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 12, assignee_id: s1.person.id });

        expect(await failure(startTicket(a2.sub, ticket.number, { version: 1 }, ADMIN_WITH_KEY, NOW))).toMatchObject({ statusCode: 404 });
        expect((await stored(ticket.number)).status).toBe("new");
    });

    test("AC14, AB17: S1 who lost the IT Staff key gets 403 and the status stays `new`, though S1 is the assignee", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 13, assignee_id: s1.person.id, version: 2 });

        expect(await failure(startTicket(s1.sub, ticket.number, { version: 2 }, sessionOf(presetKeys({ it_staff: true }).filter((key) => key !== WORK_KEY)), NOW))).toMatchObject({ statusCode: 403 });
        expect(await failure(startTicket(s1.sub, ticket.number, { version: 2 }, sessionOf([]), NOW))).toMatchObject({ statusCode: 403 });
        await untouched(ticket.number);
    });

    test("AC15: an unassigned `new` ticket gives 403 to A1 (no worker kind) and 404 to S1 (out of scope)", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 14 });

        expect(await failure(startTicket(a1.sub, ticket.number, { version: 1 }, ADMIN_NO_KEY, NOW))).toMatchObject({ statusCode: 403 });
        expect(await failure(startTicket(s1.sub, ticket.number, { version: 1 }, STAFF, NOW))).toMatchObject({ statusCode: 404 });
        expect((await stored(ticket.number)).status).toBe("new");
    });

    test("after a reassign the old assignee gets 404 (AB3)", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 15, assignee_id: s1.person.id });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: s2.person.id } });

        expect(await failure(startTicket(s1.sub, ticket.number, { version: 1 }, STAFF, NOW))).toMatchObject({ statusCode: 404 });
    });
});

describe("startTicket: the validator on 7 statuses (AC15)", () => {
    test("only the `new` ticket changes; the six other statuses give 409 INVALID_STATUS_TRANSITION and change nothing", async () => {
        const statuses = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
        const outcomes: Record<string, unknown> = {};
        for (const [index, status] of statuses.entries()) {
            const ticket = await insertTicket(rina, category, {
                number: BASE_NUMBER + 20 + index, status, assignee_id: s1.person.id, version: 3,
                ...(status === "closed" ? { resolved_at: new Date("2027-01-04T03:00:00Z"), close_allowed_at: new Date("2027-01-11T03:00:00Z") } : {}),
            });
            outcomes[status] = await failure(startTicket(s1.sub, ticket.number, { version: 3 }, STAFF, NOW));
            const row = await stored(ticket.number);
            expect([status, row.status, row.version]).toEqual(status === "new" ? [status, "in_progress", 4] : [status, status, 3]);
        }

        expect(outcomes["new"]).toBeNull();
        for (const status of statuses.slice(1)) expect(outcomes[status]).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });
});

describe("startTicket: version, atomicity, and races (AB9, AB10, AC64)", () => {
    test("AB9: an old version gives 409 STALE_VERSION and changes nothing", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 30, assignee_id: s1.person.id, version: 5 });

        expect(await failure(startTicket(s1.sub, ticket.number, { version: 4 }, STAFF, NOW))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 5 });
    });

    test("the stale version wins over a wrong status", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 31, status: "in_progress", assignee_id: s1.person.id, version: 5 });

        expect(await failure(startTicket(s1.sub, ticket.number, { version: 4 }, STAFF, NOW))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("AC64: a forced failure of the history insert leaves the status and the version", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 32, assignee_id: s1.person.id, version: 2 });

        const error = await failure(withFailingChangeInsert(() => startTicket(s1.sub, ticket.number, { version: 2 }, STAFF, NOW)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ status: "new", version: 2 });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AB10: two starts on one version at the same moment give one 200 and one 409 STALE_VERSION, and one history row", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 33, assignee_id: s1.person.id, version: 2 });

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            startTicket(s1.sub, ticket.number, { version: 2 }, STAFF, NOW),
            startTicket(s1.sub, ticket.number, { version: 2 }, STAFF, NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "started")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(3);
    });
});
