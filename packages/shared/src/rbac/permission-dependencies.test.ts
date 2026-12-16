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
        expect(permissionPrerequisites("drp:activity-log:clean")).toEqual(["drp:activity-log:read"]);
        expect(permissionPrerequisites("drp:integration:manage")).toEqual(["drp:integration:read"]);
        expect(permissionPrerequisites("drp:integration:read")).toEqual([]);
    });

    test("the finished goods read key has an empty dependency list and no dependents", () => {
        expect(Object.keys(PERMISSION_PREREQUISITES)).toContain("drp:finished-goods:read");
        expect(permissionPrerequisites("drp:finished-goods:read")).toEqual([]);
        expect(permissionDependents("drp:finished-goods:read")).toEqual([]);
    });

    test("the warehouse read key has an empty dependency list and no dependents", () => {
        expect(Object.keys(PERMISSION_PREREQUISITES)).toContain("drp:warehouse:read");
        expect(permissionPrerequisites("drp:warehouse:read")).toEqual([]);
        expect(permissionDependents("drp:warehouse:read")).toEqual([]);
    });

    test("the outlet read key has an empty dependency list and no dependents", () => {
        expect(Object.keys(PERMISSION_PREREQUISITES)).toContain("drp:outlet:read");
        expect(permissionPrerequisites("drp:outlet:read")).toEqual([]);
        expect(permissionDependents("drp:outlet:read")).toEqual([]);
    });

    test("the fg grouping read key has an empty dependency list and no dependents", () => {
        expect(Object.keys(PERMISSION_PREREQUISITES)).toContain("drp:fg-grouping:read");
        expect(permissionPrerequisites("drp:fg-grouping:read")).toEqual([]);
        expect(permissionDependents("drp:fg-grouping:read")).toEqual([]);
    });

    test("dependents are the reverse of prerequisites", () => {
        expect(permissionDependents("drp:integration:read")).toEqual(["drp:integration:manage"]);
        expect(permissionDependents("drp:activity-log:read")).toEqual(["drp:activity-log:clean"]);
        expect(permissionDependents("drp:integration:manage")).toEqual([]);
    });
});
