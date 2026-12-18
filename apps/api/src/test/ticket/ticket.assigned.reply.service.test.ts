import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { deleteAttachment, deleteReply, listReplies, postReply } from "../../modules/application/ticket/reply/reply.service.js";
import { assignTicket, getTicket } from "../../modules/application/ticket/ticket.service.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import {
    ADMIN_SESSION, cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, raceOnHeldLock, REQUESTER_SESSION, seedCategory, staffKeys,
    type TestPerson,
} from "./ticket.fixture.js";

// S3 and S5 together (merge of S3 into S5, T11 follow-up): the S3 rows reply and remove run on the S5 state `(status, assigned)`.
// BR17 locks only edit and cancel after an assignment. The Requester keeps reply and remove. Fixture prefix `tar-`.
const PREFIX = "tar-";
const BASE_NUMBER = 790_000;

let rina: TestPerson;
let admin: TestPerson;
let staff: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const input = (version: number, overrides: { body?: string; idempotency_key?: string } = {}) => ({
    body: "Printer masih mati", version, idempotency_key: crypto.randomUUID(), ...overrides,
});
const stored = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
/** A new ticket that the assign made: version 2, an assignee, a priority, and a target. */
const assigned = (overrides: Parameters<typeof insertTicket>[2] = {}) =>
    insertTicket(rina, category, { assignee_id: staff.person.id, priority: "high", target_at: new Date("2099-01-01T03:00:00.000Z"), version: 2, ...overrides });

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina" });
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    staff = await createPerson(PREFIX, "staff", { name: "Staff", keys: staffKeys });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

describe("reply on an assigned ticket (S3 BR4 with S5 BR17)", () => {
    test("a Requester replies to an assigned new ticket: version +1, the assignee, priority, and target stay", async () => {
        const ticket = await assigned();

        const result = await postReply(rina.sub, ticket.number, input(2), [], REQUESTER_SESSION);

        expect(result).toMatchObject({ body: "Printer masih mati", sender_role: "requester", replayed: false, removable: true });
        expect(await stored(ticket.number)).toMatchObject({ version: 3, status: "new", assignee_id: staff.person.id, priority: "high" });
    });

    test("a replay of the same key on an assigned ticket returns the first reply and writes nothing", async () => {
        const ticket = await assigned();
        const body = input(2);
        const first = await postReply(rina.sub, ticket.number, body, [], REQUESTER_SESSION);

        const second = await postReply(rina.sub, ticket.number, body, [], REQUESTER_SESSION);

        expect(second).toMatchObject({ id: first.id, replayed: true });
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(1);
        expect((await stored(ticket.number)).version).toBe(3);
    });

    test("a stale version after the assignment gives STALE_VERSION", async () => {
        const ticket = await assigned();

        await expect(postReply(rina.sub, ticket.number, input(1), [], REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("a reply to a rejected ticket gives 409, assigned or not (the validator has no reply row for it)", async () => {
        const open = await assigned({ status: "rejected", version: 3 });
        const plain = await insertTicket(rina, category, { status: "rejected", version: 2 });

        await expect(postReply(rina.sub, open.number, input(3), [], REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        await expect(postReply(rina.sub, plain.number, input(2), [], REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("the thread marks the own live reply removable on an assigned ticket, and not on a rejected one", async () => {
        const live = await assigned();
        const rejected = await assigned({ status: "rejected", version: 3 });
        await insertReply(live, rina);
        await insertReply(rejected, rina);

        const openThread = await listReplies(rina.sub, live.number, { page: 1, take: 20 }, REQUESTER_SESSION);
        const closedThread = await listReplies(rina.sub, rejected.number, { page: 1, take: 20 }, REQUESTER_SESSION);

        expect(openThread.items.map((item) => item.removable)).toEqual([true]);
        expect(closedThread.items.map((item) => item.removable)).toEqual([false]);
    });
});

describe("remove on an assigned ticket (S3 BR25 with S5 BR17)", () => {
    test("a Requester deletes an own reply of an assigned new ticket", async () => {
        const ticket = await assigned();
        const reply = await insertReply(ticket, rina);

        const result = await deleteReply(rina.sub, ticket.number, reply.id, { version: 2 }, REQUESTER_SESSION);

        expect(result.changed).toBe(true);
        expect(result.reply).toMatchObject({ body: null, removable: false });
        expect((await stored(ticket.number)).version).toBe(3);
    });

    test("a Requester deletes an own reply of an in_progress ticket (the S3 row spans three statuses)", async () => {
        const ticket = await assigned({ status: "in_progress", version: 3 });
        const reply = await insertReply(ticket, rina);

        expect((await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }, REQUESTER_SESSION)).changed).toBe(true);
    });

    test("a delete on a rejected assigned ticket gives 409 INVALID_STATUS_TRANSITION and changes nothing", async () => {
        const ticket = await assigned({ status: "rejected", version: 3 });
        const reply = await insertReply(ticket, rina);

        const error = await failure(deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }, REQUESTER_SESSION));

        expect(error).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
    });

    test("a Requester deletes a file of the create request on an assigned ticket", async () => {
        const ticket = await assigned();
        const file = await insertAttachment(ticket);

        const result = await deleteAttachment(rina.sub, ticket.number, file.id, { version: 2 });

        expect(result.changed).toBe(true);
        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: file.id } })).deleted_at).not.toBeNull();
    });
});

describe("the detail: files are removable by the Requester, never by the IT Admin", () => {
    test("a live create file of an assigned ticket is removable for the Requester and not for the IT Admin", async () => {
        const ticket = await assigned();
        await insertAttachment(ticket);

        const asRequester = await getTicket(rina.sub, ticket.number, REQUESTER_SESSION);
        const asAdmin = await getTicket(admin.sub, ticket.number, ADMIN_SESSION);

        expect(asRequester.attachments.map((item) => item.removable)).toEqual([true]);
        expect(asAdmin.attachments.map((item) => item.removable)).toEqual([false]);
        expect(asAdmin.attachments).toHaveLength(1);
    });

    test("the IT Admin detail of a ticket with files names no storage key (H04)", async () => {
        const ticket = await assigned();
        const file = await insertAttachment(ticket);

        const text = JSON.stringify(await getTicket(admin.sub, ticket.number, ADMIN_SESSION));

        expect(text).not.toContain(file.object_key);
        expect(text).not.toContain("object_key");
    });
});

describe("a Requester reply against an IT Admin assign (T07)", () => {
    test("at a held lock with version 1, one wins and one gets STALE_VERSION, and the ticket ends at version 2", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            postReply(rina.sub, ticket.number, input(1), [], REQUESTER_SESSION),
            assignTicket(admin.sub, ticket.number, { assignee_id: staff.person.id, priority: "high", target_at: new Date("2099-01-01T03:00:00.000Z"), start_mode: "now", version: 1 }, ADMIN_SESSION),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { statusCode: 409, code: "STALE_VERSION" } });
        expect((await stored(ticket.number)).version).toBe(2);
    });
});
