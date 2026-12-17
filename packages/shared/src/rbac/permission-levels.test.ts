import { describe, expect, test } from "bun:test";
import { getAllPermissionKeys } from "./permissions.ts";
import { PERMISSION_LEVELS, PERMISSION_LEVEL_OVERRIDES, defaultPermissionLevel, permissionLevel } from "./permission-levels.ts";

// #111 BR1: every registry key has exactly one access level, as data.
describe("permission levels", () => {
    test("every registry key appears exactly once, and no unknown key appears", () => {
        const registry = getAllPermissionKeys();
        expect(Object.keys(PERMISSION_LEVELS).sort()).toEqual([...registry].sort());
    });

    test("each level equals the default by the last segment unless an override with a reason says otherwise", () => {
        for (const [key, level] of Object.entries(PERMISSION_LEVELS) as Array<[string, string]>) {
            const override = PERMISSION_LEVEL_OVERRIDES[key as keyof typeof PERMISSION_LEVEL_OVERRIDES];
            expect(level).toBe(override?.level ?? defaultPermissionLevel(key));
        }
        for (const [key, override] of Object.entries(PERMISSION_LEVEL_OVERRIDES) as Array<[string, { level: string; reason: string }]>) {
            expect(override.reason.trim().length).toBeGreaterThan(10);
            expect(override.level).not.toBe(defaultPermissionLevel(key));
        }
    });

    test("read keys are view; clean and manage keys are full", () => {
        expect(permissionLevel("ticketing:activity-log:read")).toBe("view");
        expect(permissionLevel("ticketing:integration:read")).toBe("view");
        expect(permissionLevel("ticketing:activity-log:clean")).toBe("full");
        expect(permissionLevel("ticketing:integration:manage")).toBe("full");
    });

    test("the levels of the per-action keys follow README → Actors and permissions", () => {
        for (const key of ["read-own", "read-assigned", "read-all"]) expect(permissionLevel(`ticketing:ticket:${key}`)).toBe("view");
        for (const key of ["create", "update-own", "cancel-own", "reopen-own", "reply-own", "reply-assigned", "work", "close-assigned", "reply-all"]) {
            expect(permissionLevel(`ticketing:ticket:${key}`)).toBe("manage");
        }
        for (const key of ["close-all", "assign", "reject", "reclassify"]) expect(permissionLevel(`ticketing:ticket:${key}`)).toBe("full");
        for (const key of ["calendar:read", "notification:read", "category:read", "dashboard:read", "person:read", "holiday:read"]) {
            expect(permissionLevel(`ticketing:${key}`)).toBe("view");
        }
        for (const key of ["category:manage", "holiday:manage", "target-default:manage", "department:manage"]) {
            expect(permissionLevel(`ticketing:${key}`)).toBe("full");
        }
    });

    test("no role override remains", () => {
        expect(Object.keys(PERMISSION_LEVEL_OVERRIDES).some((key) => key.startsWith("ticketing:role:"))).toBe(false);
    });

    test("the default maps read keys to view, daily writes to manage, and the rest to full", () => {
        expect(defaultPermissionLevel("ticketing:integration:read")).toBe("view");
        expect(defaultPermissionLevel("ticketing:thing:create")).toBe("manage");
        expect(defaultPermissionLevel("ticketing:thing:clean")).toBe("full");
    });
});
