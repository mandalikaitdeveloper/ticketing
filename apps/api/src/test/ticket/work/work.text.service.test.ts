import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { addWorkingDays } from "../../../lib/working-time.js";
import { changeTicketPriority, getTicket } from "../../../modules/application/ticket/ticket.service.js";
import { ResponseTicketWorkResultSchema } from "../../../modules/application/ticket/work/work.schema.js";
import {
    closeTicket, reopenTicket, requestInfo, resolveTicket, startTicket, type WorkSession,
} from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, presetKeys, sessionOf,
    addHelpers, cleanupTickets, createPerson, exeBytes, insertReply, insertTicket, jpgBytes, pdfBytes, pngBytes, raceOnHeldLock, seedCategory, upload,
    withFailingChangeInsert, type TestPerson,
} from "../ticket.fixture.js";

// S6 T15: request info, resolve, reopen (AC16 to AC25, AC43 to AC45, AC53, AC54, AC62, AC64, AC66, AC69, AB11, AB15, AB16). Prefix `twt-`.
const PREFIX = "twt-";
const BASE_NUMBER = 830_000;
// Mon 11 Jan 2027 10.00 WIB.
const MON = new Date("2027-01-11T03:00:00.000Z");
const day = (iso: string) => new Date(`${iso}+07:00`);

let rina: TestPerson;
let dani: TestPerson;
let s1: TestPerson;
let s2: TestPerson;
let a1: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const STAFF: WorkSession = STAFF_SESSION;
const ADMIN: WorkSession = ADMIN_SESSION;
const REQUESTER: WorkSession = REQUESTER_SESSION;

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
    a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

const input = (version: number, overrides: { body?: string; idempotency_key?: string } = {}) => ({
    body: "Isi teks", version, idempotency_key: crypto.randomUUID(), ...overrides,
});
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const entries = (number: number) => prisma.ticketReply.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const changes = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const files = (number: number) => prisma.ticketAttachment.findMany({ where: { ticket_number: number }, orderBy: { position: "asc" } });

const inProgress = (offset: number, overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, { number: BASE_NUMBER + offset, status: "in_progress", assignee_id: s1.person.id, version: 3, ...overrides });
const resolvedTicket = (offset: number, overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, {
        number: BASE_NUMBER + offset, status: "resolved", assignee_id: s1.person.id, version: 5,
        resolved_at: MON, close_allowed_at: new Date("2027-01-18T03:00:00.000Z"), ...overrides,
    });

describe("requestInfo and resolveTicket: a helper is not the PIC (AC95, AB22)", () => {
    test("AB22: a helper gets 404 on request info and on resolve; the ticket and the thread stay as they are", async () => {
        const ticket = await inProgress(95);
        await addHelpers(ticket, s2);

        const info = await failure(requestInfo(s2.sub, ticket.number, input(3), [], STAFF, MON));
        const resolved = await failure(resolveTicket(s2.sub, ticket.number, input(3), [], STAFF, MON));

        expect(info).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(resolved).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", version: 3 });
        expect(await entries(ticket.number)).toHaveLength(0);
        expect(await changes(ticket.number)).toHaveLength(1);
    });
});

