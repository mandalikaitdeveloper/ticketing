import { S3Client } from "bun";
import { createHash, createHmac } from "node:crypto";
import { env } from "../config/env.js";
import { StorageError } from "./errors.js";
import { logger } from "./logger.js";

/**
 * Object storage helper (ADR 0014 decision 1, flow.md → Jobs). Business-agnostic: it knows a key, bytes, and a content type.
 * Only a service calls it. It never runs inside a `$transaction` callback (D03). A provider failure becomes a `StorageError`
 * (502) with a fixed message, so no provider text leaves the API (E04). A log line holds the object key and the error name,
 * never a file name, a text, or a link (BR21).
 *
 * Presign: `Bun.S3Client.presign()` sets `response-content-type` and `response-content-disposition` but not
 * `response-cache-control`, and ADR 0014 decision 5 forces `private, no-store`. So the link is signed here with AWS
 * Signature V4 query signing (`signGetUrl`), checked against the AWS documentation vector and against Bun's own output.
 */

export type StorageConfig = {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    presignedTtlSec: number;
};

export type PresignGetInput = {
    key: string;
    contentType: string;
    disposition: "inline" | "attachment";
    /** The cleaned name of the file. The helper makes it safe for a header again (AB8). */
    filename: string;
    ttlSec?: number;
};

export type PresignedUrl = { url: string; expires_at: Date };

export type ListObjectsInput = { prefix: string; pageSize: number; cursor?: string | undefined };
export type ListObjectsPage = { objects: { key: string; last_modified: Date }[]; next_cursor: string | null };

const STORAGE_MESSAGE = "Penyimpanan berkas gagal";
const REQUEST_TIMEOUT_MS = 30_000;

// ---------- SigV4 query signing (no network) ----------

type SignInput = {
    host: string;
    protocol: string;
    /** The path as it is, with a leading slash. Each segment is encoded once (S3 does not encode twice). */
    path: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    expiresInSec: number;
    now: Date;
    query?: Record<string, string>;
};

/** RFC 3986 encoding of AWS: everything except A-Z a-z 0-9 - _ . ~ */
const awsEncode = (value: string): string =>
    encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

const hmac = (key: string | Buffer, data: string): Buffer => createHmac("sha256", key).update(data).digest();

/**
 * Presigned GET URL, AWS Signature V4 with the signature in the query string.
 * Source: <https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html>. Signed headers: `host` only.
 * The payload is `UNSIGNED-PAYLOAD`. Pure: the time comes from `now`.
 */
