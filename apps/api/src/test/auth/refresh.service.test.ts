import { afterEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { refresh } from "../../modules/auth/auth.service.js";
import { createSessionToken } from "../helpers/session.js";

// Fixture prefix `rfs-`: cleanup deletes only these rows.
const DEVICE = { ip: "127.0.0.1", userAgent: "bun-test" };

afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "rfs-" } } });
});

describe("refresh", () => {
    test("a refresh token past its own expiry is 401 while the session is still live (A11)", async () => {
        const { session, refreshToken } = await createSessionToken({ sub: "rfs-expired" });
        await prisma.refreshToken.updateMany({ where: { session_id: session.id }, data: { expires_at: new Date(Date.now() - 1_000) } });

        await expect(refresh(refreshToken, DEVICE)).rejects.toMatchObject({ statusCode: 401, message: "Refresh token expired" });

        // The session stays live and no new token is issued.
        const live = await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id }, include: { refresh_tokens: true } });
        expect(live.ended_at).toBeNull();
        expect(live.refresh_tokens).toHaveLength(1);
        expect(live.refresh_tokens[0]?.revoked_at).toBeNull();
    });

    test("an ended session is 401 Session ended, before the token expiry is read", async () => {
        const { refreshToken } = await createSessionToken({ sub: "rfs-ended", endedAt: new Date() });

        await expect(refresh(refreshToken, DEVICE)).rejects.toMatchObject({ statusCode: 401, message: "Session ended" });
    });

    test("a missing token is 401", async () => {
        await expect(refresh(undefined, DEVICE)).rejects.toMatchObject({ statusCode: 401, message: "Refresh token required" });
    });
});
