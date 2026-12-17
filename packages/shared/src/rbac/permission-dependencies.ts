// #111 BR3: the keys each registry key needs, as data. A non-read key needs the read key
// of its own scope (README → Actors and permissions, column Needs). Edit by hand.
import type { PermissionKey } from "./permissions.js";

export const PERMISSION_PREREQUISITES = {
  "ticketing:ticket:create": ["ticketing:ticket:read-own"],
  "ticketing:ticket:read-own": [],
  "ticketing:ticket:update-own": ["ticketing:ticket:read-own"],
  "ticketing:ticket:cancel-own": ["ticketing:ticket:read-own"],
  "ticketing:ticket:reopen-own": ["ticketing:ticket:read-own"],
  "ticketing:ticket:reply-own": ["ticketing:ticket:read-own"],
  "ticketing:ticket:read-assigned": [],
  "ticketing:ticket:reply-assigned": ["ticketing:ticket:read-assigned"],
  "ticketing:ticket:work": ["ticketing:ticket:read-assigned"],
  "ticketing:ticket:close-assigned": ["ticketing:ticket:read-assigned"],
  "ticketing:ticket:read-all": [],
  "ticketing:ticket:reply-all": ["ticketing:ticket:read-all"],
  "ticketing:ticket:close-all": ["ticketing:ticket:read-all"],
  "ticketing:ticket:assign": ["ticketing:ticket:read-all"],
  "ticketing:ticket:reject": ["ticketing:ticket:read-all"],
  "ticketing:ticket:reclassify": ["ticketing:ticket:read-all"],
  "ticketing:dashboard:read": [],
  "ticketing:calendar:read": [],
  "ticketing:notification:read": [],
  "ticketing:category:read": [],
  "ticketing:category:manage": ["ticketing:category:read"],
  "ticketing:holiday:read": [],
  "ticketing:holiday:manage": ["ticketing:holiday:read"],
  "ticketing:target-default:read": [],
  "ticketing:target-default:manage": ["ticketing:target-default:read"],
  "ticketing:department:read": [],
  "ticketing:department:manage": ["ticketing:department:read"],
  "ticketing:person:read": [],
  "ticketing:activity-log:read": [],
  "ticketing:activity-log:clean": ["ticketing:activity-log:read"],
  "ticketing:integration:read": [],
  "ticketing:integration:manage": ["ticketing:integration:read"],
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
