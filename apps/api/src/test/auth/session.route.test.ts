import { describe, test, expect } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { decryptAccess, decryptRefresh } from "../../lib/paseto.js";
import { ResponseRefreshSchema } from "@ticketing/shared/auth/auth.schema";
import { getActiveRefreshRateLimitSession } from "../../modules/auth/auth.service.js";
import { createSessionToken } from "../helpers/session.js";

const HOUR_MS = 3_600_000;
const cookie = (token: string) => `${env.REFRESH_COOKIE_NAME}=${token}`;

// The rotated refresh token lives only in the Set-Cookie header (review fe F2, FS02).
const cookieToken = (res: Response): string =>
    decodeURIComponent((res.headers.getSetCookie().find((line) => line.startsWith(`${env.REFRESH_COOKIE_NAME}=`)) ?? "").split(";")[0]!.slice(env.REFRESH_COOKIE_NAME.length + 1));

function post(path: string, init: { cookie?: string; body?: unknown } = {}) {
    return app.request(`/api/auth${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(init.cookie ? { Cookie: init.cookie } : {}) },
        body: JSON.stringify(init.body ?? {}),
    });
}

describe("POST /api/auth/login (removed)", () => {
    test("returns 404 (plan AC2)", async () => {
        const res = await post("/login", { body: { email: "a@b.c", password: "x" } });
        expect(res.status).toBe(404);
    });
});

describe("POST /api/auth/refresh", () => {
    test("401 without a refresh token", async () => {
        expect((await post("/refresh")).status).toBe(401);
    });

    test("401 for a token that is not a refresh token", async () => {
        const { accessToken } = await createSessionToken();
        expect((await post("/refresh", { cookie: cookie(accessToken) })).status).toBe(401);
    });

    test("rotates the token and builds the access token from the session claims", async () => {
        const { session, refreshToken, jti } = await createSessionToken({
            is_system: false, permissions: ["ticketing:integration:read"], division: "ops", position: "staff",
        });

        const res = await post("/refresh", { cookie: cookie(refreshToken) });

        expect(res.status).toBe(200);
        const { data } = await res.json();
        const access = await decryptAccess(data.accessToken);
        expect(access).toMatchObject({ sub: session.sub, fid: session.id, perms: ["ticketing:integration:read"], is_system: false, role: "ops/staff", email: session.email });
        const next = await decryptRefresh(cookieToken(res));
        expect(next.jti).not.toBe(jti);
        const setCookie = res.headers.get("set-cookie") ?? "";
        expect(setCookie).toContain(`${env.REFRESH_COOKIE_NAME}=${cookieToken(res)}`);
        expect(setCookie).toContain("HttpOnly");
        expect(setCookie).toContain("SameSite=Strict");
        expect(setCookie).toContain("Path=/api/auth");
        const old = await prisma.refreshToken.findUniqueOrThrow({ where: { jti } });
        expect(old.revoked_at).not.toBeNull();
        expect(old.replaced_by_id).not.toBeNull();
    });

    test("the response body carries only the access token fields, never the refresh token (review fe F2, FS02)", async () => {
        const { refreshToken } = await createSessionToken();

        const res = await post("/refresh", { cookie: cookie(refreshToken) });

        expect(res.status).toBe(200);
        const body = await res.json();
        expect(Object.keys(body.data).sort()).toEqual(["accessToken", "accessTokenExpiresIn"]);
        expect(ResponseRefreshSchema.safeParse(body.data).success).toBe(true);
        expect(JSON.stringify(body)).not.toContain(cookieToken(res));
        expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    });

    test("401 for a refresh token in the body without the cookie", async () => {
        const { refreshToken, jti } = await createSessionToken();

        const res = await post("/refresh", { body: { refreshToken } });

        expect(res.status).toBe(401);
        expect((await prisma.refreshToken.findUniqueOrThrow({ where: { jti } })).revoked_at).toBeNull();
    });

    test("a body refresh token does not override the cookie", async () => {
        const live = await createSessionToken();
        const other = await createSessionToken();

        const res = await post("/refresh", { cookie: cookie(live.refreshToken), body: { refreshToken: other.refreshToken } });

        expect(res.status).toBe(200);
        expect((await prisma.refreshToken.findUniqueOrThrow({ where: { jti: live.jti } })).revoked_at).not.toBeNull();
        expect((await prisma.refreshToken.findUniqueOrThrow({ where: { jti: other.jti } })).revoked_at).toBeNull();
    });

    test("accepts an empty JSON object and a request without a body", async () => {
        const a = await createSessionToken();
        const b = await createSessionToken();

        expect((await post("/refresh", { cookie: cookie(a.refreshToken) })).status).toBe(200);
        const noBody = await app.request("/api/auth/refresh", { method: "POST", headers: { Cookie: cookie(b.refreshToken) } });
        expect(noBody.status).toBe(200);
    });

    test("the refresh response is not cacheable (review L2)", async () => {
        const { refreshToken } = await createSessionToken();

        const res = await post("/refresh", { cookie: cookie(refreshToken) });

        expect(res.headers.get("cache-control")).toContain("no-store");
    });

    test("a refresh that ends the session by reuse clears the stored ID token (review L3)", async () => {
        const { session, refreshToken } = await createSessionToken();
        await post("/refresh", { cookie: cookie(refreshToken) });
        await post("/refresh", { cookie: cookie(refreshToken) });

        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).id_token).toBe("");
    });

    test("a refresh token never outlives its session", async () => {
        const expiresAt = new Date(Date.now() + HOUR_MS);
        const { session, refreshToken } = await createSessionToken({ expiresAt });

        const res = await post("/refresh", { cookie: cookie(refreshToken) });

        expect(res.status).toBe(200);
        const next = await decryptRefresh(cookieToken(res));
        const row = await prisma.refreshToken.findUniqueOrThrow({ where: { jti: next.jti } });
        expect(row.session_id).toBe(session.id);
        expect(row.expires_at.getTime()).toBeLessThanOrEqual(expiresAt.getTime());
    });

    test("401 12 h 1 min after login (plan AC26)", async () => {
        const startedAt = new Date(Date.now() - (12 * HOUR_MS + 60_000));
        const { refreshToken } = await createSessionToken({ startedAt });

        expect((await post("/refresh", { cookie: cookie(refreshToken) })).status).toBe(401);
    });

    test("401 for a session that ended", async () => {
        const { refreshToken } = await createSessionToken({ endedAt: new Date() });

        expect((await post("/refresh", { cookie: cookie(refreshToken) })).status).toBe(401);
    });

    test("reuse of a rotated token ends the whole session (AB7)", async () => {
        const { session, refreshToken } = await createSessionToken();
        const first = await post("/refresh", { cookie: cookie(refreshToken) });
        const newer = cookieToken(first);

        const replay = await post("/refresh", { cookie: cookie(refreshToken) });

        expect(replay.status).toBe(401);
        const ended = await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } });
        expect(ended.end_reason).toBe("REUSE");
        expect(ended.ended_at).not.toBeNull();
        expect((await post("/refresh", { cookie: cookie(newer) })).status).toBe(401);
    });

    test("parallel refresh with one token rotates once and ends the session", async () => {
        const { session, refreshToken } = await createSessionToken();

        const results = await Promise.all([1, 2].map(() => post("/refresh", { cookie: cookie(refreshToken) })));

        expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
        const ended = await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } });
        expect(ended.end_reason).toBe("REUSE");
    });
});

describe("POST /api/auth/logout", () => {
    test("401 for a refresh token in the body without the cookie, and the session stays live (review fe F2)", async () => {
        const { session, refreshToken } = await createSessionToken();

        const res = await post("/logout", { body: { refreshToken } });

        expect(res.status).toBe(401);
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).ended_at).toBeNull();
    });

    test("ends the session, clears the cookie, and logs LOGOUT", async () => {
        const { session, refreshToken } = await createSessionToken({ email: "logout-route@test.local" });

        const res = await post("/logout", { cookie: cookie(refreshToken) });

        expect(res.status).toBe(200);
        expect(res.headers.get("set-cookie") ?? "").toContain("Max-Age=0");
        const ended = await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } });
        expect(ended.end_reason).toBe("LOGOUT");
        expect(await prisma.loggingActivity.count({ where: { email: "logout-route@test.local", activity: "LOGOUT" } })).toBe(1);
        expect((await post("/refresh", { cookie: cookie(refreshToken) })).status).toBe(401);
    });

    test("a second logout with the same token changes nothing", async () => {
        const { refreshToken } = await createSessionToken({ email: "logout-twice@test.local" });
        await post("/logout", { cookie: cookie(refreshToken) });

        const res = await post("/logout", { cookie: cookie(refreshToken) });

        expect(res.status).toBe(401);
        expect(await prisma.loggingActivity.count({ where: { email: "logout-twice@test.local", activity: "LOGOUT" } })).toBe(1);
    });

    test("an invalid token ends no session", async () => {
        const { session } = await createSessionToken();

        const res = await post("/logout", { cookie: cookie("forged") });

        expect(res.status).toBe(401);
        expect((await prisma.ssoSession.findUniqueOrThrow({ where: { id: session.id } })).ended_at).toBeNull();
    });
});

describe("getActiveRefreshRateLimitSession (S15)", () => {
    test("returns the session id of a current token and null for every other state", async () => {
        const live = await createSessionToken();
        const ended = await createSessionToken({ endedAt: new Date() });
        const rotated = await createSessionToken();
        await post("/refresh", { cookie: cookie(rotated.refreshToken) });

        expect(await getActiveRefreshRateLimitSession(await decryptRefresh(live.refreshToken))).toBe(live.session.id);
        expect(await getActiveRefreshRateLimitSession(await decryptRefresh(ended.refreshToken))).toBeNull();
        expect(await getActiveRefreshRateLimitSession(await decryptRefresh(rotated.refreshToken))).toBeNull();
    });
});
