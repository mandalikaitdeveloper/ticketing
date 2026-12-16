import { describe, expect, test } from "bun:test";
import {
  FG_GROUPING_KIND_VALUES,
  FG_GROUPING_ROLE_VALUES,
  QueryFgGroupingSchema,
  ResponseFgGroupingItemSchema,
  ResponseFgGroupingListSchema,
  ResponseFgGroupingMemberSchema,
} from "./fg-grouping.schema.ts";

const GROUP_ID = "7d3f2a4e-1b2c-4d5e-8f90-123456789abc";

const member = { slug: "rose-50", code: "FG-ROSE-50", name: "Rose 50 ml", role: "MAIN_BOTTLE", status: "ACTIVE" } as const;

const group = { kind: "GROUP" as const, id: GROUP_ID, name: "Rose", member_count: 1, members: [member] };

const ungrouped = { kind: "UNGROUPED" as const, id: null, name: null, member_count: 1, members: [{ ...member, role: null }] };

const membersOf = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ ...member, slug: `fg-${i}`, code: `FG-${i}` }));

const list = { items: [group, ungrouped], total: 2, page: 1, take: 25, query: { page: 1, take: 25 } };

const messageOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("fg grouping value lists", () => {
  test("match the ERP values in member order", () => {
    expect(FG_GROUPING_KIND_VALUES).toEqual(["GROUP", "UNGROUPED"]);
    expect(FG_GROUPING_ROLE_VALUES).toEqual(["MAIN_BOTTLE", "VIAL", "ATOMIZER", "SINGLE"]);
  });
});

// ERP FG_STATUS values (ERP forecast-group member schema, `status: z.enum(FG_STATUS)`).
const ERP_FG_STATUS_VALUES = ["PENDING", "ACTIVE", "FAVOURITE", "DISCONTINUE", "NEW_LAUNCHING"];

describe("member status (H01)", () => {
  test("accepts exactly the ERP status values", () => {
    for (const status of ERP_FG_STATUS_VALUES) {
      expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, status }).success).toBe(true);
    }
    const options = (ResponseFgGroupingMemberSchema.shape.status as unknown as { options: string[] }).options;
    expect([...options]).toEqual(ERP_FG_STATUS_VALUES);
  });

  test("rejects an unknown status", () => {
    for (const status of ["DELETED", "active", "", "ARCHIVED"]) {
      expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, status }).success).toBe(false);
    }
  });
});

describe("QueryFgGroupingSchema", () => {
  test("applies the defaults", () => {
    expect(QueryFgGroupingSchema.parse({})).toEqual({ page: 1, take: 25 });
  });

  test("reads numbers from query strings without z.coerce", () => {
    expect(QueryFgGroupingSchema.parse({ page: "3", take: "100" })).toEqual({ page: 3, take: 100 });
  });

  test("rejects a non-numeric page and take", () => {
    expect(messageOf(QueryFgGroupingSchema.safeParse({ page: "abc" }))).toContain("Halaman harus berupa angka");
    expect(messageOf(QueryFgGroupingSchema.safeParse({ take: "abc" }))).toContain("Jumlah data harus berupa angka");
  });

  test("bounds take to 1–100", () => {
    expect(QueryFgGroupingSchema.safeParse({ take: "1" }).success).toBe(true);
    expect(QueryFgGroupingSchema.safeParse({ take: "100" }).success).toBe(true);
    expect(messageOf(QueryFgGroupingSchema.safeParse({ take: "0" }))).toContain("Jumlah data minimal 1");
    expect(messageOf(QueryFgGroupingSchema.safeParse({ take: "101" }))).toContain("Jumlah data maksimal 100");
    expect(QueryFgGroupingSchema.safeParse({ take: "2.5" }).success).toBe(false);
  });

  test("rejects page 0 and a fractional page", () => {
    expect(messageOf(QueryFgGroupingSchema.safeParse({ page: "0" }))).toContain("Halaman minimal 1");
    expect(QueryFgGroupingSchema.safeParse({ page: "1.5" }).success).toBe(false);
  });

  test("rejects an offset above 2147483647 and accepts the boundary", () => {
    expect(QueryFgGroupingSchema.safeParse({ page: "2147483647", take: "1" }).success).toBe(true);
    const over = QueryFgGroupingSchema.safeParse({ page: "21474838", take: "100" });
    expect(over.success).toBe(false);
    expect(messageOf(over)).toContain("Halaman melebihi batas data");
    expect(QueryFgGroupingSchema.safeParse({ page: "21474837", take: "100" }).success).toBe(true);
  });

  test("trims search, maps blank to absent, and caps it at 100 characters", () => {
    expect(QueryFgGroupingSchema.parse({ search: "  rose  " }).search).toBe("rose");
    expect(QueryFgGroupingSchema.parse({ search: "   " }).search).toBeUndefined();
    expect(QueryFgGroupingSchema.parse({ search: "" }).search).toBeUndefined();
    expect(QueryFgGroupingSchema.safeParse({ search: "a".repeat(100) }).success).toBe(true);
    expect(QueryFgGroupingSchema.parse({ search: ` ${"a".repeat(100)} ` }).search).toBe("a".repeat(100));
    expect(messageOf(QueryFgGroupingSchema.safeParse({ search: "a".repeat(101) }))).toContain(
      "Pencarian maksimal 100 karakter",
    );
  });

  test("rejects unknown keys", () => {
    const result = QueryFgGroupingSchema.safeParse({ sortBy: "name" });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Parameter tidak dikenal");
    expect(QueryFgGroupingSchema.safeParse({ cursor: "abc" }).success).toBe(false);
  });
});

