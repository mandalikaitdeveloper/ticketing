import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";
import prisma from "../../config/prisma.js";
import { fileStart } from "../helpers/scope.js";
const FILE_START = fileStart();
import { ATTACHMENT_KEY_PREFIX } from "../../lib/document-file.js";
import { fileHashPart } from "../../lib/idempotency.js";
import { logger } from "../../lib/logger.js";
import { ResponseTicketCreateSchema } from "../../modules/application/ticket/ticket.schema.js";
import { createTicket as createTicketAs } from "../../modules/application/ticket/ticket.service.js";
import { createRequestHash } from "../../modules/application/ticket/ticket.utils.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import {
    cleanupTickets, REQUESTER_SESSION, createBody, createPerson, docxBytes, exeBytes, gifBytes, idleTransactions, lockWaiters, pdfBytes, pngBytes, seedCategory, txtBytes,
    upload, waitUntil, withFailingChangeInsert, type TestPerson,
} from "./ticket.fixture.js";

// T13: create with files (S3 N2), with the fake storage and the real database. Fixture prefix `tcf-`.
const PREFIX = "tcf-";

/** Every actor of this file is a Requester: the call passes the Requester session. */
const createTicket = (sub: string, input: Parameters<typeof createTicketAs>[1], files: Parameters<typeof createTicketAs>[3] = []) =>
    createTicketAs(sub, input, REQUESTER_SESSION, files);

let rina: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
});

const tickets = () => prisma.ticket.count({ where: { requester_id: rina.person.id } });
const attachmentRows = () => prisma.ticketAttachment.findMany({ orderBy: { position: "asc" } });
const refused = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

describe("create with files: the happy path (AC28, AC32, AC40, AB3)", () => {
    test("AC28: two files give two rows at positions 1 and 2, each object put once, and the answer lists them in the shared schema", async () => {
        const body = createBody(category.id);

        const result = await createTicket(rina.sub, body, [upload("foto.png", pngBytes(100)), upload("scan.pdf", pdfBytes(200))]);

        expect(ResponseTicketCreateSchema.safeParse(result).success).toBe(true);
        expect(result.replayed).toBe(false);
        expect(result.attachments.map((item) => [item.kind, item.original_name, item.size_bytes])).toEqual([["png", "foto.png", 100], ["pdf", "scan.pdf", 200]]);
        const rows = await attachmentRows();
        expect(rows.map((row) => [row.position, row.reply_id, row.ticket_number, row.kind])).toEqual([[1, null, result.number, "png"], [2, null, result.number, "pdf"]]);
        expect(fake.puts).toHaveLength(2);
        expect(new Set(fake.puts).size).toBe(2);
        expect([...fake.objects.keys()].sort()).toEqual(rows.map((row) => row.object_key).sort());
        expect(JSON.stringify(result)).not.toContain("object_key");
        expect(JSON.stringify(result)).not.toContain("ticket-attachments/");
    });

    test("AC68: a create file stores the requester as uploader", async () => {
        await createTicket(rina.sub, createBody(category.id), [upload("scan.pdf", pdfBytes(200))]);

        const [row] = await attachmentRows();
        expect(row?.uploader_id).toBe(rina.person.id);
    });

    test("a create with no file works as in S2: no row, no put", async () => {
        const result = await createTicket(rina.sub, createBody(category.id));

        expect(result.attachments).toEqual([]);
        expect(fake.puts).toEqual([]);
        expect(await attachmentRows()).toHaveLength(0);
    });

    test("AC32: the key is random and never holds the name, and the name is cleaned", async () => {
        const result = await createTicket(rina.sub, createBody(category.id), [upload("../../etc/rahasia penting.png", pngBytes())]);

        const [row] = await attachmentRows();
        expect(row?.original_name).toBe("rahasia penting.png");
        expect(row?.object_key).toMatch(new RegExp(`^${ATTACHMENT_KEY_PREFIX}[0-9a-f-]{36}\\.png$`));
        expect(row?.object_key).not.toContain("rahasia");
        expect(result.attachments[0]?.original_name).toBe("rahasia penting.png");
        expect(fake.objects.get(row?.object_key ?? "")?.contentType).toBe("image/png");
    });

    test("AC40: a name with markup is stored as text", async () => {
        const name = "<img src=x onerror=alert(1)>.png";

        const result = await createTicket(rina.sub, createBody(category.id), [upload(name, pngBytes())]);

        expect(result.attachments[0]?.original_name).toBe(name);
        expect((await attachmentRows())[0]?.original_name).toBe(name);
    });

    test("AB3: a PNG and a TXT file are stored with the type of their content (a PNG named virus.pdf is refused, AC67)", async () => {
        const result = await createTicket(rina.sub, createBody(category.id), [upload("foto.png", pngBytes()), upload("log.txt", txtBytes())]);

        expect(result.attachments.map((item) => item.kind)).toEqual(["png", "txt"]);
        const types = [...fake.objects.values()].map((object) => object.contentType).sort();
        expect(types).toEqual(["image/png", "text/plain; charset=utf-8"]);
    });
});

