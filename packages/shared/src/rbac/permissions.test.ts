import { expect, test } from "bun:test";
import { PERMISSIONS, getAllPermissionKeys, getAllPermissions, isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";

const DRP_KEYS = [
  "drp:activity-log:clean",
  "drp:activity-log:read",
  "drp:fg-grouping:read",
  "drp:finished-goods:read",
  "drp:integration:manage",
  "drp:integration:read",
  "drp:outlet:read",
  "drp:warehouse:read",
] as const;

test("the catalog lists exactly the eight drp keys", () => {
  expect([...getAllPermissionKeys()].sort()).toEqual([...DRP_KEYS]);
  expect(getAllPermissions()).toContainEqual({
    key: "drp:integration:read",
    description: "Lihat client & API key integrasi",
    module: "drp",
  });
  expect(getAllPermissions()).toContainEqual({
    key: "drp:finished-goods:read",
    description: "Lihat katalog barang jadi",
    module: "drp",
  });
});

test("PERMISSIONS exposes the finished goods read key as a flat string leaf", () => {
  expect(PERMISSIONS.drp.finishedGoodsRead).toBe("drp:finished-goods:read");
});

test("PERMISSIONS exposes the warehouse read key as a flat string leaf", () => {
  expect(PERMISSIONS.drp.warehouseRead).toBe("drp:warehouse:read");
  expect(getAllPermissions()).toContainEqual({
    key: "drp:warehouse:read",
    description: "Lihat gudang",
    module: "drp",
  });
});

test("PERMISSIONS exposes the outlet read key as a flat string leaf", () => {
  expect(PERMISSIONS.drp.outletRead).toBe("drp:outlet:read");
  expect(getAllPermissions()).toContainEqual({
    key: "drp:outlet:read",
    description: "Lihat outlet",
    module: "drp",
  });
});

test("PERMISSIONS exposes the fg grouping read key as a flat string leaf", () => {
  expect(PERMISSIONS.drp.fgGroupingRead).toBe("drp:fg-grouping:read");
  expect(getAllPermissions()).toContainEqual({
    key: "drp:fg-grouping:read",
    description: "Lihat FG Grouping",
    module: "drp",
  });
});

test("PERMISSIONS exposes the four original keys as flat string leaves", () => {
  expect(PERMISSIONS.drp.activityLogRead).toBe("drp:activity-log:read");
  expect(PERMISSIONS.drp.activityLogClean).toBe("drp:activity-log:clean");
  expect(PERMISSIONS.drp.integrationRead).toBe("drp:integration:read");
  expect(PERMISSIONS.drp.integrationManage).toBe("drp:integration:manage");
});

test("isValidPermissionKey accepts the drp keys and rejects removed ERP keys", () => {
  for (const key of DRP_KEYS) expect(isValidPermissionKey(key)).toBe(true);
  for (const key of ["system:integration:read", "activity_log:read", "sso:drp:access", "user:read"]) {
    expect(isValidPermissionKey(key)).toBe(false);
  }
});

test("clean and manage each need their read key", () => {
  expect(permissionPrerequisites("drp:activity-log:clean")).toEqual(["drp:activity-log:read"]);
  expect(permissionPrerequisites("drp:integration:manage")).toEqual(["drp:integration:read"]);
  expect(permissionPrerequisites("drp:activity-log:read")).toEqual([]);
});
