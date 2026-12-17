import { describe, test, expect } from "bun:test";
import { Hono } from "hono";
import type { PermissionKey } from "@ticketing/shared/rbac/permissions";
import { requirePerm, requireAnyPerm } from "../../middleware/permission.js";
import * as permissionModule from "../../middleware/permission.js";
import { hasPerm } from "../../lib/validator.js";

// @ts-expect-error permission middleware must reject keys outside the shared registry
requirePerm("ticketing:integration:mange");
// @ts-expect-error the three role keys left the registry (AB6)
requirePerm("ticketing:role:it-admin");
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

    test("200 for is_system user even with empty perms on a non-actor key (bypass)", async () => {
        const res = await appWith({ ...baseUser, is_system: true, perms: [] }).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 for non-system user with empty perms (no accidental bypass)", async () => {
        const res = await appWith({ ...baseUser, is_system: false, perms: [] }).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("AC10, AB3: 403 for Z (is_system, no key) on an actor key", async () => {
        for (const key of ["ticketing:ticket:create", "ticketing:ticket:work", "ticketing:ticket:reply-all", "ticketing:ticket:read-own"] as const) {
            const res = await appWith({ ...baseUser, is_system: true, perms: [] }, key).request("/guarded");
            expect(res.status).toBe(403);
        }
    });

    test("AC10: 200 for Z on a non-actor key (read-all)", async () => {
        const res = await appWith({ ...baseUser, is_system: true, perms: [] }, "ticketing:ticket:read-all").request("/guarded");
        expect(res.status).toBe(200);
    });

    test("AC11: 200 for Y (is_system, holds ticket:create) on that actor key", async () => {
        const res = await appWith({ ...baseUser, is_system: true, perms: ["ticketing:ticket:create"] }, "ticketing:ticket:create").request("/guarded");
        expect(res.status).toBe(200);
    });

    test("AC22: a key that ERP removed answers 403 on the next login", async () => {
        const before = await appWith({ ...baseUser, perms: ["ticketing:ticket:assign"] }, "ticketing:ticket:assign").request("/guarded");
        const after = await appWith({ ...baseUser, perms: [] }, "ticketing:ticket:assign").request("/guarded");
        expect([before.status, after.status]).toEqual([200, 403]);
    });

    test("the message names the key", async () => {
        const res = await appWith({ ...baseUser, perms: [] }, "ticketing:ticket:assign").request("/guarded");
        expect(JSON.stringify(await res.json())).toContain("Permission required: ticketing:ticket:assign");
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

    test("200 for is_system user even with empty perms on non-actor keys (bypass)", async () => {
        const res = await appWithAny({ ...baseUser, is_system: true, perms: [] }, ...keys).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("403 for non-system user with empty perms (no accidental bypass)", async () => {
        const res = await appWithAny({ ...baseUser, is_system: false, perms: [] }, ...keys).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("AB3: 403 for Z when every key of the call is an actor key", async () => {
        const res = await appWithAny(
            { ...baseUser, is_system: true, perms: [] },
            "ticketing:ticket:reply-own", "ticketing:ticket:reply-assigned", "ticketing:ticket:reply-all",
        ).request("/guarded");
        expect(res.status).toBe(403);
    });

    test("AC5: 200 when the person holds one reply key of the call", async () => {
        const res = await appWithAny(
            { ...baseUser, perms: ["ticketing:ticket:reply-all"] },
            "ticketing:ticket:reply-own", "ticketing:ticket:reply-assigned", "ticketing:ticket:reply-all",
        ).request("/guarded");
        expect(res.status).toBe(200);
    });

    test("200 for Z on a call that mixes an actor key and a non-actor key (close keys are non-actor)", async () => {
        const res = await appWithAny({ ...baseUser, is_system: true, perms: [] }, "ticketing:ticket:close-assigned", "ticketing:ticket:close-all").request("/guarded");
        expect(res.status).toBe(200);
    });
});

describe("hasPerm (field gating)", () => {
    const ctx = (user: RequestUser) => ({ get: () => user }) as unknown as Parameters<typeof hasPerm>[0];

    test("follows the same effective keys as requirePerm", () => {
        expect(hasPerm(ctx({ ...baseUser, is_system: true, perms: [] }), "ticketing:ticket:read-all")).toBe(true);
        expect(hasPerm(ctx({ ...baseUser, is_system: true, perms: [] }), "ticketing:ticket:create")).toBe(false);
        expect(hasPerm(ctx({ ...baseUser, perms: ["ticketing:ticket:create"] }), "ticketing:ticket:create")).toBe(true);
    });
});

describe("removed role guards (README BR1)", () => {
    test("the module exports no requireRole and no holdsItStaffKey", () => {
        expect(Object.keys(permissionModule).sort()).toEqual(["requireAnyPerm", "requirePerm"]);
    });
});
