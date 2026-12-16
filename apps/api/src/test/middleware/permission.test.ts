import { describe, test, expect } from "bun:test";
import { Hono } from "hono";
import type { PermissionKey } from "@ticketing/shared/rbac/permissions";
import type { TicketingRole } from "@ticketing/shared/rbac/roles";
import { holdsItStaffKey, requirePerm, requireAnyPerm, requireRole } from "../../middleware/permission.js";

// @ts-expect-error permission middleware must reject keys outside the shared registry
requirePerm("ticketing:integration:mange");
import { errorHandler } from "../../middleware/error.handler.js";
import type { RequestUser } from "../../types/index.js";

/**
 * Unit tests for the requirePerm authorization middleware — exercised directly
 * on a minimal Hono app (no PASETO / DB) so each claim shape is testable in
 * isolation from the auth stack.
 */

function appWith(user: RequestUser | undefined, key: PermissionKey = "ticketing:integration:read") {
    const app = new Hono<{ Variables: { user: RequestUser } }>();
    app.onError(errorHandler);
    app.use("*", async (c, next) => {
        if (user) c.set("user", user);
        await next();
    });
    app.get("/guarded", requirePerm(key), (c) => c.json({ ok: true }));
    return app;
}

function appWithAny(user: RequestUser | undefined, ...keys: PermissionKey[]) {
    const app = new Hono<{ Variables: { user: RequestUser } }>();
    app.onError(errorHandler);
    app.use("*", async (c, next) => {
        if (user) c.set("user", user);
        await next();
    });
    app.get("/guarded", requireAnyPerm(...keys), (c) => c.json({ ok: true }));
    return app;
}

const baseUser: RequestUser = {
    id: "acc-1",
    role: "staff",
    perms: [],
    is_system: false,
    email: "staff@test.local",
};

