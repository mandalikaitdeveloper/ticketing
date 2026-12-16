import prisma from "../../../config/prisma.js";
import { env } from "../../../config/env.js";

export const SESSION_CLEANUP_BATCH = 1000;
const DAY_MS = 86_400_000;

type Cutoff = { cutoff: Date };
type Counts = { deleted: number; batches: number };

async function deleteOldSessions({ cutoff }: Cutoff): Promise<Counts> {
    const guard = { OR: [{ ended_at: { lt: cutoff } }, { ended_at: null, expires_at: { lt: cutoff } }] };
    let deleted = 0;
    let batches = 0;
    for (;;) {
        const rows = await prisma.ssoSession.findMany({ where: guard, select: { id: true }, take: SESSION_CLEANUP_BATCH });
        if (rows.length === 0) break;
        const result = await prisma.ssoSession.deleteMany({ where: { id: { in: rows.map((row) => row.id) }, ...guard } });
        deleted += result.count;
        batches += 1;
        if (rows.length < SESSION_CLEANUP_BATCH) break;
    }
    return { deleted, batches };
}

async function deleteOldRefreshTokens({ cutoff }: Cutoff): Promise<Counts> {
    let deleted = 0;
    let batches = 0;
    for (;;) {
        const rows = await prisma.refreshToken.findMany({ where: { expires_at: { lt: cutoff } }, select: { id: true }, take: SESSION_CLEANUP_BATCH });
        if (rows.length === 0) break;
        const result = await prisma.refreshToken.deleteMany({ where: { id: { in: rows.map((row) => row.id) }, expires_at: { lt: cutoff } } });
        deleted += result.count;
        batches += 1;
        if (rows.length < SESSION_CLEANUP_BATCH) break;
    }
    return { deleted, batches };
}

/**
 * Deletes session rows 30 days (REFRESH_TOKEN_RETENTION_DAYS) after the session ended, or after it expired
 * without a logout (data.md → Delete strategy, D11). Refresh tokens go with their session (cascade); the job
 * also deletes a token whose own expiry is that old. The cutoff is computed once per run. Each delete repeats
 * its guard, so a row that changed after the select stays, and a second run deletes nothing more (J03).
 */
export async function cleanupSessions(now = new Date()): Promise<Counts> {
    const cutoff = new Date(now.getTime() - env.REFRESH_TOKEN_RETENTION_DAYS * DAY_MS);
    const sessions = await deleteOldSessions({ cutoff });
    const tokens = await deleteOldRefreshTokens({ cutoff });
    return { deleted: sessions.deleted + tokens.deleted, batches: sessions.batches + tokens.batches };
}
