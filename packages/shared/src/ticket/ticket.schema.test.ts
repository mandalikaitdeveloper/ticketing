import { describe, expect, test } from "bun:test";
import { TICKET_ATTACHMENT_KIND, TICKET_CHANGE_TYPE, TICKET_OPEN_STATUSES, TICKET_PRIORITY, TICKET_REPLY_KIND, TICKET_SENDER_ROLE, TICKET_STATUS, TICKET_TYPE } from "../enums.js";
import {
  QueryTicketAssignmentSchema,
  QueryTicketChangeSchema,
  QueryTicketSchema,
  QueryTicketTargetSuggestionSchema,
  ParamTicketSchema,
  RequestTicketAssignSchema,
  RequestTicketCancelSchema,
  RequestTicketChangePrioritySchema,
  RequestTicketChangeTypeSchema,
  RequestTicketCreateSchema,
  RequestTicketEditSchema,
  RequestTicketReassignSchema,
  RequestTicketRejectSchema,
  ResponseTicketAssignmentItemSchema,
  ResponseTicketAssignmentListSchema,
  ResponseTicketAttachmentSchema,
  ResponseTicketCategoryListSchema,
  ResponseTicketChangeListSchema,
  ResponseTicketCreateSchema,
  ResponseTicketListSchema,
  ResponseTicketSchema,
  ResponseTicketTargetSuggestionSchema,
  TICKET_ACTIONS,
  TICKET_ATTACHMENT_KIND_MAP,
  TICKET_ATTACHMENT_MAX_BYTES,
  TICKET_ATTACHMENT_MAX_FILES,
  TICKET_ATTACHMENT_MIN_BYTES,
  TICKET_START_MODE,
  TICKET_TARGET_MARK,
  TICKET_VIEWER_RELATION,
  TICKET_WORKLIST_TABS,
  TicketStartModeEnumSchema,
  TicketTargetMarkEnumSchema,
} from "./ticket.schema.js";
import type { QueryTicketTargetSuggestionDTO, QueryTicketTargetSuggestionInputDTO } from "./ticket.schema.js";

const KEY = "3f0c1b9e-6d1a-4c55-9a53-2f4f1f0a7b11";
const CATEGORY = "0b5e2f6a-1c3d-4e5f-8a7b-9c0d1e2f3a4b";
const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];
const create = { title: "Printer rusak", type: "incident" as const, category_id: CATEGORY, description: "Printer lantai 2 mati", idempotency_key: KEY };

describe("enum lists", () => {
  test("hold the exact Prisma values in order (D06)", () => {
    expect([...TICKET_STATUS]).toEqual(["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"]);
    expect([...TICKET_TYPE]).toEqual(["incident", "service", "access", "project", "procurement"]);
    expect([...TICKET_PRIORITY]).toEqual(["high", "medium", "low"]);
    expect([...TICKET_CHANGE_TYPE]).toEqual([
      "created", "edited", "cancelled", "replied", "reply_deleted", "attachment_deleted",
      "assigned", "reassigned", "rejected", "reclassified", "reprioritized",
      "started", "info_requested", "answered", "resolved", "reopened", "closed", "priority_dropped", "closed_no_response",
    ]);
    expect([...TICKET_ACTIONS]).toEqual([
      "edit", "cancel", "reply", "remove",
      "assign", "reassign", "reject", "change_type", "change_priority", "change_target", "change_start", "change_helpers",
      "start", "request_info", "resolve", "reopen", "close", "close_without_response",
    ]);
    expect([...TICKET_VIEWER_RELATION]).toEqual(["requester", "pic", "helper", "none"]);
    expect([...TICKET_START_MODE]).toEqual(["now", "scheduled"]);
    expect(TicketStartModeEnumSchema.safeParse("later").success).toBe(false);
    expect([...TICKET_OPEN_STATUSES]).toEqual(["new", "in_progress", "waiting_requester"]);
    expect([...TICKET_ATTACHMENT_KIND]).toEqual(["pdf", "jpg", "png", "txt"]);
    expect([...TICKET_SENDER_ROLE]).toEqual(["requester", "it_staff", "it_admin"]);
    expect([...TICKET_REPLY_KIND]).toEqual(["reply", "question", "solution", "explanation"]);
    expect([...TICKET_TARGET_MARK]).toEqual(["overdue", "on_time"]);
    expect([...TICKET_WORKLIST_TABS]).toEqual(["active", "to_close", "history"]);
    expect(TicketTargetMarkEnumSchema.safeParse("late").success).toBe(false);
  });
});

