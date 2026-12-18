import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { ResponseTicketSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { closeWithoutResponse, type WorkSession } from "../../../modules/application/ticket/work/work.service.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION,
    addHelpers, cleanupTickets, createPerson, insertTicket, raceOnHeldLock, seedCategory, withFailingChangeInsert, type TestPerson,
} from "../ticket.fixture.js";

// S10 T13: close without a response (AC19 to AC22, AC32, AB2, AB3, BR13 to BR15). Prefix `twn-`. Explicit numbers start at 857000.
// T-1 waits since Mon 11 Jan 2027 10.00 WIB (AC1): the close moment is Mon 18 Jan 2027 10.00 WIB. Every case passes `now` (N6).
const PREFIX = "twn-";
const BASE_NUMBER = 857_000;
const wib = (iso: string) => new Date(`${iso}+07:00`);
const CLOSE_AT = wib("2027-01-18T10:00:00");
const AT_CLOSE = wib("2027-01-18T10:00:00");
const BEFORE_CLOSE = wib("2027-01-18T09:59:00");
const REASON = "Tidak ada jawaban 5 hari kerja";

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

/** T-1 of AC1: waiting, assigned to S1, priority `high`, with the stored schedule. */
async function waitingTicket(offset: number, overrides: Parameters<typeof insertTicket>[2] = {}, withMoments = true) {
    const ticket = await insertTicket(rina, category, {
        number: BASE_NUMBER + offset, status: "waiting_requester", assignee_id: s1.person.id, priority: "high", version: 4,
        waiting_since: wib("2027-01-11T10:00:00"), ...overrides,
    });
    if (withMoments) {
        await prisma.ticket.update({
            where: { number: ticket.number },
            data: {
                priority_reminder_at: wib("2027-01-15T10:00:00"), next_priority_drop_at: wib("2027-01-18T10:00:00"),
                no_response_close_at: CLOSE_AT, wait_priority_dropped: true,
            },
        });
    }
    return ticket;
}
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const history = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const body = (version: number, reason = REASON) => ({ reason, version });

describe("closeWithoutResponse: a helper is not the PIC (AC95, AB22)", () => {
    test("AB22: a helper gets 404 on the close without a response at the close moment, and the ticket stays waiting", async () => {
        const ticket = await waitingTicket(90);
        await addHelpers(ticket, s2);

        const error = await failure(closeWithoutResponse(s2.sub, ticket.number, body(4), STAFF, AT_CLOSE));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await stored(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4 });
    });
});

describe("closeWithoutResponse: the close moment (AC19, AB2)", () => {
    test("AC19, AB2: at 09:59 the answer is 409 `RESPONSE_WAIT_ACTIVE` with the moment, and the ticket does not change", async () => {
        const ticket = await waitingTicket(1);

        const error = await failure(closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, BEFORE_CLOSE));

        expect(error).toMatchObject({ statusCode: 409, code: "RESPONSE_WAIT_ACTIVE", details: { no_response_close_at: CLOSE_AT.toISOString() } });
        expect(await stored(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4, wait_priority_dropped: true });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC19: at 10:00 the answer is 200", async () => {
        const ticket = await waitingTicket(2);

        const result = await closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE);

        expect(result.status).toBe("closed");
    });

    test("a waiting ticket without a close moment gives 409 `RESPONSE_WAIT_ACTIVE` (the release, before the first job run)", async () => {
        const ticket = await waitingTicket(3, {}, false);

        const error = await failure(closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE));

        expect(error).toMatchObject({ statusCode: 409, code: "RESPONSE_WAIT_ACTIVE" });
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });
});

describe("closeWithoutResponse: the write (AC20, BR14, BR15)", () => {
    test("AC20: `closed`, the wait and the three moments cleared, the flag false, version +1, one `closed_no_response` row with the reason", async () => {
        const ticket = await waitingTicket(10);

        const result = await closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE);

        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "closed", version: 5, close_reason: REASON, allowed_actions: [], no_response_close_at: null, priority_drop_at: null });
        expect(await stored(ticket.number)).toMatchObject({
            status: "closed", version: 5, waiting_since: null, priority_reminder_at: null, next_priority_drop_at: null,
            no_response_close_at: null, wait_priority_dropped: false, priority: "high",
        });
        const rows = (await history(ticket.number)).filter((row) => row.type === "closed_no_response");
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            version: 5, actor_id: s1.person.id, before: { status: "waiting_requester" }, after: { status: "closed", reason: REASON },
        });
    });

    test("AC20: the reason is stored as typed, with no change of the text", async () => {
        const ticket = await waitingTicket(11);
        const typed = "<script>alert(1)</script>";

        const result = await closeWithoutResponse(s1.sub, ticket.number, body(4, typed), STAFF, AT_CLOSE);

        expect(result.close_reason).toBe(typed);
        expect((await history(ticket.number)).find((row) => row.type === "closed_no_response")?.after).toMatchObject({ reason: typed });
    });
});

