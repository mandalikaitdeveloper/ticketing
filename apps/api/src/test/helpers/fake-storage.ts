import { spyOn } from "bun:test";
import { StorageError } from "../../lib/errors.js";
import * as s3Lib from "../../lib/s3.js";

/**
 * In-memory double of the storage helper (T9, N6, N9). Every test of S3 and S6 uses it: no test calls a bucket.
 * It replaces `putObject`, `deleteObject`, `listObjects`, and `presignGetUrl` of `src/lib/s3.ts` with `spyOn`, so a service
 * that imports the helper by name uses the double. Call `restore()` in `afterEach` or `finally`.
 * One switch for each failure: the test sets it, runs the service, and clears it.
 */
export type FakeObject = { bytes: Uint8Array; contentType: string; lastModified: Date };

export type FakeStorage = {
    objects: Map<string, FakeObject>;
    /** Keys of every `putObject` call that reached the double, in order (also a failed one is not listed). */
    puts: string[];
    /** Keys of every `deleteObject` call, in order. A failed call is listed too. */
    deletes: string[];
    presigns: Parameters<typeof s3Lib.presignGetUrl>[0][];
    /** Every put fails with a StorageError. */
    failPut: boolean;
    /** The put with this 1-based number (counted over all calls since the install) fails. `null` is off. */
    failPutAt: number | null;
    failDelete: boolean;
    failList: boolean;
    /** Number of `listObjects` calls that reached the double. */
    listCalls: number;
    /** A delay before each delete resolves, in milliseconds. It makes the concurrency of the callers visible. */
    deleteDelayMs: number;
    /** The most deletes that ran at the same time since the install. */
    maxInFlightDeletes: number;
    /** Runs at the start of every put and delete. A test uses it to look at the database at the moment of a storage call. */
    onCall: ((operation: "put" | "delete", key: string) => Promise<void>) | null;
    /** A delay before each put resolves, in milliseconds. It lets a test hold an upload open. */
    putDelayMs: number;
    /** Make an object older, for the sweep (an object under 1 day old is never touched). */
    setAge(key: string, ageMs: number): void;
    restore(): void;
};

const storageFailure = () => new StorageError("Penyimpanan berkas gagal");

export function installFakeStorage(): FakeStorage {
    let putCalls = 0;
    let inFlightDeletes = 0;
    const fake: FakeStorage = {
        objects: new Map(),
        puts: [],
        deletes: [],
        presigns: [],
        failPut: false,
        failPutAt: null,
        failDelete: false,
        failList: false,
        listCalls: 0,
        deleteDelayMs: 0,
        maxInFlightDeletes: 0,
        onCall: null,
        putDelayMs: 0,
        setAge(key, ageMs) {
            const found = fake.objects.get(key);
            if (!found) throw new Error(`fake storage has no object ${key}`);
            found.lastModified = new Date(Date.now() - ageMs);
        },
        restore() {
            for (const spy of spies) spy.mockRestore();
        },
    };

    const spies = [
        spyOn(s3Lib, "putObject").mockImplementation(async (key, bytes, contentType) => {
            putCalls += 1;
            await fake.onCall?.("put", key);
            if (fake.putDelayMs > 0) await Bun.sleep(fake.putDelayMs);
            if (fake.failPut || fake.failPutAt === putCalls) throw storageFailure();
            fake.puts.push(key);
            fake.objects.set(key, { bytes: new Uint8Array(bytes), contentType, lastModified: new Date() });
        }),
        spyOn(s3Lib, "deleteObject").mockImplementation(async (key) => {
            fake.deletes.push(key);
            await fake.onCall?.("delete", key);
            inFlightDeletes += 1;
            fake.maxInFlightDeletes = Math.max(fake.maxInFlightDeletes, inFlightDeletes);
            try {
                if (fake.deleteDelayMs > 0) await Bun.sleep(fake.deleteDelayMs);
                if (fake.failDelete) throw storageFailure();
                // A delete of a missing object is a success, as in S3.
                fake.objects.delete(key);
            } finally {
                inFlightDeletes -= 1;
            }
        }),
        spyOn(s3Lib, "listObjects").mockImplementation(async ({ prefix, pageSize, cursor }) => {
            fake.listCalls += 1;
            if (fake.failList) throw storageFailure();
            // Keys come in binary order, as ListObjectsV2 does. The cursor is the last key of the previous page.
            const keys = [...fake.objects.keys()].filter((key) => key.startsWith(prefix)).sort();
            const rest = cursor === undefined ? keys : keys.filter((key) => key > cursor);
            const page = rest.slice(0, pageSize);
            const last = page[page.length - 1];
            return {
                objects: page.map((key) => ({ key, last_modified: fake.objects.get(key)!.lastModified })),
                next_cursor: rest.length > pageSize && last !== undefined ? last : null,
            };
        }),
        spyOn(s3Lib, "presignGetUrl").mockImplementation(async (input) => {
            fake.presigns.push(input);
            const ttl = input.ttlSec ?? 300;
            return { url: `https://fake-storage.test/${input.key}?X-Amz-Expires=${ttl}&X-Amz-Signature=fake`, expires_at: new Date(Date.now() + ttl * 1000) };
        }),
    ];
    return fake;
}
