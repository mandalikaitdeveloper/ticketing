import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client } from "pg";
import { env } from "../../../config/env.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { logger } from "../../../lib/logger.js";
import { ResponseTicketAttachmentLinkSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { deleteAttachment, issueAttachmentLink as issueAttachmentLinkWith } from "../../../modules/application/ticket/reply/reply.service.js";
import type { SessionActor } from "../../../modules/application/ticket/ticket.utils.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, addHelpers, cleanupTickets, createPerson, insertAttachment, insertReply, insertTicket, lockWaiters, seedCategory, waitUntil,
    type TestPerson,
} from "../ticket.fixture.js";

// T17: the link (AC33 to AC37, AC52, AC54 to AC59, AC62, AB8, AB19, AB24, BR21). Prefix `tal-`.
const PREFIX = "tal-";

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

/** A call with no session reads as the Requester (the preset of the first S3 tests). */
const issueAttachmentLink = (sub: string, number: number, attachmentId: string, session: SessionActor = REQUESTER_SESSION) =>
    issueAttachmentLinkWith(sub, number, attachmentId, session);
const refused = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);
const linksOf = (attachmentId: string) => prisma.ticketAttachmentLink.findMany({ where: { attachment_id: attachmentId } });
const allLinks = () => prisma.ticketAttachmentLink.count();

/** A ticket with a create file, the object of which is in the fake storage. */
async function setup(options: { kind?: "pdf" | "jpg" | "png" | "txt"; name?: string; status?: "new" | "cancelled" } = {}) {
    const ticket = await insertTicket(rina, category, { status: options.status ?? "new", version: 3 });
    const file = await insertAttachment(ticket, { kind: options.kind ?? "png", name: options.name ?? "foto.png" });
    fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
    return { ticket, file };
}