describe("closeWithoutResponse: who closes (AC21, AB3)", () => {
    test("AC21: the assignee, an IT Admin, and an `is_system` account close", async () => {
        const [byStaff, byAdmin, bySystem] = [await waitingTicket(20), await waitingTicket(21), await waitingTicket(22)];

        expect((await closeWithoutResponse(s1.sub, byStaff.number, body(4), STAFF, AT_CLOSE)).status).toBe("closed");
        expect((await closeWithoutResponse(a1.sub, byAdmin.number, body(4), ADMIN, AT_CLOSE)).status).toBe("closed");
        expect((await closeWithoutResponse(z.sub, bySystem.number, body(4), ADMIN, AT_CLOSE)).status).toBe("closed");
    });

    test("AC21, AB3: an IT Staff who is not the assignee gets 404, the same as a missing ticket, and the ticket does not change", async () => {
        const ticket = await waitingTicket(23);

        const error = await failure(closeWithoutResponse(s2.sub, ticket.number, body(4), STAFF, AT_CLOSE));
        const missing = await failure(closeWithoutResponse(s2.sub, BASE_NUMBER + 9_999, body(4), STAFF, AT_CLOSE));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });

    test("AC21: the Requester role gets 403", async () => {
        const ticket = await waitingTicket(24);

        expect(await failure(closeWithoutResponse(rina.sub, ticket.number, body(4), REQUESTER, AT_CLOSE))).toMatchObject({ statusCode: 403 });
        expect((await stored(ticket.number)).status).toBe("waiting_requester");
    });
});

describe("closeWithoutResponse: the status (AC22)", () => {
    const resolved = { resolved_at: wib("2027-01-11T10:00:00"), close_allowed_at: wib("2027-01-18T10:00:00") };

    test("AC22: of the 7 statuses only `waiting_requester` closes; the others give 409 `INVALID_STATUS_TRANSITION`", async () => {
        const cases = {
            new: await insertTicket(rina, category, { number: BASE_NUMBER + 30, status: "new", assignee_id: s1.person.id, version: 4 }),
            in_progress: await insertTicket(rina, category, { number: BASE_NUMBER + 31, status: "in_progress", assignee_id: s1.person.id, version: 4 }),
            resolved: await insertTicket(rina, category, { number: BASE_NUMBER + 32, status: "resolved", assignee_id: s1.person.id, version: 4, ...resolved }),
            closed: await insertTicket(rina, category, { number: BASE_NUMBER + 33, status: "closed", assignee_id: s1.person.id, version: 4, ...resolved }),
            rejected: await insertTicket(rina, category, { number: BASE_NUMBER + 34, status: "rejected", assignee_id: s1.person.id, version: 4 }),
            cancelled: await insertTicket(rina, category, { number: BASE_NUMBER + 35, status: "cancelled", version: 4 }),
        };
        const outcomes: Record<string, unknown> = {};
        for (const [status, ticket] of Object.entries(cases)) {
            outcomes[status] = await failure(closeWithoutResponse(a1.sub, ticket.number, body(4), ADMIN, AT_CLOSE));
        }

        for (const status of Object.keys(cases)) expect(outcomes[status]).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        const waiting = await waitingTicket(36);
        expect((await closeWithoutResponse(a1.sub, waiting.number, body(4), ADMIN, AT_CLOSE)).status).toBe("closed");
    });
});

describe("closeWithoutResponse: the version and the order of the 409 codes (AC32)", () => {
    test("AC32: a stale version gives `STALE_VERSION`, also before the close moment and on another status", async () => {
        const early = await waitingTicket(40);
        const inProgress = await insertTicket(rina, category, { number: BASE_NUMBER + 41, status: "in_progress", assignee_id: s1.person.id, version: 4 });

        expect(await failure(closeWithoutResponse(s1.sub, early.number, body(3), STAFF, BEFORE_CLOSE))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await failure(closeWithoutResponse(s1.sub, inProgress.number, body(3), STAFF, AT_CLOSE))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await failure(closeWithoutResponse(s1.sub, inProgress.number, body(4), STAFF, AT_CLOSE))).toMatchObject({ code: "INVALID_STATUS_TRANSITION" });
    });
});

describe("closeWithoutResponse: atomicity and races (BR9, T07, N6)", () => {
    test("a forced failure of the history insert leaves the row as it was", async () => {
        const ticket = await waitingTicket(50);

        const error = await failure(withFailingChangeInsert(() => closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE)));

        expect(error).not.toBeNull();
        expect(await stored(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4, no_response_close_at: CLOSE_AT, wait_priority_dropped: true });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("the close and a due drop in parallel: one wins, the other is refused or matches nothing", async () => {
        const ticket = await waitingTicket(51);
        const drop = () => prisma.$executeRaw`
            UPDATE tickets SET priority = 'medium'::"TicketPriority", version = version + 1,
                priority_reminder_at = next_priority_drop_at + interval '4 days', next_priority_drop_at = next_priority_drop_at + interval '5 days'
            WHERE number = ${ticket.number} AND status = 'waiting_requester'::"TicketStatus"
              AND next_priority_drop_at = ${wib("2027-01-18T10:00:00")} AND priority = 'high'::"TicketPriority"`;

        const [closed, dropped] = await raceOnHeldLock(ticket.number, 2, () => [
            closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE),
            Promise.resolve(drop()),
        ]);

        const row = await stored(ticket.number);
        const closeWon = closed!.status === "fulfilled";
        const dropRows = dropped!.status === "fulfilled" ? (dropped as PromiseFulfilledResult<number>).value : -1;
        expect(closeWon !== (dropRows === 1)).toBe(true);
        if (closeWon) {
            expect(dropRows).toBe(0);
            expect(row).toMatchObject({ status: "closed", version: 5, priority: "high" });
        } else {
            expect((closed as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
            expect(row).toMatchObject({ status: "waiting_requester", version: 5, priority: "medium" });
        }
    });

    test("two parallel closes: one closes, the other gets 409", async () => {
        const ticket = await waitingTicket(52);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            closeWithoutResponse(s1.sub, ticket.number, body(4), STAFF, AT_CLOSE),
            closeWithoutResponse(a1.sub, ticket.number, body(4), ADMIN, AT_CLOSE),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toHaveLength(1);
        expect((await history(ticket.number)).filter((row) => row.type === "closed_no_response")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(5);
    });
});
