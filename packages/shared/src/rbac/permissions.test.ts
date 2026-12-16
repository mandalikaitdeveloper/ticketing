import { expect, test } from "bun:test";
import { PERMISSIONS, getAllPermissionKeys, getAllPermissions, isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";

const DRP_KEYS = [
  "ticketing:activity-log:clean",
  "ticketing:activity-log:read",
  "ticketing:fg-grouping:read",
  "ticketing:finished-goods:read",
  "ticketing:integration:manage",
  "ticketing:integration:read",
  "ticketing:outlet:read",
  "ticketing:warehouse:read",
] as const;

test("the catalog lists exactly the eight drp keys", () => {
  expect([...getAllPermissionKeys()].sort()).toEqual([...DRP_KEYS]);
  expect(getAllPermissions()).toContainEqual({
    key: "ticketing:integration:read",
    description: "Lihat client & API key integrasi",
    module: "ticketing",
  });
  expect(getAllPermissions()).toContainEqual({
    key: "ticketing:finished-goods:read",
    description: "Lihat katalog barang jadi",
    module: "ticketing",
  });
});

test("PERMISSIONS exposes the finished goods read key as a flat string leaf", () => {
  expect(PERMISSIONS.ticketing.finishedGoodsRead).toBe("ticketing:finished-goods:read");
});

test("PERMISSIONS exposes the warehouse read key as a flat string leaf", () => {
  expect(PERMISSIONS.ticketing.warehouseRead).toBe("ticketing:warehouse:read");
  expect(getAllPermissions()).toContainEqual({
    key: "ticketing:warehouse:read",
    description: "Lihat gudang",
    module: "ticketing",
  });
});

test("PERMISSIONS exposes the outlet read key as a flat string leaf", () => {
  expect(PERMISSIONS.ticketing.outletRead).toBe("ticketing:outlet:read");
  expect(getAllPermissions()).toContainEqual({
    key: "ticketing:outlet:read",
    description: "Lihat outlet",
    module: "ticketing",
  });
});

test("PERMISSIONS exposes the fg grouping read key as a flat string leaf", () => {
  expect(PERMISSIONS.ticketing.fgGroupingRead).toBe("ticketing:fg-grouping:read");
  expect(getAllPermissions()).toContainEqual({
    key: "ticketing:fg-grouping:read",
    description: "Lihat FG Grouping",
    module: "ticketing",
  });
});

test("PERMISSIONS exposes the four original keys as flat string leaves", () => {
  expect(PERMISSIONS.ticketing.activityLogRead).toBe("ticketing:activity-log:read");
  expect(PERMISSIONS.ticketing.activityLogClean).toBe("ticketing:activity-log:clean");
  expect(PERMISSIONS.ticketing.integrationRead).toBe("ticketing:integration:read");
  expect(PERMISSIONS.ticketing.integrationManage).toBe("ticketing:integration:manage");
});

test("isValidPermissionKey accepts the drp keys and rejects removed ERP keys", () => {
  for (const key of DRP_KEYS) expect(isValidPermissionKey(key)).toBe(true);
  for (const key of ["system:integration:read", "activity_log:read", "sso:drp:access", "user:read"]) {
    expect(isValidPermissionKey(key)).toBe(false);
  }
});

test("clean and manage each need their read key", () => {
  expect(permissionPrerequisites("ticketing:activity-log:clean")).toEqual(["ticketing:activity-log:read"]);
  expect(permissionPrerequisites("ticketing:integration:manage")).toEqual(["ticketing:integration:read"]);
  expect(permissionPrerequisites("ticketing:activity-log:read")).toEqual([]);
});
