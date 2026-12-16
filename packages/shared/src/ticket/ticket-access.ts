import type { TicketingRole } from "../rbac/roles.js";

/**
 * Whether the viewer may open the ticket detail. Sources: IT Calendar ADR 0019 decision 4,
 * S6 ADR 0016 decision 7, S5 BR22, S2 BR12. The caller passes the derived role: an `is_system`
 * account without a role key is `it_admin`. No role gives false.
 */
export function canOpenTicketDetail(
  role: TicketingRole | null,
  viewerPersonId: string,
  ticket: { requester_id: string; assignee_id: string | null },
): boolean {
  if (role === "it_admin") return true;
  if (role === "it_staff") return ticket.assignee_id === viewerPersonId;
  if (role === "requester") return ticket.requester_id === viewerPersonId;
  return false;
}