describe("RequestTicketCreateSchema", () => {
  test("accepts the type procurement and refuses a label or an unknown key on type (BR35, AC68, AB17)", () => {
    expect(RequestTicketCreateSchema.parse({ ...create, type: "procurement" }).type).toBe("procurement");
    for (const type of ["purchase", "Pengadaan"]) {
      const result = RequestTicketCreateSchema.safeParse({ ...create, type });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([["type", "Jenis permintaan tidak valid"]]);
    }
  });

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
    assignee: null, helpers: [], viewer_relation: "requester", reject_reason: null,
    priority: null, target_at: null, planned_start_at: null, target_mark: null, first_responded_at: null, resolved_at: null, close_allowed_at: null, priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null, solution: null, version: 1, allowed_actions: ["edit", "cancel", "reply", "remove"], type_category_locked: false, attachments: [], created_at: at, updated_at: at,
  };

  test("the detail holds helpers and viewer_relation, both required (AC93, AC95)", () => {
    const helpers = [{ id: PERSON, name: "Eka" }, { id: "p2", name: "Fani" }];
    expect(ResponseTicketSchema.parse({ ...detail, helpers, viewer_relation: "helper" }).helpers).toEqual(helpers);
    for (const relation of TICKET_VIEWER_RELATION) expect(ResponseTicketSchema.safeParse({ ...detail, viewer_relation: relation }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, viewer_relation: "admin" }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...detail, helpers: [{ id: PERSON, name: "Eka", email: "e@x" }] }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...detail, helpers: [{ id: PERSON }] }).success).toBe(false);
    for (const key of ["helpers", "viewer_relation"]) {
      const { [key]: _gone, ...rest } = detail as Record<string, unknown>;
      expect(ResponseTicketSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("the detail accepts a null department, priority, and target, and returns Dates", () => {
    const parsed = ResponseTicketSchema.parse({ ...detail, department: null });
    expect(parsed.department).toBeNull();
    expect(parsed.created_at).toBeInstanceOf(Date);
    expect(ResponseTicketSchema.safeParse({ ...detail, allowed_actions: [] }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, allowed_actions: ["delete"] }).success).toBe(false);
  });

  test("the detail holds type_category_locked as a required boolean (BR33)", () => {
    expect(ResponseTicketSchema.safeParse({ ...detail, type_category_locked: true }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, type_category_locked: "yes" }).success).toBe(false);
    const { type_category_locked: _omitted, ...without } = detail;
    expect(ResponseTicketSchema.safeParse(without).success).toBe(false);
  });

  test("the detail is strict and never names a secret field (H04)", () => {
    for (const extra of [{ idempotency_key: KEY }, { request_hash: "a" }, { requester_id: "p1" }, { category_id: CATEGORY }]) {
      expect(ResponseTicketSchema.safeParse({ ...detail, ...extra }).success).toBe(false);
    }
  });

  test("the detail holds the work fields, all required (BR16, BR19, BR21, BR24)", () => {
    const solution = { body: "Sudah diperbaiki", sender: { name: "Dani" }, created_at: at };
    const full = { ...detail, target_mark: "overdue", first_responded_at: at, resolved_at: at, close_allowed_at: at, solution };
    const parsed = ResponseTicketSchema.parse(full);
    expect(parsed.solution?.created_at).toBeInstanceOf(Date);
    expect(parsed.close_allowed_at).toBeInstanceOf(Date);
    for (const key of ["target_mark", "first_responded_at", "resolved_at", "close_allowed_at", "solution"]) {
      const { [key]: _gone, ...rest } = full as Record<string, unknown>;
      expect(ResponseTicketSchema.safeParse(rest).success).toBe(false);
    }
    expect(ResponseTicketSchema.safeParse({ ...full, target_mark: "late" }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...full, solution: { ...solution, id: "x" } }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...full, solution: { ...solution, sender: { name: "Dani", id: "p" } } }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...full, waiting_since: at }).success).toBe(false);
  });

  test("the detail holds the five S10 fields, all required", () => {
    const fields = { priority_drop_at: at, no_response_close_at: at, no_response_close_open: true, close_open: true, close_reason: "Tidak ada respon" };
    const parsed = ResponseTicketSchema.parse({ ...detail, ...fields });
    expect(parsed.priority_drop_at).toBeInstanceOf(Date);
    expect(parsed.no_response_close_at).toBeInstanceOf(Date);
    expect(parsed.close_reason).toBe("Tidak ada respon");
    for (const key of Object.keys(fields)) {
      const { [key]: _gone, ...rest } = { ...detail, ...fields } as Record<string, unknown>;
      expect(ResponseTicketSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("the create answer adds replayed", () => {
    expect(ResponseTicketCreateSchema.parse({ ...detail, replayed: false }).replayed).toBe(false);
    expect(ResponseTicketCreateSchema.safeParse(detail).success).toBe(false);
  });

  test("the list answer holds the paging fields and the echoed query", () => {
    const item = { number: 1, title: "t", status: "new", type: "incident", priority: null, target_at: null, target_mark: null, updated_at: at };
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

  test("a history row with a null actor is the system (S10)", () => {
    const row = { type: "priority_dropped", version: 3, actor: null, before: { priority: "high" }, after: { priority: "medium" }, created_at: at };
    expect(ResponseTicketChangeListSchema.safeParse({ items: [row], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } }).success).toBe(true);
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
      assignee: null, helpers: [], viewer_relation: "requester", reject_reason: null,
      priority: null, target_at: null, planned_start_at: null, target_mark: null, first_responded_at: null, resolved_at: null, close_allowed_at: null, priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null, solution: null, version: 1, allowed_actions: ["reply"], type_category_locked: false, created_at: at, updated_at: at,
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

const PERSON = "7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const OFFSET_TARGET = "2026-12-17T17:00:00+07:00";

describe("RequestTicketAssignSchema (AC11, AC17, AC19)", () => {
  const assign = { assignee_id: PERSON, priority: "high" as const, target_at: OFFSET_TARGET, start_mode: "now" as const, version: 1 };

  test("accepts the five fields and turns the target into a Date", () => {
    const parsed = RequestTicketAssignSchema.parse(assign);
    expect(parsed.target_at).toEqual(new Date("2026-12-17T10:00:00Z"));
    expect(parsed.priority).toBe("high");
    expect(RequestTicketAssignSchema.safeParse({ ...assign, target_at: "2026-12-17T10:00:00Z" }).success).toBe(true);
  });

  test("gives one message for each empty field (AC11)", () => {
    const result = RequestTicketAssignSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual(["assignee_id", "priority", "start_mode", "target_at", "version"]);
    const blank = RequestTicketAssignSchema.safeParse({ ...assign, assignee_id: "", priority: "", target_at: "" });
    expect(blank.error?.issues.map((i) => i.path[0]).sort()).toEqual(["assignee_id", "priority", "target_at"]);
    expect(messages(blank)).toContain("Staf IT wajib dipilih");
    expect(messages(blank)).toContain("Prioritas wajib dipilih");
    expect(messages(blank)).toContain("Target wajib diisi");
  });

  test("refuses a priority outside the three values (AC17)", () => {
    expect(RequestTicketAssignSchema.safeParse({ ...assign, priority: "urgent" }).success).toBe(false);
    for (const priority of TICKET_PRIORITY) expect(RequestTicketAssignSchema.safeParse({ ...assign, priority }).success).toBe(true);
  });

  test("refuses a target without an offset and a date only (AC19, AB10, AB17)", () => {
    for (const bad of ["2026-12-17", "2026-12-17T10:00:00", "17/12/2026", 1, null]) {
      expect(RequestTicketAssignSchema.safeParse({ ...assign, target_at: bad }).success).toBe(false);
    }
  });

  test("needs a version of 1 or more (AC49)", () => {
    const { version: _v, ...withoutVersion } = assign;
    expect(RequestTicketAssignSchema.safeParse(withoutVersion).success).toBe(false);
    for (const version of [0, 1.5, "1", null]) expect(RequestTicketAssignSchema.safeParse({ ...assign, version }).success).toBe(false);
  });

  test("refuses status, requester, and number as request keys (AB2)", () => {
    for (const extra of [{ status: "in_progress" }, { requester_id: "x" }, { number: 1 }, { idempotency_key: KEY }]) {
      const result = RequestTicketAssignSchema.safeParse({ ...assign, ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("RequestTicketReassignSchema", () => {
  const reassign = { assignee_id: PERSON, version: 2 };

  test("needs the staff and the version, and takes a priority and a target as options", () => {
    expect(RequestTicketReassignSchema.parse(reassign)).toEqual(reassign);
    const full = RequestTicketReassignSchema.parse({ ...reassign, priority: "low", target_at: OFFSET_TARGET });
    expect(full.priority).toBe("low");
    expect(full.target_at).toEqual(new Date("2026-12-17T10:00:00Z"));
    const result = RequestTicketReassignSchema.safeParse({});
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual(["assignee_id", "version"]);
  });

  test("refuses a bad priority, a target without an offset, and an unknown key (AB2)", () => {
    expect(RequestTicketReassignSchema.safeParse({ ...reassign, priority: "urgent" }).success).toBe(false);
    expect(RequestTicketReassignSchema.safeParse({ ...reassign, target_at: "2026-12-17T10:00:00" }).success).toBe(false);
    expect(RequestTicketReassignSchema.safeParse({ ...reassign, status: "new" }).success).toBe(false);
  });
});

describe("RequestTicketRejectSchema (AC32)", () => {
  test("accepts a reason of 1 to 1000 characters after trim (A4)", () => {
    expect(RequestTicketRejectSchema.parse({ reason: "  Di luar lingkup  ", version: 1 })).toEqual({ reason: "Di luar lingkup", version: 1 });
    expect(RequestTicketRejectSchema.safeParse({ reason: "a".repeat(1000), version: 1 }).success).toBe(true);
    expect(RequestTicketRejectSchema.safeParse({ reason: "a".repeat(1001), version: 1 }).success).toBe(false);
  });

  test("refuses an empty reason, a space-only reason, and a missing reason", () => {
    for (const reason of ["", "   ", "\t\n"]) expect(RequestTicketRejectSchema.safeParse({ reason, version: 1 }).success).toBe(false);
    expect(RequestTicketRejectSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(messages(RequestTicketRejectSchema.safeParse({ reason: " ", version: 1 }))).toContain("Alasan penolakan wajib diisi");
  });

  test("needs the version and refuses an unknown key (AC49, AB2)", () => {
    expect(RequestTicketRejectSchema.safeParse({ reason: "x" }).success).toBe(false);
    expect(RequestTicketRejectSchema.safeParse({ reason: "x", version: 1, status: "rejected" }).success).toBe(false);
  });
});

describe("RequestTicketChangeTypeSchema", () => {
  const change = { type: "access" as const, category_id: CATEGORY, version: 1 };

  test("holds the type, the category, and the version", () => {
    expect(RequestTicketChangeTypeSchema.parse(change)).toEqual(change);
    const result = RequestTicketChangeTypeSchema.safeParse({});
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual(["category_id", "type", "version"]);
  });

  test("refuses a type outside the four values, a bad category id, and an unknown key", () => {
    expect(RequestTicketChangeTypeSchema.safeParse({ ...change, type: "other" }).success).toBe(false);
    expect(RequestTicketChangeTypeSchema.safeParse({ ...change, category_id: "abc" }).success).toBe(false);
    expect(RequestTicketChangeTypeSchema.safeParse({ ...change, title: "x" }).success).toBe(false);
  });
});

describe("RequestTicketChangePrioritySchema", () => {
  test("needs at least one of the priority and the target", () => {
    expect(RequestTicketChangePrioritySchema.safeParse({ version: 3 }).success).toBe(false);
    expect(RequestTicketChangePrioritySchema.safeParse({ priority: "low", version: 3 }).success).toBe(true);
    expect(RequestTicketChangePrioritySchema.safeParse({ target_at: OFFSET_TARGET, version: 3 }).success).toBe(true);
    expect(RequestTicketChangePrioritySchema.safeParse({ priority: "low", target_at: OFFSET_TARGET, version: 3 }).success).toBe(true);
  });

  test("refuses a bad priority, a target without an offset, a missing version, and an unknown key", () => {
    expect(RequestTicketChangePrioritySchema.safeParse({ priority: "urgent", version: 3 }).success).toBe(false);
    expect(RequestTicketChangePrioritySchema.safeParse({ target_at: "2026-12-17", version: 3 }).success).toBe(false);
    expect(RequestTicketChangePrioritySchema.safeParse({ priority: "low" }).success).toBe(false);
    expect(RequestTicketChangePrioritySchema.safeParse({ priority: "low", version: 3, status: "new" }).success).toBe(false);
  });
});

describe("QueryTicketAssignmentSchema (AC6, AC8)", () => {
  test("defaults to the view unassigned, page 1, and take 20, with no status default", () => {
    expect(QueryTicketAssignmentSchema.parse({})).toEqual({ view: "unassigned", page: 1, take: 20 });
  });

  test("reads the strings of the view assigned with every filter", () => {
    expect(QueryTicketAssignmentSchema.parse({
      view: "assigned", search: " tkt-12 ", status: "in_progress", type: "access", priority: "high", assignee_id: PERSON, page: "2", take: "50",
    })).toEqual({ view: "assigned", search: "tkt-12", status: "in_progress", type: "access", priority: "high", assignee_id: PERSON, page: 2, take: 50 });
  });

  test("refuses an unknown key, page 0, take 101, and take 10000 (AC8, AB14)", () => {
    const result = QueryTicketAssignmentSchema.safeParse({ sortBy: "number" });
    expect(result.success).toBe(false);
    expect(messages(result)).toContain("Parameter tidak dikenal");
    for (const bad of [{ page: "0" }, { take: "101" }, { take: "10000" }, { view: "all" }, { type: "other" }, { search: "a".repeat(101) }]) {
      expect(QueryTicketAssignmentSchema.safeParse(bad).success).toBe(false);
    }
    expect(QueryTicketAssignmentSchema.safeParse({ take: "100" }).success).toBe(true);
  });

  test("takes priority and assignee_id only with the view assigned", () => {
    for (const extra of [{ priority: "high" }, { assignee_id: PERSON }]) {
      const result = QueryTicketAssignmentSchema.safeParse(extra);
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => i.path[0])).toEqual([Object.keys(extra)[0]]);
      expect(QueryTicketAssignmentSchema.safeParse({ view: "unassigned", ...extra }).success).toBe(false);
      expect(QueryTicketAssignmentSchema.safeParse({ view: "assigned", ...extra }).success).toBe(true);
    }
  });

  test("allows only new, rejected, and cancelled in the view unassigned (A6)", () => {
    for (const status of ["new", "rejected", "cancelled"]) {
      expect(QueryTicketAssignmentSchema.safeParse({ status }).success).toBe(true);
    }
    for (const status of ["in_progress", "waiting_requester", "resolved", "closed"]) {
      const result = QueryTicketAssignmentSchema.safeParse({ view: "unassigned", status });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => i.path[0])).toEqual(["status"]);
      expect(QueryTicketAssignmentSchema.safeParse({ view: "assigned", status }).success).toBe(true);
    }
  });
});

describe("assignment answers", () => {
  const at = "2026-12-16T01:00:00.000Z";
  const item = {
    number: 1, title: "t", status: "new", type: "incident", priority: null, target_at: null, planned_start_at: null, target_mark: null, close_allowed_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false,
    assignee: null, helpers: [], requester: { name: "Rina" }, department: { slug: "gudang", display_name: null },
    version: 1, allowed_actions: ["assign", "reject"], created_at: at, updated_at: at,
  };
  const list = { items: [item], total: 1, page: 1, take: 20, query: { view: "unassigned", page: 1, take: 20 } };

  test("the queue item holds helpers, required and strict (AC106)", () => {
    const helpers = [{ id: PERSON, name: "Eka" }];
    expect(ResponseTicketAssignmentItemSchema.parse({ ...item, helpers }).helpers).toEqual(helpers);
    const { helpers: _gone, ...rest } = item;
    expect(ResponseTicketAssignmentItemSchema.safeParse(rest).success).toBe(false);
    expect(ResponseTicketAssignmentItemSchema.safeParse({ ...item, helpers: [{ id: PERSON, name: "Eka", email: "e@x" }] }).success).toBe(false);
  });

  test("the queue item holds the three S10 fields, all required", () => {
    const parsed = ResponseTicketAssignmentItemSchema.parse({ ...item, no_response_close_at: at, no_response_close_open: true, close_open: true });
    expect(parsed.no_response_close_at).toBeInstanceOf(Date);
    for (const key of ["no_response_close_at", "no_response_close_open", "close_open"]) {
      const { [key]: _gone, ...rest } = item as Record<string, unknown>;
      expect(ResponseTicketAssignmentItemSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("the queue answer holds the item, the paging fields, and the echoed query", () => {
    expect(ResponseTicketAssignmentListSchema.safeParse(list).success).toBe(true);
    const assigned = { ...item, priority: "high", target_at: at, assignee: { id: PERSON, name: "Dani" }, department: null };
    expect(ResponseTicketAssignmentListSchema.parse({ ...list, items: [assigned] }).items[0]?.assignee?.name).toBe("Dani");
    expect(ResponseTicketAssignmentListSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
  });

  test("the queue item is strict and never names a secret or the description (H04)", () => {
    for (const extra of [{ description: "x" }, { requester_id: "p1" }, { assignee_id: PERSON }, { idempotency_key: KEY }]) {
      expect(ResponseTicketAssignmentListSchema.safeParse({ ...list, items: [{ ...item, ...extra }] }).success).toBe(false);
    }
    expect(ResponseTicketAssignmentListSchema.safeParse({ ...list, items: [{ ...item, requester: { name: "Rina", id: "p1" } }] }).success).toBe(false);
  });

  test("the detail holds assignee and reject_reason, both required", () => {
    const detail = {
      number: 1, title: "t", description: "d", status: "rejected", type: "incident",
      category: { id: CATEGORY, name: "Aplikasi", is_active: true }, department: null,
      requester: { id: "p1", name: "Rina" }, helpers: [], viewer_relation: "none", priority: "high", target_at: at, planned_start_at: null, target_mark: null, first_responded_at: null, resolved_at: null, close_allowed_at: null, priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null, solution: null, version: 3,
      allowed_actions: [], type_category_locked: false, attachments: [], created_at: at, updated_at: at,
    };
    const full = { ...detail, assignee: { id: PERSON, name: "Dani" }, reject_reason: "Di luar lingkup" };
    expect(ResponseTicketSchema.parse(full).assignee).toEqual({ id: PERSON, name: "Dani" });
    expect(ResponseTicketSchema.safeParse({ ...detail, assignee: null, reject_reason: null }).success).toBe(true);
    expect(ResponseTicketSchema.safeParse({ ...detail, reject_reason: null }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...detail, assignee: null }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...full, assignee: { id: PERSON, name: "Dani", email: "d@x" } }).success).toBe(false);
    expect(ResponseTicketSchema.safeParse({ ...full, allowed_actions: ["assign", "reassign", "reject", "change_type", "change_priority", "change_target"] }).success).toBe(true);
  });
});

describe("planned start inputs (AC77 to AC82, AC86)", () => {
  const START = "2026-12-21T13:00:00+07:00";
  const assign = { assignee_id: PERSON, priority: "high" as const, target_at: OFFSET_TARGET, version: 1 };
  const reassign = { assignee_id: PERSON, version: 2 };
  const reprioritize = { priority: "low" as const, version: 3 };
  const issuePaths = (result: { error?: { issues: Array<{ path: PropertyKey[] }> } }) => result.error?.issues.map((i) => i.path.join(".")) ?? [];

  test("assign needs start_mode and refuses a missing or unknown mode (AC78)", () => {
    const missing = RequestTicketAssignSchema.safeParse(assign);
    expect(missing.success).toBe(false);
    expect(issuePaths(missing)).toEqual(["start_mode"]);
    expect(messages(missing)).toEqual(["Pilih cara mulai"]);
    expect(RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "later" }).success).toBe(false);
    expect(RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "" }).success).toBe(false);
  });

  test("assign with now has no planned_start_at, and the parse output has none (AC79)", () => {
    const parsed = RequestTicketAssignSchema.parse({ ...assign, start_mode: "now" });
    expect(parsed.start_mode).toBe("now");
    expect(parsed.planned_start_at).toBeUndefined();
  });

  test("assign with scheduled needs planned_start_at and turns it into a Date (AC77, AC78)", () => {
    const parsed = RequestTicketAssignSchema.parse({ ...assign, start_mode: "scheduled", planned_start_at: START });
    expect(parsed.planned_start_at).toEqual(new Date("2026-12-21T06:00:00Z"));
    const missing = RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "scheduled" });
    expect(issuePaths(missing)).toEqual(["planned_start_at"]);
    expect(messages(missing)).toEqual(["Waktu mulai wajib diisi"]);
  });

  test("assign with now refuses planned_start_at on its own path", () => {
    const result = RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "now", planned_start_at: START });
    expect(issuePaths(result)).toEqual(["planned_start_at"]);
    expect(messages(result)).toEqual(["Waktu mulai hanya untuk jadwal"]);
  });

  test("a start without start_mode fails on start_mode in all three requests", () => {
    for (const result of [
      RequestTicketAssignSchema.safeParse({ ...assign, planned_start_at: START }),
      RequestTicketReassignSchema.safeParse({ ...reassign, planned_start_at: START }),
      RequestTicketChangePrioritySchema.safeParse({ ...reprioritize, planned_start_at: START }),
    ]) {
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual(["start_mode"]);
      expect(messages(result)).toEqual(["Pilih cara mulai"]);
    }
  });

  test("planned_start_at null and a bad time are refused in all three requests", () => {
    for (const bad of [null, "2026-12-21", "2026-12-21T13:00:00", 1]) {
      expect(RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "scheduled", planned_start_at: bad }).success).toBe(false);
      expect(RequestTicketReassignSchema.safeParse({ ...reassign, start_mode: "scheduled", planned_start_at: bad }).success).toBe(false);
      expect(RequestTicketChangePrioritySchema.safeParse({ ...reprioritize, start_mode: "scheduled", planned_start_at: bad }).success).toBe(false);
    }
    expect(RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "now", planned_start_at: null }).success).toBe(false);
    expect(RequestTicketReassignSchema.safeParse({ ...reassign, planned_start_at: null }).success).toBe(false);
    expect(RequestTicketChangePrioritySchema.safeParse({ ...reprioritize, planned_start_at: null }).success).toBe(false);
  });

  test("reassign keeps the start when no start key is sent, and takes both pairings (AC86)", () => {
    expect(RequestTicketReassignSchema.parse(reassign)).toEqual(reassign);
    expect(RequestTicketReassignSchema.parse({ ...reassign, start_mode: "now" }).start_mode).toBe("now");
    const scheduled = RequestTicketReassignSchema.parse({ ...reassign, start_mode: "scheduled", planned_start_at: START });
    expect(scheduled.planned_start_at).toEqual(new Date("2026-12-21T06:00:00Z"));
    expect(issuePaths(RequestTicketReassignSchema.safeParse({ ...reassign, start_mode: "scheduled" }))).toEqual(["planned_start_at"]);
    expect(issuePaths(RequestTicketReassignSchema.safeParse({ ...reassign, start_mode: "now", planned_start_at: START }))).toEqual(["planned_start_at"]);
  });

  test("change priority accepts a start alone and still needs one of priority, target, or start (AC86)", () => {
    expect(RequestTicketChangePrioritySchema.safeParse({ start_mode: "now", version: 3 }).success).toBe(true);
    expect(RequestTicketChangePrioritySchema.safeParse({ start_mode: "scheduled", planned_start_at: START, version: 3 }).success).toBe(true);
    expect(RequestTicketChangePrioritySchema.safeParse({ ...reprioritize, start_mode: "scheduled", planned_start_at: START }).success).toBe(true);
    const empty = RequestTicketChangePrioritySchema.safeParse({ version: 3 });
    expect(empty.success).toBe(false);
    expect(issuePaths(empty)).toEqual(["priority"]);
    expect(issuePaths(RequestTicketChangePrioritySchema.safeParse({ start_mode: "scheduled", version: 3 }))).toEqual(["planned_start_at"]);
  });

  test("the three requests stay strict", () => {
    expect(messages(RequestTicketAssignSchema.safeParse({ ...assign, start_mode: "now", start_at: START }))).toContain("Field tidak dikenal");
    expect(messages(RequestTicketReassignSchema.safeParse({ ...reassign, start_at: START }))).toContain("Field tidak dikenal");
    expect(messages(RequestTicketChangePrioritySchema.safeParse({ ...reprioritize, start_at: START }))).toContain("Field tidak dikenal");
  });

  test("the detail, the queue item, and the answers need planned_start_at as a nullable date", () => {
    const at = "2026-12-16T01:00:00.000Z";
    const detail = {
      number: 1, title: "t", description: "d", status: "new", type: "incident",
      category: { id: CATEGORY, name: "Aplikasi", is_active: true }, department: null,
      requester: { id: "p1", name: "Rina" }, assignee: null, helpers: [], viewer_relation: "none", reject_reason: null,
      priority: null, target_at: null, planned_start_at: null, target_mark: null, first_responded_at: null, resolved_at: null, close_allowed_at: null, priority_drop_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false, close_reason: null, solution: null, version: 1, allowed_actions: ["change_start"], type_category_locked: false, attachments: [], created_at: at, updated_at: at,
    };
    expect(ResponseTicketSchema.parse({ ...detail, planned_start_at: at }).planned_start_at).toBeInstanceOf(Date);
    expect(ResponseTicketSchema.parse(detail).planned_start_at).toBeNull();
    const { planned_start_at: _gone, ...withoutStart } = detail;
    expect(ResponseTicketSchema.safeParse(withoutStart).success).toBe(false);
    expect(ResponseTicketCreateSchema.safeParse({ ...detail, replayed: false }).success).toBe(true);
    expect(ResponseTicketCreateSchema.safeParse({ ...withoutStart, replayed: false }).success).toBe(false);

    const item = {
      number: 1, title: "t", status: "new", type: "incident", priority: null, target_at: null, planned_start_at: null, target_mark: null, close_allowed_at: null, no_response_close_at: null, no_response_close_open: false, close_open: false,
      assignee: null, helpers: [], requester: { name: "Rina" }, department: null, version: 1, allowed_actions: ["assign"], created_at: at, updated_at: at,
    };
    expect(ResponseTicketAssignmentItemSchema.parse({ ...item, planned_start_at: at }).planned_start_at).toBeInstanceOf(Date);
    expect(ResponseTicketAssignmentItemSchema.safeParse(item).success).toBe(true);
    const { planned_start_at: _itemGone, ...itemWithoutStart } = item;
    expect(ResponseTicketAssignmentItemSchema.safeParse(itemWithoutStart).success).toBe(false);
  });
});

describe("helper_ids inputs (AC93, AC94, AC98, AC99)", () => {
  const H1 = "AAAAAAAA-1111-4111-8111-111111111111";
  const H2 = "bbbbbbbb-2222-4222-8222-222222222222";
  const assign = { assignee_id: PERSON, priority: "high" as const, target_at: OFFSET_TARGET, start_mode: "now" as const, version: 1 };
  const reassign = { assignee_id: PERSON, version: 2 };
  const reprioritize = { priority: "low" as const, version: 3 };
  const requests = [
    ["assign", RequestTicketAssignSchema, assign],
    ["reassign", RequestTicketReassignSchema, reassign],
    ["change priority", RequestTicketChangePrioritySchema, reprioritize],
  ] as const;

  for (const [name, schema, base] of requests) {
    describe(name, () => {
      test("helper_ids is optional and absent from the output when not sent", () => {
        const parsed = schema.parse(base) as { helper_ids?: string[] };
        expect(parsed.helper_ids).toBeUndefined();
      });

      test("accepts an empty list and lowercases every guid", () => {
        expect((schema.parse({ ...base, helper_ids: [] }) as { helper_ids?: string[] }).helper_ids).toEqual([]);
        expect((schema.parse({ ...base, helper_ids: [H1, H2] }) as { helper_ids?: string[] }).helper_ids).toEqual([H1.toLowerCase(), H2]);
      });

      test("accepts 100 items and refuses 101", () => {
        const make = (count: number) => Array.from({ length: count }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
        expect(schema.safeParse({ ...base, helper_ids: make(100) }).success).toBe(true);
        expect(schema.safeParse({ ...base, helper_ids: make(101) }).success).toBe(false);
      });

      test("refuses a duplicate after lowercase on the path helper_ids", () => {
        const result = schema.safeParse({ ...base, helper_ids: [H1, H1.toLowerCase()] });
        expect(result.success).toBe(false);
        expect(result.error?.issues.map((i) => i.path.join("."))).toContain("helper_ids");
        expect(messages(result)).toContain("Pendamping tidak valid");
      });

      test("refuses a value that is not a guid, null, and a non-array", () => {
        for (const bad of [["abc"], [""], [1], [null], null, "x", {}]) {
          expect(schema.safeParse({ ...base, helper_ids: bad }).success).toBe(false);
        }
      });
    });
  }

  test("change priority accepts helper_ids alone and still refuses an empty request (AC99)", () => {
    expect(RequestTicketChangePrioritySchema.safeParse({ helper_ids: [H2], version: 3 }).success).toBe(true);
    expect(RequestTicketChangePrioritySchema.safeParse({ helper_ids: [], version: 3 }).success).toBe(true);
    const empty = RequestTicketChangePrioritySchema.safeParse({ version: 3 });
    expect(empty.success).toBe(false);
    expect(messages(empty)).toEqual(["Isi prioritas, target, waktu mulai, atau pendamping"]);
  });
});

describe("target suggestion (AC20 to AC26)", () => {
  test("the query takes an optional start_at with an offset and outputs a Date (AC82, AC83)", () => {
    const parsed = QueryTicketTargetSuggestionSchema.parse({ priority: "high", start_at: "2026-12-21T13:00:00+07:00" });
    expect(parsed.start_at).toEqual(new Date("2026-12-21T06:00:00Z"));
    expect(QueryTicketTargetSuggestionSchema.parse({ priority: "high" }).start_at).toBeUndefined();
    for (const bad of ["2026-12-21", "2026-12-21T13:00:00", "x", ""]) {
      expect(QueryTicketTargetSuggestionSchema.safeParse({ priority: "high", start_at: bad }).success).toBe(false);
    }
    const input: QueryTicketTargetSuggestionInputDTO = { priority: "high", start_at: "2026-12-21T13:00:00+07:00" };
    const output: QueryTicketTargetSuggestionDTO = QueryTicketTargetSuggestionSchema.parse(input);
    expect(output.start_at).toBeInstanceOf(Date);
  });

  test("the answer needs start_at as a date (AC82)", () => {
    const answer = { priority: "high", hours: 8, start_at: "2026-12-21T06:00:00.000Z", suggested_at: "2026-12-21T14:00:00.000Z" };
    expect(ResponseTicketTargetSuggestionSchema.parse(answer).start_at).toBeInstanceOf(Date);
    const { start_at: _gone, ...without } = answer;
    expect(ResponseTicketTargetSuggestionSchema.safeParse(without).success).toBe(false);
    expect(ResponseTicketTargetSuggestionSchema.safeParse({ ...answer, start_at: null }).success).toBe(false);
  });

  test("the query needs one priority and refuses an unknown key", () => {
    expect(QueryTicketTargetSuggestionSchema.parse({ priority: "medium" })).toEqual({ priority: "medium" });
    expect(QueryTicketTargetSuggestionSchema.safeParse({}).success).toBe(false);
    expect(QueryTicketTargetSuggestionSchema.safeParse({ priority: "urgent" }).success).toBe(false);
    expect(QueryTicketTargetSuggestionSchema.safeParse({ priority: "low", hours: "3" }).success).toBe(false);
  });

  test("the answer holds the priority, the hours, and a nullable suggested_at (AC21)", () => {
    const answer = { priority: "high", hours: 8, start_at: "2026-12-16T01:00:00.000Z", suggested_at: "2026-12-16T09:00:00.000Z" };
    expect(ResponseTicketTargetSuggestionSchema.parse(answer).suggested_at).toBeInstanceOf(Date);
    expect(ResponseTicketTargetSuggestionSchema.safeParse({ ...answer, suggested_at: null }).success).toBe(true);
    expect(ResponseTicketTargetSuggestionSchema.safeParse({ ...answer, hours: 1.5 }).success).toBe(false);
    expect(ResponseTicketTargetSuggestionSchema.safeParse({ priority: "high", hours: 8, start_at: answer.start_at }).success).toBe(false);
  });
});
