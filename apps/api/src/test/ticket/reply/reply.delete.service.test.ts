import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { logger } from "../../../lib/logger.js";
import { ResponseTicketReplySchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { deleteReply as deleteReplyWith } from "../../../modules/application/ticket/reply/reply.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { REQUESTER_SESSION, addHelpers, cleanupTickets, createPerson, idleTransactions, insertAttachment, insertReply, insertTicket, presetKeys, seedCategory, sessionOf, type TestPerson } from "../ticket.fixture.js";

/** The delete is an action of the own key (`ticket:reply-own`, BR25): every caller holds the Requester preset. */
const deleteReply = (sub: string, number: number, replyId: string, body: Parameters<typeof deleteReplyWith>[3]) =>
    deleteReplyWith(sub, number, replyId, body, REQUESTER_SESSION);

// T16: delete a reply and its files (AC43, AC46, AC48 to AC51, AC53, AC63, AC64, AB18, AB20 to AB22, AB26). Prefix `trd-`.
const PREFIX = "trd-";

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    dani = await createPerson(PREFIX, "dani", { name: "Dani", departmentSlug: `${PREFIX}gudang` });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
});

const refused = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const versionOf = async (number: number) => (await prisma.ticket.findUniqueOrThrow({ where: { number } })).version;
const changesOf = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number, type: { in: ["reply_deleted", "attachment_deleted"] } } });

/** A ticket at version 3 with one reply at version 3 and `files` files with objects in the fake storage. */
async function setup(files = 0, owner: TestPerson = rina, status: "new" | "in_progress" | "waiting_requester" | "resolved" | "closed" | "rejected" | "cancelled" = "new") {
    const ticket = await insertTicket(owner, category, { status, version: 3 });
    const reply = await insertReply(ticket, owner, { body: "Teks rahasia", version: 3 });
    const attachments = [];
    for (let index = 0; index < files; index += 1) {
        const file = await insertAttachment(ticket, { replyId: reply.id, position: index + 1, name: `rahasia-${index}.png` });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
        attachments.push(file);
    }
    return { ticket, reply, attachments };
}

describe("deleteReply: the happy path (AC43, AC46, AC51, BR26, BR28)", () => {
    test("AC43, AB18: version 3 erases the body, sets deleted_at, raises the ticket to 4, and writes one reply_deleted row", async () => {
        const { ticket, reply } = await setup();

        const result = await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        expect(result.changed).toBe(true);
        expect(ResponseTicketReplySchema.safeParse(result.reply).success).toBe(true);
        expect(result.reply).toMatchObject({ id: reply.id, body: null, removable: false });
        expect(result.reply.deleted_at).toBeInstanceOf(Date);
        const row = await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } });
        expect(row.body).toBeNull();
        expect(row.deleted_at).not.toBeNull();
        expect(await versionOf(ticket.number)).toBe(4);
        const changes = await changesOf(ticket.number);
        expect(changes).toHaveLength(1);
        expect(changes[0]).toMatchObject({ type: "reply_deleted", version: 4, actor_id: rina.person.id, before: null, after: { reply_id: reply.id, attachments: 0 } });
    });

    test("AC51: a reply with 2 files marks both, deletes both objects once, and writes one history row with the count 2", async () => {
        const { ticket, reply, attachments } = await setup(2);

        const result = await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        expect(result.reply.attachments).toHaveLength(2);
        expect(result.reply.attachments.every((item) => item.original_name === null && item.deleted_at !== null && !item.removable)).toBe(true);
        expect([...fake.deletes].sort()).toEqual(attachments.map((file) => file.object_key).sort());
        expect(fake.objects.size).toBe(0);
        const changes = await changesOf(ticket.number);
        expect(changes).toHaveLength(1);
        expect(changes[0]?.after).toMatchObject({ attachments: 2 });
        expect(await prisma.ticketAttachment.count({ where: { deleted_at: null } })).toBe(0);
    });

    test("AC46: the history row, the log, and the cleanup rows hold no text, no name, and no link", async () => {
        const { ticket, reply } = await setup(1);
        fake.failDelete = true;
        const spies = (["info", "warn", "error", "debug"] as const).map((level) => spyOn(logger, level).mockImplementation((() => logger) as never));
        try {
            await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

            const text = JSON.stringify([await changesOf(ticket.number), await prisma.storageCleanup.findMany(), spies.flatMap((spy) => spy.mock.calls)]);
            expect(text).not.toContain("Teks rahasia");
            expect(text).not.toContain("rahasia-0");
            expect(text).not.toContain("X-Amz");
        } finally {
            for (const spy of spies) spy.mockRestore();
        }
    });

    test.each(["in_progress", "waiting_requester"] as const)("AC49: a ticket in %s gives 200 and the delete works", async (status) => {
        const { ticket, reply } = await setup(0, rina, status);

        const result = await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        expect(result.changed).toBe(true);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).status).toBe(status);
    });
});

