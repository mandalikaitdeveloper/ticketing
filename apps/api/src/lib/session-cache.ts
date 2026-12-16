import { env } from "../config/env.js";
import prisma from "../config/prisma.js";
import { redisClient } from "../config/redis.js";
import { logger } from "./logger.js";

// `authenticate` asks the database about a session at most once per window. Every path that ends a session
// deletes its key after the commit, so the end takes effect at once (docs/modules/auth/flow.md).
export const SESSION_ACTIVE_CACHE_SEC = 30;
export const sessionActiveKey = (sessionId: string): string => `session:active:${sessionId}`;
// An end writes this key with the delete. A fill that read the database before the end finds it and writes nothing (S25).
// It outlives every access token of that session: after ACCESS_TOKEN_TTL_SEC, `authenticate` rejects the token on
// `exp` before the cache matters. The cache window and a margin cover a fill that is still running at that time.
const SESSION_ENDED_MARGIN_SEC = 60;
export const SESSION_ENDED_TTL_SEC = env.ACCESS_TOKEN_TTL_SEC + SESSION_ACTIVE_CACHE_SEC + SESSION_ENDED_MARGIN_SEC;
export const sessionEndedKey = (sessionId: string): string => `session:ended:${sessionId}`;

// One atomic step: SET the positive entry only when no end marker exists.
const FILL_UNLESS_ENDED = `if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
return 1`;

/** True when the session exists, belongs to `sub`, has not ended, and has not passed its 12 h limit. */
export async function isSessionActive(sessionId: string, sub: string): Promise<boolean> {
    const key = sessionActiveKey(sessionId);
    try {
        if ((await redisClient.get(key)) === sub) return true;
    } catch (error) {
        logger.warn("Session cache read failed", { error: error instanceof Error ? error.name : "UnknownError" });
    }
    const now = new Date();
    const session = await prisma.ssoSession.findFirst({
        where: { id: sessionId, sub, ended_at: null, expires_at: { gt: now } },
        select: { expires_at: true },
    });
    if (!session) return false;
    // The cache never outlives the session itself.
    const ttl = Math.min(SESSION_ACTIVE_CACHE_SEC, Math.floor((session.expires_at.getTime() - now.getTime()) / 1000));
    if (ttl > 0) {
        await redisClient.eval(FILL_UNLESS_ENDED, 2, key, sessionEndedKey(sessionId), sub, ttl).catch((error: unknown) =>
            logger.warn("Session cache write failed", { error: error instanceof Error ? error.name : "UnknownError" }));
    }
    return true;
}

/** Call after the transaction that ended the sessions has committed. */
export async function forgetSessions(sessionIds: string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    // MULTI: no fill can run between the marker and the delete.
    const pipeline = redisClient.multi();
    for (const id of sessionIds) pipeline.set(sessionEndedKey(id), "1", "EX", SESSION_ENDED_TTL_SEC);
    pipeline.del(...sessionIds.map(sessionActiveKey));
    await pipeline.exec().catch((error: unknown) =>
        logger.warn("Session cache delete failed", { error: error instanceof Error ? error.name : "UnknownError" }));
}
