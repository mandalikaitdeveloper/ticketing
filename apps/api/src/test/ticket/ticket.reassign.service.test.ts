import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import prisma from "../../config/prisma.js";
import { ResponseTicketSchema, type ParsedTicketReassignDTO } from "../../modules/application/ticket/ticket.schema.js";
import { reassignTicket as reassignTicketAs } from "../../modules/application/ticket/ticket.service.js";
import {
    ADMIN_SESSION, addHelpers, cleanupTickets, createPerson, helperIdsOf, insertChange, insertTicket, raceOnHeldLock, seedCategory, staffKeys, withFailingChangeInsert, type TestPerson,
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

describe("reassignTicket: one clock per request (F2)", () => {
    test("F2: target_mark follows the request now, not a second read of the business clock", async () => {
        const now = new Date("2020-01-06T02:00:00.000Z");
        const ticket = await assigned({ target_at: new Date("2020-01-06T02:01:00.000Z"), planned_start_at: now });

        const result = await reassignTicket(admin.sub, ticket.number, body(), now);

        expect(result.target_mark).toBeNull();
    });
});

describe("reassignTicket: helpers (AC99, BR41, BR43)", () => {
    const staffOf = (label: string, name: string) => createPerson(PREFIX, label, { name, keys: staffKeys });
    const recipients = async (number: number, type: "ticket_helper_added" | "ticket_helper_removed") =>
        (await prisma.notification.findMany({ where: { ticket_number: number, type } })).map((row) => row.recipient_id).sort();

    test("AC99: an absent helper_ids keeps the helpers minus the new PIC, and the old PIC leaves the ticket", async () => {
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned();
        await addHelpers(ticket, bima, s2);

        const result = await reassignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id }), NOW);

        expect(result.helpers).toEqual([{ id: bima.person.id, name: "Bima" }]);
        expect(await helperIdsOf(ticket.number)).toEqual([bima.person.id]);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s2.person.id, version: 3 });
        const row = (await history(ticket.number)).at(-1);
        expect(row?.before).toMatchObject({ helpers: [{ id: bima.person.id, name: "Bima" }, { id: s2.person.id, name: "Staff Two" }] });
        expect(row?.after).toMatchObject({ helpers: [{ id: bima.person.id, name: "Bima" }] });
    });

    test("AC99: an absent helper_ids with no change in the set adds no helpers key to the history", async () => {
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned();
        await addHelpers(ticket, bima);

        await reassignTicket(admin.sub, ticket.number, body(), NOW);

        const row = (await history(ticket.number)).at(-1);
        expect(row?.before).not.toHaveProperty("helpers");
        expect(row?.after).not.toHaveProperty("helpers");
        expect(await helperIdsOf(ticket.number)).toEqual([bima.person.id]);
    });

    test("AC99: a list with the new PIC gives 422 and saves nothing; a sent list replaces the helpers", async () => {
        const bima = await staffOf("bima", "Bima");
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned();
        await addHelpers(ticket, bima);

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ helper_ids: [adi.person.id, s2.person.id] }), NOW));

        expect(error).toMatchObject({ statusCode: 422, details: [expect.objectContaining({ path: ["helper_ids"] })] });
        expect(await helperIdsOf(ticket.number)).toEqual([bima.person.id]);
        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, version: 2 });

        const result = await reassignTicket(admin.sub, ticket.number, body({ helper_ids: [adi.person.id] }), NOW);

        expect(result.helpers).toEqual([{ id: adi.person.id, name: "Adi" }]);
        expect(await helperIdsOf(ticket.number)).toEqual([adi.person.id]);
    });

    test("AC99: an empty list removes every helper", async () => {
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned();
        await addHelpers(ticket, bima);

        await reassignTicket(admin.sub, ticket.number, body({ helper_ids: [] }), NOW);

        expect(await helperIdsOf(ticket.number)).toEqual([]);
    });

    test("BR43: added and removed notices; the new PIC is not a removed recipient", async () => {
        const bima = await staffOf("bima", "Bima");
        const adi = await staffOf("adi", "Adi");
        const ticket = await assigned();
        await addHelpers(ticket, bima, s2);

        await reassignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id, helper_ids: [adi.person.id] }), NOW);

        expect(await recipients(ticket.number, "ticket_helper_added")).toEqual([adi.person.id]);
        expect(await recipients(ticket.number, "ticket_helper_removed")).toEqual([bima.person.id]);
        const removed = await prisma.notification.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "ticket_helper_removed" } });
        expect(removed).toMatchObject({ audience: "helper", staff_id: null, dedupe_key: `ticket_helper_removed:${ticket.number}:v3` });
    });

    test("BR43: a helper who becomes the PIC gets the reassigned notice and no removed notice", async () => {
        const ticket = await assigned();
        await addHelpers(ticket, s2);

        await reassignTicket(admin.sub, ticket.number, body({ assignee_id: s2.person.id }), NOW);

        expect(await recipients(ticket.number, "ticket_helper_removed")).toEqual([]);
        const forS2 = await prisma.notification.findMany({ where: { ticket_number: ticket.number, recipient_id: s2.person.id } });
        expect(forS2.map((row) => row.type)).toEqual(["ticket_reassigned"]);
    });

    test("D14: a helper change on a stale version saves nothing", async () => {
        const bima = await staffOf("bima", "Bima");
        const ticket = await assigned();

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ version: 1, helper_ids: [bima.person.id] }), NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await helperIdsOf(ticket.number)).toEqual([]);
    });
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

