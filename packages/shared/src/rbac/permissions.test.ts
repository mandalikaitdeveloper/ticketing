import { expect, test } from "bun:test";
import { PERMISSIONS, getAllPermissionKeys, getAllPermissions, isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";

const TICKETING_KEYS = [
  "ticketing:activity-log:clean",
  "ticketing:activity-log:read",
  "ticketing:integration:manage",
  "ticketing:integration:read",
  "ticketing:role:it-admin",
  "ticketing:role:it-staff",
  "ticketing:role:requester",
] as const;

test("the catalog lists exactly the four foundation keys and the three role keys (ADR 0011 item 2, BR11)", () => {
  expect([...getAllPermissionKeys()].sort()).toEqual([...TICKETING_KEYS]);
});

test("every key has a group, because the ERP manifest requires one", () => {
  expect(getAllPermissions()).toEqual([
    { key: "ticketing:activity-log:read", description: "Lihat log aktivitas", module: "ticketing", group: "Log Aktivitas" },
    { key: "ticketing:activity-log:clean", description: "Bersihkan log aktivitas lama", module: "ticketing", group: "Log Aktivitas" },
    { key: "ticketing:integration:read", description: "Lihat client & API key integrasi", module: "ticketing", group: "Integrasi" },
    { key: "ticketing:integration:manage", description: "Kelola client & API key integrasi", module: "ticketing", group: "Integrasi" },
    { key: "ticketing:role:requester", description: "Peran Pemohon: membuat dan memantau tiket sendiri", module: "ticketing", group: "Peran" },
    { key: "ticketing:role:it-staff", description: "Peran Staf IT: mengerjakan tiket yang ditugaskan", module: "ticketing", group: "Peran" },
    { key: "ticketing:role:it-admin", description: "Peran Admin IT: menilai, menugaskan, dan memantau semua tiket, serta mengubah pengaturan", module: "ticketing", group: "Peran" },
  ]);
});

test("PERMISSIONS exposes the seven keys as flat string leaves", () => {
  expect(PERMISSIONS.ticketing.activityLogRead).toBe("ticketing:activity-log:read");
  expect(PERMISSIONS.ticketing.activityLogClean).toBe("ticketing:activity-log:clean");
  expect(PERMISSIONS.ticketing.integrationRead).toBe("ticketing:integration:read");
  expect(PERMISSIONS.ticketing.integrationManage).toBe("ticketing:integration:manage");
  expect(PERMISSIONS.ticketing.roleRequester).toBe("ticketing:role:requester");
  expect(PERMISSIONS.ticketing.roleItStaff).toBe("ticketing:role:it-staff");
  expect(PERMISSIONS.ticketing.roleItAdmin).toBe("ticketing:role:it-admin");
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

test("a role key needs no other key (BR2 orders the roles)", () => {
  for (const key of ["ticketing:role:requester", "ticketing:role:it-staff", "ticketing:role:it-admin"]) {
    expect(permissionPrerequisites(key)).toEqual([]);
  }
});