describe("requestInfo (AC16, AC17, AC18, AC43)", () => {
    test("AC16: S1 asks a question: a `question` entry, waiting_requester, waiting_since = now, version +1, one `info_requested` row", async () => {
        const ticket = await inProgress(1);

        const result = await requestInfo(s1.sub, ticket.number, input(3, { body: "  Nomor seri printer? " }), [], STAFF, MON);

        expect(ResponseTicketWorkResultSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "waiting_requester", version: 4, replayed: false, allowed_actions: ["reply", "close_without_response"] });
        expect(await stored(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4, waiting_since: MON });
        const [entry] = await entries(ticket.number);
        expect(entry).toMatchObject({ kind: "question", sender_role: "it_staff", sender_id: s1.person.id, body: "Nomor seri printer?", version: 4 });
        const row = (await changes(ticket.number)).find((item) => item.type === "info_requested");
        expect(row).toMatchObject({
            actor_id: s1.person.id, version: 4, before: { status: "in_progress" },
            after: { status: "waiting_requester", reply_id: entry?.id, attachments: 0 },
        });
    });

    test("AC17: 2000 characters pass", async () => {
        const ticket = await inProgress(2);

        expect((await requestInfo(s1.sub, ticket.number, input(3, { body: "a".repeat(2000) }), [], STAFF, MON)).status).toBe("waiting_requester");
    });

    test("AC18: only the `in_progress` ticket changes; the six other statuses give 409 INVALID_STATUS_TRANSITION", async () => {
        const statuses = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
        const outcomes: Record<string, unknown> = {};
        for (const [index, status] of statuses.entries()) {
            const extra = status === "resolved" || status === "closed" ? { resolved_at: MON, close_allowed_at: new Date("2027-01-18T03:00:00.000Z") } : {};
            const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 10 + index, status, assignee_id: s1.person.id, version: 3, ...extra });
            outcomes[status] = await failure(requestInfo(s1.sub, ticket.number, input(3), [], STAFF, MON));
            expect((await stored(ticket.number)).status).toBe(status === "in_progress" ? "waiting_requester" : status);
        }

        expect(outcomes["in_progress"]).toBeNull();
        for (const status of statuses.filter((item) => item !== "in_progress")) expect(outcomes[status]).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("AC43: `first_responded_at` is set to now when null, and an earlier value stays", async () => {
        const fresh = await inProgress(20);
        const earlier = await inProgress(21, { first_responded_at: new Date("2027-01-08T03:00:00.000Z") });

        await requestInfo(s1.sub, fresh.number, input(3), [], STAFF, MON);
        await requestInfo(s1.sub, earlier.number, input(3), [], STAFF, MON);

        expect((await stored(fresh.number)).first_responded_at).toEqual(MON);
        expect((await stored(earlier.number)).first_responded_at).toEqual(new Date("2027-01-08T03:00:00.000Z"));
    });

    test("only the assignee asks: S2 gets 404, A1 gets 403, Rina gets 403, and S1 without the key gets 403", async () => {
        const ticket = await inProgress(22);

        expect(await failure(requestInfo(s2.sub, ticket.number, input(3), [], STAFF, MON))).toMatchObject({ statusCode: 404 });
        expect(await failure(requestInfo(a1.sub, ticket.number, input(3), [], ADMIN, MON))).toMatchObject({ statusCode: 403 });
        expect(await failure(requestInfo(rina.sub, ticket.number, input(3), [], REQUESTER, MON))).toMatchObject({ statusCode: 403 });
        expect(await failure(requestInfo(s1.sub, ticket.number, input(3), [], sessionOf(presetKeys({ it_staff: true }).filter((key) => key !== "ticketing:ticket:work")), MON))).toMatchObject({ statusCode: 403 });
        expect(await entries(ticket.number)).toHaveLength(0);
        expect(fake.puts).toEqual([]);
    });
});

