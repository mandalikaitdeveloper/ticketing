import { beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../../config/env.js";
import { redisClient } from "../../../config/redis.js";
import { decryptAccess } from "../../../lib/paseto.js";
import { callback, cookieValue, errorUrl, LOGIN_COOKIE, setCookieLine, startLogin, useFakeProvider } from "./helpers.js";
import type { FakeProvider } from "./fake-provider.js";

let provider: FakeProvider;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { created_at: { gte: FILE_START } } });
    // The login writes the directory for the fake account `acc-1` and the division `it`. Scoped cleanup, persons before departments.
    await prisma.person.deleteMany({ where: { sub: { startsWith: "acc-" } } });
    await prisma.department.deleteMany({ where: { slug: "it" } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
});

const sessions = () => prisma.ssoSession.count({ where: { started_at: { gte: FILE_START } } });

function expectLoginCookieCleared(res: Response): void {
    const line = setCookieLine(res, LOGIN_COOKIE);
    expect(line).toContain("Max-Age=0");
    expect(line).toContain("Path=/api/auth/sso");
    expect(line).toContain("SameSite=Lax");
    expect(line).toContain("HttpOnly");
}

describe("GET /api/auth/sso/login", () => {
    test("redirects to ERP authorize with S256, state, and nonce (plan AC11)", async () => {
        const { res, authorize, state, nonce, challenge, loginId } = await startLogin("/category");

        expect(res.status).toBe(302);
        expect(`${authorize?.origin}${authorize?.pathname}`).toBe(`${env.ERP_OIDC_ISSUER}/authorize`);
        expect(authorize?.searchParams.get("response_type")).toBe("code");
        expect(authorize?.searchParams.get("client_id")).toBe(env.ERP_OIDC_CLIENT_ID);
        expect(authorize?.searchParams.get("redirect_uri")).toBe(env.ERP_OIDC_REDIRECT_URI);
        expect(authorize?.searchParams.get("scope")).toContain("openid");
        expect(authorize?.searchParams.get("code_challenge_method")).toBe("S256");
        expect(challenge).toHaveLength(43);
        expect(state.length).toBeGreaterThanOrEqual(32);
        expect(nonce.length).toBeGreaterThanOrEqual(32);
        expect(loginId).toBeDefined();
    });

    test("binds the login to the browser with a short-lived cookie and one Redis record", async () => {
        const { res, loginId, state, nonce } = await startLogin("/category");

        const line = setCookieLine(res, LOGIN_COOKIE);
        expect(line).toContain("HttpOnly");
        expect(line).toContain("SameSite=Lax");
        expect(line).toContain("Path=/api/auth/sso");
        expect(line).toContain("Max-Age=600");
        expect(loginId).toMatch(/^[A-Za-z0-9_-]{43}$/);
        const key = `sso:login:${loginId}`;
        const stored = JSON.parse((await redisClient.get(key)) ?? "{}");
        expect(stored).toMatchObject({ state, nonce, return_to: "/category" });
        expect(stored.verifier).toBeString();
        expect(await redisClient.ttl(key)).toBeGreaterThan(0);
        expect(await redisClient.ttl(key)).toBeLessThanOrEqual(600);
    });

    test("each login gets its own id, state, and nonce", async () => {
        const a = await startLogin();
        const b = await startLogin();

        expect(a.loginId).not.toBe(b.loginId);
        expect(a.state).not.toBe(b.state);
        expect(a.nonce).not.toBe(b.nonce);
    });

    test("answers provider_error when ERP discovery fails", async () => {
        provider.state.networkDown = true;

        const { res } = await startLogin();

        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
    });
});

