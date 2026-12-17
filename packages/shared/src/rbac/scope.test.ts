import { describe, expect, test } from "bun:test";
import { getAllPermissions } from "./permissions.ts";
import { effectiveKeys, scopeCovers, ticketScope } from "./scope.ts";

const NO_ROWS = { all: false, own: false, assigned: false } as const;
const ACTOR_KEYS = getAllPermissions().filter((p) => p.actor).map((p) => p.key);

describe("effectiveKeys (BR8)", () => {
  test("a normal account counts only the keys of its session", () => {
    expect(effectiveKeys({ is_system: false, keys: ["ticketing:ticket:create"] })).toEqual(["ticketing:ticket:create"]);
    expect(effectiveKeys({ is_system: false, keys: [] })).toEqual([]);
  });

  test("an is_system account counts every non-actor key and no actor key it does not hold (AC10)", () => {
    const keys = effectiveKeys({ is_system: true, keys: [] });
    expect(keys).toContain("ticketing:ticket:read-all");
    expect(keys).toContain("ticketing:ticket:assign");
    expect(keys).toContain("ticketing:department:read");
    expect(keys).toContain("ticketing:integration:manage");
    expect(keys).not.toContain("ticketing:ticket:create");
    expect(keys).not.toContain("ticketing:ticket:work");
    for (const actorKey of ACTOR_KEYS) expect(keys).not.toContain(actorKey);
  });

  test("an is_system account that holds an actor key acts through it (AC11)", () => {
    const keys = effectiveKeys({ is_system: true, keys: ["ticketing:ticket:create"] });
    expect(keys).toContain("ticketing:ticket:create");
    expect(keys).toContain("ticketing:ticket:read-all");
  });

  test("the actor keys are the ten of flow.md plus nothing else", () => {
    expect([...ACTOR_KEYS].sort()).toEqual(
      [
        "ticketing:ticket:create",
        "ticketing:ticket:read-own",
        "ticketing:ticket:read-assigned",
        "ticketing:ticket:update-own",
        "ticketing:ticket:cancel-own",
        "ticketing:ticket:reopen-own",
        "ticketing:ticket:reply-own",
        "ticketing:ticket:reply-assigned",
        "ticketing:ticket:reply-all",
        "ticketing:ticket:work",
      ].sort(),
    );
  });

  test("a key twice in the session counts once", () => {
    expect(effectiveKeys({ is_system: false, keys: ["ticketing:ticket:create", "ticketing:ticket:create"] })).toEqual([
      "ticketing:ticket:create",
    ]);
  });
});

describe("ticketScope (BR3, BR4)", () => {
  test("no key gives no rows for every family (deny by default)", () => {
    expect(ticketScope([])).toEqual({ read: NO_ROWS, reply: NO_ROWS, close: NO_ROWS });
  });

  test("the read scope is the union of the read keys (AC4)", () => {
    const scope = ticketScope(["ticketing:ticket:read-own", "ticketing:ticket:read-assigned"]);
    expect(scope.read).toEqual({ all: false, own: true, assigned: true });
    expect(scope.reply).toEqual(NO_ROWS);
    expect(scope.close).toEqual(NO_ROWS);
  });

  test("read-all covers every row (AC5)", () => {
    expect(ticketScope(["ticketing:ticket:read-all"]).read).toEqual({ all: true, own: false, assigned: false });
  });

  test("the reply scope unions own and all; own alone stays own (AC5)", () => {
    expect(ticketScope(["ticketing:ticket:reply-own", "ticketing:ticket:reply-all"]).reply.all).toBe(true);
    expect(ticketScope(["ticketing:ticket:reply-own"]).reply).toEqual({ all: false, own: true, assigned: false });
  });

  test("each family reads only its own keys (BR3)", () => {
    const scope = ticketScope(["ticketing:ticket:read-all", "ticketing:ticket:assign", "ticketing:ticket:work"]);
    expect(scope.reply).toEqual(NO_ROWS);
    expect(scope.close).toEqual(NO_ROWS);
  });

  test("the close scope has assigned and all, never own", () => {
    expect(ticketScope(["ticketing:ticket:close-assigned"]).close).toEqual({ all: false, own: false, assigned: true });
    expect(ticketScope(["ticketing:ticket:close-all"]).close.all).toBe(true);
  });

  test("an is_system account without a key reads all rows and replies to none (AC10)", () => {
    const scope = ticketScope(effectiveKeys({ is_system: true, keys: [] }));
    expect(scope.read.all).toBe(true);
    expect(scope.close.all).toBe(true);
    expect(scope.reply).toEqual(NO_ROWS);
  });

  test("an unknown or retired key adds nothing (AB6)", () => {
    expect(ticketScope(["ticketing:role:it-admin", "ticketing:ticket:unknown"])).toEqual({
      read: NO_ROWS,
      reply: NO_ROWS,
      close: NO_ROWS,
    });
  });
});

describe("scopeCovers", () => {
  const ME = "me";
  const OTHER = "other";

  test("all covers any ticket", () => {
    expect(scopeCovers({ all: true, own: false, assigned: false }, ME, { requester_id: OTHER, assignee_id: OTHER })).toBe(true);
  });

  test("own covers the ticket of the Requester only", () => {
    const scope = { all: false, own: true, assigned: false };
    expect(scopeCovers(scope, ME, { requester_id: ME, assignee_id: OTHER })).toBe(true);
    expect(scopeCovers(scope, ME, { requester_id: OTHER, assignee_id: ME })).toBe(false);
  });

  test("assigned covers the ticket of the assignee only, never an unassigned ticket", () => {
    const scope = { all: false, own: false, assigned: true };
    expect(scopeCovers(scope, ME, { requester_id: OTHER, assignee_id: ME })).toBe(true);
    expect(scopeCovers(scope, ME, { requester_id: ME, assignee_id: null })).toBe(false);
  });

  test("an empty scope covers nothing", () => {
    expect(scopeCovers(NO_ROWS, ME, { requester_id: ME, assignee_id: ME })).toBe(false);
  });
});
