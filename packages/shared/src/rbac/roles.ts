import { PERMISSIONS } from "./permissions.js";

/** The three Ticketing roles, from the lowest to the highest (ADR 0012). */
export const TICKETING_ROLES = ["requester", "it_staff", "it_admin"] as const;
export type TicketingRole = (typeof TICKETING_ROLES)[number];

type RoleKeyInput = { is_system: boolean; permissions: readonly string[] };
type RoleFlagInput = {
  is_system: boolean;
  holds_requester_key: boolean;
  holds_it_staff_key: boolean;
  holds_it_admin_key: boolean;
};

/**
 * Role of a person, derived and never stored (BR1, BR2, BR14). Input: the session (`permissions`)
 * or a person row (three flags). The order is IT Admin, IT Staff, Requester. An `is_system` account
 * without a role key is `it_admin`. The ERP division is never an input (BR15). No role gives `null` (BR3).
 */
export function deriveRole(input: RoleKeyInput | RoleFlagInput): TicketingRole | null {
  const holds =
    "permissions" in input
      ? {
          requester: input.permissions.includes(PERMISSIONS.ticketing.roleRequester),
          itStaff: input.permissions.includes(PERMISSIONS.ticketing.roleItStaff),
          itAdmin: input.permissions.includes(PERMISSIONS.ticketing.roleItAdmin),
        }
      : {
          requester: input.holds_requester_key,
          itStaff: input.holds_it_staff_key,
          itAdmin: input.holds_it_admin_key,
        };
  if (holds.itAdmin) return "it_admin";
  if (holds.itStaff) return "it_staff";
  if (holds.requester) return "requester";
  return input.is_system ? "it_admin" : null;
}
