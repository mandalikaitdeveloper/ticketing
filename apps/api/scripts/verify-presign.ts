// Proof of the presigned links against a TEST bucket (S3 plan T20, N6; ADR 0014 → Revisit when).
// It checks what an offline test cannot: that the storage honors the forced response headers, the expiry, the delete, and the signature.
// Usage (from apps/api, so Bun loads `.env` for the rest of the config):
//   S3_ENDPOINT=<test endpoint> S3_REGION=<region> S3_BUCKET=<name>-test S3_ACCESS_KEY_ID=<id> S3_SECRET_ACCESS_KEY=<secret> \
//     bun scripts/verify-presign.ts
// It refuses a bucket whose name does not end in `-test`, before any request. No test and no other script calls a production bucket.
// It writes three objects under `ticket-attachments/verify-*` and deletes them at the end. The run takes about 70 seconds (expiry check).
// It prints one PASS or FAIL line for each check and exits 0 only when every check passes.
import { TICKET_ATTACHMENT_KIND_MAP } from "@ticketing/shared/ticket/ticket.schema";
import { createStorage } from "../src/lib/s3.js";

const PREFIX = "ticket-attachments/";
const TTL_SEC = 60;

/** The guard of the script: only a bucket named `...-test` is allowed (N6). */
export function assertTestBucket(bucket: string): void {
    if (!bucket.endsWith("-test")) {
        throw new Error(`Refused: the bucket name "${bucket}" does not end in "-test". This script never touches another bucket.`);
    }
}

const required = (name: string): string => {
    const value = process.env[name];
    if (value === undefined || value.trim() === "") throw new Error(`Missing environment variable ${name}`);
    return value;
};

type Check = { name: string; run: () => Promise<void> };

const expectHeader = (response: Response, name: string, expected: string | RegExp): void => {
    const actual = response.headers.get(name) ?? "";
    const ok = typeof expected === "string" ? actual === expected : expected.test(actual);
    if (!ok) throw new Error(`header ${name} is "${actual}", expected ${String(expected)}`);
};

async function main(): Promise<void> {
    const bucket = required("S3_BUCKET");
    assertTestBucket(bucket);
    const endpoint = required("S3_ENDPOINT");
    const storage = createStorage({
        endpoint, region: required("S3_REGION"), bucket,
        accessKeyId: required("S3_ACCESS_KEY_ID"), secretAccessKey: required("S3_SECRET_ACCESS_KEY"), presignedTtlSec: TTL_SEC,
    });

    const id = crypto.randomUUID();
    const keys = { png: `${PREFIX}verify-${id}.png`, txt: `${PREFIX}verify-${id}.txt`, pdf: `${PREFIX}verify-${id}.pdf`, gone: `${PREFIX}verify-${id}-gone.png` } as const;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const txt = new TextEncoder().encode("catatan verifikasi");
    const pdf = new TextEncoder().encode("%PDF-1.7 verifikasi");
    const link = async (key: string, kind: "png" | "txt" | "pdf", filename: string): Promise<string> => {
        const map = TICKET_ATTACHMENT_KIND_MAP[kind];
        return (await storage.presignGetUrl({ key, contentType: map.content_type, disposition: map.disposition, filename, ttlSec: TTL_SEC })).url;
    };

    const checks: Check[] = [
        {
            name: "an inline PNG link answers inline, image/png, and private, no-store (AC37, AC58)",
            run: async () => {
                const response = await fetch(await link(keys.png, "png", "foto.png"));
                if (response.status !== 200) throw new Error(`status ${response.status}`);
                expectHeader(response, "content-disposition", /^inline/);
                expectHeader(response, "content-type", "image/png");
                expectHeader(response, "cache-control", "private, no-store");
            },
        },
        {
            name: "a TXT link answers attachment and text/plain (AC54)",
            run: async () => {
                const response = await fetch(await link(keys.txt, "txt", "log.txt"));
                if (response.status !== 200) throw new Error(`status ${response.status}`);
                expectHeader(response, "content-disposition", /^attachment/);
                expectHeader(response, "content-type", /^text\/plain/);
            },
        },
        {
            name: "a PDF link is inline (AC37)",
            run: async () => {
                const response = await fetch(await link(keys.pdf, "pdf", "scan.pdf"));
                if (response.status !== 200) throw new Error(`status ${response.status}`);
                expectHeader(response, "content-disposition", /^inline/);
                expectHeader(response, "content-type", "application/pdf");
            },
        },
        {
            name: "a link of a deleted object answers 404 (AC59)",
            run: async () => {
                await storage.putObject(keys.gone, png, "image/png");
                const url = await link(keys.gone, "png", "hilang.png");
                await storage.deleteObject(keys.gone);
                const response = await fetch(url);
                if (response.status !== 404) throw new Error(`status ${response.status}, expected 404`);
            },
        },
        {
            name: "the object address with no signature is refused (AC38, BR20, AB25)",
            run: async () => {
                const response = await fetch(`${endpoint.replace(/\/$/, "")}/${bucket}/${keys.png}`);
                if (response.ok) throw new Error(`status ${response.status}, the unsigned address was served`);
            },
        },
        {
            name: "ListBucket on the prefix works for the sweep (AC65)",
            run: async () => {
                const page = await storage.listObjects({ prefix: PREFIX, pageSize: 1000 });
                const listed = new Set(page.objects.map((item) => item.key));
                for (const key of [keys.png, keys.txt, keys.pdf]) if (!listed.has(key)) throw new Error(`${key} is not in the listing`);
            },
        },
        {
            name: `a link works before its expiry (about 55 s of ${TTL_SEC}) and fails after it (about 65 s) (AC55)`,
            run: async () => {
                const url = await link(keys.png, "png", "foto.png");
                const issued = Date.now();
                await Bun.sleep(Math.max(0, 55_000 - (Date.now() - issued)));
                const before = await fetch(url);
                if (before.status !== 200) throw new Error(`status ${before.status} at about 55 s, expected 200`);
                await Bun.sleep(Math.max(0, 65_000 - (Date.now() - issued)));
                const after = await fetch(url);
                if (after.status !== 403) throw new Error(`status ${after.status} at about 65 s, expected 403`);
            },
        },
    ];

    let failed = 0;
    try {
        await storage.putObject(keys.png, png, TICKET_ATTACHMENT_KIND_MAP.png.content_type);
        await storage.putObject(keys.txt, txt, TICKET_ATTACHMENT_KIND_MAP.txt.content_type);
        await storage.putObject(keys.pdf, pdf, TICKET_ATTACHMENT_KIND_MAP.pdf.content_type);
        for (const check of checks) {
            try {
                // Sequential on purpose: the expiry check waits, and the output keeps its order.
                await check.run();
                console.log(`PASS ${check.name}`);
            } catch (error) {
                failed += 1;
                console.log(`FAIL ${check.name}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
    } finally {
        await Promise.all([keys.png, keys.txt, keys.pdf, keys.gone].map((key) => storage.deleteObject(key).catch(() => undefined)));
    }
    if (failed > 0) process.exit(1);
}

if (import.meta.main) {
    main().catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    });
}
