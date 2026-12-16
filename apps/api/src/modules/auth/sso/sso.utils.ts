import { createHash, timingSafeEqual } from "node:crypto";

const MAX_RETURN_TO_LENGTH = 2048;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Redirects stay on the web origin (README BR7, S26). Anything doubtful becomes `/`. */
export function sanitizeReturnTo(raw: string | undefined, webAppUrl: string): string {
    if (!raw || raw.length > MAX_RETURN_TO_LENGTH) return "/";
    if (!raw.startsWith("/") || raw[1] === "/" || raw[1] === "\\") return "/";
    let decoded: string;
    try {
        decoded = decodeURIComponent(raw);
    } catch {
        return "/";
    }
    for (const value of [raw, decoded]) {
        if (value.includes("\\") || CONTROL_CHARS.test(value) || SCHEME.test(value)) return "/";
    }
    if (decoded.startsWith("//")) return "/";
    try {
        if (new URL(raw, webAppUrl).origin !== new URL(webAppUrl).origin) return "/";
    } catch {
        return "/";
    }
    return raw;
}

/** Constant-time compare: both sides are hashed first, so the length does not leak. */
export function statesMatch(expected: string, received: string): boolean {
    if (expected.length === 0 || received.length === 0) return false;
    const a = createHash("sha256").update(expected).digest();
    const b = createHash("sha256").update(received).digest();
    return timingSafeEqual(a, b) && expected.length === received.length;
}
