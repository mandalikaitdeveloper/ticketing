import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketChangePriorityDTO } from "../../modules/application/ticket/ticket.schema.js";
import { changeTicketPriority as changeTicketPriorityAs } from "../../modules/application/ticket/ticket.service.js";
import { startTicket } from "../../modules/application/ticket/work/work.service.js";
import {
    ADMIN_SESSION, STAFF_SESSION, addHelpers, cleanupTickets, createPerson, helperIdsOf, insertTicket, raceOnHeldLock, seedCategory, staffKeys, withFailingChangeInsert, type TestPerson,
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

describe("changeTicketPriority: one clock per request (F2)", () => {
    const now = new Date("2020-01-06T02:00:00.000Z");
    const finish = new Date("2020-01-06T02:01:00.000Z");

    test("F2: a changed ticket maps target_mark with the request now, not a second read of the business clock", async () => {
        const ticket = await assigned({ target_at: finish, planned_start_at: now });

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, body(), now);

        expect(changed).toBe(true);
        expect(result.target_mark).toBeNull();
    });

    test("F2: an unchanged ticket maps target_mark with the request now too", async () => {
        const ticket = await assigned({ target_at: finish, planned_start_at: now });

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, body({ priority: "high" }), now);

        expect(changed).toBe(false);
        expect(result.target_mark).toBeNull();
    });
});

