// The data scope of a request, built from the held keys (docs/modules/rbac/flow.md → Effective keys, Data scope).
// Pure functions. No import of `apps/`. The `is_system` rule lives here once (README BR8).
import { getAllPermissions } from "./permissions.js";

/** The keys that a session counts as held. An `is_system` account also counts every non-actor registry key. */
export function effectiveKeys(input: { is_system: boolean; keys: readonly string[] }): string[] {
  const bypass = input.is_system ? getAllPermissions().filter((p) => !p.actor).map((p) => p.key) : [];
  return [...new Set([...input.keys, ...bypass])];
}

/**
 * Rows a family of keys covers: every row, the rows of the Requester (`own`), the rows where the person is the PIC or a helper (`team`),
 * or the rows where the person is the PIC only (`assigned`). Read and reply set `team`; close sets `assigned` (ADR 0025).
 */
export type TicketRowScope = { all: boolean; own: boolean; team: boolean; assigned: boolean };
export type TicketScope = {
  read: TicketRowScope;
  reply: TicketRowScope;
  close: TicketRowScope;
  /** Ticket board read: all = read-all, team = read-assigned. Never own, never assigned. */
  board: TicketRowScope;
  /** Ticket board write: all = assign, team = work. Never own, never assigned. */
  boardEdit: TicketRowScope;
};

function rowScope(held: ReadonlySet<string>, keys: { own?: string; team?: string; assigned?: string; all: string }): TicketRowScope {
  return {
    all: held.has(keys.all),
    own: keys.own !== undefined && held.has(keys.own),
    team: keys.team !== undefined && held.has(keys.team),
    assigned: keys.assigned !== undefined && held.has(keys.assigned),
  };
}

/**
 * Data scope of the effective keys for the read, reply, close, board, and boardEdit families (BR3, BR4). Each family reads only
 * its own keys. No key gives no rows (deny by default). An unknown key adds nothing.
 */
export function ticketScope(keys: readonly string[]): TicketScope {
  const held = new Set(keys);
  return {
    read: rowScope(held, { own: "ticketing:ticket:read-own", team: "ticketing:ticket:read-assigned", all: "ticketing:ticket:read-all" }),
    reply: rowScope(held, { own: "ticketing:ticket:reply-own", team: "ticketing:ticket:reply-assigned", all: "ticketing:ticket:reply-all" }),
    close: rowScope(held, { assigned: "ticketing:ticket:close-assigned", all: "ticketing:ticket:close-all" }),
    board: rowScope(held, { team: "ticketing:ticket:read-assigned", all: "ticketing:ticket:read-all" }),
    boardEdit: rowScope(held, { team: "ticketing:ticket:work", all: "ticketing:ticket:assign" }),
  };
}

/** Whether the scope covers a ticket for the person: all rows, own as the Requester, team as the PIC or a helper, or assigned as the PIC. */
export function scopeCovers(
  scope: TicketRowScope,
  personId: string,
  ticket: { requester_id: string; assignee_id: string | null; helper_ids: readonly string[] },
): boolean {
  if (scope.all) return true;
  if (scope.own && ticket.requester_id === personId) return true;
  if (scope.team && (ticket.assignee_id === personId || ticket.helper_ids.includes(personId))) return true;
  return scope.assigned && ticket.assignee_id === personId;
}
