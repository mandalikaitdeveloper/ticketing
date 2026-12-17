import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { TICKET_ATTACHMENT_KIND_MAP } from "@ticketing/shared/ticket/ticket.schema";
import * as s3Lib from "../../lib/s3.js";
import { createStorage, type StorageConfig } from "../../lib/s3.js";
import { installFakeStorage } from "../helpers/fake-storage.js";

// T9, ADR 0014: the storage helper. Signing is offline. The wrappers run against a local Bun.serve stub that records requests.
// No test calls a real bucket (N6).

type Recorded = { method: string; path: string; search: URLSearchParams; headers: Headers; body: Uint8Array };

let stub: ReturnType<typeof Bun.serve>;
let requests: Recorded[] = [];
let respond: (request: Recorded) => Response = () => new Response(null, { status: 200 });

beforeAll(() => {
    stub = Bun.serve({
        port: 0,
        async fetch(request) {
            const url = new URL(request.url);
            const recorded: Recorded = {
                method: request.method, path: url.pathname, search: url.searchParams, headers: request.headers,
                body: new Uint8Array(await request.arrayBuffer()),
            };
            requests.push(recorded);
            return respond(recorded);
        },
    });
});
afterAll(() => stub.stop(true));
afterEach(() => {
    requests = [];
    respond = () => new Response(null, { status: 200 });
});

const config = (overrides: Partial<StorageConfig> = {}): StorageConfig => ({
    endpoint: `http://127.0.0.1:${stub.port}`, region: "us-east-1", bucket: "ticketing-attachments-test",
    accessKeyId: "AKIATESTTESTTEST", secretAccessKey: "secretsecretsecret", presignedTtlSec: 300, ...overrides,
});

const parse = (url: string) => new URL(url);

