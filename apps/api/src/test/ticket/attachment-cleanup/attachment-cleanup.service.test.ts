import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import { ATTACHMENT_KEY_PREFIX } from "../../../lib/document-file.js";
import { logger } from "../../../lib/logger.js";
import { runCleanupRetry, sweepStorage } from "../../../modules/application/ticket/attachment-cleanup/attachment-cleanup.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { cleanupTickets, createPerson, insertAttachment, insertTicket, seedCategory } from "../ticket.fixture.js";

// T12, AC64, AC65, AB12, AB13: the retry run and the sweep, with the fake storage and the real database.
const PREFIX = "tac-";
const KEY_PREFIX = `${ATTACHMENT_KEY_PREFIX}${PREFIX}`;
const DAY_MS = 86_400_000;

let fake: FakeStorage;
const key = (name: string) => `${KEY_PREFIX}${name}.png`;
const put = (name: string) => fake.objects.set(key(name), { bytes: new Uint8Array([1]), contentType: "image/png", lastModified: new Date() });
const rowOf = (name: string) => prisma.storageCleanup.findUnique({ where: { object_key: key(name) } });
const addRow = (name: string, overrides: { attempts?: number; created_at?: Date } = {}) =>
    prisma.storageCleanup.create({ data: { object_key: key(name), reason: "deleted_item", ...overrides } });

beforeEach(() => {
    fake = installFakeStorage();
});
afterEach(async () => {
    fake.restore();
    await prisma.storageCleanup.deleteMany({ where: { object_key: { startsWith: KEY_PREFIX } } });
    await cleanupTickets(PREFIX);
});

describe("runCleanupRetry (AC64)", () => {
    test("a working storage deletes the object and then the row", async () => {
        put("a");
        await addRow("a");

        const result = await runCleanupRetry();

        expect(result).toEqual({ processed: 1, deleted: 1, failed: 0, exhausted: 0 });
        expect(fake.objects.has(key("a"))).toBe(false);
        expect(await rowOf("a")).toBeNull();
    });

    test("a row of an object that is already gone is deleted too (a delete of a missing object is a success)", async () => {
        await addRow("gone");

        await runCleanupRetry();

        expect(await rowOf("gone")).toBeNull();
    });

    test("a failing storage adds 1 to attempts, sets last_error, and keeps the row with the key only", async () => {
        put("b");
        await addRow("b");
        fake.failDelete = true;

        const first = await runCleanupRetry();
        const second = await runCleanupRetry();

        expect(first).toMatchObject({ failed: 1, deleted: 0 });
        expect(second).toMatchObject({ failed: 1 });
        const row = await rowOf("b");
        expect(row).toMatchObject({ attempts: 2, reason: "deleted_item" });
        expect(row?.last_error).toBeString();
        expect(row?.last_error).not.toContain("http");
        expect(Object.keys(row ?? {}).sort()).toEqual(["attempts", "created_at", "id", "last_error", "object_key", "reason"]);
        expect(fake.objects.has(key("b"))).toBe(true);
    });

    test("at 10 attempts the run logs an error with the key and keeps the row; a row at 10 is not read again", async () => {
        put("c");
        await addRow("c", { attempts: 9 });
        fake.failDelete = true;
        const errorSpy = spyOn(logger, "error").mockImplementation((() => logger) as never);
        try {
            const result = await runCleanupRetry();
            expect(result).toMatchObject({ failed: 1, exhausted: 1 });
            expect((await rowOf("c"))?.attempts).toBe(10);
            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(JSON.stringify(errorSpy.mock.calls[0])).toContain(key("c"));

            fake.deletes.length = 0;
            fake.failDelete = false;
            const again = await runCleanupRetry();

            expect(again.processed).toBe(0);
            expect(fake.deletes).toEqual([]);
            expect((await rowOf("c"))?.attempts).toBe(10);
        } finally {
            errorSpy.mockRestore();
        }
    });

    test("one run reads at most 100 rows, oldest first", async () => {
        const base = Date.now() - 10 * DAY_MS;
        const names = Array.from({ length: 120 }, (_, index) => `row-${String(index).padStart(3, "0")}`);
        await prisma.storageCleanup.createMany({
            data: names.map((name, index) => ({ object_key: key(name), reason: "orphan_upload" as const, created_at: new Date(base + index * 1000) })),
        });

        const result = await runCleanupRetry();

        expect(result.processed).toBe(100);
        const left = await prisma.storageCleanup.findMany({ where: { object_key: { startsWith: KEY_PREFIX } }, select: { object_key: true } });
        expect(left.map((row) => row.object_key).sort()).toEqual(names.slice(100).map(key));
    });

    // D09 (A18): the row writes are one statement for all rows, not one for each row. Count the statements that reach Postgres.
    const statementsOnCleanup = async (run: () => Promise<unknown>): Promise<string[]> => {
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: unknown, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...inner: unknown[]) => unknown).apply(this, args);
        } as typeof original);
        try {
            await run();
        } finally {
            spy.mockRestore();
        }
        return statements.filter((text) => text.includes("storage_cleanup"));
    };

    test("D09: 12 deleted objects take one read and one delete statement on `storage_cleanup`", async () => {
        for (let index = 0; index < 12; index += 1) {
            put(`bulk-${index}`);
            await addRow(`bulk-${index}`);
        }

        const statements = await statementsOnCleanup(() => runCleanupRetry());

        expect(statements).toHaveLength(2);
        expect(await prisma.storageCleanup.count({ where: { object_key: { startsWith: KEY_PREFIX } } })).toBe(0);
    });

    test("D09: 12 failed objects take one read and one update statement; each row counts 1 attempt with its error", async () => {
        for (let index = 0; index < 12; index += 1) {
            put(`bulk-${index}`);
            await addRow(`bulk-${index}`);
        }
        fake.failDelete = true;

        const statements = await statementsOnCleanup(() => runCleanupRetry());

        expect(statements).toHaveLength(2);
        const rows = await prisma.storageCleanup.findMany({ where: { object_key: { startsWith: KEY_PREFIX } } });
        expect(rows).toHaveLength(12);
        expect(rows.every((row) => row.attempts === 1 && typeof row.last_error === "string")).toBe(true);
    });

    test("deletes at most 5 objects at a time (C05)", async () => {
        for (let index = 0; index < 12; index += 1) {
            put(`slow-${index}`);
            await addRow(`slow-${index}`);
        }
        fake.deleteDelayMs = 20;

        await runCleanupRetry();

        expect(fake.deletes).toHaveLength(12);
        expect(fake.maxInFlightDeletes).toBe(5);
    });
});