describe("requirePerm", () => {
    test("403 when user lacks the permission", async () => {
        const res = await appWith({ ...baseUser, perms: ["ticketing:activity-log:read"] }).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("200 when user holds the permission", async () => {
        const res = await appWith({ ...baseUser, perms: ["ticketing:integration:read"] }).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 when no user set (unauthenticated context)", async () => {
        const res = await appWith(undefined).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("200 for is_system user even with empty perms (bypass)", async () => {
        // System positions (superadmin/developer) must not depend on the seed
        // enumerating every key — a new permission key deployed without re-seeding
        // would otherwise 403 the superadmin.
        const res = await appWith({ ...baseUser, is_system: true, perms: [] }).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 for non-system user with empty perms (no accidental bypass)", async () => {
        const res = await appWith({ ...baseUser, is_system: false, perms: [] }).request("/guarded");
        expect(res.status).toBe(403);
    });
});

describe("requireAnyPerm", () => {
    const keyA: PermissionKey = "ticketing:activity-log:clean";
    const keyB: PermissionKey = "ticketing:integration:manage";
    const keys: PermissionKey[] = [keyA, keyB];

    test("403 when user holds neither key", async () => {
        const res = await appWithAny({ ...baseUser, perms: ["ticketing:activity-log:read"] }, ...keys).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("200 when user holds only the first key", async () => {
        const res = await appWithAny({ ...baseUser, perms: [keyA] }, ...keys).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("200 when user holds only the second key", async () => {
        const res = await appWithAny({ ...baseUser, perms: [keyB] }, ...keys).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 when no user set (unauthenticated context)", async () => {
        const res = await appWithAny(undefined, ...keys).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("200 for is_system user even with empty perms (bypass)", async () => {
        const res = await appWithAny({ ...baseUser, is_system: true, perms: [] }, ...keys).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 for non-system user with empty perms (no accidental bypass)", async () => {
        const res = await appWithAny({ ...baseUser, is_system: false, perms: [] }, ...keys).request("/guarded");
        expect(res.status).toBe(403);
    });
});

describe("requireRole", () => {
    const REQUESTER: PermissionKey = "ticketing:role:requester";
    const IT_STAFF: PermissionKey = "ticketing:role:it-staff";
    const IT_ADMIN: PermissionKey = "ticketing:role:it-admin";

    function appWithRole(user: RequestUser | undefined, role: TicketingRole = "requester") {
        const app = new Hono<{ Variables: { user: RequestUser } }>();
        app.onError(errorHandler);
        app.use("*", async (c, next) => {
            if (user) c.set("user", user);
            await next();
        });
        app.get("/guarded", requireRole(role), (c) => c.json({ ok: true }));
        return app;
    }

    const status = async (user: RequestUser | undefined, role?: TicketingRole) =>
        (await appWithRole(user, role).request("/guarded")).status;

    test("200 for a Requester (BR1)", async () => {
        expect(await status({ ...baseUser, perms: [REQUESTER] })).toBe(200);
    });

    test("403 for an IT Admin (AC2)", async () => {
        expect(await status({ ...baseUser, perms: [IT_ADMIN] })).toBe(403);
    });

    test("403 for an IT Staff (AC2)", async () => {
        expect(await status({ ...baseUser, perms: [IT_STAFF] })).toBe(403);
    });

    test("403 for Eka, who holds the Requester and the IT Staff key (the role is IT Staff, AC3)", async () => {
        expect(await status({ ...baseUser, perms: [REQUESTER, IT_STAFF] })).toBe(403);
    });

    test("403 for Z, an is_system account with no role key (the role is IT Admin, BR13)", async () => {
        expect(await status({ ...baseUser, is_system: true, perms: [] })).toBe(403);
    });

    test("200 for an is_system account that holds only the Requester key (the role is Requester)", async () => {
        expect(await status({ ...baseUser, is_system: true, perms: [REQUESTER] })).toBe(200);
    });

    test("403 for a person with no role key", async () => {
        expect(await status({ ...baseUser, perms: ["ticketing:activity-log:read"] })).toBe(403);
    });

    test("403 for a person that lost the Requester key (BR27)", async () => {
        expect(await status({ ...baseUser, perms: [] })).toBe(403);
    });

    test("403 when no user is set", async () => {
        expect(await status(undefined)).toBe(403);
    });

    test("takes any role of the shared list: it_admin passes an IT Admin and refuses a Requester", async () => {
        expect(await status({ ...baseUser, perms: [IT_ADMIN] }, "it_admin")).toBe(200);
        expect(await status({ ...baseUser, perms: [REQUESTER] }, "it_admin")).toBe(403);
    });

    describe("with several roles (S5 T10, the ticket reader gate)", () => {
        function appWithRoles(user: RequestUser | undefined, ...roles: [TicketingRole, ...TicketingRole[]]) {
            const app = new Hono<{ Variables: { user: RequestUser } }>();
            app.onError(errorHandler);
            app.use("*", async (c, next) => {
                if (user) c.set("user", user);
                await next();
            });
            app.get("/guarded", requireRole(...roles), (c) => c.json({ ok: true }));
            return app;
        }
        const readerStatus = async (user: RequestUser | undefined) =>
            (await appWithRoles(user, "requester", "it_admin").request("/guarded")).status;

        test("passes a Requester, an IT Admin, and Z (is_system, no key; derived role IT Admin)", async () => {
            expect(await readerStatus({ ...baseUser, perms: [REQUESTER] })).toBe(200);
            expect(await readerStatus({ ...baseUser, perms: [IT_ADMIN] })).toBe(200);
            expect(await readerStatus({ ...baseUser, is_system: true, perms: [] })).toBe(200);
        });

        test("403 for an IT Staff, for Eka (Requester and IT Staff keys), and for a person with no role key (BR1, AB1)", async () => {
            expect(await readerStatus({ ...baseUser, perms: [IT_STAFF] })).toBe(403);
            expect(await readerStatus({ ...baseUser, perms: [REQUESTER, IT_STAFF] })).toBe(403);
            expect(await readerStatus({ ...baseUser, perms: ["ticketing:activity-log:read"] })).toBe(403);
        });

        test("403 when no user is set (AB18)", async () => {
            expect(await readerStatus(undefined)).toBe(403);
        });

        test("the single-role form still refuses Z (AC68, guard side)", async () => {
            expect(await status({ ...baseUser, is_system: true, perms: [] }, "requester")).toBe(403);
        });

        test("it_admin alone passes Z and refuses an IT Staff", async () => {
            expect((await appWithRoles({ ...baseUser, is_system: true, perms: [] }, "it_admin").request("/guarded")).status).toBe(200);
            expect((await appWithRoles({ ...baseUser, perms: [IT_STAFF] }, "it_admin").request("/guarded")).status).toBe(403);
        });
    });

    describe("with all three roles (S6 T10, the ticket reader gate)", () => {
        const allRoles = async (user: RequestUser | undefined) => {
            const app = new Hono<{ Variables: { user: RequestUser } }>();
            app.onError(errorHandler);
            app.use("*", async (c, next) => {
                if (user) c.set("user", user);
                await next();
            });
            app.get("/guarded", requireRole("requester", "it_staff", "it_admin"), (c) => c.json({ ok: true }));
            return (await app.request("/guarded")).status;
        };

        test("passes S1, Eka, Rina, A1, and Z", async () => {
            expect(await allRoles({ ...baseUser, perms: [IT_STAFF] })).toBe(200);
            expect(await allRoles({ ...baseUser, perms: [REQUESTER, IT_STAFF] })).toBe(200);
            expect(await allRoles({ ...baseUser, perms: [REQUESTER] })).toBe(200);
            expect(await allRoles({ ...baseUser, perms: [IT_ADMIN] })).toBe(200);
            expect(await allRoles({ ...baseUser, is_system: true, perms: [] })).toBe(200);
        });

        test("403 for a person with no role key and for no user (AB4)", async () => {
            expect(await allRoles({ ...baseUser, perms: ["ticketing:activity-log:read"] })).toBe(403);
            expect(await allRoles(undefined)).toBe(403);
        });
    });
});

describe("holdsItStaffKey (S6 T10, N5)", () => {
    const REQUESTER: PermissionKey = "ticketing:role:requester";
    const IT_STAFF: PermissionKey = "ticketing:role:it-staff";
    const IT_ADMIN: PermissionKey = "ticketing:role:it-admin";

    test("true for S1 (IT Staff), Eka (Requester and IT Staff), and A2 (IT Admin and IT Staff)", () => {
        expect(holdsItStaffKey({ ...baseUser, perms: [IT_STAFF] })).toBe(true);
        expect(holdsItStaffKey({ ...baseUser, perms: [REQUESTER, IT_STAFF] })).toBe(true);
        expect(holdsItStaffKey({ ...baseUser, perms: [IT_ADMIN, IT_STAFF] })).toBe(true);
    });

    test("false for A1 (IT Admin only), Rina (Requester only), and Z (is_system, no key: the bypass is not a key)", () => {
        expect(holdsItStaffKey({ ...baseUser, perms: [IT_ADMIN] })).toBe(false);
        expect(holdsItStaffKey({ ...baseUser, perms: [REQUESTER] })).toBe(false);
        expect(holdsItStaffKey({ ...baseUser, is_system: true, perms: [] })).toBe(false);
    });

    test("false when the key list is missing or no user is given", () => {
        expect(holdsItStaffKey({ ...baseUser, perms: undefined as unknown as string[] })).toBe(false);
        expect(holdsItStaffKey(undefined)).toBe(false);
    });
});
