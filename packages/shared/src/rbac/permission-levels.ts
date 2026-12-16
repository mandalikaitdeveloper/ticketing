// #111 BR1: the access level of every registry key, as data. Generated once from the
// registry with the default rule below; edit by hand. A new key fails
// permission-levels.test.ts until it gets a line here.
import type { PermissionKey } from "./permissions.js";

export type PermissionLevel = "view" | "manage" | "full";

const MANAGE_SEGMENTS = new Set(["create", "update", "write", "order", "adjust", "import", "upload", "refresh", "submit", "receive"]);

/** Default by the last key segment: read keys view, daily writes manage, every other key full. */
export function defaultPermissionLevel(key: string): PermissionLevel {
  const last = key.split(":").at(-1) ?? "";
  if (last === "read" || last.endsWith("-read")) return "view";
  if (MANAGE_SEGMENTS.has(last) || last.endsWith("-write")) return "manage";
  return "full";
}

/** Keys whose level differs from the default, each with its reason. */
export const PERMISSION_LEVEL_OVERRIDES: Partial<Record<PermissionKey, { level: PermissionLevel; reason: string }>> = {
  "ticketing:role:requester": { level: "manage", reason: "A daily work role, not an administrator." },
  "ticketing:role:it-staff": { level: "manage", reason: "A daily work role, not an administrator." },
};

export const PERMISSION_LEVELS = {
  "ticketing:activity-log:read": "view",
  "ticketing:activity-log:clean": "full",
  "ticketing:integration:read": "view",
  "ticketing:integration:manage": "full",
  "ticketing:role:requester": "manage",
  "ticketing:role:it-staff": "manage",
  "ticketing:role:it-admin": "full",
} as const satisfies Record<PermissionKey, PermissionLevel>;

export function permissionLevel(key: string): PermissionLevel {
  return (PERMISSION_LEVELS as Record<string, PermissionLevel>)[key] ?? defaultPermissionLevel(key);
}
