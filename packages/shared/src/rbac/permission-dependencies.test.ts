import { describe, expect, test } from "bun:test";
import { getAllPermissionKeys, isValidPermissionKey } from "./permissions.ts";
import { PERMISSION_PREREQUISITES, permissionDependents, permissionPrerequisites } from "./permission-dependencies.ts";

// #111 BR3: one explicit map of the keys each key needs.
describe("permission dependencies", () => {
    test("covers every registry key and names only registry keys", () => {
        expect(Object.keys(PERMISSION_PREREQUISITES).sort()).toEqual([...getAllPermissionKeys()].sort());
        for (const needs of Object.values(PERMISSION_PREREQUISITES)) {
            for (const key of needs) expect(isValidPermissionKey(key)).toBe(true);
        }
    });

    test("has no cycle and no self dependency", () => {
        for (const key of getAllPermissionKeys()) {
            expect(permissionPrerequisites(key)).not.toContain(key);
        }
    });

    test("a non-read key needs the read key of its own scope", () => {
        expect(permissionPrerequisites("ticketing:activity-log:clean")).toEqual(["ticketing:activity-log:read"]);
        expect(permissionPrerequisites("ticketing:integration:manage")).toEqual(["ticketing:integration:read"]);
        expect(permissionPrerequisites("ticketing:integration:read")).toEqual([]);
    });


    test("dependents are the reverse of prerequisites", () => {
        expect(permissionDependents("ticketing:integration:read")).toEqual(["ticketing:integration:manage"]);
        expect(permissionDependents("ticketing:activity-log:read")).toEqual(["ticketing:activity-log:clean"]);
        expect(permissionDependents("ticketing:integration:manage")).toEqual([]);
    });
});
