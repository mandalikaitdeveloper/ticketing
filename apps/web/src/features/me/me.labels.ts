import type { TicketingRole } from "@ticketing/shared/rbac/roles";

export const ROLE_LABELS: Record<TicketingRole, string> = {
    requester: "Pemohon",
    it_staff: "Staf IT",
    it_admin: "Admin IT",
};
