import { beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { redisClient } from "../../../config/redis.js";
import { callback, cookieValue, errorUrl, LOGIN_COOKIE, setCookieLine, startLogin, useFakeProvider } from "./helpers.js";
import type { FakeProvider } from "./fake-provider.js";

// ADR 0011 items 3 and 9: Ticketing never takes a DRP ID token or a DRP login cookie.
let provider: FakeProvider;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
});

describe("SSO isolation from DRP", () => {
    test("asks ERP for client ticketing", async () => {
        const { authorize } = await startLogin();

        expect(authorize?.searchParams.get("client_id")).toBe("ticketing");
    });

    test("refuses an ID token for the audience drp", async () => {
        const login = await startLogin();
        const code = provider.issueCode({ codeChallenge: login.challenge, nonce: login.nonce, aud: "drp" });

        const res = await callback({ code, state: login.state }, login.loginId);

        expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
        expect(await prisma.ssoSession.count({ where: { started_at: { gte: FILE_START } } })).toBe(0);
    });

    test("with a DRP login cookie on the same host, reads and clears only the Ticketing login cookie", async () => {
        const login = await startLogin();
        const code = provider.issueCode({ codeChallenge: login.challenge, nonce: login.nonce });
        const query = new URLSearchParams({ code, state: login.state }).toString();

        const res = await app.request(`/api/auth/sso/callback?${query}`, {
            headers: { Cookie: `SSO-LOGIN=drp-login-id; ${LOGIN_COOKIE}=${login.loginId}` },
        });

        expect(login.loginId).toBeDefined();
        expect(await prisma.ssoSession.count({ where: { started_at: { gte: FILE_START } } })).toBe(1);
        expect(setCookieLine(res, LOGIN_COOKIE)).toContain("Max-Age=0");
        expect(cookieValue(res, "SSO-LOGIN")).toBeUndefined();
    });
});
