import { afterEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { getSessionIdentity } from "../../modules/application/me/me.service.js";
import { createSessionToken } from "../helpers/session.js";

// Fixture prefix `mes-`: cleanup deletes only these rows.
afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "mes-" } } });
});

describe("getSessionIdentity errors (A11)", () => {
    test("a caller without a session id (fid) is 401 Session required", async () => {
        await expect(getSessionIdentity({ id: "mes-nofid" })).rejects.toMatchObject({ statusCode: 401, message: "Session required" });
    });

    test("an unknown session id is 401 Session ended", async () => {
        await expect(getSessionIdentity({ id: "mes-unknown", fid: crypto.randomUUID() })).rejects.toMatchObject({
            statusCode: 401, message: "Session ended",
        });
    });

    test("an ended session is 401 Session ended", async () => {
        const { session } = await createSessionToken({ sub: "mes-ended", endedAt: new Date() });

        await expect(getSessionIdentity({ id: session.sub, fid: session.id })).rejects.toMatchObject({ statusCode: 401, message: "Session ended" });
    });

    test("an expired session is 401 Session ended", async () => {
        const { session } = await createSessionToken({ sub: "mes-expired", startedAt: new Date(Date.now() - 100_000), expiresAt: new Date(Date.now() - 1_000) });

        await expect(getSessionIdentity({ id: session.sub, fid: session.id })).rejects.toMatchObject({ statusCode: 401, message: "Session ended" });
    });

    test("a session id that belongs to another sub is 401 Session ended", async () => {
        const { session } = await createSessionToken({ sub: "mes-owner" });

        await expect(getSessionIdentity({ id: "mes-other", fid: session.id })).rejects.toMatchObject({ statusCode: 401, message: "Session ended" });
    });

    test("a live session returns its identity", async () => {
        const { session } = await createSessionToken({ sub: "mes-live", email: "mes-live@test.local" });

        expect(await getSessionIdentity({ id: session.sub, fid: session.id })).toMatchObject({ sub: "mes-live", email: "mes-live@test.local" });
    });
});
