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
        expect(permissionLevel("drp:activity-log:read")).toBe("view");
        expect(permissionLevel("drp:integration:read")).toBe("view");
        expect(permissionLevel("drp:finished-goods:read")).toBe("view");
        expect(PERMISSION_LEVELS["drp:finished-goods:read" as keyof typeof PERMISSION_LEVELS]).toBe("view");
        expect(permissionLevel("drp:warehouse:read")).toBe("view");
        expect(PERMISSION_LEVELS["drp:warehouse:read" as keyof typeof PERMISSION_LEVELS]).toBe("view");
        expect(permissionLevel("drp:outlet:read")).toBe("view");
        expect(PERMISSION_LEVELS["drp:outlet:read" as keyof typeof PERMISSION_LEVELS]).toBe("view");
        expect(permissionLevel("drp:fg-grouping:read")).toBe("view");
        expect(PERMISSION_LEVELS["drp:fg-grouping:read" as keyof typeof PERMISSION_LEVELS]).toBe("view");
        expect(permissionLevel("drp:activity-log:clean")).toBe("full");
        expect(permissionLevel("drp:integration:manage")).toBe("full");
    });

    test("the default maps read keys to view, daily writes to manage, and the rest to full", () => {
        expect(defaultPermissionLevel("drp:integration:read")).toBe("view");
        expect(defaultPermissionLevel("drp:thing:create")).toBe("manage");
        expect(defaultPermissionLevel("drp:thing:clean")).toBe("full");
    });
});
