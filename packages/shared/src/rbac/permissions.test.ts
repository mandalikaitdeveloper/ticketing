import { expect, test } from "bun:test";
import { PERMISSIONS, getAllPermissionKeys, getAllPermissions, isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";

const FOUNDATION_KEYS = [
  "ticketing:activity-log:clean",
  "ticketing:activity-log:read",
] as const;

// Removed with the integration API (BR3, AC6). ERP can still send them until its admin uploads the new manifest.
const RETIRED_INTEGRATION_KEYS = ["ticketing:integration:read", "ticketing:integration:manage"] as const;

const ACTION_KEYS = [
  "ticketing:ticket:create",
  "ticketing:ticket:read-own",
  "ticketing:ticket:update-own",
  "ticketing:ticket:cancel-own",
  "ticketing:ticket:reopen-own",
  "ticketing:ticket:reply-own",
  "ticketing:ticket:read-assigned",
  "ticketing:ticket:reply-assigned",
  "ticketing:ticket:work",
  "ticketing:ticket:close-assigned",
  "ticketing:ticket:read-all",
  "ticketing:ticket:reply-all",
  "ticketing:ticket:close-all",
  "ticketing:ticket:assign",
  "ticketing:ticket:reject",
  "ticketing:ticket:reclassify",
  "ticketing:calendar:read",
  "ticketing:notification:read",
  "ticketing:category:read",
  "ticketing:category:manage",
  "ticketing:dashboard:read",
  "ticketing:holiday:read",
  "ticketing:holiday:manage",
  "ticketing:target-default:read",
  "ticketing:target-default:manage",
  "ticketing:department:read",
  "ticketing:department:manage",
  "ticketing:person:read",
] as const;

test("the catalog lists the two foundation keys and the 28 per-action keys, and no role key (BR2)", () => {
  expect(ACTION_KEYS).toHaveLength(28);
  expect([...getAllPermissionKeys()].sort()).toEqual([...FOUNDATION_KEYS, ...ACTION_KEYS].sort());
  expect(getAllPermissionKeys().some((key) => key.startsWith("ticketing:role:"))).toBe(false);
});

test("the catalog has no integration key and PERMISSIONS has no integration leaf (BR3, AC6)", () => {
  expect(getAllPermissionKeys().filter((key) => key.startsWith("ticketing:integration:"))).toEqual([]);
  expect(Object.keys(PERMISSIONS.ticketing).filter((leaf) => leaf.startsWith("integration"))).toEqual([]);
});

test("every key has a group of at most 50 characters and a description of at most 100, because the ERP manifest requires them", () => {
  for (const p of getAllPermissions()) {
    expect(p.group.length, p.key).toBeGreaterThanOrEqual(1);
    expect(p.group.length, p.key).toBeLessThanOrEqual(50);
    expect(p.description.length, p.key).toBeGreaterThanOrEqual(1);
    expect(p.description.length, p.key).toBeLessThanOrEqual(100);
  }
});

test("the foundation keys keep their description and group", () => {
  const byKey = new Map(getAllPermissions().map((p) => [p.key, p]));
  expect(byKey.get("ticketing:activity-log:read")).toEqual({ key: "ticketing:activity-log:read", description: "Lihat log aktivitas", module: "ticketing", group: "Log Aktivitas", actor: false });
  expect(byKey.get("ticketing:activity-log:clean")).toEqual({ key: "ticketing:activity-log:clean", description: "Bersihkan log aktivitas lama", module: "ticketing", group: "Log Aktivitas", actor: false });
});

test("exactly ten keys are actor keys (BR8, flow.md → Effective keys)", () => {
  expect(getAllPermissions().filter((p) => p.actor).map((p) => p.key).sort()).toEqual(
    [
      "ticketing:ticket:create",
      "ticketing:ticket:read-own",
      "ticketing:ticket:read-assigned",
      "ticketing:ticket:update-own",
      "ticketing:ticket:cancel-own",
      "ticketing:ticket:reopen-own",
      "ticketing:ticket:reply-own",
      "ticketing:ticket:reply-assigned",
      "ticketing:ticket:reply-all",
      "ticketing:ticket:work",
    ].sort(),
  );
});

test("PERMISSIONS exposes the keys as flat string leaves", () => {
  expect(PERMISSIONS.ticketing.activityLogRead).toBe("ticketing:activity-log:read");
  expect(PERMISSIONS.ticketing.activityLogClean).toBe("ticketing:activity-log:clean");
  expect(PERMISSIONS.ticketing.ticketCreate).toBe("ticketing:ticket:create");
  expect(PERMISSIONS.ticketing.ticketReadAssigned).toBe("ticketing:ticket:read-assigned");
  expect(PERMISSIONS.ticketing.ticketAssign).toBe("ticketing:ticket:assign");
  expect(PERMISSIONS.ticketing.targetDefaultManage).toBe("ticketing:target-default:manage");
  expect(PERMISSIONS.ticketing.personRead).toBe("ticketing:person:read");
});

test("isValidPermissionKey accepts the registry keys and rejects retired and foreign keys (AB6)", () => {
  for (const key of [...FOUNDATION_KEYS, ...ACTION_KEYS]) expect(isValidPermissionKey(key)).toBe(true);
  for (const key of [
    "ticketing:role:requester",
    "ticketing:role:it-staff",
    "ticketing:role:it-admin",
    "ticketing:warehouse:read",
    "system:integration:read",
    ...RETIRED_INTEGRATION_KEYS,
    "activity_log:read",
    "sso:ticketing:access",
    "user:read",
  ]) {
    expect(isValidPermissionKey(key)).toBe(false);
  }
});

test("clean and manage each need their read key", () => {
  expect(permissionPrerequisites("ticketing:activity-log:clean")).toEqual(["ticketing:activity-log:read"]);
  expect(permissionPrerequisites("ticketing:category:manage")).toEqual(["ticketing:category:read"]);
  expect(permissionPrerequisites("ticketing:activity-log:read")).toEqual([]);
});
