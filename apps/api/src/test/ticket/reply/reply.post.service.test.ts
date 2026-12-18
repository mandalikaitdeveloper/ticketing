import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client } from "pg";
import { env } from "../../../config/env.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { fileHashPart } from "../../../lib/idempotency.js";
import { logger } from "../../../lib/logger.js";
import { postReply as postReplyWith, type ReplySession } from "../../../modules/application/ticket/reply/reply.service.js";
import { reassignTicket } from "../../../modules/application/ticket/ticket.service.js";
import { ResponseTicketReplyCreateSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { runCleanupRetry } from "../../../modules/application/ticket/attachment-cleanup/attachment-cleanup.service.js";
import { replyRequestHash } from "../../../modules/application/ticket/ticket.utils.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import {
    ADMIN_SESSION, REQUESTER_SESSION, STAFF_SESSION, sessionOf, addHelpers,
    cleanupTickets, docxBytes, exeBytes, gifBytes, idleTransactions, insertTicket, jpgBytes, lockWaiters, pdfBytes, pngBytes, raceOnHeldLock, seedCategory,
    txtBytes, upload, waitUntil, withFailingChangeInsert, createPerson, type TestPerson,
} from "../ticket.fixture.js";

// T14: post a reply (AC1 to AC27, AC32, AC66, AB5, AB6, AB11 to AB13, AB27), fake storage, real database. Prefix `trp-`.
const PREFIX = "trp-";

let rina: TestPerson;
let dani: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

/** A call with no session posts as the Requester (the preset of the first S3 tests). */
const postReply = (
    sub: string, number: number, body: Parameters<typeof postReplyWith>[2], files: Parameters<typeof postReplyWith>[3],
    session: ReplySession = REQUESTER_SESSION, now?: Date,
) => postReplyWith(sub, number, body, files, session, now);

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
const input = (version: number, overrides: { body?: string; idempotency_key?: string } = {}) => ({
    body: "Printer masih mati", version, idempotency_key: crypto.randomUUID(), ...overrides,
});
const repliesOf = (number: number) => prisma.ticketReply.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } });
const changesOf = (number: number) => prisma.ticketChange.findMany({ where: { ticket_number: number, type: "replied" } });
const noReplyAnywhere = async () => expect(await prisma.ticketReply.count({ where: { sender_id: { in: [rina.person.id, dani.person.id] } } })).toBe(0);

describe("postReply: the happy path (AC1, AC5, AC9, AC19, AC32)", () => {
    test("AC1, AC9, AC19: version 1 gives a reply with the text, Rina as sender, the label requester, and the ticket at version 2 with the same status and priority", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1, { body: "  Printer masih mati \n" }), []);

        expect(ResponseTicketReplyCreateSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({
            body: "Printer masih mati", sender: { name: "Rina" }, sender_role: "requester", deleted_at: null, replayed: false, attachments: [], removable: true,
        });
        const after = await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } });
        expect(after).toMatchObject({ version: 2, status: "new", priority: null });
        const [row] = await repliesOf(ticket.number);
        expect(row).toMatchObject({ version: 2, sender_id: rina.person.id, sender_role: "requester", body: "Printer masih mati" });
        const changes = await changesOf(ticket.number);
        expect(changes).toHaveLength(1);
        expect(changes[0]).toMatchObject({ version: 2, actor_id: rina.person.id, before: null, after: { reply_id: row?.id, attachments: 0 } });
        expect(JSON.stringify(changes)).not.toContain("Printer masih mati");
        expect(JSON.stringify(result)).not.toMatch(/sender_id|ticket_number|request_hash|idempotency_key|object_key/);
    });

    test("AC5: a text of 2000 characters is stored in full", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1, { body: "a".repeat(2000) }), []);

        expect(result.body).toHaveLength(2000);
    });

    test("AC19: a second reply takes version 3 and a second history row", async () => {
        const ticket = await insertTicket(rina, category);
        await postReply(rina.sub, ticket.number, input(1), []);

        await postReply(rina.sub, ticket.number, input(2, { body: "Kedua" }), []);

        expect((await repliesOf(ticket.number)).map((row) => row.version)).toEqual([2, 3]);
        expect((await changesOf(ticket.number)).map((row) => row.version).sort()).toEqual([2, 3]);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(3);
    });

    test("AC32, AC40: a file is stored with a random key and a cleaned name, and the history holds the count", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1), [upload("../x/<i>laporan.pdf", pdfBytes(120))]);

        expect(result.attachments).toHaveLength(1);
        expect(result.attachments[0]).toMatchObject({ kind: "pdf", original_name: "<i>laporan.pdf", size_bytes: 120, deleted_at: null });
        const [file] = await prisma.ticketAttachment.findMany();
        expect(file).toMatchObject({ reply_id: result.id, ticket_number: ticket.number, position: 1 });
        expect(file?.object_key).toMatch(/^ticket-attachments\/[0-9a-f-]{36}\.pdf$/);
        expect((await changesOf(ticket.number))[0]?.after).toMatchObject({ attachments: 1 });
    });

    test("AC32: a PNG named `../../etc/passwd.png` is stored under a random key with nothing of the name, and the answer gives the safe name", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1), [upload("../../etc/passwd.png", pngBytes())]);

        expect(result.attachments[0]).toMatchObject({ kind: "png", original_name: "passwd.png" });
        const [file] = await prisma.ticketAttachment.findMany();
        expect(file?.object_key).toMatch(/^ticket-attachments\/[0-9a-f-]{36}\.png$/);
        expect(file?.object_key).not.toContain("passwd");
        expect(file?.object_key).not.toContain("etc");
        expect(fake.puts).toEqual([file?.object_key as string]);
    });

    test("AC68: a reply file stores the sender as uploader", async () => {
        const ticket = await insertTicket(rina, category);

        await postReply(rina.sub, ticket.number, input(1), [upload("laporan.pdf", pdfBytes(120))]);

        const [file] = await prisma.ticketAttachment.findMany();
        expect(file?.uploader_id).toBe(rina.person.id);
    });
});