describe("resolveTicket (AC19, AC20, AC24, AC44, AC45, AC53, AC54)", () => {
    test("AC19: a `solution` entry, resolved_at = now, close_allowed_at = 5 working days later, one `resolved` row", async () => {
        const ticket = await inProgress(30);

        const result = await resolveTicket(s1.sub, ticket.number, input(3, { body: "Kabel diganti" }), [], STAFF, MON);

        const closeAt = addWorkingDays(MON, 5);
        expect(closeAt.toISOString()).toBe("2027-01-18T03:00:00.000Z");
        expect(result).toMatchObject({
            status: "resolved", version: 4, resolved_at: MON, close_allowed_at: closeAt, replayed: false,
            solution: { body: "Kabel diganti", sender: { name: "S1" } }, allowed_actions: ["close"],
        });
        const [entry] = await entries(ticket.number);
        expect(entry).toMatchObject({ kind: "solution", sender_role: "it_staff", body: "Kabel diganti" });
        const row = (await changes(ticket.number)).find((item) => item.type === "resolved");
        expect(row).toMatchObject({
            version: 4, before: { status: "in_progress" },
            after: { status: "resolved", reply_id: entry?.id, attachments: 0, close_allowed_at: closeAt.toISOString() },
        });
    });

    test("AC53: the holidays 24 and 25 Dec 2026 move a resolve of Wed 23 Dec 10.00 to Fri 1 Jan 2027 10.00; a holiday added later leaves the stored value", async () => {
        await prisma.holiday.createMany({
            data: [{ date: new Date("2026-12-24"), name: `${PREFIX}a` }, { date: new Date("2026-12-25"), name: `${PREFIX}b` }],
        });
        const ticket = await inProgress(31);

        await resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, day("2026-12-23T10:00:00"));

        expect((await stored(ticket.number)).close_allowed_at).toEqual(day("2027-01-01T10:00:00"));
        await prisma.holiday.create({ data: { date: new Date("2027-01-01"), name: `${PREFIX}c` } });
        expect((await stored(ticket.number)).close_allowed_at).toEqual(day("2027-01-01T10:00:00"));
    });

    test("AC20: only the `in_progress` ticket resolves; `waiting_requester` gives 409", async () => {
        const waiting = await insertTicket(rina, category, { number: BASE_NUMBER + 32, status: "waiting_requester", assignee_id: s1.person.id, version: 3 });

        expect(await failure(resolveTicket(s1.sub, waiting.number, input(3), [], STAFF, MON))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await entries(waiting.number)).toHaveLength(0);
    });

    test.each(["new", "resolved", "closed", "rejected", "cancelled"] as const)(
        "AC20: a ticket in `%s` does not resolve: 409 INVALID_STATUS_TRANSITION, no entry, and the status stays",
        async (status) => {
            const ticket = await insertTicket(rina, category, {
                number: BASE_NUMBER + 40 + ["new", "resolved", "closed", "rejected", "cancelled"].indexOf(status), status, assignee_id: s1.person.id, version: 3,
                ...(status === "resolved" ? { resolved_at: new Date(MON.getTime() - 7 * 86_400_000), close_allowed_at: MON } : {}),
                ...(status === "rejected" ? { reject_reason: "Alasan" } : {}),
            });

            expect(await failure(resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, MON))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(await entries(ticket.number)).toHaveLength(0);
            expect((await stored(ticket.number)).status).toBe(status);
        },
    );

    test("AC24: two PNG files are stored and linked in order", async () => {
        const ticket = await inProgress(33);

        const result = await resolveTicket(s1.sub, ticket.number, input(3), [upload("a.png", pngBytes()), upload("b.png", pngBytes(80))], STAFF, MON);

        expect(fake.puts).toHaveLength(2);
        const rows = await files(ticket.number);
        expect(rows.map((row) => [row.position, row.kind, row.original_name])).toEqual([[1, "png", "a.png"], [2, "png", "b.png"]]);
        expect(rows.every((row) => row.reply_id !== null)).toBe(true);
        expect((await changes(ticket.number)).find((row) => row.type === "resolved")?.after).toMatchObject({ attachments: 2 });
        expect(result.status).toBe("resolved");
    });

    test("AC68: an IT reply file stores the staff sender as uploader", async () => {
        const ticket = await inProgress(35);

        await resolveTicket(s1.sub, ticket.number, input(3), [upload("a.png", pngBytes())], STAFF, MON);

        expect((await files(ticket.number)).map((row) => row.uploader_id)).toEqual([s1.person.id]);
    });

    test("AC24: a fourth file, an oversized file, and a renamed .exe are refused before any storage put", async () => {
        const ticket = await inProgress(34);
        const four = [1, 2, 3, 4].map((index) => upload(`f${index}.png`, pngBytes()));

        const tooMany = await failure(resolveTicket(s1.sub, ticket.number, input(3), four, STAFF, MON));
        const tooLarge = await failure(resolveTicket(s1.sub, ticket.number, input(3), [upload("big.png", pngBytes(5_242_881))], STAFF, MON));
        const renamed = await failure(resolveTicket(s1.sub, ticket.number, input(3), [upload("virus.png", exeBytes())], STAFF, MON));

        expect(tooMany).toMatchObject({ statusCode: 422 });
        expect(tooLarge).toMatchObject({ statusCode: 413 });
        expect(renamed).toMatchObject({ statusCode: 422 });
        expect(fake.puts).toEqual([]);
        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", version: 3 });
    });

    test("AC44: with no earlier IT entry `first_responded_at` is the resolve time; AC45: an earlier value stays", async () => {
        const fresh = await inProgress(35);
        const earlier = await inProgress(36, { first_responded_at: new Date("2027-01-08T03:00:00.000Z") });

        await resolveTicket(s1.sub, fresh.number, input(3), [], STAFF, MON);
        await resolveTicket(s1.sub, earlier.number, input(3), [], STAFF, MON);

        expect((await stored(fresh.number)).first_responded_at).toEqual(MON);
        expect((await stored(earlier.number)).first_responded_at).toEqual(new Date("2027-01-08T03:00:00.000Z"));
    });

    test("AC44: S1 starts at 08:00 (no first response), then resolves at 14:00: the first response time is 14:00", async () => {
        const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 70, status: "new", assignee_id: s1.person.id, version: 2 });

        await startTicket(s1.sub, ticket.number, { version: 2 }, STAFF, day("2027-01-11T08:00:00"));
        expect((await stored(ticket.number)).first_responded_at).toBeNull();
        await resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, day("2027-01-11T14:00:00"));

        expect((await stored(ticket.number)).first_responded_at).toEqual(day("2027-01-11T14:00:00"));
    });

    test("AC54: a second resolve after a reopen starts a new grace period (Wed 13 Jan 10.00 gives Wed 20 Jan 10.00)", async () => {
        const ticket = await inProgress(37);
        await resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, MON);
        await reopenTicket(rina.sub, ticket.number, input(4), [], REQUESTER, day("2027-01-12T10:00:00"));

        await resolveTicket(s1.sub, ticket.number, input(5), [], STAFF, day("2027-01-13T10:00:00"));

        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", resolved_at: day("2027-01-13T10:00:00"), close_allowed_at: day("2027-01-20T10:00:00"), version: 6 });
    });

    test("AC69, AB15: a script text is stored as typed", async () => {
        const ticket = await inProgress(38);

        await resolveTicket(s1.sub, ticket.number, input(3, { body: "<script>alert(1)</script>" }), [], STAFF, MON);

        expect((await entries(ticket.number))[0]?.body).toBe("<script>alert(1)</script>");
    });
});