describe("presignGetUrl (AC37, AC54, AC58, AB8)", () => {
    const storage = () => createStorage(config());

    test.each(["pdf", "jpg", "png", "txt"] as const)("a %s link forces the type, the disposition, no-store, and the TTL", async (kind) => {
        const map = TICKET_ATTACHMENT_KIND_MAP[kind];
        const { url, expires_at } = await storage().presignGetUrl({
            key: `ticket-attachments/abc.${kind}`, contentType: map.content_type, disposition: map.disposition, filename: `scan.${kind}`,
        });

        const link = parse(url);
        expect(link.searchParams.get("X-Amz-Expires")).toBe("300");
        expect(link.searchParams.get("response-content-type")).toBe(map.content_type);
        expect(link.searchParams.get("response-cache-control")).toBe("private, no-store");
        const disposition = link.searchParams.get("response-content-disposition") ?? "";
        expect(disposition.startsWith(`${map.disposition};`)).toBe(true);
        expect(disposition).toContain(`filename="scan.${kind}"`);
        expect(disposition).toContain(`filename*=UTF-8''scan.${kind}`);
        expect(link.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
        expect(expires_at.getTime()).toBeGreaterThan(Date.now() + 290_000);
        expect(expires_at.getTime()).toBeLessThanOrEqual(Date.now() + 301_000);
    });

    test("the link names the bucket and the key in the path and holds no other address part", async () => {
        const { url } = await storage().presignGetUrl({ key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png" });

        expect(parse(url).pathname).toBe("/ticketing-attachments-test/ticket-attachments/abc.png");
        expect(parse(url).origin).toBe(`http://127.0.0.1:${stub.port}`);
    });

    test("a custom TTL reaches X-Amz-Expires", async () => {
        const { url } = await storage().presignGetUrl({ key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png", ttlSec: 60 });

        expect(parse(url).searchParams.get("X-Amz-Expires")).toBe("60");
    });

    test("a non-ASCII name keeps an ASCII fallback and an encoded filename*", async () => {
        const { url } = await storage().presignGetUrl({ key: "ticket-attachments/abc.pdf", contentType: "application/pdf", disposition: "inline", filename: "Laporan çöp é.pdf" });

        const disposition = parse(url).searchParams.get("response-content-disposition") ?? "";
        expect(disposition).toContain('filename="Laporan __p _.pdf"');
        expect(disposition).toContain("filename*=UTF-8''Laporan%20%C3%A7%C3%B6p%20%C3%A9.pdf");
        expect(/^[\x20-\x7e]*$/.test(disposition)).toBe(true);
    });

    test("CR, LF, a quote, and ../ in a name give no header split and no path change (AB8)", async () => {
        const evil = 'a\r\nSet-Cookie: x=1"; ../../etc/passwd.png';
        const { url } = await storage().presignGetUrl({ key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: evil });

        const link = parse(url);
        const disposition = link.searchParams.get("response-content-disposition") ?? "";
        expect(disposition).not.toMatch(/[\r\n]/);
        const fallback = /filename="([^"]*)"/.exec(disposition)?.[1] ?? "";
        expect(fallback).not.toContain('"');
        expect(fallback).not.toContain("/");
        expect(fallback).not.toContain("..");
        expect(link.pathname).toBe("/ticketing-attachments-test/ticket-attachments/abc.png");
        expect(url).not.toMatch(/%0[dD]|%0[aA]\s*Set-Cookie/);
    });

    test("an empty name becomes a name with the extension of the key", async () => {
        const { url } = await storage().presignGetUrl({ key: "ticket-attachments/abc.pdf", contentType: "application/pdf", disposition: "inline", filename: "" });

        expect(parse(url).searchParams.get("response-content-disposition")).toContain('filename="lampiran.pdf"');
    });
});

describe("the link is signed by the AWS SDK presigner (no hand-written signer)", () => {
    test("the helper exports no signer of its own", () => {
        expect("signGetUrl" in s3Lib).toBe(false);
    });

    test("the URL is an SDK GetObject URL: SigV4 query auth, x-id=GetObject, signed headers host, path style", async () => {
        const { url } = await createStorage(config()).presignGetUrl({
            key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png",
        });

        const link = parse(url);
        expect(link.searchParams.get("x-id")).toBe("GetObject");
        expect(link.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
        expect(link.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
        expect(link.searchParams.get("X-Amz-Credential")).toStartWith("AKIATESTTESTTEST/");
        expect(link.pathname).toBe("/ticketing-attachments-test/ticket-attachments/abc.png");
    });

    test("the secret key never appears in the URL", async () => {
        const { url } = await createStorage(config()).presignGetUrl({
            key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png",
        });

        expect(url).not.toContain("secretsecretsecret");
    });
});

describe("putObject (AC32, BR17)", () => {
    test("writes the bytes under the key with the content type, signed", async () => {
        await createStorage(config()).putObject("ticket-attachments/abc.png", new Uint8Array([1, 2, 3]), "image/png");

        expect(requests).toHaveLength(1);
        expect(requests[0]).toMatchObject({ method: "PUT", path: "/ticketing-attachments-test/ticket-attachments/abc.png" });
        expect(requests[0]?.headers.get("content-type")).toBe("image/png");
        expect([...requests[0]!.body]).toEqual([1, 2, 3]);
        expect(requests[0]?.headers.get("authorization")).toStartWith("AWS4-HMAC-SHA256");
    });

    // reply AC38, BR20: the object stays private. The put sends no public ACL, and the only read address the API gives is the signed,
    // short link. That the bucket refuses an unsigned read is the bucket policy: an ops check, not testable against this stub.
    test("AC38: the put asks for no public ACL, and the only address the API gives is signed and short", async () => {
        const storage = createStorage(config());
        await storage.putObject("ticket-attachments/abc.png", new Uint8Array([1]), "image/png");

        const sent = [...(requests[0]?.headers.keys() ?? [])];
        expect(sent.filter((name) => name.toLowerCase().startsWith("x-amz-acl"))).toEqual([]);
        expect(sent.filter((name) => name.toLowerCase().startsWith("x-amz-grant"))).toEqual([]);

        const { url } = await storage.presignGetUrl({ key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png" });
        const link = parse(url);
        // The link carries the signature and the expiry; the bare path of the object is never returned.
        expect(link.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
        expect(Number(link.searchParams.get("X-Amz-Expires"))).toBeLessThanOrEqual(300);
        expect(url).not.toBe(`${link.origin}${link.pathname}`);
    });

    // reply AC55, BR19: S3 refuses a link once `X-Amz-Date + X-Amz-Expires` has passed. This test proves the signed window: 299 seconds
    // after the issue lies inside it, 301 seconds lies outside it. The refusal itself is S3 behavior (manual, real bucket).
    test("AC55: the signed window of a link is the issue time plus 300 seconds, so 10:04:59 is inside and 10:05:01 is outside", async () => {
        const storage = createStorage(config());

        const { url } = await storage.presignGetUrl({ key: "ticket-attachments/abc.png", contentType: "image/png", disposition: "inline", filename: "a.png" });

        const link = parse(url);
        const stamp = link.searchParams.get("X-Amz-Date") ?? "";
        const issuedAt = Date.parse(`${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(9, 11)}:${stamp.slice(11, 13)}:${stamp.slice(13, 15)}Z`);
        const validUntil = issuedAt + Number(link.searchParams.get("X-Amz-Expires")) * 1000;
        expect(Math.abs(Date.now() - issuedAt)).toBeLessThan(5_000);
        expect(validUntil - issuedAt).toBe(300_000);
        expect(issuedAt + 299_000 <= validUntil).toBe(true);
        expect(issuedAt + 301_000 <= validUntil).toBe(false);
    });

    test("a refused put gives a StorageError with no provider text", async () => {
        respond = () => new Response("<Error><Code>AccessDenied</Code><Message>secret detail</Message></Error>", { status: 403 });

        const failure = await createStorage(config()).putObject("ticket-attachments/abc.png", new Uint8Array([1]), "image/png").catch((error: unknown) => error);

        expect(failure).toMatchObject({ statusCode: 502, code: "STORAGE_ERROR" });
        expect((failure as Error).message).not.toContain("secret detail");
    });
});

describe("deleteObject (AB21)", () => {
    test("deletes the key", async () => {
        respond = () => new Response(null, { status: 204 });

        await createStorage(config()).deleteObject("ticket-attachments/abc.png");

        expect(requests[0]).toMatchObject({ method: "DELETE", path: "/ticketing-attachments-test/ticket-attachments/abc.png" });
    });

    test("a delete of a missing object is a success", async () => {
        respond = () => new Response("<Error><Code>NoSuchKey</Code></Error>", { status: 404 });

        await expect(createStorage(config()).deleteObject("ticket-attachments/missing.png")).resolves.toBeUndefined();
    });

    test("another failure gives a StorageError", async () => {
        respond = () => new Response("<Error><Code>InternalError</Code></Error>", { status: 500 });

        await expect(createStorage(config()).deleteObject("ticket-attachments/abc.png")).rejects.toMatchObject({ statusCode: 502, code: "STORAGE_ERROR" });
    });
});

describe("listObjects (the sweep, AC65)", () => {
    const xml = (keys: string[], next: string | null) =>
        `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>b</Name><Prefix>ticket-attachments/</Prefix><KeyCount>${keys.length}</KeyCount><MaxKeys>1000</MaxKeys>` +
        `<IsTruncated>${next ? "true" : "false"}</IsTruncated>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ""}` +
        keys.map((key) => `<Contents><Key>${key}</Key><LastModified>2026-12-01T00:00:00.000Z</LastModified><Size>10</Size></Contents>`).join("") +
        "</ListBucketResult>";

    test("lists a page under the prefix with the page size and the cursor, and returns the next cursor", async () => {
        respond = () => new Response(xml(["ticket-attachments/a.png", "ticket-attachments/b.pdf"], "token-2"), { headers: { "content-type": "application/xml" } });

        const page = await createStorage(config()).listObjects({ prefix: "ticket-attachments/", pageSize: 1000, cursor: "token-1" });

        expect(requests[0]?.method).toBe("GET");
        expect(requests[0]?.search.get("list-type")).toBe("2");
        expect(requests[0]?.search.get("prefix")).toBe("ticket-attachments/");
        expect(requests[0]?.search.get("max-keys")).toBe("1000");
        expect(requests[0]?.search.get("continuation-token")).toBe("token-1");
        expect(page.objects.map((item) => item.key)).toEqual(["ticket-attachments/a.png", "ticket-attachments/b.pdf"]);
        expect(page.objects[0]?.last_modified).toEqual(new Date("2026-12-01T00:00:00.000Z"));
        expect(page.next_cursor).toBe("token-2");
    });

    test("the last page has no next cursor, and an empty prefix gives no objects", async () => {
        respond = () => new Response(xml([], null), { headers: { "content-type": "application/xml" } });

        const page = await createStorage(config()).listObjects({ prefix: "ticket-attachments/", pageSize: 1000 });

        expect(page).toEqual({ objects: [], next_cursor: null });
        expect(requests[0]?.search.has("continuation-token")).toBe(false);
    });

    test("a failed list gives a StorageError", async () => {
        respond = () => new Response("nope", { status: 500 });

        await expect(createStorage(config()).listObjects({ prefix: "ticket-attachments/", pageSize: 10 })).rejects.toMatchObject({ code: "STORAGE_ERROR" });
    });
});

describe("the fake storage (T9 helper)", () => {
    test("replaces the helper for the named imports of a service, and restores it", async () => {
        const fake = installFakeStorage();
        try {
            await s3Lib.putObject("ticket-attachments/one.png", new Uint8Array([9]), "image/png");
            expect([...fake.objects.keys()]).toEqual(["ticket-attachments/one.png"]);
            expect(fake.puts).toEqual(["ticket-attachments/one.png"]);

            fake.failPut = true;
            await expect(s3Lib.putObject("ticket-attachments/two.png", new Uint8Array([9]), "image/png")).rejects.toMatchObject({ statusCode: 502 });
            fake.failPut = false;

            fake.failDelete = true;
            await expect(s3Lib.deleteObject("ticket-attachments/one.png")).rejects.toMatchObject({ statusCode: 502 });
            fake.failDelete = false;
            await s3Lib.deleteObject("ticket-attachments/one.png");
            await s3Lib.deleteObject("ticket-attachments/missing.png");
            expect(fake.objects.size).toBe(0);
            // The failed call is listed too.
            expect(fake.deletes).toEqual(["ticket-attachments/one.png", "ticket-attachments/one.png", "ticket-attachments/missing.png"]);
        } finally {
            fake.restore();
        }
        await expect(s3Lib.deleteObject("ticket-attachments/x.png")).rejects.toBeDefined();
    });

    test("fails the nth put with a switch, and lists in key order with a cursor", async () => {
        const fake = installFakeStorage();
        try {
            fake.failPutAt = 2;
            await s3Lib.putObject("ticket-attachments/b.png", new Uint8Array([1]), "image/png");
            await expect(s3Lib.putObject("ticket-attachments/a.png", new Uint8Array([1]), "image/png")).rejects.toMatchObject({ code: "STORAGE_ERROR" });
            fake.failPutAt = null;
            await s3Lib.putObject("ticket-attachments/a.png", new Uint8Array([1]), "image/png");

            const first = await s3Lib.listObjects({ prefix: "ticket-attachments/", pageSize: 1 });
            const second = await s3Lib.listObjects({ prefix: "ticket-attachments/", pageSize: 1, cursor: first.next_cursor ?? undefined });

            expect(first.objects.map((item) => item.key)).toEqual(["ticket-attachments/a.png"]);
            expect(second.objects.map((item) => item.key)).toEqual(["ticket-attachments/b.png"]);
            expect(second.next_cursor).toBeNull();
        } finally {
            fake.restore();
        }
    });
});
