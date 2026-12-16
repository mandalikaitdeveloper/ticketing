import { afterEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { PERMISSIONS } from "../../lib/permissions.js";
import { startSession, type SessionIdentity } from "../../modules/auth/auth.service.js";

// Fixture prefix `ss-`: cleanup deletes only these rows.
const DEVICE = { ip: "127.0.0.1", userAgent: "bun-test" };

const identity = (overrides: Partial<SessionIdentity> = {}): SessionIdentity => ({
    sub: "ss-sub",
    sid: `ss-sid-${crypto.randomUUID()}`,
    email: "ss@test.local",
    name: "Session Person",
    is_system: false,
    division: "ss-gudang",
    position: "staff",
    permissions: [PERMISSIONS.ticketing.roleRequester],
    id_token: "test-id-token",
    ...overrides,
});

afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "ss-" } } });
    await prisma.person.deleteMany({ where: { sub: { startsWith: "ss-" } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "ss-" } } });
});

const person = (sub: string) => prisma.person.findUnique({ where: { sub }, include: { department: true } });

describe("startSession and the person directory", () => {
    test("a login with a role key writes the person, the department, the session, and the first refresh token", async () => {
        const result = await startSession(identity({ sub: "ss-req", permissions: [PERMISSIONS.ticketing.roleRequester] }), DEVICE);

        expect(result.session.sub).toBe("ss-req");
        expect(await prisma.refreshToken.count({ where: { session_id: result.session.id } })).toBe(1);
        const row = await person("ss-req");
        expect(row).toMatchObject({
            email: "ss@test.local", name: "Session Person", is_system: false, position: "staff",
            holds_requester_key: true, holds_it_staff_key: false, holds_it_admin_key: false,
        });
        expect(row?.department?.slug).toBe("ss-gudang");
        // last_login_at is the start of the session.
        expect(row?.last_login_at.toISOString()).toBe(result.session.started_at.toISOString());
    });

    test("the three flags follow the three role keys", async () => {
        await startSession(identity({
            sub: "ss-all",
            permissions: [PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin],
        }), DEVICE);

        expect(await person("ss-all")).toMatchObject({ holds_requester_key: true, holds_it_staff_key: true, holds_it_admin_key: true });
    });

    test("AC32: a non-system login without any key gets a session, no person, and no department", async () => {
        const result = await startSession(identity({ sub: "ss-none", permissions: [], division: "ss-stray" }), DEVICE);

        expect(result.session.sub).toBe("ss-none");
        expect(await person("ss-none")).toBeNull();
        expect(await prisma.department.count({ where: { slug: "ss-stray" } })).toBe(0);
    });

    test("AC22: an is_system login without a key gets one person row with three false flags", async () => {
        await startSession(identity({ sub: "ss-sys", is_system: true, permissions: [] }), DEVICE);

        expect(await prisma.person.count({ where: { sub: "ss-sys" } })).toBe(1);
        expect(await person("ss-sys")).toMatchObject({
            is_system: true, holds_requester_key: false, holds_it_staff_key: false, holds_it_admin_key: false,
        });
    });

    test("a key outside the three role keys still gets a row, with three false flags", async () => {
        await startSession(identity({ sub: "ss-log", permissions: [PERMISSIONS.ticketing.activityLogRead] }), DEVICE);

        expect(await person("ss-log")).toMatchObject({ holds_requester_key: false, holds_it_staff_key: false, holds_it_admin_key: false });
    });

    test("a later login without any key updates the existing row and clears the flags (BR4)", async () => {
        await startSession(identity({ sub: "ss-lose", permissions: [PERMISSIONS.ticketing.roleItStaff] }), DEVICE);

        await startSession(identity({ sub: "ss-lose", permissions: [PERMISSIONS.ticketing.activityLogRead] }), DEVICE);

        expect(await person("ss-lose")).toMatchObject({ holds_it_staff_key: false });
    });

    test("a null division gives a person without a department and creates no department", async () => {
        const before = await prisma.department.count();

        await startSession(identity({ sub: "ss-nodiv", division: null }), DEVICE);

        expect((await person("ss-nodiv"))?.department_id).toBeNull();
        expect(await prisma.department.count()).toBe(before);
    });

    test("a failing person write rolls back the department, the session, and the refresh token", async () => {
        // The CHECK persons_name_not_blank refuses the name, after the department upsert ran in the same transaction.
        await expect(startSession(identity({ sub: "ss-fail", name: "   ", division: "ss-rollback" }), DEVICE)).rejects.toThrow();

        expect(await prisma.department.count({ where: { slug: "ss-rollback" } })).toBe(0);
        expect(await prisma.person.count({ where: { sub: "ss-fail" } })).toBe(0);
        expect(await prisma.ssoSession.count({ where: { sub: "ss-fail" } })).toBe(0);
        expect(await prisma.refreshToken.count({ where: { session: { sub: "ss-fail" } } })).toBe(0);
    });
});
