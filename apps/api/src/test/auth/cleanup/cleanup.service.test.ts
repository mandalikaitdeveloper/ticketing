import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { cleanupSessions } from "../../../modules/auth/cleanup/cleanup.service.js";

// README BR9, AC3: session rows go 30 days after the session ended or expired.
const PREFIX = `sc${Date.now().toString(36)}`;
const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

async function session(name: string, options: { endedDaysAgo?: number; expiresDaysAgo?: number; tokenExpiresDaysAgo?: number } = {}) {
    const { endedDaysAgo, expiresDaysAgo = -1, tokenExpiresDaysAgo = expiresDaysAgo } = options;
    return prisma.ssoSession.create({
        data: {
            sub: `${PREFIX}-${name}`, sid: `${PREFIX}-${name}`, email: `${name}@test.local`, name, is_system: false, permissions: [], id_token: "t",
            started_at: daysAgo(40), expires_at: daysAgo(expiresDaysAgo),
            ended_at: endedDaysAgo === undefined ? null : daysAgo(endedDaysAgo),
            end_reason: endedDaysAgo === undefined ? null : "LOGOUT",
            refresh_tokens: { create: { jti: `${PREFIX}-${name}-jti`, expires_at: daysAgo(tokenExpiresDaysAgo) } },
        },
    });
}
const exists = async (name: string) => (await prisma.ssoSession.count({ where: { sub: `${PREFIX}-${name}` } })) === 1;
const tokenExists = async (name: string) => (await prisma.refreshToken.count({ where: { jti: `${PREFIX}-${name}-jti` } })) === 1;

async function clear() {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
}
beforeEach(clear);
afterEach(clear);

describe("cleanupSessions", () => {
    test("deletes a session that ended 31 days ago and keeps one that ended 29 days ago (README AC3)", async () => {
        await session("ended31", { endedDaysAgo: 31, expiresDaysAgo: 31 });
        await session("ended29", { endedDaysAgo: 29, expiresDaysAgo: 29 });

        const result = await cleanupSessions();

        expect(await exists("ended31")).toBe(false);
        expect(await exists("ended29")).toBe(true);
        expect(result.deleted).toBeGreaterThanOrEqual(1);
    });

    test("deletes a session that expired 31 days ago without a logout, and keeps one that expired 29 days ago", async () => {
        await session("expired31", { expiresDaysAgo: 31 });
        await session("expired29", { expiresDaysAgo: 29 });

        await cleanupSessions();

        expect(await exists("expired31")).toBe(false);
        expect(await exists("expired29")).toBe(true);
    });

    test("keeps an active session", async () => {
        await session("active", { expiresDaysAgo: -1 });

        await cleanupSessions();

        expect(await exists("active")).toBe(true);
        expect(await tokenExists("active")).toBe(true);
    });

    test("a session that ended recently stays even when its expiry is old", async () => {
        await session("recent-end", { endedDaysAgo: 1, expiresDaysAgo: 35 });

        await cleanupSessions();

        expect(await exists("recent-end")).toBe(true);
    });

    test("deletes the refresh tokens of a deleted session (cascade)", async () => {
        await session("cascade", { endedDaysAgo: 31, expiresDaysAgo: 31 });

        await cleanupSessions();

        expect(await tokenExists("cascade")).toBe(false);
    });

    test("deletes a refresh token 31 days past its expiry even when its session stays", async () => {
        await session("old-token", { expiresDaysAgo: -1, tokenExpiresDaysAgo: 31 });

        await cleanupSessions();

        expect(await exists("old-token")).toBe(true);
        expect(await tokenExists("old-token")).toBe(false);
    });

    test("uses the cutoff of the given time and is idempotent", async () => {
        await session("later", { endedDaysAgo: 5, expiresDaysAgo: 5 });
        const future = new Date(Date.now() + 30 * DAY_MS);

        await cleanupSessions(future);
        const again = await cleanupSessions(future);

        expect(await exists("later")).toBe(false);
        expect(again.deleted).toBe(0);
    });
});