describe("reopenTicket (AC21, AC22, AC23, AC25)", () => {
    test("AC21: Rina reopens: in_progress, both times null, assignee, priority, and target unchanged, one `explanation` entry, one `reopened` row", async () => {
        const target = new Date("2027-01-12T11:00:00.000Z");
        const ticket = await resolvedTicket(40, { priority: "medium", target_at: target });

        const result = await reopenTicket(rina.sub, ticket.number, input(5, { body: "Masih bermasalah" }), [], REQUESTER, MON);

        expect(ResponseTicketWorkResultSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ status: "in_progress", version: 6, resolved_at: null, close_allowed_at: null, solution: null, replayed: false });
        expect(await stored(ticket.number)).toMatchObject({
            status: "in_progress", resolved_at: null, close_allowed_at: null, assignee_id: s1.person.id, priority: "medium", target_at: target,
        });
        const [entry] = await entries(ticket.number);
        expect(entry).toMatchObject({ kind: "explanation", sender_role: "requester", sender_id: rina.person.id, body: "Masih bermasalah" });
        const row = (await changes(ticket.number)).find((item) => item.type === "reopened");
        expect(row).toMatchObject({ actor_id: rina.person.id, version: 6, before: { status: "resolved" }, after: { status: "in_progress", reply_id: entry?.id, attachments: 0 } });
    });

    test("AC60: a reopen keeps the old target and its `overdue` mark; a new target on Wed 13 Jan 10:00 clears the mark", async () => {
        const ticket = await resolvedTicket(42, {
            priority: "medium", target_at: day("2027-01-11T18:00:00"), resolved_at: day("2027-01-11T17:00:00"), close_allowed_at: day("2027-01-18T17:00:00"),
        });
        const reopenedAt = day("2027-01-12T09:00:00");

        await reopenTicket(rina.sub, ticket.number, input(5, { body: "Masih bermasalah" }), [], REQUESTER, reopenedAt);

        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", target_at: day("2027-01-11T18:00:00") });
        expect((await getTicket(a1.sub, ticket.number, ADMIN, { now: reopenedAt })).target_mark).toBe("overdue");
        const changed = await changeTicketPriority(a1.sub, ticket.number, { target_at: day("2027-01-13T10:00:00"), version: 6 }, ADMIN, reopenedAt);
        expect(changed.ticket.target_mark).toBeNull();
        expect((await stored(ticket.number)).target_at).toEqual(day("2027-01-13T10:00:00"));
        expect((await getTicket(a1.sub, ticket.number, ADMIN, { now: reopenedAt })).target_mark).toBeNull();
    });

    test("AC22: Dani gets 404, and S1 and A1 get 403; the ticket stays resolved", async () => {
        const ticket = await resolvedTicket(41);

        expect(await failure(reopenTicket(dani.sub, ticket.number, input(5), [], REQUESTER, MON))).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await failure(reopenTicket(s1.sub, ticket.number, input(5), [], STAFF, MON))).toMatchObject({ statusCode: 403 });
        expect(await failure(reopenTicket(a1.sub, ticket.number, input(5), [], ADMIN, MON))).toMatchObject({ statusCode: 403 });
        expect(await stored(ticket.number)).toMatchObject({ status: "resolved", version: 5 });
    });

    test("AC23: only the `resolved` ticket reopens", async () => {
        const statuses = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
        const outcomes: Record<string, unknown> = {};
        for (const [index, status] of statuses.entries()) {
            const extra = status === "resolved" || status === "closed" ? { resolved_at: MON, close_allowed_at: new Date("2027-01-18T03:00:00.000Z") } : {};
            const ticket = await insertTicket(rina, category, { number: BASE_NUMBER + 50 + index, status, assignee_id: s1.person.id, version: 3, ...extra });
            outcomes[status] = await failure(reopenTicket(rina.sub, ticket.number, input(3), [], REQUESTER, MON));
        }

        expect(outcomes["resolved"]).toBeNull();
        for (const status of statuses.filter((item) => item !== "resolved")) expect(outcomes[status]).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("AC25: one JPG and the text are stored; a missing text is the schema case of T4", async () => {
        const ticket = await resolvedTicket(60);

        await reopenTicket(rina.sub, ticket.number, input(5), [upload("foto.jpg", jpgBytes())], REQUESTER, MON);

        expect((await files(ticket.number)).map((row) => [row.kind, row.position])).toEqual([["jpg", 1]]);
    });
});

