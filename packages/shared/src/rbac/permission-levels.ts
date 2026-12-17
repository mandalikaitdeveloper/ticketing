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

const READ_SCOPE = "A read key with a scope suffix only views rows.";
const DAILY_WORK = "A daily work action on own or assigned tickets, not an administrator action.";

/** Keys whose level differs from the default, each with its reason. */
export const PERMISSION_LEVEL_OVERRIDES: Partial<Record<PermissionKey, { level: PermissionLevel; reason: string }>> = {
  "ticketing:ticket:read-own": { level: "view", reason: READ_SCOPE },
  "ticketing:ticket:read-assigned": { level: "view", reason: READ_SCOPE },
  "ticketing:ticket:read-all": { level: "view", reason: READ_SCOPE },
  "ticketing:ticket:update-own": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:cancel-own": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:reopen-own": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:reply-own": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:reply-assigned": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:reply-all": { level: "manage", reason: "A reply is a daily work action, even on any ticket." },
  "ticketing:ticket:work": { level: "manage", reason: DAILY_WORK },
  "ticketing:ticket:close-assigned": { level: "manage", reason: DAILY_WORK },
};

export const PERMISSION_LEVELS = {
  "ticketing:ticket:create": "manage",
  "ticketing:ticket:read-own": "view",
  "ticketing:ticket:update-own": "manage",
  "ticketing:ticket:cancel-own": "manage",
  "ticketing:ticket:reopen-own": "manage",
  "ticketing:ticket:reply-own": "manage",
  "ticketing:ticket:read-assigned": "view",
  "ticketing:ticket:reply-assigned": "manage",
  "ticketing:ticket:work": "manage",
  "ticketing:ticket:close-assigned": "manage",
  "ticketing:ticket:read-all": "view",
  "ticketing:ticket:reply-all": "manage",
  "ticketing:ticket:close-all": "full",
  "ticketing:ticket:assign": "full",
  "ticketing:ticket:reject": "full",
  "ticketing:ticket:reclassify": "full",
  "ticketing:dashboard:read": "view",
  "ticketing:calendar:read": "view",
  "ticketing:notification:read": "view",
  "ticketing:category:read": "view",
  "ticketing:category:manage": "full",
  "ticketing:holiday:read": "view",
  "ticketing:holiday:manage": "full",
  "ticketing:target-default:read": "view",
  "ticketing:target-default:manage": "full",
  "ticketing:department:read": "view",
  "ticketing:department:manage": "full",
  "ticketing:person:read": "view",
  "ticketing:activity-log:read": "view",
  "ticketing:activity-log:clean": "full",
  "ticketing:integration:read": "view",
  "ticketing:integration:manage": "full",
} as const satisfies Record<PermissionKey, PermissionLevel>;

export function permissionLevel(key: string): PermissionLevel {
  return (PERMISSION_LEVELS as Record<string, PermissionLevel>)[key] ?? defaultPermissionLevel(key);
}