export function signGetUrl(input: SignInput): string {
    const amzDate = input.now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const scope = `${dateStamp}/${input.region}/s3/aws4_request`;
    const params: Record<string, string> = {
        ...input.query,
        "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
        "X-Amz-Credential": `${input.accessKeyId}/${scope}`,
        "X-Amz-Date": amzDate,
        "X-Amz-Expires": String(input.expiresInSec),
        "X-Amz-SignedHeaders": "host",
    };
    const canonicalQuery = Object.entries(params)
        .map(([name, value]) => [awsEncode(name), awsEncode(value)] as const)
        .sort(([a, av], [b, bv]) => (a === b ? (av < bv ? -1 : av > bv ? 1 : 0) : a < b ? -1 : 1))
        .map(([name, value]) => `${name}=${value}`)
        .join("&");
    const canonicalPath = input.path.split("/").map(awsEncode).join("/");
    const canonicalRequest = ["GET", canonicalPath, canonicalQuery, `host:${input.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${input.secretAccessKey}`, dateStamp), input.region), "s3"), "aws4_request");
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    return `${input.protocol}//${input.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

// ---------- the Content-Disposition value (AB8) ----------

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;
const NOT_HEADER_SAFE = /[^A-Za-z0-9._ -]/g;

/**
 * `<disposition>; filename="<ASCII fallback>"; filename*=UTF-8''<encoded>` (RFC 6266, RFC 5987).
 * The name loses control characters (so no CR or LF) and every path part. The fallback holds only A-Z a-z 0-9 . _ space -.
 * An empty name becomes `lampiran`. The extension of the stored key is added when the name lacks it.
 */
function contentDisposition(disposition: string, filename: string, key: string): string {
    const extension = /\.([A-Za-z0-9]+)$/.exec(key)?.[1]?.toLowerCase() ?? "";
    const lastPart = filename.replace(CONTROL_CHARACTERS, "").split(/[/\\]/).pop() ?? "";
    let name = lastPart.trim();
    if (name === "" || name === "." || name === "..") name = "lampiran";
    if (extension !== "" && !name.toLowerCase().endsWith(`.${extension}`)) name = `${name}.${extension}`;
    name = name.slice(0, 255);
    const fallback = name.replace(NOT_HEADER_SAFE, "_").replace(/\.{2,}/g, "_");
    return `${disposition}; filename="${fallback}"; filename*=UTF-8''${awsEncode(name)}`;
}

// ---------- the client ----------

async function withTimeout<T>(work: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("storage timeout")), REQUEST_TIMEOUT_MS);
    });
    try {
        return await Promise.race([work, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : "UnknownError");

function failure(operation: string, key: string | null, error: unknown): StorageError {
    logger.warn("Storage operation failed", { operation, object_key: key, error: errorName(error), code: (error as { code?: string }).code });
    return new StorageError(STORAGE_MESSAGE);
}

export function createStorage(config: StorageConfig) {
    const client = new S3Client({
        endpoint: config.endpoint, region: config.region, bucket: config.bucket,
        accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey,
    });
    const endpoint = new URL(config.endpoint);

    return {
        async putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
            try {
                await withTimeout(client.write(key, bytes, { type: contentType }));
            } catch (error) {
                throw failure("put", key, error);
            }
        },

        /** A delete of a missing object is a success (S3 answers 204; a 404 `NoSuchKey` is read the same way). */
        async deleteObject(key: string): Promise<void> {
            try {
                await withTimeout(client.delete(key));
            } catch (error) {
                const code = (error as { code?: string }).code;
                if (code === "NoSuchKey" || code === "NotFound") return;
                throw failure("delete", key, error);
            }
        },

        async listObjects(input: ListObjectsInput): Promise<ListObjectsPage> {
            try {
                const page = await withTimeout(client.list({
                    prefix: input.prefix, maxKeys: input.pageSize, ...(input.cursor ? { continuationToken: input.cursor } : {}),
                }));
                return {
                    objects: (page.contents ?? []).map((item) => ({ key: item.key, last_modified: new Date(item.lastModified ?? 0) })),
                    next_cursor: page.isTruncated ? (page.nextContinuationToken ?? null) : null,
                };
            } catch (error) {
                throw failure("list", null, error);
            }
        },

        /** Offline: no network call. The type, the disposition, and the cache control are forced here, never taken from a request. */
        presignGetUrl(input: PresignGetInput): PresignedUrl {
            const ttl = input.ttlSec ?? config.presignedTtlSec;
            const now = new Date();
            const url = signGetUrl({
                host: endpoint.host, protocol: endpoint.protocol, path: `/${config.bucket}/${input.key}`, region: config.region,
                accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey, expiresInSec: ttl, now,
                query: {
                    "response-content-type": input.contentType,
                    "response-content-disposition": contentDisposition(input.disposition, input.filename, input.key),
                    "response-cache-control": "private, no-store",
                },
            });
            return { url, expires_at: new Date(now.getTime() + ttl * 1000) };
        },
    };
}

let shared: ReturnType<typeof createStorage> | undefined;
const storage = () =>
    (shared ??= createStorage({
        endpoint: env.S3_ENDPOINT, region: env.S3_REGION, bucket: env.S3_BUCKET,
        accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, presignedTtlSec: env.S3_PRESIGNED_TTL_SEC,
    }));

// Plain functions, so a test replaces each with `spyOn` (the fake storage).
export function putObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    return storage().putObject(key, bytes, contentType);
}
export function deleteObject(key: string): Promise<void> {
    return storage().deleteObject(key);
}
export function listObjects(input: ListObjectsInput): Promise<ListObjectsPage> {
    return storage().listObjects(input);
}
export function presignGetUrl(input: PresignGetInput): PresignedUrl {
    return storage().presignGetUrl(input);
}
