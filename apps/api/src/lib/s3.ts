import { GetObjectCommand, S3Client as AwsS3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3Client } from "bun";
import { env } from "../config/env.js";
import { StorageError } from "./errors.js";
import { logger } from "./logger.js";

/**
 * Object storage helper (ADR 0014 decision 1, flow.md → Jobs). Business-agnostic: it knows a key, bytes, and a content type.
 * Only a service calls it. It never runs inside a `$transaction` callback (D03). A provider failure becomes a `StorageError`
 * (502) with a fixed message, so no provider text leaves the API (E04). A log line holds the object key and the error name,
 * never a file name, a text, or a link (BR21).
 *
 * Put, delete, and list use `Bun.S3Client`. The presigned GET link uses the AWS SDK presigner (`getSignedUrl`), because
 * `Bun.S3Client.presign()` cannot set `response-cache-control` and ADR 0014 decision 5 forces `private, no-store`.
 * The SDK signs locally: no network call.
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

// ---------- the Content-Disposition value (AB8) ----------

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;
const NOT_HEADER_SAFE = /[^A-Za-z0-9._ -]/g;

/** RFC 5987 value encoding: `encodeURIComponent` plus the characters it leaves (`!'()*`). */
const encodeRfc5987 = (value: string): string =>
    encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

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
    return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(name)}`;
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
    // Path style: `<endpoint>/<bucket>/<key>`, as for a MinIO or another S3-compatible server. Used to sign links only.
    const signer = new AwsS3Client({
        region: config.region,
        endpoint: config.endpoint,
        credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
        forcePathStyle: true,
    });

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

        /**
         * No network call: the SDK signs locally. The type, the disposition, and the cache control are forced here,
         * never taken from a request. The lifetime is `ttlSec` or the configured one (`S3_PRESIGNED_TTL_SEC`).
         */
        async presignGetUrl(input: PresignGetInput): Promise<PresignedUrl> {
            const ttl = input.ttlSec ?? config.presignedTtlSec;
            const now = Date.now();
            const url = await getSignedUrl(
                signer,
                new GetObjectCommand({
                    Bucket: config.bucket,
                    Key: input.key,
                    ResponseCacheControl: "private, no-store",
                    ResponseContentDisposition: contentDisposition(input.disposition, input.filename, input.key),
                    ResponseContentType: input.contentType,
                }),
                { expiresIn: ttl },
            );
            return { url, expires_at: new Date(now + ttl * 1000) };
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
export function presignGetUrl(input: PresignGetInput): Promise<PresignedUrl> {
    return storage().presignGetUrl(input);
}