describe("create with files: refusals send no object (AC22, AC24, AC25, AC26, AC27, AC31)", () => {
    test("AC31: a PNG and virus.pdf with the bytes of an .exe: 422 on the second file, no ticket, no row, no object put; a new key after the fix creates the ticket", async () => {
        const failure = await refused(createTicket(rina.sub, createBody(category.id), [upload("foto.png", pngBytes()), upload("virus.pdf", exeBytes())]));

        expect(failure).toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });
        expect(JSON.stringify((failure as { details: unknown }).details)).toContain('"files",1');
        expect(await tickets()).toBe(0);
        expect(await attachmentRows()).toHaveLength(0);
        expect(fake.puts).toEqual([]);

        const fixed = await createTicket(rina.sub, createBody(category.id), [upload("foto.png", pngBytes())]);
        expect(fixed.attachments).toHaveLength(1);
        expect(fake.puts).toHaveLength(1);
    });

    test.each([
        ["an .exe named .pdf", () => upload("virus.pdf", exeBytes())],
        ["a GIF", () => upload("anim.gif", gifBytes())],
        ["a DOCX", () => upload("surat.docx", docxBytes())],
    ])("AC22, AC24: %s gives 422 and nothing is stored", async (_label, file) => {
        const failure = await refused(createTicket(rina.sub, createBody(category.id), [file()]));

        expect(failure).toMatchObject({ statusCode: 422 });
        expect(await tickets()).toBe(0);
        expect(fake.puts).toEqual([]);
    });

    test("AC25: 4 files give 422 with the reason on the count, nothing stored", async () => {
        const four = [1, 2, 3, 4].map((index) => upload(`f${index}.png`, pngBytes()));

        const failure = await refused(createTicket(rina.sub, createBody(category.id), four));

        expect(failure).toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });
        expect(JSON.stringify((failure as { details: unknown }).details)).toContain('"files"');
        expect(await tickets()).toBe(0);
        expect(fake.puts).toEqual([]);
    });

    test("AC25: 3 files pass", async () => {
        const three = [1, 2, 3].map((index) => upload(`f${index}.png`, pngBytes()));

        const result = await createTicket(rina.sub, createBody(category.id), three);

        expect(result.attachments).toHaveLength(3);
    });

    test("AC26: 5,242,880 bytes pass, 5,242,881 give 413 with nothing stored", async () => {
        const ok = await createTicket(rina.sub, createBody(category.id), [upload("besar.pdf", pdfBytes(5_242_880))]);
        expect(ok.attachments[0]?.size_bytes).toBe(5_242_880);
        fake.puts.length = 0;

        const failure = await refused(createTicket(rina.sub, createBody(category.id), [upload("terlalu.pdf", pdfBytes(5_242_881))]));

        expect(failure).toMatchObject({ statusCode: 413, code: "PAYLOAD_TOO_LARGE" });
        expect(fake.puts).toEqual([]);
        expect(await tickets()).toBe(1);
    });

    test("AC27: a file of 0 bytes gives 422", async () => {
        const failure = await refused(createTicket(rina.sub, createBody(category.id), [upload("kosong.txt", new Uint8Array())]));

        expect(failure).toMatchObject({ statusCode: 422 });
        expect(await tickets()).toBe(0);
    });

    test("the S2 category rule still comes first: an unknown category with a valid file gives 422 and no put", async () => {
        const failure = await refused(createTicket(rina.sub, createBody(crypto.randomUUID()), [upload("foto.png", pngBytes())]));

        expect(failure).toMatchObject({ statusCode: 422 });
        expect(fake.puts).toEqual([]);
    });

    test("a refusal logs no file name", async () => {
        const warnSpy = spyOn(logger, "warn").mockImplementation((() => logger) as never);
        try {
            await refused(createTicket(rina.sub, createBody(category.id), [upload("rahasia-nama.pdf", exeBytes())]));

            expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("rahasia-nama");
        } finally {
            warnSpy.mockRestore();
        }
    });
});