// ---- Planned start and finish (ADR 0024, BR30 to BR32, AC86, AC87, AC92, Q10) ----
const WIB = (iso: string): Date => new Date(`${iso}+07:00`);
const refusedOn = (field: string) => ({ statusCode: 422, details: [expect.objectContaining({ path: [field] })] });
/** The fixtures below hold the planned start Tuesday 12 Jan 2027, 13.00 WIB, and the finish Wednesday 13 Jan, 15.00 WIB. */
const START = WIB("2027-01-12T13:00:00");
const FINISH = WIB("2027-01-13T15:00:00");
const scheduled = (overrides: Parameters<typeof insertTicket>[2] = {}) => assigned({ planned_start_at: START, target_at: FINISH, ...overrides });

describe("reassignTicket: the planned start", () => {
    test("AC86: a reassign with a new scheduled start records both starts in one reassigned row and keeps the version rule", async () => {
        const ticket = await scheduled();
        const next = WIB("2027-01-12T15:00:00");

        const result = await reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: next }), NOW);

        expect(result).toMatchObject({ status: "new", version: 3, assignee: { id: s2.person.id } });
        expect(result.planned_start_at).toEqual(next);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row).toMatchObject({
            type: "reassigned", version: 3,
            before: { assignee: { id: s1.person.id }, planned_start_at: START.toISOString() },
            after: { assignee: { id: s2.person.id }, planned_start_at: next.toISOString() },
        });
    });

    test("AC86: a reassign of the staff alone keeps the start and records no start key", async () => {
        const ticket = await scheduled();

        const result = await reassignTicket(admin.sub, ticket.number, body(), NOW);

        expect(result.planned_start_at).toEqual(START);
        const row = (await history(ticket.number)).at(-1)!;
        expect(row.before).not.toHaveProperty("planned_start_at");
        expect(row.after).not.toHaveProperty("planned_start_at");
        expect(await stored(ticket.number)).toMatchObject({ planned_start_at: START, assignee_id: s2.person.id });
    });

    test("BR26: start_mode now stores the request time and always counts as a change", async () => {
        const ticket = await scheduled();

        const result = await reassignTicket(admin.sub, ticket.number, body({ start_mode: "now" }), NOW);

        expect(result.planned_start_at).toEqual(NOW);
        expect((await history(ticket.number)).at(-1)).toMatchObject({
            before: { planned_start_at: START.toISOString() }, after: { planned_start_at: NOW.toISOString() },
        });
    });

    test("BR34: an older assignment with no start records null as the old value when the start is set", async () => {
        const ticket = await assigned();

        await reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: WIB("2027-01-11T11:00:00") }), NOW);

        expect((await history(ticket.number)).at(-1)).toMatchObject({
            before: { planned_start_at: null }, after: { planned_start_at: WIB("2027-01-11T11:00:00").toISOString() },
        });
    });

    test("AC87, BR30: a start in a reassign of an in_progress ticket gives 409 and changes no staff, version, or history", async () => {
        const ticket = await scheduled({ status: "in_progress", version: 3 });

        for (const start of [{ start_mode: "scheduled" as const, planned_start_at: WIB("2027-01-12T15:00:00") }, { start_mode: "now" as const }]) {
            const error = await failure(reassignTicket(admin.sub, ticket.number, body({ ...start, version: 3 }), NOW));
            expect(error).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        }

        expect(await stored(ticket.number)).toMatchObject({ assignee_id: s1.person.id, version: 3, planned_start_at: START });
        expect(await history(ticket.number)).toHaveLength(1);
    });

    test("AC87: the staff change alone succeeds on an in_progress ticket and keeps the planned start", async () => {
        const ticket = await scheduled({ status: "in_progress", version: 3 });

        const result = await reassignTicket(admin.sub, ticket.number, body({ version: 3 }), NOW);

        expect(result).toMatchObject({ status: "in_progress", version: 4, assignee: { id: s2.person.id } });
        expect(result.planned_start_at).toEqual(START);
    });

    test("BR30: a reopened ticket is in_progress again, so a start change gives 409", async () => {
        const ticket = await scheduled({ status: "in_progress", version: 5 });
        await insertChange(ticket.number, admin, "reopened", 4, { status: "resolved" }, { status: "in_progress" });

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ version: 5, start_mode: "now" }), NOW));

        expect(error).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("BR30: an unchanged past start on a new ticket passes and records no start key", async () => {
        const past = WIB("2027-01-10T09:00:00");
        const ticket = await scheduled({ planned_start_at: past, target_at: FINISH });

        const result = await reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: past }), NOW);

        expect(result.planned_start_at).toEqual(past);
        expect((await history(ticket.number)).at(-1)!.after).not.toHaveProperty("planned_start_at");
    });

    test("BR30, AC80: a new past start on a new ticket gives 422 on planned_start_at", async () => {
        const ticket = await scheduled();

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: WIB("2027-01-11T09:59:00") }), NOW));

        expect(error).toMatchObject(refusedOn("planned_start_at"));
        expect(await stored(ticket.number)).toMatchObject({ version: 2, assignee_id: s1.person.id, planned_start_at: START });
    });

    test("AC88, AC81: a start that moves after the stored finish gives 422 on target_at while the status is new", async () => {
        const ticket = await scheduled();

        const error = await failure(reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: WIB("2027-01-14T09:00:00") }), NOW));

        expect(error).toMatchObject(refusedOn("target_at"));
        expect(await stored(ticket.number)).toMatchObject({ version: 2, planned_start_at: START });
    });

    test("AC81: a finish at or before the stored start gives 422 on target_at; one minute after passes (new)", async () => {
        const ticket = await scheduled();

        for (const text of ["2027-01-12T12:59:00", "2027-01-12T13:00:00"]) {
            expect(await failure(reassignTicket(admin.sub, ticket.number, body({ target_at: WIB(text) }), NOW))).toMatchObject(refusedOn("target_at"));
        }
        const result = await reassignTicket(admin.sub, ticket.number, body({ target_at: WIB("2027-01-12T13:01:00") }), NOW);

        expect(result.target_at).toEqual(WIB("2027-01-12T13:01:00"));
    });

    test("Q10: an in_progress ticket accepts a finish before the planned start (later than now); the same finish on new gives 422", async () => {
        const started = await scheduled({ status: "in_progress", version: 3 });
        const fresh = await scheduled();
        const earlyFinish = WIB("2027-01-11T18:00:00");

        const result = await reassignTicket(admin.sub, started.number, body({ version: 3, target_at: earlyFinish }), NOW);
        const error = await failure(reassignTicket(admin.sub, fresh.number, body({ target_at: earlyFinish }), NOW));

        expect(result.target_at).toEqual(earlyFinish);
        expect(result.planned_start_at).toEqual(START);
        expect(error).toMatchObject(refusedOn("target_at"));
    });
});

describe("reassignTicket: the planned start under races (AC92, T07)", () => {
    test("AC92: two admins save different starts on one version at a held lock: one wins, one STALE_VERSION, one history row", async () => {
        const ticket = await scheduled();

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: WIB("2027-01-12T14:00:00") }), NOW),
            reassignTicket(admin.sub, ticket.number, body({ start_mode: "scheduled", planned_start_at: WIB("2027-01-12T15:00:00") }), NOW),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await history(ticket.number)).filter((row) => row.type === "reassigned")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(3);
    });
});
