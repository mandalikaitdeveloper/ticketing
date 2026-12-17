// The three ERP Jabatan presets of FRM-IT-03 §IV (README BR6). The ERP admin builds each Jabatan with these keys.
// No runtime code reads this file: the preset test, the migration backfill description, and the ERP change
// document use it. The foundation keys stay outside the presets. The Penyetuju preset is void (Rev.01 §1).
import type { PermissionKey } from "./permissions.js";

export const PRESET_REQUESTER = [
  "ticketing:ticket:create",
  "ticketing:ticket:read-own",
  "ticketing:ticket:update-own",
  "ticketing:ticket:cancel-own",
  "ticketing:ticket:reopen-own",
  "ticketing:ticket:reply-own",
  "ticketing:calendar:read",
  "ticketing:notification:read",
  "ticketing:category:read",
] as const satisfies readonly PermissionKey[];

export const PRESET_IT_STAFF = [
  "ticketing:ticket:read-assigned",
  "ticketing:ticket:reply-assigned",
  "ticketing:ticket:work",
  "ticketing:ticket:close-assigned",
  "ticketing:calendar:read",
  "ticketing:notification:read",
  "ticketing:category:read",
] as const satisfies readonly PermissionKey[];

// No `ticketing:ticket:work`: the ERP admin adds it to a person who also works tickets (Rev.01 §1, work BR4).
export const PRESET_IT_ADMIN = [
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
] as const satisfies readonly PermissionKey[];