describe("the three text actions: replay, version, atomicity, races (AC62, AC64, AC66, AB9, AB10, AB11, AB16)", () => {
    test("the S3 replay: the same key and body gives 200 `replayed: true`, no second entry, no second version, no second put", async () => {
        const ticket = await inProgress(70);
        const body = input(3, { body: "Selesai" });
        const first = await resolveTicket(s1.sub, ticket.number, body, [upload("a.pdf", pdfBytes())], STAFF, MON);

        const second = await resolveTicket(s1.sub, ticket.number, body, [upload("a.pdf", pdfBytes())], STAFF, new Date(MON.getTime() + 60_000));

        expect([first.replayed, second.replayed]).toEqual([false, true]);
        expect(second).toMatchObject({ status: "resolved", version: 4 });
        expect(await entries(ticket.number)).toHaveLength(1);
        expect((await changes(ticket.number)).filter((row) => row.type === "resolved")).toHaveLength(1);
        expect(fake.puts).toHaveLength(1);
    });

    test("the replay comes before the version and the status: a retry of a request that moved the ticket never gives 409", async () => {
        const ticket = await inProgress(71);
        const body = input(3);
        await requestInfo(s1.sub, ticket.number, body, [], STAFF, MON);
        await reopenInfo(ticket.number);

        const retry = await requestInfo(s1.sub, ticket.number, body, [], STAFF, MON);

        expect(retry.replayed).toBe(true);
    });

    /** The Requester answer is T16. Here the ticket goes back to in_progress by a direct write, so the replay is the only guard. */
    async function reopenInfo(number: number) {
        // The S10 CHECK `tickets_wait_schedule_status`: the schedule that request info stored ends with the wait, as the answer does.
        await prisma.ticket.update({
            where: { number },
            data: {
                status: "in_progress", waiting_since: null, version: { increment: 1 },
                priority_reminder_at: null, next_priority_drop_at: null, no_response_close_at: null, wait_priority_dropped: false,
            },
        });
    }

    test("the same key with another body gives 409 IDEMPOTENCY_CONFLICT, and with another kind too", async () => {
        const ticket = await inProgress(72);
        const key = crypto.randomUUID();
        await resolveTicket(s1.sub, ticket.number, { body: "Selesai", version: 3, idempotency_key: key }, [], STAFF, MON);

        const otherBody = await failure(resolveTicket(s1.sub, ticket.number, { body: "Lain", version: 3, idempotency_key: key }, [], STAFF, MON));
        const otherKind = await failure(requestInfo(s1.sub, ticket.number, { body: "Selesai", version: 3, idempotency_key: key }, [], STAFF, MON));

        expect(otherBody).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(otherKind).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(await entries(ticket.number)).toHaveLength(1);
    });

    test("AB9: an old version gives 409 STALE_VERSION, writes no entry, and puts no object", async () => {
        const ticket = await inProgress(73, { version: 5 });

        const error = await failure(resolveTicket(s1.sub, ticket.number, input(4), [upload("a.png", pngBytes())], STAFF, MON));

        expect(error).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await entries(ticket.number)).toHaveLength(0);
        expect(fake.puts).toEqual([]);
    });

    test("AC64: a forced failure of the history insert leaves no entry, no file row, the old status and version, and deletes the stored objects", async () => {
        const ticket = await inProgress(74);

        const error = await failure(withFailingChangeInsert(() => resolveTicket(s1.sub, ticket.number, input(3), [upload("a.png", pngBytes())], STAFF, MON)));

        expect(error).toBeInstanceOf(Error);
        expect(await stored(ticket.number)).toMatchObject({ status: "in_progress", version: 3, resolved_at: null, close_allowed_at: null, first_responded_at: null });
        expect(await entries(ticket.number)).toHaveLength(0);
        expect(await files(ticket.number)).toHaveLength(0);
        expect(fake.puts).toHaveLength(1);
        expect(fake.deletes).toEqual(fake.puts);
        expect(fake.objects.size).toBe(0);
    });

    test("AC64: the same holds for request info and for reopen", async () => {
        const asking = await inProgress(75);
        const reopening = await resolvedTicket(76);

        await failure(withFailingChangeInsert(() => requestInfo(s1.sub, asking.number, input(3), [], STAFF, MON)));
        await failure(withFailingChangeInsert(() => reopenTicket(rina.sub, reopening.number, input(5), [], REQUESTER, MON)));

        expect(await stored(asking.number)).toMatchObject({ status: "in_progress", version: 3, waiting_since: null });
        expect(await stored(reopening.number)).toMatchObject({ status: "resolved", version: 5, resolved_at: MON });
        expect(await entries(asking.number)).toHaveLength(0);
        expect(await entries(reopening.number)).toHaveLength(0);
    });

    test("AC66: two identical resolves on one version give one 200, one STALE_VERSION, and one solution entry", async () => {
        const ticket = await inProgress(77);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, MON),
            resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, MON),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await entries(ticket.number)).filter((row) => row.kind === "solution")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(4);
    });

    test("T07: two identical request-info calls on one version give one 200, one STALE_VERSION, and one question entry", async () => {
        const ticket = await inProgress(80);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            requestInfo(s1.sub, ticket.number, input(3), [], STAFF, MON),
            requestInfo(s1.sub, ticket.number, input(3), [], STAFF, MON),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
        expect((await entries(ticket.number)).filter((row) => row.kind === "question")).toHaveLength(1);
        expect(await stored(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4 });
    });

    test("T07: request info and resolve on one version at the same moment give one 200, one 409, and one new history row", async () => {
        const ticket = await inProgress(81);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            requestInfo(s1.sub, ticket.number, input(3), [], STAFF, MON),
            resolveTicket(s1.sub, ticket.number, input(3), [], STAFF, MON),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409 } }]);
        expect((await changes(ticket.number)).filter((row) => row.type === "info_requested" || row.type === "resolved")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(4);
    });

    test("AC62, AB10: reopen and close on one version at the same moment give one 200, one 409, and one new history row", async () => {
        const ticket = await resolvedTicket(78, { version: 7 });
        const after = new Date("2027-01-18T03:00:00.000Z");

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            reopenTicket(rina.sub, ticket.number, input(7), [], REQUESTER, after),
            closeTicket(a1.sub, ticket.number, { version: 7 }, ADMIN, after),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409 } }]);
        expect((await changes(ticket.number)).filter((row) => row.type === "reopened" || row.type === "closed")).toHaveLength(1);
        expect((await stored(ticket.number)).version).toBe(8);
    });

    test("AB16: the controller limit and the shared schema guard the body; the service never stores a file when a text check fails later", async () => {
        const ticket = await inProgress(79);

        const error = await failure(resolveTicket(s1.sub, ticket.number, input(3), [upload("a.png", pngBytes()), upload("b.exe", exeBytes())], STAFF, MON));

        expect(error).toMatchObject({ statusCode: 422 });
        expect(fake.puts).toEqual([]);
    });

    test("an existing reply of S3 on another ticket with the same key conflicts (the key is unique per sender)", async () => {
        const first = await inProgress(80);
        const second = await inProgress(81);
        const key = crypto.randomUUID();
        await insertReply(first, s1, { senderRole: "it_staff", idempotencyKey: key, version: 4 });

        expect(await failure(resolveTicket(s1.sub, second.number, { body: "x", version: 3, idempotency_key: key }, [], STAFF, MON))).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
    });
});