describe("changeTicketPriority: helpers (AC98, AC105, BR43)", () => {
    const staffOf = (label: string, name: string) => createPerson(PREFIX, label, { name, keys: staffKeys });
    const noticeRecipients = async (number: number, type: "ticket_helper_added" | "ticket_helper_removed") =>
        (await prisma.notification.findMany({ where: { ticket_number: number, type } })).map((row) => row.recipient_id).sort();

    test("AC98: helper_ids alone replaces the helpers of an in_progress ticket; one reprioritized row holds old and new lists by name", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const citra = await staffOf("citra", "Citra");
        const ticket = await assigned({ status: "in_progress", version: 3 });
        await addHelpers(ticket, adi, bima);

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [bima.person.id, citra.person.id], version: 3 }, NOW);

        expect(changed).toBe(true);
        expect(ResponseTicketSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ version: 4, priority: "high" });
        expect(result.helpers).toEqual([{ id: bima.person.id, name: "Bima" }, { id: citra.person.id, name: "Citra" }]);
        expect(await helperIdsOf(ticket.number)).toEqual([bima.person.id, citra.person.id].sort());
        const row = (await history(ticket.number)).at(-1);
        expect(row).toMatchObject({
            type: "reprioritized", version: 4,
            before: { helpers: [{ id: adi.person.id, name: "Adi" }, { id: bima.person.id, name: "Bima" }] },
            after: { helpers: [{ id: bima.person.id, name: "Bima" }, { id: citra.person.id, name: "Citra" }] },
        });
        expect(row?.before).not.toHaveProperty("priority");
    });

    test("AC98: an empty list removes every helper, and a waiting_requester ticket accepts the change", async () => {
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned({ status: "waiting_requester", version: 3 });
        await addHelpers(ticket, adi);

        const { changed } = await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [], version: 3 }, NOW);

        expect(changed).toBe(true);
        expect(await helperIdsOf(ticket.number)).toEqual([]);
    });

    test("AC98: the same list changes nothing: changed false, no history row, version stays", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned({ status: "in_progress", version: 3 });
        await addHelpers(ticket, adi, bima);

        const { changed } = await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [bima.person.id, adi.person.id], version: 3 }, NOW);

        expect(changed).toBe(false);
        expect(await history(ticket.number)).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(3);
    });

    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("AC98: a request with helper_ids on a %s ticket gives 409, even with an unchanged list", async (status) => {
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned({
            status, version: 4,
            ...(status === "closed" ? { resolved_at: NOW, close_allowed_at: new Date(NOW.getTime() + 5 * 86_400_000) } : {}),
        });
        await addHelpers(ticket, adi);

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { helper_ids: [adi.person.id], version: 4 }, NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await helperIdsOf(ticket.number)).toEqual([adi.person.id]);
    });

    test("AC94: a non-IT person, the PIC, and a repeated id give 422 on helper_ids and save nothing", async () => {
        const dani = await createPerson(PREFIX, "dani", { name: "Dani" });
        const ok = await staffOf("ok", "Ok");
        const ticket = await assigned({ status: "in_progress", version: 3 });

        for (const helperIds of [[dani.person.id], [staff.person.id], [ok.person.id, ok.person.id]]) {
            const error = await failure(changeTicketPriority(admin.sub, ticket.number, { helper_ids: helperIds, version: 3 }, NOW));
            expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["helper_ids"] })] });
        }
        expect(await helperIdsOf(ticket.number)).toEqual([]);
        expect((await stored(ticket.number)).version).toBe(3);
    });

    test("A16: a helper who lost the IT Staff key stays when the list is sent again; only an added id needs the key", async () => {
        const gone = await createPerson(PREFIX, "gone", { name: "Gone", keys: { requester: true } });
        const ok = await staffOf("ok", "Ok");
        const ticket = await assigned({ status: "in_progress", version: 3 });
        await addHelpers(ticket, gone);

        await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [gone.person.id, ok.person.id], version: 3 }, NOW);

        expect(await helperIdsOf(ticket.number)).toEqual([gone.person.id, ok.person.id].sort());
    });

    test("BR43: an added helper gets ticket_helper_added and a removed helper gets ticket_helper_removed; the actor gets none", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned({ status: "in_progress", version: 3 });
        await addHelpers(ticket, adi);

        await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [bima.person.id], version: 3 }, NOW);

        expect(await noticeRecipients(ticket.number, "ticket_helper_added")).toEqual([bima.person.id]);
        expect(await noticeRecipients(ticket.number, "ticket_helper_removed")).toEqual([adi.person.id]);
        const rows = await prisma.notification.findMany({ where: { ticket_number: ticket.number, type: { in: ["ticket_helper_added", "ticket_helper_removed"] } } });
        expect(rows.every((row) => row.audience === "helper" && row.staff_id === null && row.dedupe_key.endsWith(`:${ticket.number}:v4`))).toBe(true);
        expect(rows.some((row) => row.recipient_id === admin.person.id)).toBe(false);
    });

    test("BR43: the actor is no recipient when the actor is a helper", async () => {
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned({ status: "in_progress", version: 3 });
        await addHelpers(ticket, admin, adi);

        await changeTicketPriority(admin.sub, ticket.number, { helper_ids: [], version: 3 }, NOW);

        expect(await helperIdsOf(ticket.number)).toEqual([]);
        const rows = await prisma.notification.findMany({ where: { ticket_number: ticket.number, type: "ticket_helper_removed" } });
        expect(rows.map((row) => row.recipient_id)).toEqual([adi.person.id]);
        expect(rows.some((row) => row.recipient_id === admin.person.id)).toBe(false);
    });

    test("AC105: a stale version saves nothing: the helpers, the history, and the version stay", async () => {
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned({ status: "in_progress", version: 3 });

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { helper_ids: [adi.person.id], version: 2 }, NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await helperIdsOf(ticket.number)).toEqual([]);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC105 and D14: two admins save different lists on one version at a held lock: one wins, one STALE_VERSION, one history row", async () => {
        const adi = await staffOf("adi", "Adi");
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned({ status: "in_progress", version: 3 });

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            changeTicketPriority(admin.sub, ticket.number, { helper_ids: [adi.person.id], version: 3 }, NOW),
            changeTicketPriority(admin.sub, ticket.number, { helper_ids: [bima.person.id], version: 3 }, NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await helperIdsOf(ticket.number))).toHaveLength(1);
        expect((await history(ticket.number)).filter((row) => row.type === "reprioritized")).toHaveLength(1);
    });

    test("D08: a failed history insert rolls the helper rows back", async () => {
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned({ status: "in_progress", version: 3 });

        const error = await failure(withFailingChangeInsert(() => changeTicketPriority(admin.sub, ticket.number, { helper_ids: [adi.person.id], version: 3 }, NOW)));

        expect(error).not.toBeNull();
        expect(await helperIdsOf(ticket.number)).toEqual([]);
        expect((await stored(ticket.number)).version).toBe(3);
    });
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

// ---- Planned start and finish (ADR 0024, BR26, BR30, BR32, AC86, AC87, AB20) ----
const WIB = (iso: string): Date => new Date(`${iso}+07:00`);
const refusedOn = (field: string) => ({ statusCode: 422, details: [expect.objectContaining({ path: [field] })] });
/** The fixtures below hold the planned start Tuesday 12 Jan 2027, 13.00 WIB, and the finish Wednesday 13 Jan, 15.00 WIB. */
const START = WIB("2027-01-12T13:00:00");
const FINISH = WIB("2027-01-13T15:00:00");
const scheduled = (overrides: Parameters<typeof insertTicket>[2] = {}) => assigned({ planned_start_at: START, target_at: FINISH, ...overrides });

