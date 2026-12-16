import { createHash } from "node:crypto";

/**
 * The request hash and the replay decision (S11, ADR 0013 decision 4). Business-agnostic: a feature passes the parts
 * of its request in a fixed order. It moved here from the ticket module at the second use (A08).
 * The idempotency key is never a part of the hash: two requests that differ only in their key share a hash (BR10).
 */

export type FileHashPart = { name: string; size: number; sha256: string };

/**
 * SHA-256 of the parts as JSON. JSON keeps the boundary between two parts clear, so `["ab", "c"]` and `["a", "bc"]` differ.
 * The caller trims and normalizes each text part before it calls this.
 */
export function requestHash(parts: readonly unknown[]): string {
    return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/** One file in the hash: its cleaned name, its size, and the SHA-256 of its bytes. */
export function fileHashPart(name: string, bytes: Uint8Array): FileHashPart {
    return { name, size: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
}

export type StoredRequest = { request_hash: string; ticket_number?: number };
export type ReplayDecision = "none" | "replay" | "conflict";

/**
 * The replay rule (flow.md → Idempotency). Same person and same key were found by the caller.
 * No stored request: go on. The same hash (and the same ticket, for a reply): replay with 200.
 * Another hash, or the key of a reply on another ticket: conflict with 409.
 */
export function decideReplay(stored: StoredRequest | null, hash: string, ticketNumber?: number): ReplayDecision {
    if (stored === null) return "none";
    if (stored.request_hash !== hash) return "conflict";
    if (ticketNumber !== undefined && stored.ticket_number !== ticketNumber) return "conflict";
    return "replay";
}
