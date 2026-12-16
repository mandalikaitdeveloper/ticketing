import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Postman collection of Ticketing. `postman:validate` checks the JSON; `postman:push` sends it to the
// collection named by POSTMAN_COLLECTION_UID. There is no default UID: the default of the DRP
// foundation pointed at its own collection (ADR 0011, plan AC10).
export const COLLECTION_PATH = resolve(import.meta.dir, "..", "docs", "postman", "ticketing.postman_collection.json");
const API_BASE = "https://api.getpostman.com";
/** Outbound call limit (C04). */
const PUSH_TIMEOUT_MS = 30_000;

/** Collections of other products that a Ticketing push must never overwrite. */
export const FOREIGN_COLLECTION_UIDS: readonly string[] = ["56244996-5b2aac5d-638c-4709-a3e6-58f3530bb67f"];

type PushEnv = { POSTMAN_API_KEY?: string; POSTMAN_COLLECTION_UID?: string };
type PushTarget = { ok: true; apiKey: string; uid: string } | { ok: false; reason: string };

/** Checks the push settings before any network call. */
export function resolvePushTarget(env: PushEnv): PushTarget {
    const apiKey = env.POSTMAN_API_KEY?.trim();
    if (!apiKey) {
        return { ok: false, reason: "POSTMAN_API_KEY tidak di-set. Buat key di https://web.postman.co/settings/me/api-keys" };
    }
    const uid = env.POSTMAN_COLLECTION_UID?.trim();
    if (!uid) {
        return { ok: false, reason: "POSTMAN_COLLECTION_UID wajib diisi dengan UID koleksi Postman Ticketing" };
    }
    if (FOREIGN_COLLECTION_UIDS.includes(uid)) {
        return { ok: false, reason: `UID ${uid} bukan koleksi Ticketing. Isi POSTMAN_COLLECTION_UID dengan UID koleksi Ticketing` };
    }
    return { ok: true, apiKey, uid };
}

/** The part of `fetch` that the push uses; tests pass a fake. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

type PushInput = { collection: unknown; env: PushEnv; fetchImpl?: FetchLike };
type PushResult = { ok: true; message: string } | { ok: false; message: string };

/** Sends the collection with one PUT, only after `resolvePushTarget` accepts the settings. */
export async function pushCollection({ collection, env, fetchImpl = fetch }: PushInput): Promise<PushResult> {
    const target = resolvePushTarget(env);
    if (!target.ok) return { ok: false, message: target.reason };

    const res = await fetchImpl(`${API_BASE}/collections/${target.uid}`, {
        method: "PUT",
        headers: { "X-Api-Key": target.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ collection }),
        signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    const data = (await res.json()) as { collection?: { uid?: string; name?: string } };
    if (!res.ok) return { ok: false, message: `Sync gagal (HTTP ${res.status}): ${JSON.stringify(data)}` };
    return { ok: true, message: `Synced ke Postman Cloud — ${data.collection?.name ?? "(no name)"} (uid: ${data.collection?.uid ?? target.uid})` };
}

async function main(mode: string): Promise<number> {
    if (!existsSync(COLLECTION_PATH)) {
        console.error(`✗ File tidak ditemukan: ${COLLECTION_PATH}`);
        return 1;
    }
    const raw = await Bun.file(COLLECTION_PATH).text();
    let collection: unknown;
    try {
        collection = JSON.parse(raw);
    } catch (err) {
        console.error(`✗ JSON invalid: ${err instanceof Error ? err.message : String(err)}`);
        return 1;
    }
    console.log(`✓ JSON valid (${(raw.length / 1024).toFixed(1)} KB)`);
    if (mode === "validate") return 0;

    const env: PushEnv = { POSTMAN_API_KEY: process.env.POSTMAN_API_KEY, POSTMAN_COLLECTION_UID: process.env.POSTMAN_COLLECTION_UID };
    const result = await pushCollection({ collection, env });
    if (!result.ok) {
        console.error(`✗ ${result.message}`);
        return 1;
    }
    console.log(`✓ ${result.message}`);
    return 0;
}

if (import.meta.main) {
    process.exit(await main(process.argv[2] ?? "push"));
}
