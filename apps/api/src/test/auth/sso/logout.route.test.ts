import { beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../../config/env.js";
import { redisClient } from "../../../config/redis.js";
import { ResponseLogoutSchema } from "../../../modules/auth/auth.schema.js";
import { createSessionToken } from "../../helpers/session.js";
import { setCookieLine, useFakeProvider } from "./helpers.js";
import type { FakeProvider } from "./fake-provider.js";

let provider: FakeProvider;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
});

const logout = (refreshToken?: string) =>
    app.request("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(refreshToken ? { Cookie: `${env.REFRESH_COOKIE_NAME}=${refreshToken}` } : {}) },
        body: "{}",
    });
const logoutRows = (email: string) => prisma.loggingActivity.count({ where: { email, activity: "LOGOUT" } });

describe("POST /api/auth/logout (plan AC24)", () => {
    test("ends the session, clears the cookie, logs LOGOUT, and returns the ERP end-session URL", async () => {
        const { session, refreshToken } = await createSessionToken({ email: "out@test.local" });
        await prisma.ssoSession.update({ where: { id: session.id }, data: { id_token: "the.id.token" } });

        const res = await logout(refreshToken);

        expect(res.status).toBe(200);
        const { end_session_url } = ResponseLogoutSchema.parse((await res.json()).data);
        const url = new URL(end_session_url);
        expect(`${url.origin}${url.pathname}`).toBe(`${env.ERP_OIDC_ISSUER}/logout`);
        expect(url.searchParams.get("id_token_hint")).toBe("the.id.token");
        expect(url.searchParams.get("post_logout_redirect_uri")).toBe(env.ERP_POST_LOGOUT_REDIRECT_URI);
        expect(setCookieLine(res, env.REFRESH_COOKIE_NAME)).toContain("Max-Age=0");
        const ended = await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } });
        expect(ended).toMatchObject({ end_reason: "LOGOUT" });
        expect(ended.ended_at).not.toBeNull();
        expect(await logoutRows("out@test.local")).toBe(1);
    });

    test("clears the stored ID token after it built the hint (review L3) and sends no-store (review L2)", async () => {
        const { session, refreshToken } = await createSessionToken();
        await prisma.ssoSession.update({ where: { id: session.id }, data: { id_token: "hint.to.use" } });

        const res = await logout(refreshToken);

        expect(res.headers.get("cache-control")).toContain("no-store");
        expect(new URL((await res.json()).data.end_session_url).searchParams.get("id_token_hint")).toBe("hint.to.use");
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).id_token).toBe("");
    });

    test("401 without a refresh cookie", async () => {
        expect((await logout()).status).toBe(401);
    });

    test("401 for a token that is not a refresh token, and no session ends", async () => {
        const { accessToken, session } = await createSessionToken();

        expect((await logout(accessToken)).status).toBe(401);
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).ended_at).toBeNull();
    });

    test("401 for a second logout with the same token: no second row, no ID token returned", async () => {
        const { refreshToken } = await createSessionToken({ email: "twice@test.local" });
        await logout(refreshToken);

        const again = await logout(refreshToken);

        expect(again.status).toBe(401);
        expect(await again.text()).not.toContain("id_token_hint");
        expect(await logoutRows("twice@test.local")).toBe(1);
    });

    test("401 for a rotated token, and the session stays active", async () => {
        const { session, refreshToken } = await createSessionToken();
        await app.request("/api/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `${env.REFRESH_COOKIE_NAME}=${refreshToken}` }, body: "{}" });

        expect((await logout(refreshToken)).status).toBe(401);
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).ended_at).toBeNull();
    });

    test("still ends the Ticketing session when ERP discovery is down, and falls back to the signed-out page", async () => {
        const { session, refreshToken } = await createSessionToken({ email: "down@test.local" });
        provider.state.networkDown = true;

        const res = await logout(refreshToken);

        expect(res.status).toBe(200);
        expect((await res.json()).data.end_session_url).toBe(env.ERP_POST_LOGOUT_REDIRECT_URI);
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).end_reason).toBe("LOGOUT");
        expect(await logoutRows("down@test.local")).toBe(1);
    });
});