describe("create with files: failure paths (AB12)", () => {
    test("a storage failure after the first object gives 502, deletes the stored object, and leaves no row", async () => {
        fake.failPutAt = 2;

        const failure = await refused(createTicket(rina.sub, createBody(category.id), [upload("a.png", pngBytes()), upload("b.png", pngBytes())]));

        expect(failure).toMatchObject({ statusCode: 502, code: "STORAGE_ERROR" });
        expect(fake.objects.size).toBe(0);
        expect(await tickets()).toBe(0);
        expect(await attachmentRows()).toHaveLength(0);
        expect(await prisma.storageCleanup.count()).toBe(0);
    });

    test("a forced insert failure deletes the objects and leaves no ticket and no file row (N9)", async () => {
        const failure = await withFailingChangeInsert(() =>
            refused(createTicket(rina.sub, createBody(category.id), [upload("a.png", pngBytes()), upload("b.pdf", pdfBytes())])));

        expect(failure).toBeDefined();
        expect(failure).not.toBeNull();
        expect(fake.puts).toHaveLength(2);
        expect(fake.objects.size).toBe(0);
        expect(await tickets()).toBe(0);
        expect(await attachmentRows()).toHaveLength(0);
    });

    test("a failing delete after a failed insert leaves one orphan_upload row for each key, with the key only", async () => {
        fake.failDelete = true;
        // A key ends in `<uuid>.png`. A UUID that ends in `a` once made the key contain the file name `a.png` (1 run in 16).
        // The UUID is fixed so that this case runs every time. The file name holds letters that cannot occur in a hex key.
        const originalName = "foto-asli-rahasia.png";
        const uuid = spyOn(crypto, "randomUUID").mockReturnValue("a3444fe5-7876-44b1-8980-19d7dc04258a");

        try {
            await withFailingChangeInsert(() => refused(createTicket(rina.sub, createBody(category.id), [upload(originalName, pngBytes())])));
        } finally {
            uuid.mockRestore();
        }

        const rows = await prisma.storageCleanup.findMany();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ reason: "orphan_upload", object_key: fake.puts[0], attempts: 0 });
        expect(JSON.stringify(rows)).not.toContain(originalName);
        expect(JSON.stringify(rows)).not.toContain("rahasia");
    });

    test("no storage call runs inside the transaction (D03)", async () => {
        // At each storage call, count the sessions that sit inside a transaction. A call inside `$transaction` shows 1.
        const openAtCall: number[] = [];
        fake.onCall = async () => {
            openAtCall.push(await idleTransactions());
        };

        await createTicket(rina.sub, createBody(category.id), [upload("a.png", pngBytes())]);
        await withFailingChangeInsert(() => refused(createTicket(rina.sub, createBody(category.id), [upload("b.png", pngBytes())])));

        // Calls seen: the put of the first create, then the put and the delete of the failed create.
        expect(openAtCall).toHaveLength(3);
        expect(openAtCall.every((open) => open === 0)).toBe(true);
    });

    test("the probe sees a storage call that runs inside a transaction (the test can fail)", async () => {
        const open: number[] = [];
        fake.onCall = async () => {
            open.push(await idleTransactions());
        };

        await prisma.$transaction(async (tx) => {
            await tx.person.count();
            await import("../../lib/s3.js").then((s3) => s3.putObject("ticket-attachments/probe.png", new Uint8Array([1]), "image/png"));
            await tx.person.count();
        });

        expect(open).toEqual([1]);
    });
});

