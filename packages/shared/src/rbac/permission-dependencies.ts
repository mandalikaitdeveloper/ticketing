// #111 BR3: the keys each registry key needs, as data. A non-read key needs the read key
// of its own scope. Edit by hand.
import type { PermissionKey } from "./permissions.js";

export const PERMISSION_PREREQUISITES = {
  "ticketing:activity-log:read": [],
  "ticketing:activity-log:clean": ["ticketing:activity-log:read"],
  "ticketing:integration:read": [],
  "ticketing:integration:manage": ["ticketing:integration:read"],
  "ticketing:finished-goods:read": [],
  "ticketing:warehouse:read": [],
  "ticketing:outlet:read": [],
  "ticketing:fg-grouping:read": [],
} as const satisfies Record<PermissionKey, readonly PermissionKey[]>;

const PREREQUISITES: Record<string, readonly string[]> = PERMISSION_PREREQUISITES;

/** Direct prerequisites of a key (empty for an unknown key). */
export function permissionPrerequisites(key: string): readonly string[] {
  return PREREQUISITES[key] ?? [];
}

/** Keys that list this key as a direct prerequisite. */
export function permissionDependents(key: string): string[] {
  return Object.entries(PREREQUISITES).filter(([, needs]) => needs.includes(key)).map(([dependent]) => dependent);
}
