import { isIP } from "node:net";
import { convertIPv4ToBinary, convertIPv6BinaryToString, convertIPv6ToBinary } from "hono/utils/ipaddr";

/**
 * Trusted proxies and the client address (ADR 0026).
 * Pure functions: no env, no request. `client-ip.ts` binds them to the request and to `TRUSTED_PROXIES`.
 * The walk follows Express `proxy-addr` (reference only, no code copied), written to not throw on a bad entry.
 */

export interface TrustedProxies {
    readonly isEmpty: boolean;
    has(address: string): boolean;
}

const ALL_BITS = (1n << 128n) - 1n;
const MAPPED_PREFIX = 0xffffn << 32n;
const UNKNOWN_PEER = "127.0.0.1";

// Express `trust proxy` presets. A single address means /32 or /128.
const PRESETS: Readonly<Record<string, readonly string[]>> = {
    loopback: ["127.0.0.0/8", "::1/128"],
    linklocal: ["169.254.0.0/16", "fe80::/10"],
    uniquelocal: ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"],
};

/** The 128-bit value of a bare address. IPv4 maps into ::ffff:0:0/96. A port, a bracket, a zone id, or a prefix is invalid. */
function toBits(text: string): bigint | null {
    const version = isIP(text);
    if (version === 4) return MAPPED_PREFIX | convertIPv4ToBinary(text);
    if (version === 6 && !text.includes("%")) return convertIPv6ToBinary(text);
    return null;
}

function isMapped(bits: bigint): boolean {
    return bits >> 32n === 0xffffn;
}

function bitsToText(bits: bigint): string {
    if (!isMapped(bits)) return convertIPv6BinaryToString(bits);
    const low = Number(bits & 0xffffffffn);
    return `${(low >>> 24) & 255}.${(low >>> 16) & 255}.${(low >>> 8) & 255}.${low & 255}`;
}

/** One text form per client: dotted IPv4 (also for ::ffff:a.b.c.d), or lower-case compressed IPv6. Null when the text is not a bare address. */
export function normalizeIp(text: string): string | null {
    const bits = toBits(text);
    return bits === null ? null : bitsToText(bits);
}

interface Range {
    base: bigint;
    mask: bigint;
}

function parseCidr(entry: string): Range | null {
    const parts = entry.split("/");
    if (parts.length > 2) return null;
    const bits = toBits(parts[0]!);
    if (bits === null) return null;
    const ipv4 = isIP(parts[0]!) === 4;
    let prefix = 128; // a single address is a full-length range
    if (parts.length === 2) {
        // Whole number without a leading zero. "0" is refused below: a /0 range trusts every peer.
        if (!/^(0|[1-9][0-9]{0,2})$/.test(parts[1]!)) return null;
        const given = Number(parts[1]);
        if (given === 0 || given > (ipv4 ? 32 : 128)) return null;
        prefix = ipv4 ? 96 + given : given;
    }
    // ::ffff:0.0.0.0/96 and wider is IPv4 /0 in disguise.
    if (isMapped(bits) && !ipv4 && prefix <= 96) return null;
    const mask = ALL_BITS ^ ((1n << BigInt(128 - prefix)) - 1n);
    return { base: bits & mask, mask };
}

/** Parse the `TRUSTED_PROXIES` value. Throws an Error that names the first bad entry. An empty text is an empty list. */
export function parseTrustedProxies(raw: string): TrustedProxies {
    const ranges: Range[] = [];
    for (const token of raw.split(",")) {
        const entry = token.trim();
        if (entry === "") continue;
        const cidrs = PRESETS[entry] ?? [entry];
        for (const cidr of cidrs) {
            const range = parseCidr(cidr);
            if (range === null) throw new Error(`Invalid TRUSTED_PROXIES entry "${entry}": use loopback, linklocal, uniquelocal, an IP address, or a CIDR range other than /0`);
            ranges.push(range);
        }
    }
    return {
        isEmpty: ranges.length === 0,
        has(address) {
            const bits = toBits(address);
            return bits !== null && ranges.some((range) => (bits & range.mask) === range.base);
        },
    };
}

/**
 * The client address (ADR 0026 decision 3, plan BR1-BR4).
 * An untrusted or unknown peer: the peer, header ignored. A trusted peer: walk the joined header from the right,
 * skip trusted entries, return the first untrusted one. A bad entry stops the walk at the last trusted entry
 * examined (the peer when none). A list of trusted entries only returns the left-most entry.
 */
export function resolveClientIp(peer: string | undefined, forwardedFor: string | null | undefined, trusted: TrustedProxies): string {
    // The socket may report a zone id on a link-local peer (fe80::1%en0). Only the peer is trusted to carry one; an entry of the header is not.
    const peerIp = peer === undefined ? null : normalizeIp(peer.split("%")[0]!);
    if (peerIp === null) return UNKNOWN_PEER;
    if (trusted.isEmpty || !trusted.has(peerIp) || !forwardedFor) return peerIp;

    const entries = forwardedFor.split(",").map((entry) => entry.trim()).filter((entry) => entry !== "");
    let lastTrusted = peerIp;
    for (let i = entries.length - 1; i >= 0; i--) {
        const address = normalizeIp(entries[i]!);
        if (address === null) return lastTrusted;
        if (!trusted.has(address)) return address;
        lastTrusted = address;
    }
    return lastTrusted;
}
