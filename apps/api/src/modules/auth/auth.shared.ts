import type { Context } from "hono";
import { getConnInfo } from "hono/bun";
import { env } from "../../config/env.js";
import type { DeviceMeta } from "./auth.schema.js";

/** The refresh cookie: HttpOnly, SameSite=Strict, Path=/api/auth, Secure in production (FS02). */
export function refreshCookieOptions(maxAge: number) {
    return {
        httpOnly: true,
        sameSite: "Strict" as const,
        path: "/api/auth",
        maxAge,
        secure: env.isProduction,
        domain: env.isProduction && env.COOKIE_DOMAIN ? env.COOKIE_DOMAIN : undefined,
    };
}

export function getDevice(c: Context): DeviceMeta {
    let ip = "127.0.0.1";
    try {
        const info = getConnInfo(c);
        if (info?.remote?.address) ip = info.remote.address;
    } catch {}
    return {
        ip,
        userAgent: (c.req.header("user-agent") ?? "unknown").slice(0, 500),
    };
}