describe("postReply: access and status (AC4, AC7, AC8, AB11)", () => {
    test("AC4: another person's ticket and a missing ticket give the same 404", async () => {
        const theirs = await insertTicket(dani, category);

        const foreign = await refused(postReply(rina.sub, theirs.number, input(1), []));
        const missing = await refused(postReply(rina.sub, 999_999_001, input(1), []));

        expect(foreign).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect((foreign as Error).message).toBe((missing as Error).message);
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("a session sub with no person row gives 403", async () => {
        const ticket = await insertTicket(rina, category);

        await expect(postReply(`${PREFIX}nobody`, ticket.number, input(1), [])).rejects.toMatchObject({ statusCode: 403 });
    });

    // S6 opens the reply in `in_progress` and `waiting_requester` (AC29, N2). T16 adds those cases to this file with the answer.
    test.each(["resolved", "closed", "rejected", "cancelled"] as const)(
        "AC7, AC8, AB11, AC28: a ticket in %s gives 409 INVALID_STATUS_TRANSITION, no reply, no object put",
        async (status) => {
            const ticket = await insertTicket(rina, category, { status, version: 3 });

            const failure = await refused(postReply(rina.sub, ticket.number, input(3), [upload("a.png", pngBytes())]));

            expect(failure).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
            expect(await repliesOf(ticket.number)).toHaveLength(0);
            expect(fake.puts).toEqual([]);
            expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(3);
        },
    );
});

describe("postReply: version and the order of checks (AC20, AC22, AC24, AC26)", () => {
    test("AC20: a stale version gives 409 STALE_VERSION and wins over a wrong status", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 5 });

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), []));

        expect(failure).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
    });

    test("AC20, AC24: a stale version with virus.pdf gives 409 STALE_VERSION and no object is put", async () => {
        const ticket = await insertTicket(rina, category, { version: 4 });

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), [upload("virus.pdf", exeBytes())]));

        expect(failure).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(fake.puts).toEqual([]);
    });

    test("AC7, AC24: a wrong status with a current version and virus.pdf gives 409 INVALID_STATUS_TRANSITION and no object is put", async () => {
        const ticket = await insertTicket(rina, category, { status: "cancelled", version: 2 });

        const failure = await refused(postReply(rina.sub, ticket.number, input(2), [upload("virus.pdf", exeBytes())]));

        expect(failure).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(fake.puts).toEqual([]);
    });

    test("AC22, AC24: a current version, a valid status, and virus.pdf gives 422 with the index of the file, no put, no row", async () => {
        const ticket = await insertTicket(rina, category);

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), [upload("virus.pdf", exeBytes())]));

        expect(failure).toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });
        expect(JSON.stringify((failure as { details: unknown }).details)).toContain('"files",0');
        expect(fake.puts).toEqual([]);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
    });

    test("AC26: a file of 5,242,881 bytes gives 413 with no put and no row", async () => {
        const ticket = await insertTicket(rina, category);

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), [upload("besar.pdf", pdfBytes(5_242_881))]));

        expect(failure).toMatchObject({ statusCode: 413, code: "PAYLOAD_TOO_LARGE" });
        expect(fake.puts).toEqual([]);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
    });
});

describe("postReply: the files (AC22 to AC27)", () => {
    test("AC23: PDF, JPG, PNG, and TXT are accepted, and the TXT content comes back the same", async () => {
        const ticket = await insertTicket(rina, category);
        const text = "isi catatan — é";

        const result = await postReply(rina.sub, ticket.number, input(1), [upload("a.pdf", pdfBytes()), upload("b.jpg", jpgBytes()), upload("c.png", pngBytes())]);
        const second = await postReply(rina.sub, ticket.number, input(2, { body: "txt" }), [upload("log.txt", txtBytes(text))]);

        expect(result.attachments.map((item) => item.kind)).toEqual(["pdf", "jpg", "png"]);
        expect(second.attachments[0]).toMatchObject({ kind: "txt", original_name: "log.txt" });
        const stored = await prisma.ticketAttachment.findFirstOrThrow({ where: { kind: "txt" } });
        expect(new TextDecoder().decode(fake.objects.get(stored.object_key)?.bytes)).toBe(text);
    });

    test.each([
        ["an .exe", () => upload("a.exe", exeBytes())],
        ["a GIF", () => upload("a.gif", gifBytes())],
        ["a DOCX", () => upload("a.docx", docxBytes())],
    ])("AC24: %s is refused with 422", async (_label, file) => {
        const ticket = await insertTicket(rina, category);

        expect(await refused(postReply(rina.sub, ticket.number, input(1), [file()]))).toMatchObject({ statusCode: 422 });
        expect(fake.puts).toEqual([]);
    });

    test.each([
        ["laporan.html with text", () => upload("laporan.html", txtBytes("<p>isi</p>"))],
        ["foto.pdf with the bytes of a PNG", () => upload("foto.pdf", pngBytes())],
        ["catatan with text and no extension", () => upload("catatan", txtBytes())],
        ["../ with text and no base name", () => upload("../", txtBytes())],
    ])("AC67: %s is refused with 422 and nothing is stored", async (_label, file) => {
        const ticket = await insertTicket(rina, category);

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), [file()]));

        expect(failure).toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });
        expect(fake.puts).toEqual([]);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
    });

    test("AC67: scan.PDF with a PDF and a.pdf.txt with text are accepted", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1), [upload("scan.PDF", pdfBytes()), upload("a.pdf.txt", txtBytes())]);

        expect(result.attachments.map((item) => item.kind)).toEqual(["pdf", "txt"]);
    });

    test.each([255, 256, 1000])("BR17: a PDF named with %i characters is stored with a name of at most 255 characters that ends in .pdf", async (length) => {
        const ticket = await insertTicket(rina, category);
        const name = `${"a".repeat(length - 4)}.pdf`;

        const result = await postReply(rina.sub, ticket.number, input(1), [upload(name, pdfBytes())]);

        const stored = result.attachments[0]?.original_name ?? "";
        expect(stored).toHaveLength(Math.min(length, 255));
        expect(stored.endsWith(".pdf")).toBe(true);
        expect(fake.puts).toHaveLength(1);
    });

    test("AC25: 4 files are refused and 3 pass", async () => {
        const ticket = await insertTicket(rina, category);
        const make = (count: number) => Array.from({ length: count }, (_, index) => upload(`f${index}.png`, pngBytes()));

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), make(4)));
        expect(failure).toMatchObject({ statusCode: 422 });
        expect(fake.puts).toEqual([]);

        expect((await postReply(rina.sub, ticket.number, input(1), make(3))).attachments).toHaveLength(3);
    });

    test("AC26: 5,242,880 bytes pass", async () => {
        const ticket = await insertTicket(rina, category);

        const result = await postReply(rina.sub, ticket.number, input(1), [upload("besar.pdf", pdfBytes(5_242_880))]);

        expect(result.attachments[0]?.size_bytes).toBe(5_242_880);
    });

    test("AC27: 0 bytes gives 422", async () => {
        const ticket = await insertTicket(rina, category);

        expect(await refused(postReply(rina.sub, ticket.number, input(1), [upload("kosong.txt", new Uint8Array())]))).toMatchObject({ statusCode: 422 });
    });
});

