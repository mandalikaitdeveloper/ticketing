import { describe, expect, test } from "bun:test";
import {
  QueryTicketWorklistSchema,
  RequestTicketCloseNoResponseSchema,
  RequestTicketCloseSchema,
  RequestTicketReopenSchema,
  RequestTicketRequestInfoSchema,
  RequestTicketResolveSchema,
  RequestTicketStartSchema,
  ResponseTicketWorkResultSchema,
  ResponseTicketWorklistItemSchema,
  ResponseTicketWorklistSchema,
  TICKET_WORK_ROLE,
} from "./work.schema.js";

const KEY = "3f0c1b9e-6d1a-4c55-9a53-2f4f1f0a7b11";
const CATEGORY = "0b5e2f6a-1c3d-4e5f-8a7b-9c0d1e2f3a4b";
const at = "2026-12-16T01:00:00.000Z";
const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];

describe("QueryTicketWorklistSchema", () => {
  test("applies the defaults: tab active, page 1, take 20 (AC5)", () => {
    expect(QueryTicketWorklistSchema.parse({})).toEqual({ tab: "active", page: 1, take: 20 });
  });

  test("reads the query strings and trims the search", () => {
    expect(QueryTicketWorklistSchema.parse({ tab: "history", search: " printer ", priority: "high", page: "2", take: "50" })).toEqual({
      tab: "history", search: "printer", priority: "high", page: 2, take: 50,
    });
  });

  test("refuses an unknown key, a bad tab, and paging out of range (AC5)", () => {
    const unknown = QueryTicketWorklistSchema.safeParse({ assignee_id: CATEGORY });
    expect(unknown.success).toBe(false);
    expect(messages(unknown)).toContain("Parameter tidak dikenal");
    for (const query of [{ take: "101" }, { take: "0" }, { page: "0" }, { page: "abc" }, { tab: "all" }, { search: "a".repeat(101) }, { priority: "urgent" }]) {
      expect(QueryTicketWorklistSchema.safeParse(query).success).toBe(false);
    }
    expect(QueryTicketWorklistSchema.safeParse({ take: "100", search: "a".repeat(100) }).success).toBe(true);
  });

  test("allows a status only inside its tab (D3)", () => {
    for (const status of ["new", "in_progress", "waiting_requester"]) expect(QueryTicketWorklistSchema.safeParse({ tab: "active", status }).success).toBe(true);
    for (const status of ["resolved", "closed", "rejected", "cancelled"]) {
      const result = QueryTicketWorklistSchema.safeParse({ tab: "active", status });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => i.path[0])).toEqual(["status"]);
    }
    expect(QueryTicketWorklistSchema.safeParse({ status: "new" }).success).toBe(true);
    expect(QueryTicketWorklistSchema.safeParse({ status: "resolved" }).success).toBe(false);
    for (const status of ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"]) {
      expect(QueryTicketWorklistSchema.safeParse({ tab: "to_close", status }).success).toBe(false);
    }
    for (const status of ["closed", "rejected", "cancelled"]) expect(QueryTicketWorklistSchema.safeParse({ tab: "history", status }).success).toBe(true);
    for (const status of ["new", "in_progress", "waiting_requester", "resolved"]) expect(QueryTicketWorklistSchema.safeParse({ tab: "history", status }).success).toBe(false);
    expect(messages(QueryTicketWorklistSchema.safeParse({ tab: "to_close", status: "new" }))).toContain("Status ini tidak berlaku di tab ini");
  });

  test("allows the priority in every tab", () => {
    for (const tab of ["active", "to_close", "history"]) expect(QueryTicketWorklistSchema.safeParse({ tab, priority: "low" }).success).toBe(true);
  });
});