describe("deleteReply: status, version, and repeat (AC48, AC50, AC53)", () => {
    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("AC48: a ticket in %s gives 409 INVALID_STATUS_TRANSITION and the reply stays", async (status) => {
        const { ticket, reply } = await setup(1, rina, status);

        const failure = await refused(deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }));

        expect(failure).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).body).toBe("Teks rahasia");
        expect(fake.deletes).toEqual([]);
        expect(await versionOf(ticket.number)).toBe(3);
    });

    test("AC53: a stale version gives 409 STALE_VERSION and the reply stays", async () => {
        const { ticket, reply } = await setup();

        const failure = await refused(deleteReply(rina.sub, ticket.number, reply.id, { version: 2 }));

        expect(failure).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
    });

    test("AC50, A12: a second delete with the new version gives 200, the version stays, and no second history row; the old version gives 409", async () => {
        const { ticket, reply } = await setup();
        await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        const again = await deleteReply(rina.sub, ticket.number, reply.id, { version: 4 });
        const stale = await refused(deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }));

        expect(again.changed).toBe(false);
        expect(again.reply.body).toBeNull();
        expect(stale).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await versionOf(ticket.number)).toBe(4);
        expect(await changesOf(ticket.number)).toHaveLength(1);
    });

    test("a repeated delete in a final status still gives 409 (the validator comes before the no-op)", async () => {
        const { ticket, reply } = await setup();
        await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { status: "cancelled" } });

        expect(await refused(deleteReply(rina.sub, ticket.number, reply.id, { version: 4 }))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
    });

    test("two parallel deletes of one reply with one version leave one write and one 409 (D14)", async () => {
        const { ticket, reply } = await setup(1);

        const results = await Promise.allSettled([
            deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }), deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect((results.find((result) => result.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ code: "STALE_VERSION" });
        expect(await changesOf(ticket.number)).toHaveLength(1);
        expect(await versionOf(ticket.number)).toBe(4);
        expect(fake.deletes).toHaveLength(1);
    });
});

describe("deleteReply: access (AC63, AB20, AB26)", () => {
    test("AC63, AB26: another sender's reply on my ticket gives the 404 of a missing reply, no change, no history row", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        const foreign = await insertReply(ticket, dani, { version: 3 });
        const file = await insertAttachment(ticket, { replyId: foreign.id });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        const other = await refused(deleteReply(rina.sub, ticket.number, foreign.id, { version: 3 }));
        const missing = await refused(deleteReply(rina.sub, ticket.number, crypto.randomUUID(), { version: 3 }));

        expect(other).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect((other as Error).message).toBe((missing as Error).message);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: foreign.id } })).deleted_at).toBeNull();
        expect(await versionOf(ticket.number)).toBe(3);
        expect(await changesOf(ticket.number)).toHaveLength(0);
        expect(fake.objects.size).toBe(1);
    });

    test("AB20: another Requester gets 404 on my ticket and on my reply, with the code of the reply", async () => {
        const { ticket, reply } = await setup();

        const failure = await refused(deleteReply(dani.sub, ticket.number, reply.id, { version: 3 }));
        const missingTicket = await refused(deleteReply(dani.sub, 999_999_003, reply.id, { version: 3 }));

        expect(failure).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect(missingTicket).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).deleted_at).toBeNull();
    });

    test("BR38: a helper with the Requester keys too deletes neither the reply of the PIC nor an own reply on this ticket: 404, nothing changes", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true, requester: true } });
        const session = sessionOf(presetKeys({ it_staff: true, requester: true }));
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        const picReply = await insertReply(ticket, pic, { body: "Balasan PIC", version: 3 });
        const ownReply = await insertReply(ticket, helper, { body: "Balasan pendamping", version: 2 });
        const file = await insertAttachment(ticket, { replyId: ownReply.id });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

        const ofPic = await refused(deleteReplyWith(helper.sub, ticket.number, picReply.id, { version: 3 }, session));
        const ofOwn = await refused(deleteReplyWith(helper.sub, ticket.number, ownReply.id, { version: 3 }, session));

        expect(ofPic).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect(ofOwn).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        expect((await prisma.ticketReply.findMany({ where: { ticket_number: ticket.number } })).map((row) => [row.body, row.deleted_at])).toEqual(
            expect.arrayContaining([["Balasan PIC", null], ["Balasan pendamping", null]]));
        expect(await prisma.ticketAttachment.count({ where: { id: file.id, deleted_at: null } })).toBe(1);
        expect(await versionOf(ticket.number)).toBe(3);
        expect(await changesOf(ticket.number)).toHaveLength(0);
        expect(fake.deletes).toEqual([]);
    });

    test("a reply of another ticket of mine gives 404 on this ticket (the pair is checked)", async () => {
        const first = await setup();
        const second = await insertTicket(rina, category, { version: 2 });

        const failure = await refused(deleteReply(rina.sub, second.number, first.reply.id, { version: 2 }));

        expect(failure).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
    });

    test("a session sub with no person row gives 403", async () => {
        const { ticket, reply } = await setup();

        await expect(deleteReply(`${PREFIX}nobody`, ticket.number, reply.id, { version: 3 })).rejects.toMatchObject({ statusCode: 403 });
    });

    test("AB22: a delete after a re-post touches only the reply of its id", async () => {
        const { ticket, reply } = await setup();
        const second = await insertReply(ticket, rina, { body: "Dua", version: 4 });
        await prisma.ticket.update({ where: { number: ticket.number }, data: { version: 4 } });

        await deleteReply(rina.sub, ticket.number, reply.id, { version: 4 });

        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: second.id } })).body).toBe("Dua");
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).body).toBeNull();
    });
});