describe("postReply: replay and conflict (AC15, AC16, AC18, AC66, AB6, AB27)", () => {
    test("AC15: the same key and body gives 200 with the first reply, one row, no second objects, also with the old version", async () => {
        const ticket = await insertTicket(rina, category);
        const body = input(1);
        const first = await postReply(rina.sub, ticket.number, body, [upload("a.png", pngBytes(70))]);

        const again = await postReply(rina.sub, ticket.number, body, [upload("a.png", pngBytes(70))]);

        expect(again).toMatchObject({ replayed: true, id: first.id, body: first.body });
        expect(await repliesOf(ticket.number)).toHaveLength(1);
        expect(fake.puts).toHaveLength(1);
        expect(await changesOf(ticket.number)).toHaveLength(1);
    });

    test("AC15: a replay shows a deleted reply as it is now (the mark)", async () => {
        const ticket = await insertTicket(rina, category);
        const body = input(1);
        const first = await postReply(rina.sub, ticket.number, body, []);
        await prisma.ticketReply.update({ where: { id: first.id }, data: { body: null, deleted_at: new Date() } });

        const again = await postReply(rina.sub, ticket.number, body, []);

        expect(again).toMatchObject({ replayed: true, id: first.id, body: null });
        expect(again.deleted_at).toBeInstanceOf(Date);
    });

    test("AC16, AB6: another text, another file set, or one changed byte gives 409 and no new row or object", async () => {
        const ticket = await insertTicket(rina, category);
        const key = crypto.randomUUID();
        await postReply(rina.sub, ticket.number, input(1, { idempotency_key: key }), [upload("a.png", pngBytes(70))]);
        fake.puts.length = 0;
        const changed = pngBytes(70);
        changed[60] = 0x09;

        for (const [text, files] of [
            ["Teks lain", [upload("a.png", pngBytes(70))]],
            ["Printer masih mati", [upload("a.png", changed)]],
            ["Printer masih mati", []],
        ] as const) {
            const failure = await refused(postReply(rina.sub, ticket.number, input(1, { body: text, idempotency_key: key }), [...files]));
            expect(failure).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        }
        expect(await repliesOf(ticket.number)).toHaveLength(1);
        expect(fake.puts).toEqual([]);
    });

    test("AC18: the key is scoped per person: Rina and Dani can use the same key", async () => {
        const mine = await insertTicket(rina, category);
        const theirs = await insertTicket(dani, category);
        const key = crypto.randomUUID();

        await postReply(rina.sub, mine.number, input(1, { idempotency_key: key }), []);
        const second = await postReply(dani.sub, theirs.number, input(1, { idempotency_key: key }), []);

        expect(second.replayed).toBe(false);
        expect(await prisma.ticketReply.count()).toBe(2);
    });

    test("AC66, AB27: the same key and text on another own ticket gives 409 and no reply there; another person's ticket gives 404 and nothing is read by the key", async () => {
        const seven = await insertTicket(rina, category);
        const ten = await insertTicket(rina, category);
        const daniTicket = await insertTicket(dani, category);
        const key = crypto.randomUUID();
        await postReply(rina.sub, seven.number, input(1, { idempotency_key: key }), []);

        const other = await refused(postReply(rina.sub, ten.number, input(1, { idempotency_key: key }), []));
        const foreign = await refused(postReply(dani.sub, seven.number, input(1, { idempotency_key: key }), []));

        expect(other).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(await repliesOf(ten.number)).toHaveLength(0);
        expect(foreign).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await repliesOf(daniTicket.number)).toHaveLength(0);
        expect(await prisma.ticketReply.count()).toBe(1);
    });

    test("AB5: two parallel posts with the same key and body leave one reply, one history row, and the objects of the winner only", async () => {
        const ticket = await insertTicket(rina, category);
        const body = input(1);
        const files = () => [upload("a.png", pngBytes(70)), upload("b.png", pngBytes(71))];

        const results = await Promise.allSettled([postReply(rina.sub, ticket.number, body, files()), postReply(rina.sub, ticket.number, body, files())]);

        expect(results.every((result) => result.status === "fulfilled")).toBe(true);
        expect(await repliesOf(ticket.number)).toHaveLength(1);
        expect(await changesOf(ticket.number)).toHaveLength(1);
        expect(await prisma.ticketAttachment.count()).toBe(2);
        expect(fake.objects.size).toBe(2);
    });

    test("AB5: two parallel posts with the same version and different keys leave one reply and one 409", async () => {
        const ticket = await insertTicket(rina, category);

        const results = await Promise.allSettled([
            postReply(rina.sub, ticket.number, input(1), []), postReply(rina.sub, ticket.number, input(1, { body: "Lain" }), []),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        const rejected = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
        expect(rejected.reason).toMatchObject({ statusCode: 409, code: "STALE_VERSION" });
        expect(await repliesOf(ticket.number)).toHaveLength(1);
    });
});

describe("postReply: the order inside the lock (N10, AC20)", () => {
    /** Hold the ticket row on a second connection, start the call, let it wait, run `change`, then commit. */
    async function waitOnLock(ticketNumber: number, change: (other: Client) => Promise<void>, call: () => Promise<unknown>) {
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            await other.query("BEGIN");
            await other.query("SELECT number FROM tickets WHERE number = $1 FOR UPDATE", [ticketNumber]);
            const pending = call().then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await change(other);
            await other.query("COMMIT");
            return await pending;
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    }

    test("a ticket that another writer changed while the call waited gives 409 STALE_VERSION, and the objects go", async () => {
        const ticket = await insertTicket(rina, category);

        const outcome = await waitOnLock(
            ticket.number,
            async (other) => void (await other.query("UPDATE tickets SET version = 2 WHERE number = $1", [ticket.number])),
            () => postReply(rina.sub, ticket.number, input(1), [upload("a.png", pngBytes())]),
        );

        expect(outcome).toMatchObject({ error: { statusCode: 409, code: "STALE_VERSION" } });
        expect(fake.puts).toHaveLength(1);
        expect(fake.objects.size).toBe(0);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
    });

    test("a status that changed while the call waited gives 409 INVALID_STATUS_TRANSITION (the version is the same)", async () => {
        const ticket = await insertTicket(rina, category);

        const outcome = await waitOnLock(
            ticket.number,
            async (other) => void (await other.query("UPDATE tickets SET status = 'cancelled' WHERE number = $1", [ticket.number])),
            () => postReply(rina.sub, ticket.number, input(1), []),
        );

        expect(outcome).toMatchObject({ error: { statusCode: 409, code: "INVALID_STATUS_TRANSITION" } });
    });

    test("the replay lookup comes before the version: a reply that the same request wrote while the call waited gives 200, not 409", async () => {
        const ticket = await insertTicket(rina, category);
        const body = input(1);
        const hash = replyRequestHash(ticket.number, body.body, [fileHashPart("a.png", pngBytes())]);

        const outcome = await waitOnLock(
            ticket.number,
            async (other) => {
                await other.query(
                    `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash)
                     VALUES ($1, $2, $3, 'requester', $4, 2, $5, $6)`,
                    [crypto.randomUUID(), ticket.number, rina.person.id, body.body, body.idempotency_key, hash],
                );
                await other.query("UPDATE tickets SET version = 2 WHERE number = $1", [ticket.number]);
            },
            () => postReply(rina.sub, ticket.number, body, [upload("a.png", pngBytes())]),
        );

        expect(outcome).toMatchObject({ value: { replayed: true, body: body.body } });
        expect(fake.objects.size).toBe(0);
        expect(await repliesOf(ticket.number)).toHaveLength(1);
    });

    test("AC16: a lost race with the same key and another payload gives 409 IDEMPOTENCY_CONFLICT, and the objects it uploaded go", async () => {
        const ticket = await insertTicket(rina, category);
        const winner = input(1, { body: "Teks pemenang" });
        const winnerHash = replyRequestHash(ticket.number, winner.body, []);

        const outcome = await waitOnLock(
            ticket.number,
            async (other) => {
                await other.query(
                    `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash)
                     VALUES ($1, $2, $3, 'requester', $4, 2, $5, $6)`,
                    [crypto.randomUUID(), ticket.number, rina.person.id, winner.body, winner.idempotency_key, winnerHash],
                );
                await other.query("UPDATE tickets SET version = 2 WHERE number = $1", [ticket.number]);
            },
            () => postReply(rina.sub, ticket.number, { ...winner, body: "Teks lain" }, [upload("a.png", pngBytes())]),
        );

        expect(outcome).toMatchObject({ error: { statusCode: 409, code: "IDEMPOTENCY_CONFLICT" } });
        expect(fake.puts).toHaveLength(1);
        expect(fake.objects.size).toBe(0);
        const rows = await repliesOf(ticket.number);
        expect(rows).toHaveLength(1);
        expect(rows[0]?.body).toBe("Teks pemenang");
    });

    test("AC64: a lost replay with a failing storage keeps a key-only cleanup row; a working run removes the object and the row", async () => {
        const ticket = await insertTicket(rina, category);
        const winner = input(1, { body: "Teks pemenang" });
        const winnerHash = replyRequestHash(ticket.number, winner.body, []);
        fake.failDelete = true;

        const outcome = await waitOnLock(
            ticket.number,
            async (other) => {
                await other.query(
                    `INSERT INTO ticket_replies (id, ticket_number, sender_id, sender_role, body, version, idempotency_key, request_hash)
                     VALUES ($1, $2, $3, 'requester', $4, 2, $5, $6)`,
                    [crypto.randomUUID(), ticket.number, rina.person.id, winner.body, winner.idempotency_key, winnerHash],
                );
                await other.query("UPDATE tickets SET version = 2 WHERE number = $1", [ticket.number]);
            },
            () => postReply(rina.sub, ticket.number, { ...winner, body: "Teks lain" }, [upload("a.png", pngBytes())]),
        );

        expect(outcome).toMatchObject({ error: { statusCode: 409, code: "IDEMPOTENCY_CONFLICT" } });
        const rows = await prisma.storageCleanup.findMany();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ object_key: fake.puts[0], reason: "orphan_upload", attempts: 0 });
        // The row holds the key and the counters only: no file name, no link, no text of the reply.
        expect(Object.keys(rows[0] ?? {}).sort()).toEqual(["attempts", "created_at", "id", "last_error", "object_key", "reason"]);
        expect(fake.objects.size).toBe(1);

        fake.failDelete = false;
        await runCleanupRetry();

        expect(fake.objects.size).toBe(0);
        expect(await prisma.storageCleanup.count()).toBe(0);
    });

    test("AC16: two parallel posts with the same key and two payloads leave one reply, one 409 IDEMPOTENCY_CONFLICT, and the objects of the winner only", async () => {
        const ticket = await insertTicket(rina, category);
        const key = crypto.randomUUID();

        const results = await Promise.all([
            refused(postReply(rina.sub, ticket.number, input(1, { body: "Teks A", idempotency_key: key }), [upload("a.png", pngBytes())])),
            refused(postReply(rina.sub, ticket.number, input(1, { body: "Teks B", idempotency_key: key }), [upload("b.png", pngBytes(90))])),
        ]);

        const failures = results.filter((result) => result !== null);
        expect(failures).toHaveLength(1);
        expect(failures[0]).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        expect(await repliesOf(ticket.number)).toHaveLength(1);
        expect(fake.objects.size).toBe(1);
    });
});

