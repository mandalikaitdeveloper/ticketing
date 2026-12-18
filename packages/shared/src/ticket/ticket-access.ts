import { scopeCovers, ticketScope } from "../rbac/scope.js";

/**
 * Whether the viewer may open the ticket detail. Sources: IT Calendar ADR 0019 decision 4,
 * S6 ADR 0016 decision 7, S5 BR22, S2 BR12; RBAC BR4. The caller passes the effective keys of the
 * session (`effectiveKeys`). The read scope is the union of the read keys. No read key gives false.
 * A helper of the ticket opens it like the PIC (ADR 0025).
 */
export function canOpenTicketDetail(
  effectiveKeys: readonly string[],
  viewerPersonId: string,
  ticket: { requester_id: string; assignee_id: string | null; helper_ids: readonly string[] },
): boolean {
  return scopeCovers(ticketScope(effectiveKeys).read, viewerPersonId, ticket);
}
