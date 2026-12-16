import { expect, test } from "bun:test";
import { PERMISSIONS, getAllPermissionKeys, getAllPermissions, isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";

const TICKETING_KEYS = [
  "ticketing:activity-log:clean",
  "ticketing:activity-log:read",
  "ticketing:integration:manage",
  "ticketing:integration:read",
] as const;

test("the catalog lists exactly the four ticketing keys of the kept foundation modules (ADR 0011 item 2)", () => {
  expect([...getAllPermissionKeys()].sort()).toEqual([...TICKETING_KEYS]);
});

test("every key has a group, because the ERP manifest requires one", () => {
  expect(getAllPermissions()).toEqual([
    { key: "ticketing:activity-log:read", description: "Lihat log aktivitas", module: "ticketing", group: "Log Aktivitas" },
    { key: "ticketing:activity-log:clean", description: "Bersihkan log aktivitas lama", module: "ticketing", group: "Log Aktivitas" },
    { key: "ticketing:integration:read", description: "Lihat client & API key integrasi", module: "ticketing", group: "Integrasi" },
    { key: "ticketing:integration:manage", description: "Kelola client & API key integrasi", module: "ticketing", group: "Integrasi" },
  ]);
});

test("PERMISSIONS exposes the four keys as flat string leaves", () => {
  expect(PERMISSIONS.ticketing.activityLogRead).toBe("ticketing:activity-log:read");
  expect(PERMISSIONS.ticketing.activityLogClean).toBe("ticketing:activity-log:clean");
  expect(PERMISSIONS.ticketing.integrationRead).toBe("ticketing:integration:read");
  expect(PERMISSIONS.ticketing.integrationManage).toBe("ticketing:integration:manage");
});

test("isValidPermissionKey accepts the ticketing keys and rejects removed and foreign keys", () => {
  for (const key of TICKETING_KEYS) expect(isValidPermissionKey(key)).toBe(true);
  for (const key of ["ticketing:warehouse:read", "ticketing:outlet:read", "system:integration:read", "activity_log:read", "sso:ticketing:access", "user:read"]) {
    expect(isValidPermissionKey(key)).toBe(false);
  }
});

test("clean and manage each need their read key", () => {
  expect(permissionPrerequisites("ticketing:activity-log:clean")).toEqual(["ticketing:activity-log:read"]);
  expect(permissionPrerequisites("ticketing:integration:manage")).toEqual(["ticketing:integration:read"]);
  expect(permissionPrerequisites("ticketing:activity-log:read")).toEqual([]);
});