describe("postReply: failure paths (AB12, AB13)", () => {
    test("AB12, AB13: a storage failure after the first object gives 502, deletes the stored object, and leaves no row", async () => {
        const ticket = await insertTicket(rina, category);
        fake.failPutAt = 2;

        const failure = await refused(postReply(rina.sub, ticket.number, input(1), [upload("a.png", pngBytes()), upload("b.png", pngBytes())]));

        expect(failure).toMatchObject({ statusCode: 502, code: "STORAGE_ERROR" });
        expect(fake.objects.size).toBe(0);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
        expect(await prisma.ticketAttachment.count()).toBe(0);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(1);
    });

    test("AB12: a forced insert failure deletes the objects and leaves no reply, no file, and the old version", async () => {
        const ticket = await insertTicket(rina, category);

        const failure = await withFailingChangeInsert(() => refused(postReply(rina.sub, ticket.number, input(1), [upload("a.png", pngBytes())])));

        expect(failure).not.toBeNull();
        expect(fake.puts).toHaveLength(1);
        expect(fake.objects.size).toBe(0);
        expect(await repliesOf(ticket.number)).toHaveLength(0);
        expect((await prisma.ticketAttachment.count())).toBe(0);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(1);
    });

    test("AB12: a failing delete after a failed insert leaves one orphan_upload row with the key only", async () => {
        const ticket = await insertTicket(rina, category);
        fake.failDelete = true;

        await withFailingChangeInsert(() => refused(postReply(rina.sub, ticket.number, input(1), [upload("a.png", pngBytes())])));

        const rows = await prisma.storageCleanup.findMany();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ reason: "orphan_upload", object_key: fake.puts[0] });
    });

    test("D03: no storage call runs inside the transaction", async () => {
        const ticket = await insertTicket(rina, category);
        const open: number[] = [];
        fake.onCall = async () => void open.push(await idleTransactions());

        await postReply(rina.sub, ticket.number, input(1), [upload("a.png", pngBytes())]);
        await withFailingChangeInsert(() => refused(postReply(rina.sub, ticket.number, input(2), [upload("b.png", pngBytes())])));

        expect(open).toHaveLength(3);
        expect(open.every((count) => count === 0)).toBe(true);
    });

    test("BR21: no log line holds the text, the content, or a name", async () => {
        const ticket = await insertTicket(rina, category);
        const spies = (["info", "warn", "error", "debug"] as const).map((level) => spyOn(logger, level).mockImplementation((() => logger) as never));
        fake.failDelete = true;
        try {
            await postReply(rina.sub, ticket.number, input(1, { body: "RAHASIA-ISI-BALASAN" }), [upload("RAHASIA-NAMA.png", pngBytes())]);
            await withFailingChangeInsert(() =>
                refused(postReply(rina.sub, ticket.number, input(2, { body: "RAHASIA-ISI-DUA" }), [upload("RAHASIA-NAMA-DUA.png", pngBytes())])));

            const lines = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
            expect(lines).not.toContain("RAHASIA");
        } finally {
            for (const spy of spies) spy.mockRestore();
        }
    });

    test("a refused file leaves the ticket version as it was", async () => {
        const ticket = await insertTicket(rina, category);

        await refused(postReply(rina.sub, ticket.number, input(1), [upload("virus.pdf", exeBytes())]));

        expect((await prisma.ticketReply.count())).toBe(0);
        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).version).toBe(1);
        await noReplyAnywhere();
    });
});