describe("sweepStorage (AC65, AB12, AB13)", () => {
    const putOld = (name: string, ageMs = 2 * DAY_MS) => {
        put(name);
        fake.setAge(key(name), ageMs);
    };

    test("a key with no row gets one orphan_upload row; a key younger than 1 day, a key with an attachment row, and a key with an inventory row get none", async () => {
        const owner = await createPerson(PREFIX, "rina");
        const ticket = await insertTicket(owner, await seedCategory());
        putOld("orphan");
        putOld("young", DAY_MS / 2);
        putOld("attached");
        await insertAttachment(ticket, { objectKey: key("attached") });
        putOld("queued");
        await addRow("queued", { attempts: 3 });

        const result = await sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 10 });

        expect(result).toMatchObject({ next_cursor: null, inserted: 1 });
        expect(await rowOf("orphan")).toMatchObject({ reason: "orphan_upload", attempts: 0 });
        expect(await rowOf("young")).toBeNull();
        expect(await rowOf("attached")).toBeNull();
        expect(await rowOf("queued")).toMatchObject({ reason: "deleted_item", attempts: 3 });
    });

    test("a second sweep gives the same result and no second row (J03)", async () => {
        putOld("once");

        await sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 10 });
        const second = await sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 10 });

        expect(second.inserted).toBe(0);
        expect(await prisma.storageCleanup.count({ where: { object_key: key("once") } })).toBe(1);
    });

    test("2,500 old keys with 2 pages of 1,000 a job: two jobs check each key once, and the last job returns no cursor", async () => {
        const names = Array.from({ length: 2500 }, (_, index) => `many-${String(index).padStart(4, "0")}`);
        for (const name of names) putOld(name);

        const first = await sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 2 });
        const second = await sweepStorage(first.next_cursor ?? undefined, { pageSize: 1000, pagesPerJob: 2 });

        expect(first).toMatchObject({ keys: 2000, pages: 2, inserted: 2000 });
        expect(first.next_cursor).not.toBeNull();
        expect(second).toMatchObject({ keys: 500, pages: 1, inserted: 500, next_cursor: null });
        expect(await prisma.storageCleanup.count({ where: { object_key: { startsWith: `${KEY_PREFIX}many-` } } })).toBe(2500);
    });

    test("an orphan after a lost post leaves the storage: the sweep adds the row, the retry run deletes object and row (AB12, AB13)", async () => {
        putOld("lost");

        await sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 10 });
        await runCleanupRetry();

        expect(fake.objects.has(key("lost"))).toBe(false);
        expect(await rowOf("lost")).toBeNull();
    });

    test("a failed list gives the storage error and writes no row", async () => {
        putOld("x");
        fake.failList = true;

        await expect(sweepStorage(undefined, { pageSize: 1000, pagesPerJob: 10 })).rejects.toMatchObject({ code: "STORAGE_ERROR" });
        expect(await rowOf("x")).toBeNull();
    });
});
