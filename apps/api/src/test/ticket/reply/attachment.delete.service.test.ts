import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { ResponseTicketAttachmentSchema } from "../../../modules/application/ticket/ticket.schema.js";
import { deleteAttachment } from "../../../modules/application/ticket/reply/reply.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { addHelpers, cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, seedCategory, type TestPerson } from "../ticket.fixture.js";

// T16: delete one file (AC44, AC45, AC48 to AC50, AC53, AC63, AB20 to AB22, AB26). Prefix `tad-`.
const PREFIX = "tad-";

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
const putObject = (key: string) => fake.objects.set(key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });

type Status = "new" | "in_progress" | "waiting_requester" | "resolved" | "closed" | "rejected" | "cancelled";

/** A ticket at version 3 with a reply at version 3 that carries a file, and a create file. Both have objects. */
async function setup(status: Status = "new") {
    const ticket = await insertTicket(rina, category, { status, version: 3 });
    const reply = await insertReply(ticket, rina, { body: "Teks balasan tetap", version: 3 });
    const replyFile = await insertAttachment(ticket, { replyId: reply.id, name: "balasan.png" });
    const createFile = await insertAttachment(ticket, { name: "awal.png" });
    putObject(replyFile.object_key);
    putObject(createFile.object_key);
    return { ticket, reply, replyFile, createFile };
}

describe("deleteAttachment: the happy path (AC44, AC45)", () => {
    test("AC44: one file of a reply is marked, the text stays, the object is deleted once, and the ticket goes to version 4", async () => {
        const { ticket, reply, replyFile } = await setup();

        const result = await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 });

        expect(result.changed).toBe(true);
        expect(ResponseTicketAttachmentSchema.safeParse(result.attachment).success).toBe(true);
        expect(result.attachment).toMatchObject({ id: replyFile.id, original_name: null, removable: false });
        expect(result.attachment.deleted_at).toBeInstanceOf(Date);
        expect((await prisma.ticketReply.findUniqueOrThrow({ where: { id: reply.id } })).body).toBe("Teks balasan tetap");
        expect(fake.deletes).toEqual([replyFile.object_key]);
        expect(fake.objects.has(replyFile.object_key)).toBe(false);
        expect(await versionOf(ticket.number)).toBe(4);
        const changes = await changesOf(ticket.number);
        expect(changes).toHaveLength(1);
        expect(changes[0]).toMatchObject({ type: "attachment_deleted", version: 4, actor_id: rina.person.id, after: { attachment_id: replyFile.id, reply_id: reply.id } });
    });

    test("AC45: a file of the create request is deleted, and the history names a null reply", async () => {
        const { ticket, createFile } = await setup();

        await deleteAttachment(rina.sub, ticket.number, createFile.id, { version: 3 });

        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: createFile.id } })).deleted_at).not.toBeNull();
        expect((await changesOf(ticket.number))[0]?.after).toMatchObject({ attachment_id: createFile.id, reply_id: null });
        expect(fake.deletes).toEqual([createFile.object_key]);
    });

    test("the history row and the answer hold no name and no object key", async () => {
        const { ticket, replyFile } = await setup();

        const result = await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 });

        const text = JSON.stringify([result, await changesOf(ticket.number)]);
        expect(text).not.toContain("balasan.png");
        expect(text).not.toContain("object_key");
        expect(text).not.toContain("ticket-attachments/");
    });

    test.each(["in_progress", "waiting_requester"] as const)("AC49: a ticket in %s gives 200", async (status) => {
        const { ticket, replyFile } = await setup(status);

        expect((await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 })).changed).toBe(true);
    });
});

describe("deleteAttachment: status, version, and repeat (AC48, AC50, AC53)", () => {
    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("AC48: a ticket in %s gives 409 and the file stays", async (status) => {
        const { ticket, replyFile } = await setup(status);

        expect(await refused(deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 }))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: replyFile.id } })).deleted_at).toBeNull();
        expect(fake.deletes).toEqual([]);
    });

    test("AC53: a stale version gives 409 STALE_VERSION", async () => {
        const { ticket, replyFile } = await setup();

        expect(await refused(deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 1 }))).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("AC50: a second delete with the new version gives 200, no second history row, no second object delete; the old version gives 409", async () => {
        const { ticket, replyFile } = await setup();
        await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 });

        const again = await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 4 });
        const stale = await refused(deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 }));

        expect(again.changed).toBe(false);
        expect(stale).toMatchObject({ code: "STALE_VERSION" });
        expect(await versionOf(ticket.number)).toBe(4);
        expect(await changesOf(ticket.number)).toHaveLength(1);
        expect(fake.deletes).toHaveLength(1);
    });

    test("two parallel deletes of one file with one version leave one write and one 409 (D14)", async () => {
        const { ticket, replyFile } = await setup();

        const results = await Promise.allSettled([
            deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 }), deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 }),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(await changesOf(ticket.number)).toHaveLength(1);
        expect(fake.deletes).toHaveLength(1);
    });
});

