import { describe, expect, test } from "bun:test";
import { TICKET_ATTACHMENT_KIND, TICKET_CHANGE_TYPE, TICKET_PRIORITY, TICKET_SENDER_ROLE, TICKET_STATUS, TICKET_TYPE } from "../enums.js";
import {
  QueryTicketChangeSchema,
  QueryTicketSchema,
  ParamTicketSchema,
  RequestTicketCancelSchema,
  RequestTicketCreateSchema,
  RequestTicketEditSchema,
  ResponseTicketAttachmentSchema,
  ResponseTicketCategoryListSchema,
  ResponseTicketChangeListSchema,
  ResponseTicketCreateSchema,
  ResponseTicketListSchema,
  ResponseTicketSchema,
  TICKET_ACTIONS,
  TICKET_ATTACHMENT_KIND_MAP,
  TICKET_ATTACHMENT_MAX_BYTES,
  TICKET_ATTACHMENT_MAX_FILES,
  TICKET_ATTACHMENT_MIN_BYTES,
} from "./ticket.schema.js";

const KEY = "3f0c1b9e-6d1a-4c55-9a53-2f4f1f0a7b11";
const CATEGORY = "0b5e2f6a-1c3d-4e5f-8a7b-9c0d1e2f3a4b";
const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];
const create = { title: "Printer rusak", type: "incident" as const, category_id: CATEGORY, description: "Printer lantai 2 mati", idempotency_key: KEY };

describe("enum lists", () => {
  test("hold the exact Prisma values in order (D06)", () => {
    expect([...TICKET_STATUS]).toEqual(["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"]);
    expect([...TICKET_TYPE]).toEqual(["incident", "service", "access", "project"]);
    expect([...TICKET_PRIORITY]).toEqual(["high", "medium", "low"]);
    expect([...TICKET_CHANGE_TYPE]).toEqual(["created", "edited", "cancelled", "replied", "reply_deleted", "attachment_deleted"]);
    expect([...TICKET_ACTIONS]).toEqual(["edit", "cancel", "reply", "remove"]);
    expect([...TICKET_ATTACHMENT_KIND]).toEqual(["pdf", "jpg", "png", "txt"]);
    expect([...TICKET_SENDER_ROLE]).toEqual(["requester", "it_staff", "it_admin"]);
  });
});