describe("changeTicketPriority: the planned start", () => {
    test("a start alone is a reprioritized row with the start keys only; the priority and the finish stay", async () => {
        const ticket = await scheduled();
        const next = WIB("2027-01-12T15:00:00");

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: next, version: 2 }, NOW);

        expect(changed).toBe(true);
        expect(result).toMatchObject({ priority: "high", version: 3 });
        expect(result.planned_start_at).toEqual(next);
        expect(result.target_at).toEqual(FINISH);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row).toMatchObject({ type: "reprioritized", version: 3 });
        expect(row.before).toEqual({ planned_start_at: START.toISOString() });
        expect(row.after).toEqual({ planned_start_at: next.toISOString() });
    });

    test("a priority alone keeps the start and records no start key", async () => {
        const ticket = await scheduled();

        const { ticket: result } = await changeTicketPriority(admin.sub, ticket.number, body(), NOW);

        expect(result.planned_start_at).toEqual(START);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).toEqual({ priority: "high" });
        expect(row.after).toEqual({ priority: "low" });
    });

    test("BR26: start_mode now stores the request time and counts as a change even on an unchanged priority", async () => {
        const ticket = await scheduled();

        const { ticket: result, changed } = await changeTicketPriority(admin.sub, ticket.number, { priority: "high", start_mode: "now", version: 2 }, NOW);

        expect(changed).toBe(true);
        expect(result.planned_start_at).toEqual(NOW);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).toEqual({ planned_start_at: START.toISOString() });
        expect(row.after).toEqual({ planned_start_at: NOW.toISOString() });
    });

    test("BR30: the stored start sent again changes nothing: 200, the version stays, no history row", async () => {
        const ticket = await scheduled();

        const { changed, ticket: result } = await changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: START, version: 2 }, NOW);

        expect(changed).toBe(false);
        expect(result.version).toBe(2);
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC87, BR30: a start on an in_progress ticket gives 409 and changes nothing", async () => {
        const ticket = await scheduled({ status: "in_progress", version: 3 });

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-12T15:00:00"), version: 3 }, NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await stored(ticket.number)).toMatchObject({ version: 3, planned_start_at: START });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC87: a priority change alone still works on an in_progress ticket and keeps the planned start", async () => {
        const ticket = await scheduled({ status: "in_progress", version: 3 });

        const { ticket: result } = await changeTicketPriority(admin.sub, ticket.number, body({ version: 3 }), NOW);

        expect(result).toMatchObject({ status: "in_progress", priority: "low", version: 4 });
        expect(result.planned_start_at).toEqual(START);
    });

    test("BR30, AC80: a new past start gives 422 on planned_start_at", async () => {
        const ticket = await scheduled();

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-11T09:59:00"), version: 2 }, NOW));

        expect(error).toMatchObject(refusedOn("planned_start_at"));
        expect(await stored(ticket.number)).toMatchObject({ version: 2, planned_start_at: START });
    });

    test("AC88: a start that moves after the stored finish gives 422 on target_at while the status is new", async () => {
        const ticket = await scheduled();

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-14T09:00:00"), version: 2 }, NOW));

        expect(error).toMatchObject(refusedOn("target_at"));
        expect(await stored(ticket.number)).toMatchObject({ version: 2, planned_start_at: START, target_at: FINISH });
    });

    test("start_mode now on a new ticket whose finish is already past gives 422 on target_at (finish after start)", async () => {
        const ticket = await scheduled({ planned_start_at: null, target_at: WIB("2027-01-11T09:00:00") });

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { start_mode: "now", version: 2 }, NOW));

        expect(error).toMatchObject(refusedOn("target_at"));
    });

    test("Q10: a finish before the planned start passes on in_progress and gives 422 on new", async () => {
        const started = await scheduled({ status: "in_progress", version: 3 });
        const fresh = await scheduled();
        const earlyFinish = WIB("2027-01-11T18:00:00");

        const { ticket: result } = await changeTicketPriority(admin.sub, started.number, { target_at: earlyFinish, version: 3 }, NOW);
        const error = await failure(changeTicketPriority(admin.sub, fresh.number, { target_at: earlyFinish, version: 2 }, NOW));

        expect(result.target_at).toEqual(earlyFinish);
        expect(error).toMatchObject(refusedOn("target_at"));
    });

    test("AB20: a form that kept version 2 sends a start after the staff member started work: 409 STALE_VERSION, and the start, staff, and history stay", async () => {
        const ticket = await scheduled();
        await startTicket(staff.sub, ticket.number, { version: 2 }, STAFF_SESSION, NOW);
        const before = await history(ticket.number);

        const error = await failure(changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-12T15:00:00"), version: 2 }, NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", assignee_id: staff.person.id, planned_start_at: START });
        expect(await history(ticket.number)).toHaveLength(before.length);
    });

    test("AC92: two admins save different starts on one version at a held lock: one wins, one STALE_VERSION, one reprioritized row", async () => {
        const ticket = await scheduled();

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-12T14:00:00"), version: 2 }, NOW),
            changeTicketPriority(admin.sub, ticket.number, { start_mode: "scheduled", planned_start_at: WIB("2027-01-12T15:00:00"), version: 2 }, NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "reprioritized")).toHaveLength(1);
    });
});
