import { describe, test, expect } from "bun:test";
import app from "../../app.js";
import { env } from "../../config/env.js";
import { encryptAccess } from "../../lib/paseto.js";
import { ResponseMeSessionSchema } from "../../modules/application/me/me.schema.js";
import { erpProfileUrl } from "../../modules/application/me/me.service.js";
import { createSessionToken } from "../helpers/session.js";

const get = (token?: string) =>
    app.request("/api/app/me", { headers: token ? { Authorization: `Bearer ${token}` } : {} });

describe("GET /api/app/me", () => {
    test("401 without a token", async () => {
        expect((await get()).status).toBe(401);
    });

    test("200 with the session identity and is_system (plan AC16)", async () => {
        const { session, accessToken } = await createSessionToken({
            is_system: true, name: "Dev", email: "dev@erp.local", division: "it", position: "lead", permissions: ["ticketing:integration:read"],
        });

        const res = await get(accessToken);

        expect(res.status).toBe(200);
        const parsed = ResponseMeSessionSchema.parse((await res.json()).data);
        expect(parsed).toEqual({
            sub: session.sub, email: "dev@erp.local", name: "Dev", is_system: true,
            division: "it", position: "lead", permissions: ["ticketing:integration:read"],
            erp_profile_url: erpProfileUrl(env.ERP_WEB_URL), erp_web_url: env.ERP_WEB_URL,
        });
    });

    test("erp_profile_url is the ERP /me page and erp_web_url is the ERP root", async () => {
        const { accessToken } = await createSessionToken();

        const body = (await (await get(accessToken)).json()).data;

        expect(body.erp_profile_url).toBe(erpProfileUrl(env.ERP_WEB_URL));
        expect(body.erp_web_url).toBe(env.ERP_WEB_URL);
    });

    test.each([
        ["https://erp.example", "https://erp.example/me"],
        ["https://erp.example/", "https://erp.example/me"],
        ["https://erp.example//", "https://erp.example/me"],
    ])("erpProfileUrl(%s) is %s, without a double slash", (erpWebUrl, expected) => {
        expect(erpProfileUrl(erpWebUrl)).toBe(expected);
    });

    test("returns only the caller's own session (S05)", async () => {
        const a = await createSessionToken({ email: "a-me@test.local" });
        await createSessionToken({ email: "b-me@test.local" });

        const body = (await (await get(a.accessToken)).json()).data;

        expect(body.email).toBe("a-me@test.local");
    });

    test("401 once the session ended", async () => {
        const { accessToken } = await createSessionToken({ endedAt: new Date() });

        expect((await get(accessToken)).status).toBe(401);
    });

    test("401 once the session passed its 12 h limit", async () => {
        const { accessToken } = await createSessionToken({ startedAt: new Date(Date.now() - 13 * 3_600_000) });

        expect((await get(accessToken)).status).toBe(401);
    });

    test("401 for a token whose sub does not own the session id", async () => {
        const { session } = await createSessionToken();
        const forged = await encryptAccess({ sub: "someone-else", role: "", perms: [], is_system: true, email: "x@test.local", fid: session.id });

        expect((await get(forged)).status).toBe(401);
    });

    test("401 for a token without a session id", async () => {
        const token = await encryptAccess({ sub: "s", role: "", perms: [], is_system: true, email: "x@test.local" });

        expect((await get(token)).status).toBe(401);
    });
});