describe("deleteReply: the storage after the commit (AC64, AB21, D03, C05)", () => {
    test("AC64, AB21: a failing object delete still gives 200 and leaves one deleted_item row with the key only", async () => {
        const { ticket, reply, attachments } = await setup(1);
        fake.failDelete = true;

        const result = await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        expect(result.changed).toBe(true);
        const rows = await prisma.storageCleanup.findMany();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ reason: "deleted_item", object_key: attachments[0]?.object_key, attempts: 0 });
        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: attachments[0]!.id } })).deleted_at).not.toBeNull();
    });

    test("D03: no storage call runs inside the transaction, and at most 3 run at a time (C05)", async () => {
        const { ticket, reply } = await setup(3);
        const open: number[] = [];
        fake.onCall = async () => void open.push(await idleTransactions());
        fake.deleteDelayMs = 20;

        await deleteReply(rina.sub, ticket.number, reply.id, { version: 3 });

        expect(open).toHaveLength(3);
        expect(open.every((count) => count === 0)).toBe(true);
        expect(fake.maxInFlightDeletes).toBeLessThanOrEqual(3);
    });

    test("a delete that the validator refuses calls no storage and writes no cleanup row", async () => {
        const { ticket, reply } = await setup(1, rina, "closed");

        await refused(deleteReply(rina.sub, ticket.number, reply.id, { version: 3 }));

        expect(fake.deletes).toEqual([]);
        expect(await prisma.storageCleanup.count()).toBe(0);
    });
});

describe("deleteReply: the thread kinds of S6 (AC40, AC41, BR17)", () => {
    /** An in_progress ticket at version 6 with one entry of each kind, written straight through Prisma. */
    async function thread() {
        const staff = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: staff.person.id, version: 6 });
        const itReply = await insertReply(ticket, staff, { body: "IT", version: 2, senderRole: "it_staff" });
        const question = await insertReply(ticket, staff, { body: "Q", version: 3, senderRole: "it_staff", kind: "question" });
        const solution = await insertReply(ticket, staff, { body: "S", version: 4, senderRole: "it_staff", kind: "solution" });
        const plain = await insertReply(ticket, rina, { body: "Plain", version: 5 });
        const explanation = await insertReply(ticket, rina, { body: "Explain", version: 6, senderRole: "requester", kind: "explanation" });
        return { ticket, itReply, question, solution, plain, explanation };
    }

    test("AC40: Rina deletes an IT reply, a question, or a solution: 404 REPLY_NOT_FOUND, as for an item of another sender, and nothing changes", async () => {
        const { ticket, itReply, question, solution } = await thread();

        for (const item of [itReply, question, solution]) {
            expect(await refused(deleteReply(rina.sub, ticket.number, item.id, { version: 6 }))).toMatchObject({ statusCode: 404, code: "REPLY_NOT_FOUND" });
        }
        expect(await versionOf(ticket.number)).toBe(6);
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number, deleted_at: { not: null } } })).toBe(0);
    });

    test("AC41: Rina deletes her plain reply (200) and her explanation gives 409 INVALID_STATUS_TRANSITION with nothing changed", async () => {
        const { ticket, plain, explanation } = await thread();

        expect(await refused(deleteReply(rina.sub, ticket.number, explanation.id, { version: 6 }))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await versionOf(ticket.number)).toBe(6);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: explanation.id } })).deleted_at).toBeNull();

        const result = await deleteReply(rina.sub, ticket.number, plain.id, { version: 6 });

        expect(result.changed).toBe(true);
        expect(await versionOf(ticket.number)).toBe(7);
    });

    test("an explanation is never reported as removable in the thread", async () => {
        const { ticket, explanation } = await thread();
        const row = await prisma.ticketReply.findUniqueOrThrow({ where: { id: explanation.id }, select: { kind: true } });

        expect(row.kind).toBe("explanation");
        const stored = await refused(deleteReply(rina.sub, ticket.number, explanation.id, { version: 6 }));
        expect(stored).toMatchObject({ statusCode: 409 });
    });
});