describe("postReply: helpers (AC95, AC96, AC97, AB23, AB25)", () => {
    const at = (iso: string) => new Date(`${iso}+07:00`);
    let pic: TestPerson;
    let helper: TestPerson;
    let outsider: TestPerson;

    beforeEach(async () => {
        pic = await createPerson(PREFIX, "pic", { name: "Pic", keys: { it_staff: true } });
        helper = await createPerson(PREFIX, "helper", { name: "Helper", keys: { it_staff: true } });
        outsider = await createPerson(PREFIX, "outsider", { name: "Outsider", keys: { it_staff: true } });
    });

    const teamTicket = async (overrides: Parameters<typeof insertTicket>[2] = {}) => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: pic.person.id, version: 3, ...overrides });
        await addHelpers(ticket, helper);
        return ticket;
    };
    /** Hold the ticket lock, delete the helper rows inside that transaction, and release after `waiters` callers wait (L036, AB25). */
    async function removeHelpersWhileWaiting(number: number, start: () => Promise<unknown>) {
        let release!: () => void;
        const released = new Promise<void>((resolve) => { release = resolve; });
        let taken!: () => void;
        const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
        const holder = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT number FROM tickets WHERE number = ${number} FOR UPDATE`;
            taken();
            await released;
            await tx.ticketHelper.deleteMany({ where: { ticket_number: number } });
        }, { timeout: 20_000 });
        await lockTaken;
        const call = refused(start());
        await waitUntil(async () => (await lockWaiters()) >= 1);
        release();
        await holder;
        return call;
    }

    test("AC96: a helper posts a reply with a file: sender_role it_staff, the file is stored, the status stays, the version moves", async () => {
        const ticket = await teamTicket();
        const now = at("2027-01-11T10:00:00");

        const result = await postReply(helper.sub, ticket.number, input(3, { body: "Saya bantu cek" }), [upload("log.pdf", pdfBytes())], STAFF_SESSION, now);

        expect(ResponseTicketReplyCreateSchema.safeParse(result).success).toBe(true);
        expect(result).toMatchObject({ body: "Saya bantu cek", sender: { name: "Helper" }, sender_role: "it_staff", replayed: false, removable: false });
        expect(result.attachments).toHaveLength(1);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "in_progress", version: 4 });
    });

    test("AC97: the first reply of a helper sets first_responded_at, and a second reply keeps it", async () => {
        const ticket = await teamTicket();

        await postReply(helper.sub, ticket.number, input(3), [], STAFF_SESSION, at("2027-01-11T10:00:00"));
        await postReply(helper.sub, ticket.number, input(4), [], STAFF_SESSION, at("2027-01-11T11:00:00"));

        expect((await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).first_responded_at).toEqual(at("2027-01-11T10:00:00"));
    });

    test("AC96: a helper can reply on a waiting_requester ticket and keeps the wait", async () => {
        const ticket = await teamTicket({ status: "waiting_requester", target_at: at("2027-01-14T10:00:00"), waiting_since: at("2027-01-11T09:00:00") });

        await postReply(helper.sub, ticket.number, input(3), [], STAFF_SESSION, at("2027-01-11T10:00:00"));

        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ status: "waiting_requester", version: 4 });
    });

    test("AB23: an IT Staff who is neither the PIC nor a helper gets 404 and no reply is written", async () => {
        const ticket = await teamTicket();

        const error = await refused(postReply(outsider.sub, ticket.number, input(3), [], STAFF_SESSION));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await repliesOf(ticket.number)).toHaveLength(0);
    });

    test("AC95: a helper cannot post to a ticket after it left the helpers (a sent version does not matter)", async () => {
        const ticket = await teamTicket();
        await prisma.ticketHelper.deleteMany({ where: { ticket_number: ticket.number } });

        const error = await refused(postReply(helper.sub, ticket.number, input(3), [], STAFF_SESSION));

        expect(error).toMatchObject({ statusCode: 404 });
    });

    test("AB25: a helper removed while the reply waits for the ticket lock gets 404, no reply, and no object stays", async () => {
        const ticket = await teamTicket();

        const error = await removeHelpersWhileWaiting(ticket.number, () =>
            postReply(helper.sub, ticket.number, input(3), [upload("log.pdf", pdfBytes())], STAFF_SESSION));

        expect(error).toMatchObject({ statusCode: 404, code: "TICKET_NOT_FOUND" });
        expect(await repliesOf(ticket.number)).toHaveLength(0);
        expect(await prisma.ticket.findUniqueOrThrow({ where: { number: ticket.number } })).toMatchObject({ version: 3 });
        expect(fake.objects.size).toBe(0);
    });

    test("AB25: the PIC is not affected by the removal of the helpers", async () => {
        const ticket = await teamTicket();

        const error = await removeHelpersWhileWaiting(ticket.number, () => postReply(pic.sub, ticket.number, input(3), [], STAFF_SESSION));

        expect(error).toBeNull();
        expect(await repliesOf(ticket.number)).toHaveLength(1);
    });
});

describe("postReply: the IT senders and the answer (S6 T16)", () => {
    const REQUESTER: ReplySession = REQUESTER_SESSION;
    const STAFF: ReplySession = STAFF_SESSION;
    const ADMIN: ReplySession = ADMIN_SESSION;
    const at = (iso: string) => new Date(`${iso}+07:00`);
    let s1: TestPerson;
    let s2: TestPerson;
    let a1: TestPerson;

    beforeEach(async () => {
        s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
        s2 = await createPerson(PREFIX, "s2", { name: "S2", keys: { it_staff: true } });
        a1 = await createPerson(PREFIX, "a1", { name: "A1", keys: { it_admin: true } });
    });

    const state = (number: number) => prisma.ticket.findUniqueOrThrow({ where: { number } });
    const changeTypes = async (number: number) => (await prisma.ticketChange.findMany({ where: { ticket_number: number }, orderBy: { version: "asc" } })).map((row) => row.type);
    /** A waiting ticket: target, wait start, and the assignee are explicit so each case states its own time line. */
    const waiting = (target: string, since: string, overrides: Parameters<typeof insertTicket>[2] = {}) =>
        insertTicket(rina, category, {
            status: "waiting_requester", assignee_id: s1.person.id, version: 4, target_at: at(target), waiting_since: at(since), ...overrides,
        });

    test("AC26: S1 replies on an assigned in_progress ticket with a PDF: sender_role it_staff, the file is stored, the status stays, the first response is set", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });
        const now = at("2027-01-11T10:00:00");

        const result = await postReply(s1.sub, ticket.number, input(3, { body: "Sedang dicek" }), [upload("a.pdf", pdfBytes())], STAFF, now);

        expect(result).toMatchObject({ body: "Sedang dicek", sender: { name: "S1" }, sender_role: "it_staff", kind: "reply", replayed: false, removable: false });
        expect(result.attachments).toHaveLength(1);
        expect(await state(ticket.number)).toMatchObject({ status: "in_progress", version: 4, first_responded_at: now });
        expect(await changeTypes(ticket.number)).toEqual(["created", "replied"]);
    });

    test("AC27: A1 replies on an unassigned new ticket as it_admin; S1 gets 404 on it", async () => {
        const ticket = await insertTicket(rina, category);

        expect(await refused(postReply(s1.sub, ticket.number, input(1), [], STAFF))).toMatchObject({ statusCode: 404 });
        const result = await postReply(a1.sub, ticket.number, input(1), [], ADMIN);

        expect(result.sender_role).toBe("it_admin");
    });

    test("another IT Staff gets 404, Rina of another Requester gets 404, and a session with no key gets 403", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });

        expect(await refused(postReply(s2.sub, ticket.number, input(3), [], STAFF))).toMatchObject({ statusCode: 404 });
        expect(await refused(postReply(dani.sub, ticket.number, input(3), [], REQUESTER))).toMatchObject({ statusCode: 404 });
        expect(await refused(postReply(rina.sub, ticket.number, input(3), [], sessionOf([])))).toMatchObject({ statusCode: 403 });
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("BR3: the reply scope is the reply keys, not the read keys: read-all with reply-assigned gets 404 on a ticket of another assignee", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });
        const readsAllRepliesAssigned = sessionOf(["ticketing:ticket:read-all", "ticketing:ticket:reply-assigned"]);

        expect(await refused(postReply(s2.sub, ticket.number, input(3), [], readsAllRepliesAssigned))).toMatchObject({ statusCode: 404 });
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("AC28: S1 and A1 get 409 on a %s ticket and no reply exists", async (status) => {
        const extra = status === "resolved" || status === "closed" ? { resolved_at: at("2027-01-11T10:00:00"), close_allowed_at: at("2027-01-18T10:00:00") } : {};
        const ticket = await insertTicket(rina, category, { status, assignee_id: s1.person.id, version: 3, ...extra });

        expect(await refused(postReply(s1.sub, ticket.number, input(3), [], STAFF))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await refused(postReply(a1.sub, ticket.number, input(3), [], ADMIN))).toMatchObject({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });
        expect(await prisma.ticketReply.count()).toBe(0);
    });

    test("AC29: Rina replies in in_progress: 200, the status stays; in resolved: 409", async () => {
        const live = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });
        const resolved = await insertTicket(rina, category, { status: "resolved", assignee_id: s1.person.id, version: 3 });

        const result = await postReply(rina.sub, live.number, input(3), [], REQUESTER);

        expect(result.sender_role).toBe("requester");
        expect(await state(live.number)).toMatchObject({ status: "in_progress", version: 4 });
        expect(await changeTypes(live.number)).toEqual(["created", "replied"]);
        expect(await refused(postReply(rina.sub, resolved.number, input(3), [], REQUESTER))).toMatchObject({ statusCode: 409 });
    });

    test("AC30, AC32: Rina answers on waiting_requester: in_progress, waiting_since null, one `answered` row, the target moves by the wait (48 h)", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");

        const result = await postReply(rina.sub, ticket.number, input(4, { body: "Ini fotonya" }), [], REQUESTER, at("2027-01-13T10:00:00"));

        expect(result).toMatchObject({ body: "Ini fotonya", sender_role: "requester", replayed: false });
        expect(await state(ticket.number)).toMatchObject({ status: "in_progress", version: 5, waiting_since: null, target_at: at("2027-01-14T18:00:00") });
        expect(await changeTypes(ticket.number)).toEqual(["created", "answered"]);
        const row = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "answered" } });
        expect(row).toMatchObject({
            actor_id: rina.person.id, version: 5, before: { status: "waiting_requester", target_at: at("2027-01-12T18:00:00").toISOString() },
            after: { status: "in_progress", target_at: at("2027-01-14T18:00:00").toISOString(), attachments: 0 },
        });
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number, kind: "reply" } })).toBe(1);
    });

    test("AC90, BR33: targets 09.00 and 17.00 and an answer after two hours move only the finish to 19.00; the planned start and the first response stay", async () => {
        const ticket = await waiting("2027-01-11T17:00:00", "2027-01-11T10:00:00", {
            planned_start_at: at("2027-01-11T09:00:00"), first_responded_at: at("2027-01-11T09:30:00"),
        });

        await postReply(rina.sub, ticket.number, input(4, { body: "Ini fotonya" }), [], REQUESTER, at("2027-01-11T12:00:00"));

        expect(await state(ticket.number)).toMatchObject({
            status: "in_progress", target_at: at("2027-01-11T19:00:00"), planned_start_at: at("2027-01-11T09:00:00"), first_responded_at: at("2027-01-11T09:30:00"),
        });
        const row = await prisma.ticketChange.findFirstOrThrow({ where: { ticket_number: ticket.number, type: "answered" } });
        expect(row.after).not.toHaveProperty("planned_start_at");
        expect(row.before).not.toHaveProperty("planned_start_at");
    });

    test("AC31: S1 and A1 reply on waiting_requester: the status and the waiting time do not change, `replied` rows", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");

        await postReply(s1.sub, ticket.number, input(4), [], STAFF, at("2027-01-11T12:00:00"));
        await postReply(a1.sub, ticket.number, input(5), [], ADMIN, at("2027-01-11T13:00:00"));

        expect(await state(ticket.number)).toMatchObject({ status: "waiting_requester", version: 6, waiting_since: at("2027-01-11T10:00:00"), target_at: at("2027-01-12T18:00:00") });
        expect(await changeTypes(ticket.number)).toEqual(["created", "replied", "replied"]);
    });

    test("AC33: a wait of 24 h from Fri 15 Jan 16.00 moves to Mon 18 Jan 16.00, and to Tue 19 Jan 16.00 with the holiday Mon 18 Jan", async () => {
        const plain = await waiting("2027-01-15T16:00:00", "2027-01-14T10:00:00");
        await postReply(rina.sub, plain.number, input(4), [], REQUESTER, at("2027-01-15T10:00:00"));
        expect((await state(plain.number)).target_at).toEqual(at("2027-01-18T16:00:00"));

        await prisma.holiday.create({ data: { date: new Date("2027-01-18"), name: `${PREFIX}holiday` } });
        try {
            const withHoliday = await waiting("2027-01-15T16:00:00", "2027-01-14T10:00:00");
            await postReply(rina.sub, withHoliday.number, input(4), [], REQUESTER, at("2027-01-15T10:00:00"));
            expect((await state(withHoliday.number)).target_at).toEqual(at("2027-01-19T16:00:00"));
        } finally {
            await prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });
        }
    });

    test("AC34: two waits in a row: Thu 21 Jan 10.00 after the first answer and Mon 25 Jan 10.00 after the second", async () => {
        const ticket = await waiting("2027-01-20T10:00:00", "2027-01-11T10:00:00");
        await postReply(rina.sub, ticket.number, input(4), [], REQUESTER, at("2027-01-12T10:00:00"));
        expect((await state(ticket.number)).target_at).toEqual(at("2027-01-21T10:00:00"));
        await prisma.ticket.update({ where: { number: ticket.number }, data: { status: "waiting_requester", waiting_since: at("2027-01-13T10:00:00"), version: { increment: 1 } } });

        await postReply(rina.sub, ticket.number, input(6), [], REQUESTER, at("2027-01-16T10:00:00"));

        expect((await state(ticket.number)).target_at).toEqual(at("2027-01-25T10:00:00"));
    });

    test("AC35, AB18: the weekday is that of Asia/Jakarta: a Friday 00.30 WIB target and a 24 h wait give Monday 18 Jan 00.30 WIB", async () => {
        const ticket = await insertTicket(rina, category, {
            status: "waiting_requester", assignee_id: s1.person.id, version: 4,
            target_at: new Date("2027-01-14T17:30:00Z"), waiting_since: new Date("2027-01-14T17:30:00Z"),
        });

        await postReply(rina.sub, ticket.number, input(4), [], REQUESTER, new Date("2027-01-15T17:30:00Z"));

        expect((await state(ticket.number)).target_at).toEqual(new Date("2027-01-17T17:30:00Z"));
    });

    test("AC36: a reassign during the wait keeps `waiting_since`, so the answer moves the target by the whole wait", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");
        await reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, version: 4 }, ADMIN_SESSION, at("2027-01-12T09:00:00"));
        expect((await state(ticket.number)).waiting_since).toEqual(at("2027-01-11T10:00:00"));

        await postReply(rina.sub, ticket.number, input(5), [], REQUESTER, at("2027-01-13T10:00:00"));

        expect((await state(ticket.number)).target_at).toEqual(at("2027-01-14T18:00:00"));
    });

    test("AC42: the first IT reply sets `first_responded_at`; a Requester reply never does", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });

        await postReply(rina.sub, ticket.number, input(3), [], REQUESTER, at("2027-01-11T09:00:00"));
        expect((await state(ticket.number)).first_responded_at).toBeNull();
        await postReply(s1.sub, ticket.number, input(4), [], STAFF, at("2027-01-11T10:00:00"));
        await postReply(a1.sub, ticket.number, input(5), [], ADMIN, at("2027-01-11T11:00:00"));

        expect((await state(ticket.number)).first_responded_at).toEqual(at("2027-01-11T10:00:00"));
    });

    test("AC63: an answer and a reassign on one version at the same moment give one 200 and one 409", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");

        const results = await raceOnHeldLock(ticket.number, 2, () => [
            postReply(rina.sub, ticket.number, input(4), [], REQUESTER, at("2027-01-13T10:00:00")),
            reassignTicket(a1.sub, ticket.number, { assignee_id: s2.person.id, version: 4 }, ADMIN_SESSION, at("2027-01-13T10:00:00")),
        ]);

        expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((item) => item.status === "rejected")).toMatchObject([{ reason: { statusCode: 409, code: "STALE_VERSION" } }]);
    });

    test("AC64: a forced failure of the answer leaves the status, the wait, and the target, and no reply", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");

        await refused(withFailingChangeInsert(() => postReply(rina.sub, ticket.number, input(4), [], REQUESTER, at("2027-01-13T10:00:00"))));

        expect(await state(ticket.number)).toMatchObject({ status: "waiting_requester", version: 4, waiting_since: at("2027-01-11T10:00:00"), target_at: at("2027-01-12T18:00:00") });
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(0);
    });

    test("AC67: the S3 replay holds for an IT sender: the same key and body give 200 `replayed: true` and no second reply", async () => {
        const ticket = await insertTicket(rina, category, { status: "in_progress", assignee_id: s1.person.id, version: 3 });
        const body = input(3, { body: "Sedang dicek" });

        const first = await postReply(s1.sub, ticket.number, body, [], STAFF);
        const second = await postReply(s1.sub, ticket.number, body, [], STAFF);

        expect([first.replayed, second.replayed]).toEqual([false, true]);
        expect(second.id).toBe(first.id);
        expect(await prisma.ticketReply.count({ where: { ticket_number: ticket.number } })).toBe(1);
    });

    test("the replay of an answer that moved the ticket never gives 409", async () => {
        const ticket = await waiting("2027-01-12T18:00:00", "2027-01-11T10:00:00");
        const body = input(4);
        const first = await postReply(rina.sub, ticket.number, body, [], REQUESTER, at("2027-01-13T10:00:00"));

        const retry = await postReply(rina.sub, ticket.number, body, [], REQUESTER, at("2027-01-13T10:05:00"));

        expect([first.replayed, retry.replayed]).toEqual([false, true]);
        expect((await state(ticket.number)).target_at).toEqual(at("2027-01-14T18:00:00"));
        expect(await changeTypes(ticket.number)).toEqual(["created", "answered"]);
    });
});