describe("create with files: replay and race (AC15, AC16, AB5)", () => {
    test("AC15: a replay with the same files gives 200, the same ticket, one row set, and no second set of objects", async () => {
        const body = createBody(category.id);
        const files = () => [upload("a.png", pngBytes(80)), upload("b.pdf", pdfBytes(90))];
        const first = await createTicket(rina.sub, body, files());

        const again = await createTicket(rina.sub, body, files());

        expect(again).toMatchObject({ replayed: true, number: first.number });
        expect(again.attachments.map((item) => item.original_name)).toEqual(["a.png", "b.pdf"]);
        expect(fake.puts).toHaveLength(2);
        expect(await attachmentRows()).toHaveLength(2);
        expect(await tickets()).toBe(1);
    });

    test("AC16: another file set, another file name, one changed byte, another order, or no file gives 409 with no object put", async () => {
        const body = createBody(category.id);
        await createTicket(rina.sub, body, [upload("a.png", pngBytes(80)), upload("b.pdf", pdfBytes(90))]);
        fake.puts.length = 0;
        const changedByte = pngBytes(80);
        changedByte[70] = 0x02;

        const variants = [
            [upload("a.png", pngBytes(80))],
            [upload("b.pdf", pdfBytes(90)), upload("a.png", pngBytes(80))],
            [upload("renamed.png", pngBytes(80)), upload("b.pdf", pdfBytes(90))],
            [upload("a.png", changedByte), upload("b.pdf", pdfBytes(90))],
            [],
        ];
        for (const files of variants) {
            const failure = await refused(createTicket(rina.sub, body, files));
            expect(failure).toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
        }
        expect(fake.puts).toEqual([]);
        expect(await tickets()).toBe(1);
    });

    test("AC15: a replay of a create with no file stays 200, as in S2", async () => {
        const plain = createBody(category.id);
        const first = await createTicket(rina.sub, plain);

        const again = await createTicket(rina.sub, plain);

        expect(again).toMatchObject({ replayed: true, number: first.number });
    });

    test("AB5: a lost race (P2002) gives 200 for the same files, and the loser deletes the objects it put (held insert, N9)", async () => {
        const body = createBody(category.id);
        const files = [upload("a.png", pngBytes(80))];
        const hash = createRequestHash(
            { title: body.title, type: body.type, category_id: body.category_id, description: body.description },
            files.map((file) => fileHashPart(file.name, file.bytes)),
        );
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            await other.query("BEGIN");
            const { rows } = await other.query<{ number: number }>(
                `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, now()) RETURNING number`,
                [rina.person.id, category.id, body.type, body.title, body.description, body.idempotency_key, hash],
            );
            await other.query(
                `INSERT INTO ticket_changes (ticket_number, type, version, actor_id, before, after) VALUES ($1, 'created', 1, $2, NULL, '{"status":"new"}'::jsonb)`,
                [rows[0]!.number, rina.person.id],
            );
            const pending = createTicket(rina.sub, body, files).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await other.query("COMMIT");
            const outcome = await pending;

            expect(outcome).toHaveProperty("value");
            expect((outcome as { value: { replayed: boolean; number: number } }).value).toMatchObject({ replayed: true, number: rows[0]!.number });
            expect(fake.puts).toHaveLength(1);
            expect(fake.objects.size).toBe(0);
            expect(await tickets()).toBe(1);
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    });

    test("AB5: a lost race with another file set gives 409 and the loser deletes its objects", async () => {
        const body = createBody(category.id);
        const other = new Client({ connectionString: env.DATABASE_URL });
        await other.connect();
        try {
            await other.query("BEGIN");
            await other.query(
                `INSERT INTO tickets (requester_id, category_id, type, title, description, idempotency_key, request_hash, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
                [rina.person.id, category.id, body.type, body.title, body.description, body.idempotency_key, createRequestHash({ ...body })],
            );
            const pending = createTicket(rina.sub, body, [upload("a.png", pngBytes(80))]).then((value) => ({ value }), (error: unknown) => ({ error }));
            await waitUntil(async () => (await lockWaiters()) > 0);
            await other.query("COMMIT");

            expect(await pending).toMatchObject({ error: { statusCode: 409, code: "IDEMPOTENCY_CONFLICT" } });
            expect(fake.objects.size).toBe(0);
        } finally {
            await other.query("ROLLBACK").catch(() => undefined);
            await other.end();
        }
    });

    test("AB5: two parallel calls with the same key and files leave one ticket and the objects of the winner only", async () => {
        const body = createBody(category.id);
        const files = () => [upload("a.png", pngBytes(80)), upload("b.png", pngBytes(81))];

        const results = await Promise.allSettled([createTicket(rina.sub, body, files()), createTicket(rina.sub, body, files())]);

        expect(results.every((result) => result.status === "fulfilled")).toBe(true);
        expect(await tickets()).toBe(1);
        expect(await attachmentRows()).toHaveLength(2);
        expect(fake.objects.size).toBe(2);
    });
});