describe("RequestTicketCreateSchema", () => {
  test("accepts the five fields and trims the text (AC8)", () => {
    expect(RequestTicketCreateSchema.parse({ ...create, title: `${"a".repeat(120)}  `, description: " isi " })).toEqual({
      ...create, title: "a".repeat(120), description: "isi",
    });
  });

  test("accepts the limits and refuses one more character (AC5, AC6)", () => {
    expect(RequestTicketCreateSchema.safeParse({ ...create, title: "a".repeat(120), description: "b".repeat(4000) }).success).toBe(true);
    expect(RequestTicketCreateSchema.safeParse({ ...create, title: "a".repeat(121) }).success).toBe(false);
    expect(RequestTicketCreateSchema.safeParse({ ...create, description: "b".repeat(4001) }).success).toBe(false);
  });

  test("refuses an empty form and blank text (AC7)", () => {
    const result = RequestTicketCreateSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual(["category_id", "description", "idempotency_key", "title", "type"]);
    for (const text of ["", "   ", "\t\n"]) {
      expect(RequestTicketCreateSchema.safeParse({ ...create, title: text }).success).toBe(false);
      expect(RequestTicketCreateSchema.safeParse({ ...create, description: text }).success).toBe(false);
    }
  });

  test("refuses a type outside the four values (AC10)", () => {
    expect(RequestTicketCreateSchema.safeParse({ ...create, type: "other" }).success).toBe(false);
    for (const type of TICKET_TYPE) expect(RequestTicketCreateSchema.safeParse({ ...create, type }).success).toBe(true);
  });

  test("refuses an authority field (AC12, AB1)", () => {
    for (const extra of [{ priority: "high" }, { status: "closed" }, { requester_id: "x" }, { department_id: "x" }, { number: 1 }, { version: 1 }]) {
      const result = RequestTicketCreateSchema.safeParse({ ...create, ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });

  test("needs an idempotency key in UUID form (AC43)", () => {
    const { idempotency_key: _key, ...withoutKey } = create;
    expect(RequestTicketCreateSchema.safeParse(withoutKey).success).toBe(false);
    for (const bad of ["abc", "", 5, null]) expect(RequestTicketCreateSchema.safeParse({ ...create, idempotency_key: bad }).success).toBe(false);
  });

  test("needs a category id in UUID form", () => {
    expect(RequestTicketCreateSchema.safeParse({ ...create, category_id: "abc" }).success).toBe(false);
  });
});

describe("RequestTicketEditSchema", () => {
  const edit = { title: "Printer rusak", type: "service" as const, category_id: CATEGORY, description: "isi", version: 1 };

  test("holds the four fields and the version, and has no key", () => {
    expect(RequestTicketEditSchema.parse(edit)).toEqual(edit);
    expect(RequestTicketEditSchema.safeParse({ ...edit, idempotency_key: KEY }).success).toBe(false);
  });

  test("refuses a missing, zero, fractional, or text version (AC36)", () => {
    const { version: _v, ...withoutVersion } = edit;
    expect(RequestTicketEditSchema.safeParse(withoutVersion).success).toBe(false);
    for (const version of [0, -1, 1.5, "1", null]) expect(RequestTicketEditSchema.safeParse({ ...edit, version }).success).toBe(false);
  });

  test("refuses the limits and the type of AC48", () => {
    expect(RequestTicketEditSchema.safeParse({ ...edit, title: "a".repeat(121) }).success).toBe(false);
    expect(RequestTicketEditSchema.safeParse({ ...edit, description: "b".repeat(4001) }).success).toBe(false);
    expect(RequestTicketEditSchema.safeParse({ ...edit, type: "other" }).success).toBe(false);
  });

  test("refuses status, priority, requester, and department (AC52)", () => {
    for (const extra of [{ status: "closed" }, { priority: "high" }, { requester_id: "x" }, { department_id: "x" }]) {
      expect(RequestTicketEditSchema.safeParse({ ...edit, ...extra }).success).toBe(false);
    }
  });
});

describe("RequestTicketCancelSchema", () => {
  test("holds the version only (BR20)", () => {
    expect(RequestTicketCancelSchema.parse({ version: 2 })).toEqual({ version: 2 });
    expect(RequestTicketCancelSchema.safeParse({}).success).toBe(false);
    expect(RequestTicketCancelSchema.safeParse({ version: 1, reason: "x" }).success).toBe(false);
    expect(RequestTicketCancelSchema.safeParse({ version: 0 }).success).toBe(false);
  });
});

describe("ParamTicketSchema", () => {
  test("reads a positive integer from the path", () => {
    expect(ParamTicketSchema.parse({ number: "12" })).toEqual({ number: 12 });
    for (const bad of ["0", "-1", "1.5", "abc", "categories", ""]) expect(ParamTicketSchema.safeParse({ number: bad }).success).toBe(false);
  });
});

describe("QueryTicketSchema", () => {
  test("defaults to page 1 and take 20", () => {
    expect(QueryTicketSchema.parse({})).toEqual({ page: 1, take: 20 });
  });

  test("reads strings, trims the search, and keeps the status and type (AC25)", () => {
    expect(QueryTicketSchema.parse({ search: " tkt-12 ", status: "new", type: "access", page: "2", take: "50" })).toEqual({
      search: "tkt-12", status: "new", type: "access", page: 2, take: 50,
    });
    for (const bad of [{ page: "0" }, { take: "0" }, { take: "101" }, { status: "open" }, { type: "other" }]) {
      expect(QueryTicketSchema.safeParse(bad).success).toBe(false);
    }
    expect(QueryTicketSchema.safeParse({ take: "100" }).success).toBe(true);
  });

  test("refuses an unknown parameter and a search over 100 characters (AC28)", () => {
    const result = QueryTicketSchema.safeParse({ owner: "dani" });
    expect(result.success).toBe(false);
    expect(messages(result)).toContain("Parameter tidak dikenal");
    expect(QueryTicketSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
    expect(QueryTicketSchema.safeParse({ search: "a".repeat(100) }).success).toBe(true);
    expect(QueryTicketSchema.safeParse({ search: "%" }).success).toBe(true);
  });
});

describe("QueryTicketChangeSchema", () => {
  test("holds page and take only", () => {
    expect(QueryTicketChangeSchema.parse({})).toEqual({ page: 1, take: 20 });
    expect(QueryTicketChangeSchema.safeParse({ take: "101" }).success).toBe(false);
    expect(QueryTicketChangeSchema.safeParse({ page: "0" }).success).toBe(false);
    expect(QueryTicketChangeSchema.safeParse({ search: "x" }).success).toBe(false);
  });
});

describe("answers", () => {
  const at = "2026-12-16T01:00:00.000Z";
  const detail = {
    number: 1, title: "t", description: "d", status: "new", type: "incident",
    category: { id: CATEGORY, name: "Aplikasi", is_active: true },
    department: { slug: "gudang", display_name: null },
    requester: { id: "p1", name: "Rina" },
    priority: null, target_at: null, version: 1, allowed_actions: ["edit", "cancel", "reply", "remove"], attachments: [], created_at: at, updated_at: at,
  };

  test("the detail accepts a null department, priority, and target, and returns Dates", () => {
    const parsed = ResponseTicketSchema.parse({ ...detail, department: null });
    expect(parsed.department).toBeNull();
    expect(parsed.created_at).toBeInstanceOf(Date);
    expect(ResponseTicketSchema.safeParse({ ...detail, allowed_actions: [] }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, allowed_actions: ["delete"] }).success).toBe(false);
  });

  test("the detail is strict and never names a secret field (H04)", () => {
    for (const extra of [{ idempotency_key: KEY }, { request_hash: "a" }, { requester_id: "p1" }, { category_id: CATEGORY }]) {
      expect(ResponseTicketSchema.safeParse({ ...detail, ...extra }).success).toBe(false);
    }
  });

  test("the create answer adds replayed", () => {
    expect(ResponseTicketCreateSchema.parse({ ...detail, replayed: false }).replayed).toBe(false);
    expect(ResponseTicketCreateSchema.safeParse(detail).success).toBe(false);
  });

  test("the list answer holds the paging fields and the echoed query", () => {
    const item = { number: 1, title: "t", status: "new", type: "incident", priority: null, target_at: null, updated_at: at };
    const list = { items: [item], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } };
    expect(ResponseTicketListSchema.safeParse(list).success).toBe(true);
    expect(ResponseTicketListSchema.safeParse({ ...list, items: [{ ...item, description: "x" }] }).success).toBe(false);
    expect(ResponseTicketListSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
  });

  test("the history answer holds one row of each type", () => {
    const row = { type: "edited", version: 2, actor: { name: "Rina" }, before: { title: "a" }, after: { title: "b" }, created_at: at };
    const list = { items: [row, { ...row, type: "created", version: 1, before: null, after: { status: "new" } }], total: 2, page: 1, take: 20, query: { page: 1, take: 20 } };
    expect(ResponseTicketChangeListSchema.safeParse(list).success).toBe(true);
    expect(ResponseTicketChangeListSchema.safeParse({ ...list, items: [{ ...row, type: "deleted" }] }).success).toBe(false);
  });

  test("the category options hold id and name only", () => {
    expect(ResponseTicketCategoryListSchema.safeParse({ items: [{ id: CATEGORY, name: "Aplikasi" }] }).success).toBe(true);
    expect(ResponseTicketCategoryListSchema.safeParse({ items: [{ id: CATEGORY, name: "Aplikasi", is_active: true }] }).success).toBe(false);
  });
});

describe("attachment limits and kind map (BR13 to BR15)", () => {
  test("hold the exported limits (AC25, AC26, AC27)", () => {
    expect(TICKET_ATTACHMENT_MAX_FILES).toBe(3);
    expect(TICKET_ATTACHMENT_MAX_BYTES).toBe(5_242_880);
    expect(TICKET_ATTACHMENT_MIN_BYTES).toBe(1);
  });

  test("name the response type, disposition, and extension of each kind, with no WebP (AC37, AC54, AC58)", () => {
    expect(TICKET_ATTACHMENT_KIND_MAP).toEqual({
      pdf: { content_type: "application/pdf", disposition: "inline", extension: "pdf" },
      jpg: { content_type: "image/jpeg", disposition: "inline", extension: "jpg" },
      png: { content_type: "image/png", disposition: "inline", extension: "png" },
      txt: { content_type: "text/plain; charset=utf-8", disposition: "attachment", extension: "txt" },
    });
    expect(Object.keys(TICKET_ATTACHMENT_KIND_MAP)).toEqual([...TICKET_ATTACHMENT_KIND]);
    expect(new Set(Object.values(TICKET_ATTACHMENT_KIND_MAP).map((entry) => entry.extension)).size).toBe(4);
  });
});

describe("ResponseTicketAttachmentSchema", () => {
  const at = "2026-12-16T01:00:00.000Z";
  const live = { id: CATEGORY, kind: "pdf", original_name: "scan.pdf", size_bytes: 10, created_at: at, deleted_at: null, removable: true };
  const deleted = { ...live, original_name: null, deleted_at: at, removable: false };

  test("accepts a live item and a deleted item, and returns Dates (BR26)", () => {
    expect(ResponseTicketAttachmentSchema.parse(live).created_at).toBeInstanceOf(Date);
    expect(ResponseTicketAttachmentSchema.parse(deleted).deleted_at).toBeInstanceOf(Date);
  });

  test("refuses a deleted item with a name and a live item without one (BR26)", () => {
    expect(ResponseTicketAttachmentSchema.safeParse({ ...live, deleted_at: at }).success).toBe(false);
    expect(ResponseTicketAttachmentSchema.safeParse({ ...live, original_name: null }).success).toBe(false);
    expect(ResponseTicketAttachmentSchema.safeParse({ ...deleted, original_name: "scan.pdf" }).success).toBe(false);
    expect(ResponseTicketAttachmentSchema.safeParse({ ...deleted, deleted_at: null }).success).toBe(false);
  });

  test("is strict and never names a secret field (H04)", () => {
    for (const extra of [{ object_key: "k" }, { request_hash: "a" }, { idempotency_key: KEY }, { sender_id: "p1" }, { ticket_number: 1 }]) {
      expect(ResponseTicketAttachmentSchema.safeParse({ ...live, ...extra }).success).toBe(false);
    }
    expect(ResponseTicketAttachmentSchema.safeParse({ ...live, kind: "webp" }).success).toBe(false);
    expect(ResponseTicketAttachmentSchema.safeParse({ ...live, removable: undefined }).success).toBe(false);
  });

  test("the detail holds at most 3 attachments", () => {
    const detail = {
      number: 1, title: "t", description: "d", status: "new", type: "incident",
      category: { id: CATEGORY, name: "Aplikasi", is_active: true },
      department: null, requester: { id: "p1", name: "Rina" },
      priority: null, target_at: null, version: 1, allowed_actions: ["reply"], created_at: at, updated_at: at,
    };
    expect(ResponseTicketSchema.safeParse({ ...detail, attachments: [live, live, live] }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, attachments: [live, live, live, live] }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse(detail).success).toBe(false);
  });
});

describe("the create text schema (N5)", () => {
  test("stays as it is and refuses a files key", () => {
    const result = RequestTicketCreateSchema.safeParse({ ...create, files: [] });
    expect(result.success).toBe(false);
    expect(messages(result)).toContain("Field tidak dikenal");
  });
});
