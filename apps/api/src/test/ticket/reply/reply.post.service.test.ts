import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client } from "pg";
import { env } from "../../../config/env.js";
import prisma from "../../../config/prisma.js";
import { fileHashPart } from "../../../lib/idempotency.js";
import { logger } from "../../../lib/logger.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { ResponseTicketReplyCreateSchema } from "../../../modules/application/ticket/reply/reply.schema.js";
import { replyRequestHash } from "../../../modules/application/ticket/ticket.utils.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import {
    cleanupTickets, docxBytes, exeBytes, gifBytes, idleTransactions, insertTicket, jpgBytes, lockWaiters, pdfBytes, pngBytes, seedCategory,
    txtBytes, upload, waitUntil, withFailingChangeInsert, createPerson, type TestPerson,
} from "../ticket.fixture.js";

// T14: post a reply (AC1 to AC27, AC32, AC66, AB5, AB6, AB11 to AB13, AB27), fake storage, real database. Prefix `trp-`.
const PREFIX = "trp-";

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
    await prisma.storageCleanup.deleteMany();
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
