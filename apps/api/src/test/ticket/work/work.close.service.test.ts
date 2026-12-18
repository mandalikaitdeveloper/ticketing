import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { closeTicket, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, sessionOf,
    addHelpers, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, seedCategory, withFailingChangeInsert, type TestPerson,
} from "../ticket.fixture.js";

// S6 T14: close (AC47 to AC55, AC61, AC64, AB2, AB7, AB9, AB10, AB17). Prefix `twc-`. Explicit numbers start at 840500.
// Resolved on Mon 11 Jan 2027 10.00 WIB (03.00 UTC): the grace period ends Mon 18 Jan 2027 10.00 WIB.
const PREFIX = "twc-";
const BASE_NUMBER = 840_500;
const RESOLVED_AT = new Date("2027-01-11T03:00:00.000Z");
const CLOSE_ALLOWED_AT = new Date("2027-01-18T03:00:00.000Z");
const AFTER_GRACE = new Date("2027-01-18T03:00:00.000Z");
const BEFORE_GRACE = new Date("2027-01-18T02:59:00.000Z");

let rina: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a1: TestPerson;
let z: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;

const STAFF: WorkSession = STAFF_SESSION;
const ADMIN: WorkSession = ADMIN_SESSION;
const REQUESTER: WorkSession = REQUESTER_SESSION;

beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    z = await createPerson(PREFIX, "z", { name: "Z", isSystem: true, keys: {} });
    category = await seedCategory();
});
afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

const resolvedFor = (offset: number, overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, {
        number: BASE_NUMBER + offset, status: "resolved", assignee_id: s1.person.id, version: 7,
        resolved_at: RESOLVED_AT, close_allowed_at: CLOSE_ALLOWED_AT, ...overrides,
    });
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

describe("closeTicket: a helper is not the PIC (AC95, AB22)", () => {
    test("AB22: a helper with the close-assigned key gets 404 on close, and the ticket stays resolved", async () => {
        const ticket = await resolvedFor(90);
        await addHelpers(ticket, s2);

        const error = await failure(closeTicket(s2.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 7 });
        expect(await history(ticket.number)).toHaveLength(1);
    });
});

describe("closeTicket: who closes (AC47, AC48, AC49)", () => {
    test("AC47: the assignee closes after the grace period with the version and no reason: closed, version +1, one `closed` row", async () => {
        const ticket = await resolvedFor(1);

        const result = await closeTicket(s1.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "closed", version: 8, allowed_actions: [], close_allowed_at: CLOSE_ALLOWED_AT });
        const rows = (await history(ticket.number)).filter((row) => row.type === "closed");
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ actor_id: s1.person.id, version: 8, before: { status: "resolved" }, after: { status: "closed" } });
        expect(await stored(ticket.number)).toMatchObject({ status: "closed", version: 8, resolved_at: RESOLVED_AT });
    });

    test("AC48: A1 (IT Admin, not the assignee) and Z (is_system, no key) close a resolved ticket", async () => {
        const first = await resolvedFor(2);
        const second = await resolvedFor(3);

        expect((await closeTicket(a1.sub, first.number, { version: 7 }, ADMIN, AFTER_GRACE)).status).toBe("closed");
        expect((await closeTicket(z.sub, second.number, { version: 7 }, ADMIN, AFTER_GRACE)).status).toBe("closed");
    });

    test("AC49, AB2: S2 (not the assignee) gets 404 with the body of a missing number, Rina gets 403; the status stays", async () => {
        const ticket = await resolvedFor(4);

        const foreign = await failure(closeTicket(s2.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE));
        const missing = await failure(closeTicket(s2.sub, 999_999_904, { version: 7 }, STAFF, AFTER_GRACE));
        const requester = await failure(closeTicket(rina.sub, ticket.number, { version: 7 }, REQUESTER, AFTER_GRACE));

        expect(foreign).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((foreign as Error).message).toBe((missing as Error).message);
        expect(requester).toMatchObject({ statusCode: 403 });
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 7 });
    });

    test("a session with no key gives 403", async () => {
        const ticket = await resolvedFor(5);

        expect(await failure(closeTicket(s1.sub, ticket.number, { version: 7 }, sessionOf([]), AFTER_GRACE))).toMatchObject({ statusCode: 403 });
    });
});

