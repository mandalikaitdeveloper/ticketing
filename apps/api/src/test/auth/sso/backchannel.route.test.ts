import { beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import { env } from "../../../config/env.js";
import { redisClient } from "../../../config/redis.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { startSession } from "../../../modules/auth/auth.service.js";
import { createSessionToken } from "../../helpers/session.js";
import { useFakeProvider } from "./helpers.js";
import type { FakeProvider } from "./fake-provider.js";

const EVENT = "http://schemas.openid.net/event/backchannel-logout";
let provider: FakeProvider;

beforeEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { started_at: { gte: FILE_START } } });
    await prisma.loggingActivity.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await redisClient.flushdb();
    provider = await useFakeProvider();
});

type TokenOptions = Parameters<FakeProvider["sign"]>[1];
const logoutToken = (claims: Record<string, unknown>, options?: TokenOptions) =>
    provider.sign({ jti: crypto.randomUUID(), events: { [EVENT]: {} }, ...claims }, options);
const send = (token: string | undefined, contentType = "application/x-www-form-urlencoded") =>
    app.request("/api/auth/sso/backchannel-logout", {
        method: "POST",
        headers: { "Content-Type": contentType },
        body: token === undefined ? "" : contentType.includes("json") ? JSON.stringify({ logout_token: token }) : new URLSearchParams({ logout_token: token }).toString(),
    });
const active = (id: string) => prisma.ssoSession.findUniqueOrThrow({ where: { id } });

