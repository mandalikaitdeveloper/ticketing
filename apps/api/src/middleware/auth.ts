import type { MiddlewareHandler } from "hono";
import { decryptAccess } from "../lib/paseto.js";
import { UnauthorizedError } from "../lib/errors.js";
import { isSessionActive } from "../lib/session-cache.js";
import type { RequestUser } from "../types/index.js";

export const authenticate: MiddlewareHandler<{
    Variables: { user: RequestUser };
}> = async (c, next) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw new UnauthorizedError("Bearer token required");
    }

    const token = authHeader.slice(7).trim();
    if (!token) throw new UnauthorizedError("Empty bearer token");

    let claims: Awaited<ReturnType<typeof decryptAccess>>;
    try {
        claims = await decryptAccess(token);
    } catch {
        throw new UnauthorizedError("Invalid or expired access token");
    }
    // The session decides, not only the token: an ended session gets 401 at once (flow.md → Session lifecycle).
    if (!claims.fid || !(await isSessionActive(claims.fid, claims.sub))) {
        throw new UnauthorizedError("Session ended");
    }
    c.set("user", {
        id: claims.sub,
        role: claims.role,
        perms: claims.perms,
        is_system: claims.is_system,
        email: claims.email,
        fid: claims.fid,
    });

    await next();
};