describe("ResponseFgGroupingMemberSchema", () => {
  test("accepts every role and a null role", () => {
    for (const role of FG_GROUPING_ROLE_VALUES) {
      expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, role }).success).toBe(true);
    }
    expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, role: null }).success).toBe(true);
  });

  test("rejects an unknown role and a missing role", () => {
    expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, role: "BOX" }).success).toBe(false);
    const { role: _role, ...withoutRole } = member;
    expect(ResponseFgGroupingMemberSchema.safeParse(withoutRole).success).toBe(false);
  });

  test("needs a status from the ERP list, so an empty status is invalid", () => {
    expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, status: "DISCONTINUE" }).success).toBe(true);
    expect(messageOf(ResponseFgGroupingMemberSchema.safeParse({ ...member, status: "" }))).toContain("Status tidak valid");
  });

  test("rejects unknown keys", () => {
    expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, issuance_qty: 10 }).success).toBe(false);
    expect(ResponseFgGroupingMemberSchema.safeParse({ ...member, deleted_at: null }).success).toBe(false);
  });
});

describe("ResponseFgGroupingItemSchema", () => {
  test("accepts a group and the ungrouped section", () => {
    expect(ResponseFgGroupingItemSchema.parse(group)).toEqual(group);
    expect(ResponseFgGroupingItemSchema.parse(ungrouped)).toEqual(ungrouped);
  });

  test("a group needs a UUID id and a name", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, id: null }).success).toBe(false);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, name: null }).success).toBe(false);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, id: "not-a-uuid" }).success).toBe(false);
  });

  test("the ungrouped section needs a null id and a null name", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...ungrouped, id: GROUP_ID }).success).toBe(false);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...ungrouped, name: "Lainnya" }).success).toBe(false);
  });

  test("rejects an unknown kind", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, kind: "OTHER" }).success).toBe(false);
  });

  test("allows fewer members than member_count (capped section) and an empty member list", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: 900, members: membersOf(500) }).success).toBe(true);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: 7, members: [] }).success).toBe(true);
  });

  test("rejects more members than member_count", () => {
    const result = ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: 1, members: membersOf(2) });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Jumlah anggota melebihi member_count");
  });

  test("rejects more than 500 members", () => {
    const result = ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: 501, members: membersOf(501) });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Daftar anggota maksimal 500");
  });

  test("rejects a negative or fractional member_count", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: -1, members: [] }).success).toBe(false);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, member_count: 1.5 }).success).toBe(false);
  });

  test("rejects unknown keys (AC7)", () => {
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, version: 1 }).success).toBe(false);
    expect(ResponseFgGroupingItemSchema.safeParse({ ...group, forecast_percentage: 10 }).success).toBe(false);
  });

  test("rejects an unknown key inside a member", () => {
    const result = ResponseFgGroupingItemSchema.safeParse({ ...group, members: [{ ...member, warning: "x" }] });
    expect(result.success).toBe(false);
  });
});

describe("ResponseFgGroupingListSchema", () => {
  test("accepts a page with the validated query", () => {
    expect(ResponseFgGroupingListSchema.parse(list)).toEqual(list);
  });

  test("accepts an out-of-range page with empty items and the matching total", () => {
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, items: [], page: 9, query: { page: 9, take: 25 } }).success).toBe(true);
  });

  test("rejects more items than take or total", () => {
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, take: 1, query: { page: 1, take: 1 } }).success).toBe(false);
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, total: 1 }).success).toBe(false);
  });

  test("rejects unknown keys at the top level and in the query", () => {
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, next_cursor: null }).success).toBe(false);
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, query: { page: 1, take: 25, sortBy: "name" } }).success).toBe(false);
  });

  test("rejects an invalid nested item", () => {
    expect(ResponseFgGroupingListSchema.safeParse({ ...list, items: [{ ...group, id: null }, ungrouped] }).success).toBe(false);
  });
});