describe("the text action bodies (AC16, AC17, AC19, AC22)", () => {
  const body = { body: "Isi", version: 3, idempotency_key: KEY };
  const schemas = { request_info: RequestTicketRequestInfoSchema, resolve: RequestTicketResolveSchema, reopen: RequestTicketReopenSchema };

  for (const [name, schema] of Object.entries(schemas)) {
    test(`${name} takes the text, the version, and the key`, () => {
      expect(schema.parse({ ...body, body: " isi " })).toEqual({ ...body, body: "isi" });
      expect(schema.parse({ ...body, version: "3" }).version).toBe(3);
    });

    test(`${name} refuses a blank text and counts 2000 characters after trim`, () => {
      for (const text of ["", "   ", "\t\n", "a".repeat(2001)]) expect(schema.safeParse({ ...body, body: text }).success).toBe(false);
      expect(schema.safeParse({ ...body, body: "a".repeat(2000) }).success).toBe(true);
      expect(schema.safeParse({ ...body, body: `${"a".repeat(2000)}  ` }).success).toBe(true);
    });

    test(`${name} needs the version and the key`, () => {
      const { version: _version, ...withoutVersion } = body;
      const { idempotency_key: _key, ...withoutKey } = body;
      expect(schema.safeParse(withoutVersion).success).toBe(false);
      expect(schema.safeParse(withoutKey).success).toBe(false);
      expect(schema.safeParse({ ...body, idempotency_key: "abc" }).success).toBe(false);
    });

    test(`${name} refuses an authority key (AB8)`, () => {
      for (const extra of [{ status: "closed" }, { kind: "solution" }, { sender_role: "it_admin" }, { files: [] }]) {
        expect(schema.safeParse({ ...body, ...extra }).success).toBe(false);
      }
    });
  }
});

describe("the start and close bodies (AB8)", () => {
  for (const [name, schema] of [["start", RequestTicketStartSchema], ["close", RequestTicketCloseSchema]] as const) {
    test(`${name} takes the version only`, () => {
      expect(schema.parse({ version: 2 })).toEqual({ version: 2 });
      for (const bad of [{}, { version: 0 }, { version: 1.5 }, { version: "1" }, { version: null }]) expect(schema.safeParse(bad).success).toBe(false);
    });

    test(`${name} refuses every other key`, () => {
      for (const key of ["status", "target_at", "resolved_at", "first_responded_at", "assignee_id", "sender_role", "kind", "idempotency_key", "body"]) {
        const result = schema.safeParse({ version: 2, [key]: "x" });
        expect(result.success).toBe(false);
        expect(messages(result)).toContain("Field tidak dikenal");
      }
    });
  }
});