describe("closeTicket: the grace period (AC51, AC55, AB7)", () => {
    test("AC51: at 09.59 the close gives 409 GRACE_PERIOD_ACTIVE with the time from which it is allowed; at 10.00 it gives 200", async () => {
        const ticket = await resolvedFor(10);

        const early = await failure(closeTicket(s1.sub, ticket.number, { version: 7 }, STAFF, BEFORE_GRACE));

        expect(early).toMatchObject({ statusCode: 409, code: "GRACE_PERIOD_ACTIVE", details: { close_allowed_at: CLOSE_ALLOWED_AT.toISOString() } });
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 7 });
        expect(await history(ticket.number)).toHaveLength(1);
        expect((await closeTicket(s1.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE)).status).toBe("closed");
    });

    test("AC55, AB7: A1 closing during the grace period gets the same 409 as S1", async () => {
        const ticket = await resolvedFor(11);

        expect(await failure(closeTicket(a1.sub, ticket.number, { version: 7 }, ADMIN, BEFORE_GRACE))).toMatchObject({ statusCode: 409, code: "GRACE_PERIOD_ACTIVE" });
        expect((await stored(ticket.number)).status).toBe("resolved");
    });
});

describe("closeTicket: the validator on 7 statuses (AC50, KM-07)", () => {
    test("only the `resolved` ticket closes; a `new` ticket gives 409 INVALID_STATUS_TRANSITION and does not change", async () => {
        const statuses = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
        const outcomes: Record<string, unknown> = {};
        for (const [index, status] of statuses.entries()) {
            const ticket = await insertTicket(rina, category, {
                number: BASE_NUMBER + 20 + index, status, assignee_id: s1.person.id, version: 3,
                ...(status === "closed" ? { resolved_at: RESOLVED_AT, close_allowed_at: CLOSE_ALLOWED_AT } : {}),
                ...(status === "resolved" ? { resolved_at: RESOLVED_AT, close_allowed_at: CLOSE_ALLOWED_AT } : {}),
            });
            outcomes[status] = await failure(closeTicket(a1.sub, ticket.number, { version: 3 }, ADMIN, AFTER_GRACE));
            const row = await stored(ticket.number);
            expect([status, row.status, row.version]).toEqual(status === "resolved" ? [status, "closed", 4] : [status, status, 3]);
        }

        expect(outcomes["resolved"]).toBeNull();
        for (const status of statuses.filter((item) => item !== "resolved")) expect(outcomes[status]).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });
});

describe("closeTicket: version, atomicity, and races (AC61, AC64, AB9, AB10)", () => {
    test("AB9: an old version gives 409 STALE_VERSION and changes nothing", async () => {
        const ticket = await resolvedFor(30);

        expect(await failure(closeTicket(s1.sub, ticket.number, { version: 6 }, STAFF, AFTER_GRACE))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 7 });
    });

    test("AC61: on a `closed` ticket of version 9 the stale version 8 gives STALE_VERSION, not INVALID_STATUS_TRANSITION", async () => {
        const ticket = await resolvedFor(31, { status: "closed", version: 9 });

        expect(await failure(closeTicket(s1.sub, ticket.number, { version: 8 }, STAFF, AFTER_GRACE))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await failure(closeTicket(s1.sub, ticket.number, { version: 9 }, STAFF, AFTER_GRACE))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("the version wins over the grace period too", async () => {
        const ticket = await resolvedFor(32);

        expect(await failure(closeTicket(s1.sub, ticket.number, { version: 6 }, STAFF, BEFORE_GRACE))).toMatchObject({ code: "STALE_VERSION" });
    });

    test("AC64: a forced failure of the history insert leaves the status, the version, and the times", async () => {
        const ticket = await resolvedFor(33);

        const error = await failure(withFailingChangeInsert(() => closeTicket(s1.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 7, resolved_at: RESOLVED_AT, close_allowed_at: CLOSE_ALLOWED_AT });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AB10: two closes on one version at the same moment give one 200 and one 409 STALE_VERSION, and one history row", async () => {
        const ticket = await resolvedFor(34);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            closeTicket(s1.sub, ticket.number, { version: 7 }, STAFF, AFTER_GRACE),
            closeTicket(a1.sub, ticket.number, { version: 7 }, ADMIN, AFTER_GRACE),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "closed")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(8);
    });
});