describe("deleteAttachment: a helper (BR38)", () => {
    test("BR38: a helper with the Requester keys too deletes neither a file of the PIC nor an own file on this ticket: 404, nothing changes", async () => {
        const pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        const helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true, requester: true } });
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        const picReply = await insertReply(ticket, pic, { body: "Balasan PIC", version: 3 });
        const picFile = await insertAttachment(ticket, { replyId: picReply.id, name: "pic.png" });
        const ownReply = await insertReply(ticket, helper, { body: "Balasan pendamping", version: 2 });
        const ownFile = await insertAttachment(ticket, { replyId: ownReply.id, name: "pendamping.png" });
        putObject(picFile.object_key);
        putObject(ownFile.object_key);

        const ofPic = await refused(deleteAttachment(helper.sub, ticket.number, picFile.id, { version: 3 }));
        const ofOwn = await refused(deleteAttachment(helper.sub, ticket.number, ownFile.id, { version: 3 }));

        expect(ofPic).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(ofOwn).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(await prisma.ticketAttachment.count({ where: { ticket_number: ticket.number, deleted_at: null } })).toBe(2);
        expect(await versionOf(ticket.number)).toBe(3);
        expect(await changesOf(ticket.number)).toHaveLength(0);
        expect(fake.deletes).toEqual([]);
        expect(fake.objects.size).toBe(2);
    });
});

describe("deleteAttachment: access (AC63, AB20, AB22, AB26)", () => {
    test("AC63, AB26: a file of another sender's reply gives the 404 of a missing file, no change, no history row", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        const foreign = await insertReply(ticket, dani, { version: 3 });
        const file = await insertAttachment(ticket, { replyId: foreign.id });
        putObject(file.object_key);

        const other = await refused(deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 }));
        const missing = await refused(deleteAttachment(rina.sub, ticket.number, crypto.randomUUID(), { version: 3 }));

        expect(other).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect((other as Error).message).toBe((missing as Error).message);
        expect(await versionOf(ticket.number)).toBe(3);
        expect(await changesOf(ticket.number)).toHaveLength(0);
        expect(fake.deletes).toEqual([]);
    });

    test("AC68: the stored uploader decides, a file of another uploader gives the 404 of a missing file", async () => {
        const ticket = await insertTicket(rina, category, { version: 3 });
        const file = await insertAttachment(ticket, { uploaderId: dani.person.id });
        putObject(file.object_key);

        const failure = await refused(deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 }));

        expect(failure).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(await versionOf(ticket.number)).toBe(3);
        expect(fake.deletes).toEqual([]);
    });

    test("AB20: another Requester gets 404 on my file, also with a real file id", async () => {
        const { ticket, replyFile, createFile } = await setup();

        for (const file of [replyFile, createFile]) {
            expect(await refused(deleteAttachment(dani.sub, ticket.number, file.id, { version: 3 }))).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        }
        expect(await prisma.ticketAttachment.count({ where: { deleted_at: null } })).toBe(2);
    });

    test("a file of another ticket of mine gives 404 on this ticket (the pair is checked)", async () => {
        const { replyFile } = await setup();
        const second = await insertTicket(rina, category, { version: 2 });

        expect(await refused(deleteAttachment(rina.sub, second.number, replyFile.id, { version: 2 }))).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
    });

    test("AB22: a delete touches only the file of its id", async () => {
        const { ticket, replyFile, createFile } = await setup();

        await deleteAttachment(rina.sub, ticket.number, createFile.id, { version: 3 });

        expect((await prisma.ticketAttachment.findUniqueOrThrow({ where: { id: replyFile.id } })).deleted_at).toBeNull();
    });

    test("AC64, AB21: a failing object delete gives 200 and one deleted_item row with the key only", async () => {
        const { ticket, replyFile } = await setup();
        fake.failDelete = true;

        const result = await deleteAttachment(rina.sub, ticket.number, replyFile.id, { version: 3 });

        expect(result.changed).toBe(true);
        const rows = await prisma.storageCleanup.findMany();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ reason: "deleted_item", object_key: replyFile.object_key });
    });

    test("a session sub with no person row gives 403", async () => {
        const { ticket, replyFile } = await setup();

        await expect(deleteAttachment(`${PREFIX}nobody`, ticket.number, replyFile.id, { version: 3 })).rejects.toMatchObject({ statusCode: 403 });
    });
});