describe("GET /api/auth/sso/callback", () => {
    async function loginWith(spec: Partial<Parameters<FakeProvider["issueCode"]>[0]> = {}, returnTo?: string) {
        const login = await startLogin(returnTo);
        const code = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge, ...spec });
        const res = await callback({ code, state: login.state }, login.loginId);
        return { login, code, res };
    }

    test("starts the session, sets the refresh cookie, clears the login cookie, and logs LOGIN (README AC2)", async () => {
        const { res } = await loginWith({ claims: { email: "dev@erp.local", erp_is_system: true } });

        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(`${env.WEB_APP_URL}/`);
        const refresh = setCookieLine(res, env.REFRESH_COOKIE_NAME);
        expect(refresh).toContain("HttpOnly");
        expect(refresh).toContain("SameSite=Strict");
        expect(refresh).toContain("Path=/api/auth");
        expectLoginCookieCleared(res);
        const session = await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } });
        expect(session).toMatchObject({ sub: "acc-1", sid: "sid-1", email: "dev@erp.local", name: "Dev", is_system: true, division: "it", position: "lead" });
        expect(session.expires_at.getTime() - session.started_at.getTime()).toBe(env.SSO_SESSION_MAX_AGE_SEC * 1000);
        expect(await prisma.loggingActivity.count({ where: { email: "dev@erp.local", activity: "LOGIN" } })).toBe(1);
        expect(provider.state.tokenRequests).toBe(1);
    });

    // Postgres refuses a NUL byte in text (L201). A display claim loses its control characters; the login goes on.
    test("strips control characters from the display claims (name, division, position) instead of a 500", async () => {
        const { res } = await loginWith({ claims: { name: "De\u0000v\nX", erp_division: "i\u0000t", erp_position: "le\u0000ad\t", app_permissions: ["ticketing:ticket:create"] } });

        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(`${env.WEB_APP_URL}/`);
        expect(await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } })).toMatchObject({ name: "DevX", division: "it", position: "lead" });
        expect(await prisma.person.findFirstOrThrow({ where: { sub: "acc-1" } })).toMatchObject({ name: "DevX" });
    });

    // L202: the display claims also lose C1 controls and bidi controls (browser QA r2, item 3).
    test("strips C1 and bidi controls from the display claims", async () => {
        const { res } = await loginWith({ claims: { name: "De\u0085v‮X⁦", erp_division: "i\u0085t‏", erp_position: "le‪ad⁩", app_permissions: ["ticketing:ticket:create"] } });

        expect(res.status).toBe(302);
        expect(await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } })).toMatchObject({ name: "DevX", division: "it", position: "lead" });
        expect(await prisma.person.findFirstOrThrow({ where: { sub: "acc-1" } })).toMatchObject({ name: "DevX" });
    });

    test("a division or position of C1 and bidi controls only becomes null", async () => {
        const { res } = await loginWith({ claims: { erp_division: "\u0085‮", erp_position: "⁦\u009f" } });

        expect(res.status).toBe(302);
        expect(await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } })).toMatchObject({ division: null, position: null });
    });

    test("a division or position of control characters only becomes null", async () => {
        const { res } = await loginWith({ claims: { erp_division: "\u0000", erp_position: "\n\u0000" } });

        expect(res.status).toBe(302);
        expect(await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } })).toMatchObject({ division: null, position: null });
    });

    test("never returns the ID token", async () => {
        const { res } = await loginWith();

        const session = await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } });
        expect(session.id_token.split(".")).toHaveLength(3);
        expect(await res.text()).not.toContain(session.id_token);
        expect(res.headers.get("location") ?? "").not.toContain(session.id_token);
        expect(res.headers.getSetCookie().join(";")).not.toContain(session.id_token);
    });

    test("keeps only registry keys in the session, GET /api/app/me, and the access token; a removed key and an unknown key drop (AC7, AB3)", async () => {
        const { res } = await loginWith({
            claims: { app_permissions: ["ticketing:integration:read", "ticketing:holiday:read", "unknown:key"], erp_is_system: false },
        });
        const refreshToken = cookieValue(res, env.REFRESH_COOKIE_NAME) ?? "";
        const refreshed = await app.request("/api/auth/refresh", {
            method: "POST", headers: { "Content-Type": "application/json", Cookie: `${env.REFRESH_COOKIE_NAME}=${refreshToken}` }, body: "{}",
        });
        const { accessToken } = (await refreshed.json()).data;

        const me = await app.request("/api/app/me", { headers: { Authorization: `Bearer ${accessToken}` } });

        expect(me.status).toBe(200);
        const body = (await me.json()).data;
        expect(body.permissions).toEqual(["ticketing:holiday:read"]);
        expect(body.is_system).toBe(false);
        expect((await decryptAccess(accessToken)).perms).toEqual(["ticketing:holiday:read"]);
        const stored = await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } });
        expect(stored.permissions).toEqual(["ticketing:holiday:read"]);
    });

    test("stores no division or position when ERP sends none", async () => {
        await loginWith({ claims: { erp_division: null, erp_position: null } });

        expect(await prisma.ssoSession.findFirstOrThrow({ where: { started_at: { gte: FILE_START } } })).toMatchObject({ division: null, position: null });
    });

    describe("person directory at login (department module BR4, BR8, BR10)", () => {
        test("AC32, AC6: a non-system login without a key sets the session and writes no person and no department", async () => {
            const { res } = await loginWith({ claims: { app_permissions: [], erp_is_system: false, erp_division: "it" } });

            expect(res.status).toBe(302);
            expect(res.headers.get("location")).toBe(`${env.WEB_APP_URL}/`);
            expect(setCookieLine(res, env.REFRESH_COOKIE_NAME)).toContain("HttpOnly");
            expect(await sessions()).toBe(1);
            expect(await prisma.person.count({ where: { sub: "acc-1" } })).toBe(0);
            expect(await prisma.department.count({ where: { slug: "it" } })).toBe(0);
        });

        test("a login with a ticket key writes the person, its key rows, and the department of the division", async () => {
            await loginWith({ claims: { app_permissions: ["ticketing:ticket:create", "ticketing:role:it-admin"], erp_division: "it", erp_position: "lead" } });

            const person = await prisma.person.findUniqueOrThrow({ where: { sub: "acc-1" }, include: { department: true, permissions: true } });
            expect(person).toMatchObject({ is_system: false, position: "lead" });
            expect(person.permissions.map((row) => row.permission_key)).toEqual(["ticketing:ticket:create"]);
            expect(person.department?.slug).toBe("it");
        });

        test("AC22: an is_system login without a key writes one person and no key rows", async () => {
            await loginWith({ claims: { app_permissions: [], erp_is_system: true } });

            expect(await prisma.person.count({ where: { sub: "acc-1" } })).toBe(1);
            expect(await prisma.person.findUniqueOrThrow({ where: { sub: "acc-1" } })).toMatchObject({ is_system: true });
            expect(await prisma.personPermission.count({ where: { person: { sub: "acc-1" } } })).toBe(0);
        });
    });

    describe("return_to (README AC1, AC4)", () => {
        test("keeps a same-origin path with its query", async () => {
            const { res } = await loginWith({}, "/category?status=ACTIVE");

            expect(res.headers.get("location")).toBe(`${env.WEB_APP_URL}/category?status=ACTIVE`);
        });

        for (const bad of ["//evil.example", "/\\evil.example", "/%5Cevil.example", "/%2F%2Fevil.example", "https://evil.example", "javascript:alert(1)", "evil.example"]) {
            test(`falls back to / for ${bad}`, async () => {
                const { res } = await loginWith({}, bad);

                expect(res.headers.get("location")).toBe(`${env.WEB_APP_URL}/`);
            });
        }
    });

    describe("failures answer a redirect to the error page, start no session, and clear the login cookie (README AC5)", () => {
        test("unknown state with a valid cookie (plan AC12)", async () => {
            const login = await startLogin();
            const code = provider.issueCode({ nonce: login.nonce });

            const res = await callback({ code, state: "forged-state" }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
            expect(await sessions()).toBe(0);
            expect(await redisClient.get(`sso:login:${login.loginId}`)).toBeNull();
            expect(provider.state.tokenRequests).toBe(0);
        });

        test("a valid state without the login cookie of this browser (login CSRF, plan AC27)", async () => {
            const login = await startLogin();
            const code = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge });

            const res = await callback({ code, state: login.state });

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
            expect(await sessions()).toBe(0);
            expect(provider.state.tokenRequests).toBe(0);
        });

        test("a cookie with an id that has no record", async () => {
            const res = await callback({ code: "c", state: "s" }, "A".repeat(43));

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
        });

        test("a cookie that is not a login id", async () => {
            const res = await callback({ code: "c", state: "s" }, "x:y");

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
        });

        test("a bare callback with no cookie and no parameters", async () => {
            const res = await callback({});

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
        });

        test("a second callback with the same cookie (the record is used once)", async () => {
            const login = await startLogin();
            const first = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge });
            const second = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge });
            expect((await callback({ code: first, state: login.state }, login.loginId)).headers.get("location")).toBe(`${env.WEB_APP_URL}/`);

            const replay = await callback({ code: second, state: login.state }, login.loginId);

            expect(replay.headers.get("location")).toBe(errorUrl("invalid_request"));
            expect(await sessions()).toBe(1);
        });

        test("access_denied from ERP (plan AC18)", async () => {
            const login = await startLogin();

            const res = await callback({ error: "access_denied", state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("access_denied"));
            expectLoginCookieCleared(res);
            expect(await sessions()).toBe(0);
            expect(await redisClient.get(`sso:login:${login.loginId}`)).toBeNull();
        });

        test("access_denied with a wrong state is not trusted", async () => {
            const login = await startLogin();

            const res = await callback({ error: "access_denied", state: "forged" }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
        });

        test("AC5: another provider error clears the cookie and removes the Redis record", async () => {
            const login = await startLogin();

            const res = await callback({ error: "server_error", state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expectLoginCookieCleared(res);
            // README AC5: the Redis record is gone, so the same cookie cannot start a second callback.
            expect(await redisClient.get(`sso:login:${login.loginId}`)).toBeNull();
        });

        test("no code", async () => {
            const login = await startLogin();

            const res = await callback({ state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
        });

        const idTokenCases: Array<[string, (nonce: string) => Parameters<FakeProvider["issueCode"]>[0]]> = [
            ["bad signature (plan AC13)", (nonce) => ({ nonce, signWith: "other" })],
            ["wrong aud (plan AC14)", (nonce) => ({ nonce, aud: "another-client" })],
            ["wrong nonce (plan AC15)", () => ({ nonce: "not-the-nonce" })],
            ["wrong iss (plan AC28)", (nonce) => ({ nonce, iss: "https://evil.example/api/oidc" })],
            ["past exp (plan AC29)", (nonce) => ({ nonce, expiresInSec: -3600 })],
            ["no sid", (nonce) => ({ nonce, sid: null })],
            ["an oversized email", (nonce) => ({ nonce, claims: { email: `${"a".repeat(101)}@erp.local` } })],
            ["a NUL in the email", (nonce) => ({ nonce, claims: { email: "de\u0000v@erp.local" } })],
            ["a control character in the sub", (nonce) => ({ nonce, sub: "acc\n1" })],
            ["a NUL in the sid", (nonce) => ({ nonce, sid: "sid\u00001" })],
            ["a C1 control in the email", (nonce) => ({ nonce, claims: { email: "de\u0085v@erp.local" } })],
            ["a bidi control in the sub", (nonce) => ({ nonce, sub: "acc‮1" })],
            ["a name of C1 and bidi controls only", (nonce) => ({ nonce, claims: { name: "\u0085‮" } })],
            ["a name of control characters only",(nonce) => ({ nonce, claims: { name: "\u0000\n" } })],
        ];
        for (const [name, build] of idTokenCases) {
            test(`ID token with ${name}`, async () => {
                const login = await startLogin();
                const code = provider.issueCode({ codeChallenge: login.challenge, ...build(login.nonce) });

                const res = await callback({ code, state: login.state }, login.loginId);

                expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
                expectLoginCookieCleared(res);
                expect(await sessions()).toBe(0);
                expect(await prisma.loggingActivity.count({ where: { activity: "LOGIN" } })).toBe(0);
            });
        }

        test("a code that fails PKCE at the token endpoint", async () => {
            const login = await startLogin();
            const code = provider.issueCode({ nonce: login.nonce, codeChallenge: "other-challenge" });

            const res = await callback({ code, state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("invalid_request"));
            expect(await sessions()).toBe(0);
        });

        test("AC5: ERP token endpoint down answers provider_error, clears the cookie, and removes the Redis record", async () => {
            const login = await startLogin();
            const code = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge });
            provider.state.tokenStatus = 503;

            const res = await callback({ code, state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
            expectLoginCookieCleared(res);
            expect(await sessions()).toBe(0);
            expect(await redisClient.get(`sso:login:${login.loginId}`)).toBeNull();
        });

        test("AC5: ERP unreachable at the callback answers provider_error, clears the cookie, and removes the Redis record", async () => {
            const login = await startLogin();
            const code = provider.issueCode({ nonce: login.nonce, codeChallenge: login.challenge });
            provider.state.networkDown = true;
            const { resetOidcConfig } = await import("../../../modules/auth/sso/sso.shared.js");
            resetOidcConfig();

            const res = await callback({ code, state: login.state }, login.loginId);

            expect(res.headers.get("location")).toBe(errorUrl("provider_error"));
            expectLoginCookieCleared(res);
            expect(await redisClient.get(`sso:login:${login.loginId}`)).toBeNull();
        });
    });
});

describe("env in production", () => {
    const ENV_PATH = new URL("../../../config/env.ts", import.meta.url).pathname;
    const API_DIR = new URL("../../../../", import.meta.url).pathname;
    const SCRIPT = `await import(${JSON.stringify(ENV_PATH)}); console.log("LOADED");`;

    async function importEnv(overrides: Record<string, string>) {
        const child = Bun.spawn([process.execPath, "-e", SCRIPT], {
            cwd: API_DIR,
            env: { ...process.env, NODE_ENV: "production", DEPLOYMENT_STAGE: "production", ERP_OIDC_CLIENT_SECRET: "prod-secret", ERP_OIDC_ISSUER: "https://erp.example/api/oidc", ERP_OIDC_REDIRECT_URI: "https://ticketing.example/api/auth/sso/callback", ERP_POST_LOGOUT_REDIRECT_URI: "https://ticketing.example/auth/signed-out", ERP_WEB_URL: "https://erp.example", WEB_APP_URL: "https://ticketing.example", S3_ENDPOINT: "https://storage.example", ...overrides },
            stdout: "pipe", stderr: "pipe",
        });
        const [stdout, stderr] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
        return { exitCode: await child.exited, stdout, stderr };
    }

    test("loads with https URLs", async () => {
        const result = await importEnv({});

        expect(result.stdout).toContain("LOADED");
    });

    for (const name of ["ERP_OIDC_ISSUER", "ERP_OIDC_REDIRECT_URI", "ERP_POST_LOGOUT_REDIRECT_URI", "ERP_WEB_URL", "WEB_APP_URL"]) {
        test(`refuses an http ${name}`, async () => {
            const result = await importEnv({ [name]: "http://insecure.example/x" });

            expect(result.exitCode).not.toBe(0);
            expect(result.stderr).toContain(name);
        });
    }

    test("requires ERP_OIDC_CLIENT_SECRET", async () => {
        const result = await importEnv({ ERP_OIDC_CLIENT_SECRET: "" });

        expect(result.exitCode).not.toBe(0);
        expect(result.stderr).toContain("ERP_OIDC_CLIENT_SECRET");
    });
});
