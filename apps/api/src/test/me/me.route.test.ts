import { afterAll, describe, test, expect } from "bun:test";
import app from "../../app.js";
import { env } from "../../config/env.js";
import prisma from "../../config/prisma.js";
import { encryptAccess } from "../../lib/paseto.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ResponseMeSessionSchema } from "../../modules/application/me/me.schema.js";
import { erpProfileUrl } from "../../modules/application/me/me.service.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createPerson } from "../ticket/ticket.fixture.js";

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
            role: "it_admin",
        });
    });

    const requester = PERMISSIONS.ticketing.roleRequester;
    const itStaff = PERMISSIONS.ticketing.roleItStaff;
    const itAdmin = PERMISSIONS.ticketing.roleItAdmin;

    test.each([
        ["AC1: Requester key only", { permissions: [requester] }, "requester"],
        ["AC2: IT Staff key only", { permissions: [itStaff] }, "it_staff"],
        ["AC3: IT Admin key only", { permissions: [itAdmin] }, "it_admin"],
        ["AC4: the three role keys give IT Admin", { permissions: [requester, itStaff, itAdmin] }, "it_admin"],
        ["AC5: Requester and IT Staff keys give IT Staff", { permissions: [requester, itStaff] }, "it_staff"],
        ["AC7: no division, Requester key", { permissions: [requester], division: null }, "requester"],
        ["AC22: is_system without a role key gives IT Admin", { permissions: [], is_system: true }, "it_admin"],
        ["AC22: is_system with the Requester key keeps the key order", { permissions: [requester], is_system: true }, "requester"],
        ["AC24: the IT division gives no extra role", { permissions: [requester], division: "it" }, "requester"],
    ] as const)("role: %s", async (_name, options, expected) => {
        const { accessToken } = await createSessionToken({ is_system: false, ...options, permissions: [...options.permissions] });

        const res = await get(accessToken);

        expect(res.status).toBe(200);
        expect((await res.json()).data.role).toBe(expected);
    });

    test("AC6: no role key and not is_system gives 200 with role null", async () => {
        const { accessToken } = await createSessionToken({ is_system: false, permissions: ["ticketing:activity-log:read"] });

        const res = await get(accessToken);

        expect(res.status).toBe(200);
        expect(ResponseMeSessionSchema.parse((await res.json()).data).role).toBeNull();
    });

    describe("AC33: division is the department display name (C5, department BR23)", () => {
        const PREFIX = "mec5-";
        afterAll(async () => {
            await cleanupTickets(PREFIX);
        });

        const divisionOf = async (departmentSlug: string | null, displayName: string | null | undefined, sessionDivision: string | null) => {
            const owner = await createPerson(PREFIX, "p", { departmentSlug });
            // `createPerson` creates a department named "Gudang". The test sets the name it needs.
            if (departmentSlug !== null && displayName !== undefined) await prisma.department.update({ where: { slug: departmentSlug }, data: { display_name: displayName } });
            const { accessToken } = await createSessionToken({ sub: owner.sub, division: sessionDivision });
            return (await (await get(accessToken)).json()).data.division;
        };

        test("a named department gives its display name, not the slug", async () => {
            expect(await divisionOf(`${PREFIX}gudang`, "Gudang Pusat", `${PREFIX}gudang`)).toBe("Gudang Pusat");
        });

        test("a department without a display name falls back to the slug", async () => {
            expect(await divisionOf(`${PREFIX}ops`, null, `${PREFIX}ops`)).toBe(`${PREFIX}ops`);
        });

        test("no person row falls back to the session division", async () => {
            const { accessToken } = await createSessionToken({ division: "no-person-row" });
            expect((await (await get(accessToken)).json()).data.division).toBe("no-person-row");
        });

        test("a person without a department and a session without a division give null", async () => {
            expect(await divisionOf(null, undefined, null)).toBeNull();
        });

        test("a session without a division gives null even when the person links to a named department (Q2)", async () => {
            expect(await divisionOf(`${PREFIX}hr`, "Sumber Daya", null)).toBeNull();
        });

        test("a padded display name is trimmed (Q2)", async () => {
            expect(await divisionOf(`${PREFIX}pad`, "  Gudang Besar  ", `${PREFIX}pad`)).toBe("Gudang Besar");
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