describe("the close without response body (S10)", () => {
  test("takes a trimmed reason of 1 to 1000 characters and the version", () => {
    expect(RequestTicketCloseNoResponseSchema.parse({ reason: "  x  ", version: 2 })).toEqual({ reason: "x", version: 2 });
    expect(RequestTicketCloseNoResponseSchema.safeParse({ reason: "a".repeat(1000), version: 2 }).success).toBe(true);
    for (const reason of ["", "   ", "a".repeat(1001)]) {
      expect(RequestTicketCloseNoResponseSchema.safeParse({ reason, version: 2 }).success).toBe(false);
    }
  });

  test("names the field Alasan in its messages (ui.md → Tutup Tanpa Tanggapan)", () => {
    expect(messages(RequestTicketCloseNoResponseSchema.safeParse({ reason: " ", version: 2 }))).toEqual(["Alasan wajib diisi"]);
    expect(messages(RequestTicketCloseNoResponseSchema.safeParse({ reason: "a".repeat(1001), version: 2 }))).toEqual(["Alasan maksimal 1000 karakter"]);
  });

  test("refuses an unknown key and a missing version", () => {
    for (const key of ["status", "priority"]) {
      const result = RequestTicketCloseNoResponseSchema.safeParse({ reason: "x", version: 2, [key]: "x" });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
    expect(RequestTicketCloseNoResponseSchema.safeParse({ reason: "x" }).success).toBe(false);
  });
});

describe("worklist and work answers", () => {
  const item = {
    number: 7, title: "t", status: "in_progress", priority: "high", target_at: at, target_mark: "on_time", role: "pic",
    requester: { name: "Rina" }, department: { slug: "gudang", display_name: null },
    version: 2, allowed_actions: ["reply", "resolve"], close_allowed_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, created_at: at, updated_at: at,
  };
  const list = { items: [item], total: 1, page: 1, take: 20, query: { tab: "active", page: 1, take: 20 } };
  const detail = {
    number: 7, title: "t", description: "d", status: "in_progress", type: "incident",
    category: { id: CATEGORY, name: "Aplikasi", is_active: true }, department: null,
    requester: { id: "p1", name: "Rina" }, assignee: { id: "p2", name: "Dani" }, helpers: [{ id: "p3", name: "Eka" }], viewer_relation: "pic", reject_reason: null,
    priority: "high", target_at: at, planned_start_at: null, target_mark: null, first_responded_at: at, resolved_at: null, close_allowed_at: null, priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null, solution: null,
    version: 2, allowed_actions: ["resolve"], type_category_locked: false, attachments: [], created_at: at, updated_at: at,
  };

  test("the worklist item parses a full sample", () => {
    const parsed = ResponseTicketWorklistItemSchema.parse(item);
    expect(parsed.target_at).toBeInstanceOf(Date);
    expect(ResponseTicketWorklistSchema.safeParse(list).success).toBe(true);
    expect(ResponseTicketWorklistItemSchema.safeParse({ ...item, department: null, target_mark: null, close_allowed_at: at }).success).toBe(true);
  });

  test("the worklist item holds role as pic or helper, required (AC100)", () => {
    expect([...TICKET_WORK_ROLE]).toEqual(["pic", "helper"]);
    expect(ResponseTicketWorklistItemSchema.parse({ ...item, role: "helper" }).role).toBe("helper");
    for (const bad of ["admin", "", null]) expect(ResponseTicketWorklistItemSchema.safeParse({ ...item, role: bad }).success).toBe(false);
    const { role: _gone, ...rest } = item;
    expect(ResponseTicketWorklistItemSchema.safeParse(rest).success).toBe(false);
  });

  test("the work result keeps helpers and viewer_relation (AC93)", () => {
    const parsed = ResponseTicketWorkResultSchema.parse({ ...detail, replayed: false });
    expect(parsed.helpers).toEqual([{ id: "p3", name: "Eka" }]);
    expect(parsed.viewer_relation).toBe("pic");
  });

  test("the worklist item holds the three S10 fields, all required", () => {
    const parsed = ResponseTicketWorklistItemSchema.parse({ ...item, no_response_close_at: at, no_response_close_open: true, close_open: true });
    expect(parsed.no_response_close_at).toBeInstanceOf(Date);
    for (const key of ["no_response_close_at", "no_response_close_open", "close_open"]) {
      const { [key]: _gone, ...rest } = item as Record<string, unknown>;
      expect(ResponseTicketWorklistItemSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("the worklist item needs a priority and a target, and refuses an extra key (H04)", () => {
    expect(ResponseTicketWorklistItemSchema.safeParse({ ...item, priority: null }).success).toBe(false);
    expect(ResponseTicketWorklistItemSchema.safeParse({ ...item, target_at: null }).success).toBe(false);
    for (const key of ["target_mark", "close_allowed_at", "version", "allowed_actions"]) {
      const { [key]: _gone, ...rest } = item as Record<string, unknown>;
      expect(ResponseTicketWorklistItemSchema.safeParse(rest).success).toBe(false);
    }
    for (const extra of [{ description: "x" }, { assignee: null }, { type: "incident" }, { requester_id: "p1" }, { waiting_since: at }]) {
      expect(ResponseTicketWorklistSchema.safeParse({ ...list, items: [{ ...item, ...extra }] }).success).toBe(false);
    }
    expect(ResponseTicketWorklistSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
  });

  test("the work result adds replayed to the detail and refuses an extra key", () => {
    expect(ResponseTicketWorkResultSchema.parse({ ...detail, replayed: false }).replayed).toBe(false);
    expect(ResponseTicketWorkResultSchema.safeParse(detail).success).toBe(false);
    expect(ResponseTicketWorkResultSchema.safeParse({ ...detail, replayed: false, request_hash: "a" }).success).toBe(false);
  });
});
