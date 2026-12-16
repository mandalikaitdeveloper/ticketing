import prisma from "../../config/prisma.js";
import { encryptAccess, encryptRefresh, newJti } from "../../lib/paseto.js";

type SessionOptions = {
    sub?: string;
    sid?: string;
    email?: string;
    name?: string;
    is_system?: boolean;
    division?: string | null;
    position?: string | null;
    permissions?: string[];
    startedAt?: Date;
    expiresAt?: Date;
    endedAt?: Date | null;
};

/** Create an SsoSession with one refresh token and return both tokens. Ticketing has no account to seed. */
export async function createSessionToken(options: SessionOptions = {}) {
    const startedAt = options.startedAt ?? new Date();
    const unique = crypto.randomUUID();
    const sub = options.sub ?? `sub-${unique}`;
    const jti = newJti();
    const session = await prisma.ssoSession.create({
        data: {
            sub,
            sid: options.sid ?? `sid-${unique}`,
            email: options.email ?? `${unique}@test.local`,
            name: options.name ?? "Test User",
            is_system: options.is_system ?? false,
            division: options.division === undefined ? "ops" : options.division,
            position: options.position === undefined ? "staff" : options.position,
            permissions: options.permissions ?? [],
            id_token: "test-id-token",
            started_at: startedAt,
            expires_at: options.expiresAt ?? new Date(startedAt.getTime() + 43_200_000),
            ended_at: options.endedAt ?? null,
            end_reason: options.endedAt ? "LOGOUT" : null,
            refresh_tokens: { create: { jti, expires_at: new Date(Date.now() + 86_400_000) } },
        },
    });
    const accessToken = await encryptAccess({
        sub,
        role: [session.division, session.position].filter(Boolean).join("/"),
        perms: session.permissions,
        is_system: session.is_system,
        email: session.email,
        fid: session.id,
    });
    const refreshToken = await encryptRefresh({ sub, jti, fid: session.id });
    return { session, accessToken, refreshToken, jti };
}
