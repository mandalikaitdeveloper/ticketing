import { test, expect } from "bun:test";
import { isValidPermissionKey, getAllPermissions } from "../../lib/permissions.js";

test("activity-log permission keys are registered", () => {
  expect(isValidPermissionKey("ticketing:activity-log:read")).toBe(true);
  expect(isValidPermissionKey("ticketing:activity-log:clean")).toBe(true);
  expect(isValidPermissionKey("activity_log:read")).toBe(false);
  const modules = getAllPermissions().map((p) => p.module);
  expect(modules).toContain("ticketing");
});