describe("POST /api/auth/sso/backchannel-logout", () => {
    test("ends only the sessions of its sid, logs LOGOUT, and answers an empty 200 (plan AC19)", async () => {
        const target = await createSessionToken({ sub: "acc-1", sid: "sid-A", email: "a@test.local" });
        const sameSub = await createSessionToken({ sub: "acc-1", sid: "sid-B", email: "b@test.local" });
        const other = await createSessionToken({ sub: "acc-2", sid: "sid-C" });

        const res = await send(await logoutToken({ sub: "acc-1", sid: "sid-A" }));

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("");
        expect(res.headers.get("cache-control")).toContain("no-store");
        expect(await active(target.session.id)).toMatchObject({ end_reason: "BACKCHANNEL" });
        expect((await active(target.session.id)).ended_at).not.toBeNull();
        expect((await active(sameSub.session.id)).ended_at).toBeNull();
        expect((await active(other.session.id)).ended_at).toBeNull();
        expect(await prisma.loggingActivity.count({ where: { email: "a@test.local", activity: "LOGOUT" } })).toBe(1);
        expect(await prisma.loggingActivity.count({ where: { email: "b@test.local", activity: "LOGOUT" } })).toBe(0);
        const refresh = await app.request("/api/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `${env.REFRESH_COOKIE_NAME}=${target.refreshToken}` }, body: "{}" });
        expect(refresh.status).toBe(401);
    });

    test("without sid ends every session of its sub (plan AC30)", async () => {
        const a = await createSessionToken({ sub: "acc-1", sid: "sid-A" });
        const b = await createSessionToken({ sub: "acc-1", sid: "sid-B" });
        const other = await createSessionToken({ sub: "acc-2", sid: "sid-C" });

        const res = await send(await logoutToken({ sub: "acc-1" }));

        expect(res.status).toBe(200);
        expect((await active(a.session.id)).ended_at).not.toBeNull();
        expect((await active(b.session.id)).ended_at).not.toBeNull();
        expect((await active(other.session.id)).ended_at).toBeNull();
    });

    test("a logout by sub with 250 sessions writes every LOGOUT row (review F1, C05)", async () => {
        const sub = "acc-many";
        const now = Date.now();
        await prisma.ssoSession.createMany({
            data: Array.from({ length: 250 }, (_, i) => ({
                sub, sid: `sid-many-${i}`, email: `many-${i}@test.local`, name: "Many", is_system: false, division: "ops", position: "staff",
                permissions: [], id_token: "t", started_at: new Date(now), expires_at: new Date(now + 43_200_000),
            })),
        });

        const res = await send(await logoutToken({ sub }));

        expect(res.status).toBe(200);
        expect(await prisma.loggingActivity.count({ where: { email: { startsWith: "many-" }, activity: "LOGOUT" } })).toBe(250);
    });

    test("a token that matches no active session still answers 200", async () => {
        const ended = await createSessionToken({ sub: "acc-1", sid: "sid-A", email: "gone@test.local", endedAt: new Date() });

        expect((await send(await logoutToken({ sub: "acc-1", sid: "sid-A" }))).status).toBe(200);
        expect((await send(await logoutToken({ sub: "nobody", sid: "none" }))).status).toBe(200);
        expect(await prisma.loggingActivity.count({ where: { email: ended.session.email, activity: "LOGOUT" } })).toBe(0);
    });

    test("a replayed jti answers 400 and ends nothing (plan AC31)", async () => {
        const token = await logoutToken({ sub: "acc-1", sid: "sid-A", jti: "jti-1" });
        await createSessionToken({ sub: "acc-1", sid: "sid-A" });
        expect((await send(token)).status).toBe(200);
        const later = await createSessionToken({ sub: "acc-1", sid: "sid-A" });

        const replay = await send(token);

        expect(replay.status).toBe(400);
        expect((await replay.json()).code).toBe("invalid_request");
        expect((await active(later.session.id)).ended_at).toBeNull();
        expect(await redisClient.get("sso:logout-jti:jti-1")).toBe("1");
    });

    test("an invalid token does not use up its jti", async () => {
        const forged = await logoutToken({ sub: "acc-1", sid: "sid-A", jti: "jti-2" }, { signWith: "other" });
        const live = await createSessionToken({ sub: "acc-1", sid: "sid-A" });

        expect((await send(forged)).status).toBe(400);
        expect(await redisClient.get("sso:logout-jti:jti-2")).toBeNull();
        expect((await send(await logoutToken({ sub: "acc-1", sid: "sid-A", jti: "jti-2" }))).status).toBe(200);
        expect((await active(live.session.id)).ended_at).not.toBeNull();
    });

    describe("answers 400 and ends nothing (plan AC20, AC32)", () => {
        const cases: Array<[string, () => Promise<string | undefined>]> = [
            ["a bad signature", () => logoutToken({ sub: "acc-1", sid: "sid-A" }, { signWith: "other" })],
            ["a nonce claim", () => logoutToken({ sub: "acc-1", sid: "sid-A", nonce: "n" })],
            ["no events claim", () => provider.sign({ jti: "j", sub: "acc-1", sid: "sid-A" })],
            ["the wrong event", () => provider.sign({ jti: "j", sub: "acc-1", sid: "sid-A", events: { "http://example/other": {} } })],
            ["a wrong iss", () => logoutToken({ sub: "acc-1", sid: "sid-A" }, { iss: "https://evil.example/api/oidc" })],
            ["a wrong aud", () => logoutToken({ sub: "acc-1", sid: "sid-A" }, { aud: "another-client" })],
            ["neither sid nor sub", () => logoutToken({})],
            ["no jti", () => provider.sign({ sub: "acc-1", sid: "sid-A", events: { [EVENT]: {} } })],
            ["an expired token", () => logoutToken({ sub: "acc-1", sid: "sid-A" }, { expiresInSec: -3600 })],
            ["a token that is not a JWT", async () => "not-a-jwt"],
        ];
        for (const [name, build] of cases) {
            test(name, async () => {
                const live = await createSessionToken({ sub: "acc-1", sid: "sid-A" });

                const res = await send(await build());

                expect(res.status).toBe(400);
                expect(res.headers.get("cache-control")).toContain("no-store");
                expect((await active(live.session.id)).ended_at).toBeNull();
                expect(await prisma.loggingActivity.count({ where: { activity: "LOGOUT", created_at: { gte: FILE_START } } })).toBe(0);
            });
        }

        test("a request without the logout_token field", async () => {
            expect((await send(undefined)).status).toBe(400);
        });

        test("a JSON body instead of a form", async () => {
            const live = await createSessionToken({ sub: "acc-1", sid: "sid-A" });

            const res = await send(await logoutToken({ sub: "acc-1", sid: "sid-A" }), "application/json");

            expect(res.status).toBe(400);
            expect((await active(live.session.id)).ended_at).toBeNull();
        });
    });

    // department AC31 (BR22): ERP removes a key from the Jabatan and ends the sessions of S1 with a back-channel logout. The ERP side is
    // not under test here (the fake provider signs the token). Ticketing must answer 401 at the next request, and the next login must
    // replace the key snapshot with the new keys.
    test("department AC31: after the logout token of ERP the open session gets 401, and the next login stores the new keys", async () => {
        const sub = "acc-ac31";
        const sessionOf = (permissions: string[]) => ({
            sub, sid: `sid-${crypto.randomUUID()}`, email: "ac31@test.local", name: "S1", is_system: false, division: null, position: "staff", permissions, id_token: "t",
        });
        const first = await startSession(sessionOf([PERMISSIONS.ticketing.categoryRead, PERMISSIONS.ticketing.ticketWork]), { ip: "127.0.0.1", userAgent: "bun-test" });
        const call = (token: string) => app.request("/api/app/tickets/categories", { headers: { Authorization: `Bearer ${token}` } });
        expect((await call(first.accessToken)).status).toBe(200);

        expect((await send(await logoutToken({ sub, sid: first.session.sid }))).status).toBe(200);

        expect((await call(first.accessToken)).status).toBe(401);
        await startSession(sessionOf([PERMISSIONS.ticketing.categoryRead]), { ip: "127.0.0.1", userAgent: "bun-test" });
        const keys = await prisma.personPermission.findMany({ where: { person: { sub } }, select: { permission_key: true } });
        expect(keys.map((row) => row.permission_key)).toEqual([PERMISSIONS.ticketing.categoryRead]);
        await prisma.person.deleteMany({ where: { sub } });
    });

    test("clears the stored ID token of an ended session (review L3)", async () => {
        const live = await createSessionToken({ sub: "acc-1", sid: "sid-A" });

        await send(await logoutToken({ sub: "acc-1", sid: "sid-A" }));

        expect((await active(live.session.id)).id_token).toBe("");
    });

    test("a failed end-session write releases the jti, so ERP can resend the token (review M2)", async () => {
        const live = await createSessionToken({ sub: "acc-1", sid: "sid-fail-end" });
        const token = await logoutToken({ sub: "acc-1", sid: "sid-fail-end", jti: "jti-retry" });
        // A real failure: a trigger of the test database refuses the update of this session.
        await prisma.$executeRaw`CREATE OR REPLACE FUNCTION ticketing_test_fail_end() RETURNS trigger AS $$ BEGIN IF NEW.sid = 'sid-fail-end' THEN RAISE EXCEPTION 'forced failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`;
        await prisma.$executeRaw`CREATE TRIGGER ticketing_test_fail_end BEFORE UPDATE ON sso_sessions FOR EACH ROW EXECUTE FUNCTION ticketing_test_fail_end()`;
        try {
            const failed = await send(token);

            expect(failed.status).toBe(500);
            expect(await redisClient.get("sso:logout-jti:jti-retry")).toBeNull();
            expect((await active(live.session.id)).ended_at).toBeNull();
        } finally {
            await prisma.$executeRaw`DROP TRIGGER IF EXISTS ticketing_test_fail_end ON sso_sessions`;
            await prisma.$executeRaw`DROP FUNCTION IF EXISTS ticketing_test_fail_end()`;
        }

        const resent = await send(token);

        expect(resent.status).toBe(200);
        expect((await active(live.session.id)).end_reason).toBe("BACKCHANNEL");
    });

    test("answers 503 when ERP discovery is down, and ends nothing", async () => {
        const live = await createSessionToken({ sub: "acc-1", sid: "sid-A" });
        const token = await logoutToken({ sub: "acc-1", sid: "sid-A" });
        provider.state.networkDown = true;

        const res = await send(token);

        expect(res.status).toBe(503);
        expect((await active(live.session.id)).ended_at).toBeNull();
    });
});
