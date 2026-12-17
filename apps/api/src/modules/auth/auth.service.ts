import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";
import {
    encryptAccess,
    encryptRefresh,
    decryptRefresh,
    newJti,
} from "../../lib/paseto.js";
import { UnauthorizedError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { lockLoginOfSub, recordLogin } from "../../lib/person-directory.js";
import { forgetSessions } from "../../lib/session-cache.js";
import type { DeviceMeta } from "./auth.schema.js";
import type { RefreshClaims } from "../../lib/paseto.js";
import type { SsoSession } from "@prisma/client";

/** Identity snapshot of one ID token (docs/modules/auth/data.md → SsoSession). */
export type SessionIdentity = {
    sub: string;
    sid: string;
    email: string;
    name: string;
    is_system: boolean;
    division: string | null;
    position: string | null;
    permissions: string[];
    id_token: string;
};

// `role` is display only: `<division>/<position>` slugs (docs/modules/auth/api.md → Access token claims).
const roleLabel = (session: Pick<SsoSession, "division" | "position">): string =>
    [session.division, session.position].filter(Boolean).join("/");

const secondsUntil = (date: Date, now: Date): number =>
    Math.max(1, Math.ceil((date.getTime() - now.getTime()) / 1000));

/** The refresh token never outlives its session (data.md → RefreshToken). */
const refreshExpiry = (session: Pick<SsoSession, "expires_at">, now: Date): Date =>
    new Date(Math.min(now.getTime() + env.REFRESH_TOKEN_TTL_SEC * 1000, session.expires_at.getTime()));

async function issueTokens(session: SsoSession, jti: string, refreshExpiresAt: Date, now: Date) {
    const [accessToken, refreshToken] = await Promise.all([
        encryptAccess({
            sub: session.sub,
            role: roleLabel(session),
            perms: session.permissions,
            is_system: session.is_system,
            email: session.email,
            fid: session.id,
        }),
        encryptRefresh({ sub: session.sub, jti, fid: session.id }),
    ]);
    return {
        accessToken,
        refreshToken,
        accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SEC,
        refreshTokenExpiresIn: secondsUntil(refreshExpiresAt, now),
    };
}

/** Start a Ticketing session from verified ID token claims (BR3, BR6). Used by the SSO callback. */
export async function startSession(identity: SessionIdentity, device: DeviceMeta) {
    const now = new Date();
    const jti = newJti();
    const sessionExpiresAt = new Date(now.getTime() + env.SSO_SESSION_MAX_AGE_SEC * 1000);
    const refreshExpiresAt = new Date(Math.min(now.getTime() + env.REFRESH_TOKEN_TTL_SEC * 1000, sessionExpiresAt.getTime()));

    // One transaction: the directory rows, the session, and the first refresh token commit or roll back together
    // (flow.md → Login write, N1). The lock order is `departments`, then `persons` (lib/person-directory.ts).
    const session = await prisma.$transaction(async (tx) => {
        // BR4: a login with any Ticketing key writes the person; an `is_system` account always does (Q14).
        // An existing person is always updated: a login without a key replaces its key snapshot with the empty set (Q2).
        // An unknown person without a key gets no row.
        // The login lock of the sub comes first, so the existence check sees the insert of a parallel login (lib/person-directory.ts).
        await lockLoginOfSub(tx, identity.sub);
        const earnsRow = identity.permissions.length > 0 || identity.is_system
            || (await tx.person.findUnique({ where: { sub: identity.sub }, select: { id: true } })) !== null;
        if (earnsRow) {
            await recordLogin(tx, {
                sub: identity.sub,
                email: identity.email,
                name: identity.name,
                is_system: identity.is_system,
                division: identity.division,
                position: identity.position,
                keys: identity.permissions,
                started_at: now,
            });
        }
        return tx.ssoSession.create({
            data: {
                ...identity,
                started_at: now,
                expires_at: sessionExpiresAt,
                refresh_tokens: {
                    create: {
                        jti,
                        expires_at: refreshExpiresAt,
                        user_agent: device.userAgent.slice(0, 500),
                        ip: device.ip,
                    },
                },
            },
        });
    });
    return { session, ...(await issueTokens(session, jti, refreshExpiresAt, now)) };
}

/** Revoked, rotated, or foreign credentials must not spend the quota of an active session (S15). */
export async function getActiveRefreshRateLimitSession(claims: RefreshClaims): Promise<string | null> {
    const now = new Date();
    const record = await prisma.refreshToken.findFirst({
        where: {
            jti: claims.jti, session_id: claims.fid,
            revoked_at: null, replaced_by_id: null, expires_at: { gt: now },
            session: { sub: claims.sub, ended_at: null, expires_at: { gt: now } },
        },
        select: { session_id: true },
    });
    return record?.session_id ?? null;
}

async function decodeRefresh(rawToken: string): Promise<RefreshClaims> {
    try {
        return await decryptRefresh(rawToken);
    } catch (error) {
        logger.debug("Refresh token decryption failed", {
            error: error instanceof Error ? error.name : "UnknownError",
        });
        throw new UnauthorizedError("Invalid refresh token");
    }
}

/**
 * Rotates a refresh token and issues new tokens.
 * @throws UnauthorizedError (401) when the token is missing, invalid, unknown, or past its own expiry.
 * @throws UnauthorizedError (401) when the session ended, expired, or ended by reuse of a rotated token.
 */
export async function refresh(rawToken: string | undefined, device: DeviceMeta) {
    if (!rawToken) throw new UnauthorizedError("Refresh token required");
    const claims = await decodeRefresh(rawToken);

    const record = await prisma.refreshToken.findUnique({ where: { jti: claims.jti }, include: { session: true } });
    if (!record || record.session_id !== claims.fid || record.session.sub !== claims.sub) {
        throw new UnauthorizedError("Refresh token not recognized");
    }
    const now = new Date();
    const { session } = record;
    // A session past its 12 h limit or ended by logout cannot refresh (BR6).
    if (session.ended_at || session.expires_at <= now) throw new UnauthorizedError("Session ended");
    // Reject tokens at or before the exact expiry boundary.
    if (record.expires_at <= now) throw new UnauthorizedError("Refresh token expired");

    const newJtiValue = newJti();
    const newExpiresAt = refreshExpiry(session, now);

    // Atomic rotation inside one transaction. The row lock on the session serializes refresh with logout and
    // back-channel logout: a session that ended in between is seen here (AB7).
    const outcome = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM sso_sessions
            WHERE id = ${session.id} AND ended_at IS NULL AND expires_at > ${now}
            FOR UPDATE`;
        if (locked.length === 0) return "ended" as const;

        const revoked = await tx.refreshToken.updateMany({
            where: { jti: claims.jti, revoked_at: null, replaced_by_id: null },
            data: { revoked_at: now },
        });
        if (revoked.count === 0) {
            // A rotated token came back: the whole session ends.
            await tx.ssoSession.update({ where: { id: session.id }, data: { ended_at: now, end_reason: "REUSE", id_token: "" } });
            await tx.refreshToken.updateMany({ where: { session_id: session.id, revoked_at: null }, data: { revoked_at: now } });
            return "reuse" as const;
        }
        const created = await tx.refreshToken.create({
            data: {
                jti: newJtiValue,
                session_id: session.id,
                expires_at: newExpiresAt,
                user_agent: device.userAgent.slice(0, 500),
                ip: device.ip,
            },
        });
        await tx.refreshToken.update({ where: { id: record.id }, data: { replaced_by_id: created.id } });
        return "rotated" as const;
    });

    if (outcome === "ended") throw new UnauthorizedError("Session ended");
    if (outcome === "reuse") {
        await forgetSessions([session.id]);
        throw new UnauthorizedError("Refresh token reuse detected");
    }

    return issueTokens(session, newJtiValue, newExpiresAt, now);
}

/**
 * End the session of a current refresh token (flow.md → Session lifecycle) and return it, so the caller can
 * build the ERP end-session URL. A token that is rotated, revoked, expired, or unknown ends nothing and is 401:
 * a stale token must not reveal the ID token hint.
 */
export async function logout(rawToken: string | undefined): Promise<SsoSession> {
    if (!rawToken) throw new UnauthorizedError("Refresh token required");
    const claims = await decodeRefresh(rawToken);
    const now = new Date();
    const record = await prisma.refreshToken.findUnique({ where: { jti: claims.jti }, include: { session: true } });
    if (
        !record ||
        record.session_id !== claims.fid ||
        record.session.sub !== claims.sub ||
        record.revoked_at !== null ||
        record.replaced_by_id !== null ||
        record.expires_at <= now
    ) throw new UnauthorizedError("Refresh token not recognized");

    const session = await prisma.$transaction(async (tx) => {
        // The guard on ended_at makes a concurrent logout or back-channel logout end the session once.
        const ended = await tx.ssoSession.updateMany({
            where: { id: record.session_id, ended_at: null },
            // The ID token is only needed for the hint below, which uses the copy read before this write (review L3).
            data: { ended_at: now, end_reason: "LOGOUT", id_token: "" },
        });
        if (ended.count === 0) return undefined;
        await tx.refreshToken.updateMany({ where: { session_id: record.session_id, revoked_at: null }, data: { revoked_at: now } });
        return { ...record.session, ended_at: now, end_reason: "LOGOUT" as const };
    });
    if (!session) throw new UnauthorizedError("Session ended");
    await forgetSessions([session.id]);
    return session;
}
