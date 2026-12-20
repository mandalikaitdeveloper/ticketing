import type { Context } from "hono";
import { getConnInfo } from "hono/bun";
import { env } from "../config/env.js";
import { parseTrustedProxies, resolveClientIp, type TrustedProxies } from "./trusted-proxies.js";

/**
 * The address of the client of a request (ADR 0026). Use it for the rate limiters, the session device IP, and the
 * integration key usage IP. It is the peer address unless the peer is in `TRUSTED_PROXIES`; the header of an untrusted
 * peer is never read, because a client can write it.
 */

let cached: { raw: string; trusted: TrustedProxies } | undefined;

// The list is parsed once per value of TRUSTED_PROXIES. `env.ts` already refused a bad value at start.
function trustedProxies(): TrustedProxies {
    if (cached?.raw !== env.TRUSTED_PROXIES) cached = { raw: env.TRUSTED_PROXIES, trusted: parseTrustedProxies(env.TRUSTED_PROXIES) };
    return cached.trusted;
}

/** The peer address of the connection, or undefined when the server gives none (a call without connection info). */
function peerAddress(c: Context): string | undefined {
    try {
        return getConnInfo(c)?.remote?.address;
    } catch {
        return undefined;
    }
}

export function clientIp(c: Context): string {
    return resolveClientIp(peerAddress(c), c.req.header("x-forwarded-for"), trustedProxies());
}