describe("issueAttachmentLink: helpers (AC96, AB23, AB25)", () => {
    let pic: TestPerson;
    let helper: TestPerson;
    let outsider: TestPerson;

    beforeEach(async () => {
        pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", keys: { it_staff: true } });
    });

    async function teamFile() {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3 });
        await addHelpers(ticket, helper);
        const file = await insertAttachment(ticket, { kind: "png", name: "foto.png" });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
        return { ticket, file };
    }

    test("AC96: a helper gets a link for a file of the ticket, and one link row names the helper", async () => {
        const { ticket, file } = await teamFile();

        const result = await issueAttachmentLink(helper.sub, ticket.number, file.id, STAFF_SESSION);

        expect(ResponseTicketAttachmentLinkSchema.safeParse(result).success).toBe(true);
        expect(await linksOf(file.id)).toMatchObject([{ person_id: helper.person.id }]);
    });

    test("AB23: another IT Staff gets the 404 of the file, and no link row is written", async () => {
        const { ticket, file } = await teamFile();

        const error = await refused(issueAttachmentLink(outsider.sub, ticket.number, file.id, STAFF_SESSION));

        expect(error).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(await linksOf(file.id)).toHaveLength(0);
    });

    test("S22, D14: an IT Staff outside the team gets 404 without waiting for a held FOR UPDATE", async () => {
        const { ticket, file } = await teamFile();
        const holder = new Client({ connectionString: env.DATABASE_URL });
        await holder.connect();
        try {
            await holder.query("BEGIN");
            await holder.query("SELECT number FROM tickets WHERE number = $1 FOR UPDATE", [ticket.number]);
            const call = refused(issueAttachmentLink(outsider.sub, ticket.number, file.id, STAFF_SESSION));
            const outcome = await Promise.race([call, Bun.sleep(1_000).then(() => "waiting")]);

            expect(outcome).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        } finally {
            await holder.query("ROLLBACK").catch(() => undefined);
            await holder.end();
        }
        expect(await linksOf(file.id)).toHaveLength(0);
    });

    test("AB25: a helper removed while the link request waits for the ticket lock gets 404 and no link row", async () => {
        const { ticket, file } = await teamFile();
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const holder = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${ticket.number} FOR UPDATE`;
            taken();
            await released;
            await tx.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });
        }, { timeout: 20_000 });
        await lockTaken;

        const call = refused(issueAttachmentLink(helper.sub, ticket.number, file.id, STAFF_SESSION));
        await waitUntil(async () => (await lockWaiters()) >= 1);
        release();
        await holder;

        expect(await call).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(await linksOf(file.id)).toHaveLength(0);
    });
});

describe("issueAttachmentLink: the happy path (AC33, AC37, AC54, AC57, AC58, AC62)", () => {
    test("AC33: the owner gets url and expires_at, in the shared schema, and nothing else", async () => {
        const { ticket, file } = await setup();

        const result = await issueAttachmentLink(rina.sub, ticket.number, file.id);

        expect(ResponseTicketAttachmentLinkSchema.safeParse(result).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["expires_at", "url"]);
        expect(result.expires_at.getTime()).toBeGreaterThan(Date.now() + (env.S3_PRESIGNED_TTL_SEC - 5) * 1000);
    });

    test.each([
        ["png", "foto.png", "image/png", "inline"],
        ["jpg", "foto.jpg", "image/jpeg", "inline"],
        ["pdf", "scan.pdf", "application/pdf", "inline"],
        ["txt", "log.txt", "text/plain; charset=utf-8", "attachment"],
    ] as const)("AC37, AC54: a %s file gets the type %s and the disposition %s from its stored kind, with the TTL of the config", async (kind, name, contentType, disposition) => {
        const { ticket, file } = await setup({ kind, name });

        await issueAttachmentLink(rina.sub, ticket.number, file.id);

        expect(fake.presigns).toHaveLength(1);
        expect(fake.presigns[0]).toEqual({ key: file.object_key, contentType, disposition, filename: name, ttlSec: env.S3_PRESIGNED_TTL_SEC });
    });

    test("AC58: the type comes from the stored kind whatever the name says (a png named x.pdf, a txt named x.html)", async () => {
        const first = await setup({ kind: "png", name: "x.pdf" });
        const second = await setup({ kind: "txt", name: "x.html" });

        await issueAttachmentLink(rina.sub, first.ticket.number, first.file.id);
        await issueAttachmentLink(rina.sub, second.ticket.number, second.file.id);

        expect(fake.presigns.map((call) => [call.contentType, call.disposition])).toEqual([["image/png", "inline"], ["text/plain; charset=utf-8", "attachment"]]);
    });

    test("AC57: one row with the person, the file, the time, and the expiry; the row and the log hold no link and no signature", async () => {
        const { ticket, file } = await setup();
        const spies = (["info", "warn", "error", "debug"] as const).map((level) => spyOn(logger, level).mockImplementation((() => logger) as never));
        try {
            const result = await issueAttachmentLink(rina.sub, ticket.number, file.id);

            const rows = await linksOf(file.id);
            expect(rows).toHaveLength(1);
            expect(rows[0]).toMatchObject({ attachment_id: file.id, person_id: rina.person.id });
            expect(rows[0]?.expires_at.getTime()).toBeGreaterThan(Date.now());
            expect(rows[0]?.created_at).toBeInstanceOf(Date);
            const text = JSON.stringify([rows, spies.flatMap((spy) => spy.mock.calls)]);
            expect(text).not.toContain("X-Amz");
            expect(text).not.toContain("fake-storage.test");
            expect(text).not.toContain(result.url);
        } finally {
            for (const spy of spies) spy.mockRestore();
        }
    });

    test("AC62: a second issue writes a second row, and a link of a reply file by the requester works too", async () => {
        const { ticket, file } = await setup();
        const reply = await insertReply(ticket, rina, { version: 4 });
        const replyFile = await insertAttachment(ticket, { replyId: reply.id, name: "balasan.png" });

        await issueAttachmentLink(rina.sub, ticket.number, file.id);
        await issueAttachmentLink(rina.sub, ticket.number, file.id);
        await issueAttachmentLink(rina.sub, ticket.number, replyFile.id);

        expect(await linksOf(file.id)).toHaveLength(2);
        expect(await linksOf(replyFile.id)).toHaveLength(1);
    });

    test("a ticket in a final status still gives a link: a view is not a change", async () => {
        const { ticket, file } = await setup({ status: "cancelled" });

        expect((await issueAttachmentLink(rina.sub, ticket.number, file.id)).url).toBeString();
    });
});

describe("issueAttachmentLink: access (AC35, AC52, AC56, AB24)", () => {
    test("AC35: a file of another ticket gives 404 with the body of a missing file", async () => {
        const first = await setup();
        const second = await insertTicket(rina, category, { version: 2 });

        const wrongPair = await refused(issueAttachmentLink(rina.sub, second.number, first.file.id));
        const missing = await refused(issueAttachmentLink(rina.sub, second.number, crypto.randomUUID()));

        expect(wrongPair).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect((wrongPair as Error).message).toBe((missing as Error).message);
        expect(fake.presigns).toEqual([]);
        expect(await allLinks()).toBe(0);
    });

    test("AC56, AB24: another Requester gets 404, the helper is not called, and no row exists", async () => {
        const { ticket, file } = await setup();

        const failure = await refused(issueAttachmentLink(dani.sub, ticket.number, file.id));
        const missingTicket = await refused(issueAttachmentLink(dani.sub, 999_999_004, file.id));

        expect(failure).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(missingTicket).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(fake.presigns).toEqual([]);
        expect(await allLinks()).toBe(0);
    });

    test("AC52, AB24: a deleted file gives 404, no presign call, and no row", async () => {
        const ticket = await insertTicket(rina, category, { version: 2 });
        const gone = await insertAttachment(ticket, { deleted: true });

        const failure = await refused(issueAttachmentLink(rina.sub, ticket.number, gone.id));

        expect(failure).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(fake.presigns).toEqual([]);
        expect(await allLinks()).toBe(0);
    });

    test("AC59: after a delete a new link gives 404, and the object delete ran once", async () => {
        const { ticket, file } = await setup();
        await issueAttachmentLink(rina.sub, ticket.number, file.id);

        await deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 });
        const failure = await refused(issueAttachmentLink(rina.sub, ticket.number, file.id));

        expect(failure).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(fake.deletes).toEqual([file.object_key]);
        expect(await linksOf(file.id)).toHaveLength(1);
        expect(fake.presigns).toHaveLength(1);
    });

    // AC59 (BR19, BR29): the old link names the object by its key. After the delete that key is gone from the storage, so S3 answers
    // "no such object" for the old link. The answer of a real bucket is manual (QA white box).
    test("AC59: the key that the old link names is gone from the storage after the delete, and a new link gives 404", async () => {
        const { ticket, file } = await setup();
        const { url } = await issueAttachmentLink(rina.sub, ticket.number, file.id);
        const keyOf = (link: string) => decodeURIComponent(new URL(link).pathname.slice(1));
        expect(fake.objects.has(keyOf(url))).toBe(true);

        await deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 });

        expect(keyOf(url)).toBe(file.object_key);
        expect(fake.objects.has(keyOf(url))).toBe(false);
        expect(await refused(issueAttachmentLink(rina.sub, ticket.number, file.id))).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
    });

    test("AB21: a delete whose object delete failed still gives 404 on a link", async () => {
        const { ticket, file } = await setup();
        fake.failDelete = true;
        await deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 });

        expect(await refused(issueAttachmentLink(rina.sub, ticket.number, file.id))).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
    });

    test("a session sub with no person row gives 403", async () => {
        const { ticket, file } = await setup();

        await expect(issueAttachmentLink(`${PREFIX}nobody`, ticket.number, file.id)).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("issueAttachmentLink: held-lock races (AB19, N9)", () => {
    async function withOtherConnection<T>(run: (other: Client) => Promise<T>): Promise<T> {
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            return await run(other);
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    }

    test("AB19: a link that waits on the FOR UPDATE of a delete gets 404 and writes no row after the commit", async () => {
        const { ticket, file } = await setup();

        const outcome = await withOtherConnection(async (other) => {
            await other.query("BEGIN");
            await other.query("SELECT number FROM tickets WHERE number = $1 FOR UPDATE", [ticket.number]);
            const pending = issueAttachmentLink(rina.sub, ticket.number, file.id).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await other.query("UPDATE ticket_attachments SET deleted_at = now() AT TIME ZONE 'UTC', original_name = NULL WHERE id = $1", [file.id]);
            await other.query("COMMIT");
            return pending;
        });

        expect(outcome).toMatchObject({ error: { statusCode: 404, code: "ATTACHMENT_NOT_FOUND" } });
        expect(await allLinks()).toBe(0);
        expect(fake.presigns).toEqual([]);
    });

    test("AB19: a delete that waits on the FOR SHARE of a link runs after it", async () => {
        const { ticket, file } = await setup();

        const outcome = await withOtherConnection(async (other) => {
            await other.query("BEGIN");
            await other.query("SELECT number FROM tickets WHERE number = $1 FOR SHARE", [ticket.number]);
            await other.query(
                "INSERT INTO ticket_attachment_links (id, attachment_id, person_id, expires_at) VALUES ($1, $2, $3, now() AT TIME ZONE 'UTC' + interval '5 minutes')",
                [crypto.randomUUID(), file.id, rina.person.id],
            );
            const pending = deleteAttachment(rina.sub, ticket.number, file.id, { version: 3 }).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await other.query("COMMIT");
            return pending;
        });

        expect(outcome).toMatchObject({ value: { changed: true } });
        expect(await linksOf(file.id)).toHaveLength(1);
    });

    test("two links at once do not wait for each other (FOR SHARE) and write two rows", async () => {
        const { ticket, file } = await setup();

        await Promise.all([issueAttachmentLink(rina.sub, ticket.number, file.id), issueAttachmentLink(rina.sub, ticket.number, file.id)]);

        expect(await linksOf(file.id)).toHaveLength(2);
    });
});

describe("issueAttachmentLink: the reader scope of the IT roles (S6 T12, AC7, AC8, AC9, AB1)", () => {
    let s1: TestPerson;
    let s2: TestPerson;
    let admin: TestPerson;

    beforeEach(async () => {
        s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
        admin = await createPerson(PREFIX, "adm", { name: "Admin", keys: { it_admin: true } });
    });

    /** A ticket assigned to `assignee` with a create file in the fake storage. */
    async function assignedSetup(assignee: TestPerson | null) {
        const ticket = await insertTicket(rina, category, { version: 3, ...(assignee ? { assignee_id: assignee.person.id } : {}) });
        const file = await insertAttachment(ticket, { kind: "png", name: "foto.png" });
        fake.objects.set(file.object_key, { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
        return { ticket, file };
    }

    test("the assignee opens a file of the assigned ticket and a link row names that person", async () => {
        const { ticket, file } = await assignedSetup(s1);

        const result = await issueAttachmentLink(s1.sub, ticket.number, file.id, STAFF_SESSION);

        expect(ResponseTicketAttachmentLinkSchema.safeParse(result).success).toBe(true);
        expect((await linksOf(file.id)).map((row) => row.person_id)).toEqual([s1.person.id]);
    });

    test("AC7, AB1: S1 gets the same 404 and writes no link row for a ticket of S2, for an unassigned ticket, and for a missing file", async () => {
        const theirs = await assignedSetup(s2);
        const open = await assignedSetup(null);
        const mine = await assignedSetup(s1);

        const results = [
            await refused(issueAttachmentLink(s1.sub, theirs.ticket.number, theirs.file.id, STAFF_SESSION)),
            await refused(issueAttachmentLink(s1.sub, open.ticket.number, open.file.id, STAFF_SESSION)),
            await refused(issueAttachmentLink(s1.sub, mine.ticket.number, crypto.randomUUID(), STAFF_SESSION)),
        ];

        for (const result of results) expect(result).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
        expect(await allLinks()).toBe(0);
    });

    test("AC8: after a reassign the old assignee gets 404", async () => {
        const { ticket, file } = await assignedSetup(s1);
        await prisma.ticket.update({ where: { number: ticket.number }, data: { assignee_id: s2.person.id } });

        expect(await refused(issueAttachmentLink(s1.sub, ticket.number, file.id, STAFF_SESSION))).toMatchObject({ statusCode: 404 });
        expect((await issueAttachmentLink(s2.sub, ticket.number, file.id, STAFF_SESSION)).url).toBeString();
    });

    test("AC9: the IT Admin opens a file of any ticket, assigned or not", async () => {
        const open = await assignedSetup(null);
        const assigned = await assignedSetup(s2);

        expect((await issueAttachmentLink(admin.sub, open.ticket.number, open.file.id, ADMIN_SESSION)).url).toBeString();
        expect((await issueAttachmentLink(admin.sub, assigned.ticket.number, assigned.file.id, ADMIN_SESSION)).url).toBeString();
    });

    test("a Requester call keeps the S3 scope: Dani gets 404 for the file of Rina", async () => {
        const { ticket, file } = await setup();

        expect(await refused(issueAttachmentLink(dani.sub, ticket.number, file.id))).toMatchObject({ statusCode: 404, code: "ATTACHMENT_NOT_FOUND" });
    });
});
