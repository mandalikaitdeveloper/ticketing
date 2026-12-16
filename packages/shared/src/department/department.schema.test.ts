import { describe, expect, test } from "bun:test";
import {
  ParamDepartmentSchema,
  QueryDepartmentSchema,
  RequestDepartmentSchema,
  ResponseDepartmentListSchema,
  ResponseDepartmentSchema,
} from "./department.schema.js";

const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];

describe("RequestDepartmentSchema", () => {
  test("trims the display name (BR9)", () => {
    expect(RequestDepartmentSchema.parse({ display_name: "  Gudang Pusat " })).toEqual({ display_name: "Gudang Pusat" });
  });

  test("refuses blank text, null, a missing name, and a name over 200 characters (AC14)", () => {
    for (const display_name of ["", "   ", "\t\n", null, undefined, 5]) {
      expect(RequestDepartmentSchema.safeParse({ display_name }).success).toBe(false);
    }
    expect(RequestDepartmentSchema.safeParse({}).success).toBe(false);
    expect(RequestDepartmentSchema.safeParse({ display_name: "a".repeat(200) }).success).toBe(true);
    expect(RequestDepartmentSchema.safeParse({ display_name: "a".repeat(201) }).success).toBe(false);
  });

  test("refuses a role, a key list, a division, or a slug in the body (AB1)", () => {
    for (const extra of [{ role: "it_admin" }, { permissions: [] }, { division: "it" }, { slug: "x" }, { department: "x" }]) {
      const result = RequestDepartmentSchema.safeParse({ display_name: "Gudang", ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("ParamDepartmentSchema", () => {
  test("accepts a slug up to 100 characters and trims it", () => {
    expect(ParamDepartmentSchema.parse({ slug: " gudang " })).toEqual({ slug: "gudang" });
    expect(ParamDepartmentSchema.safeParse({ slug: "a".repeat(100) }).success).toBe(true);
    expect(ParamDepartmentSchema.safeParse({ slug: "a".repeat(101) }).success).toBe(false);
    expect(ParamDepartmentSchema.safeParse({ slug: "  " }).success).toBe(false);
    expect(ParamDepartmentSchema.safeParse({}).success).toBe(false);
  });
});

describe("QueryDepartmentSchema", () => {
  test("defaults to page 1 and take 20", () => {
    expect(QueryDepartmentSchema.parse({})).toEqual({ page: 1, take: 20 });
  });

  test("reads numeric strings from the URL and trims the search", () => {
    expect(QueryDepartmentSchema.parse({ search: " gudang ", page: "2", take: "50" })).toEqual({ search: "gudang", page: 2, take: 50 });
  });

  test("keeps page at 1 or more and take from 1 to 100", () => {
    for (const bad of [{ page: "0" }, { page: "-1" }, { page: "1.5" }, { take: "0" }, { take: "101" }, { take: "abc" }]) {
      expect(QueryDepartmentSchema.safeParse(bad).success).toBe(false);
    }
    expect(QueryDepartmentSchema.safeParse({ take: "100" }).success).toBe(true);
  });

  test("refuses a search over 100 characters", () => {
    expect(QueryDepartmentSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
    expect(QueryDepartmentSchema.safeParse({ search: "a".repeat(100) }).success).toBe(true);
  });

  test("refuses an unknown parameter, such as sortBy (AB1)", () => {
    const result = QueryDepartmentSchema.safeParse({ sortBy: "slug" });
    expect(result.success).toBe(false);
    expect(messages(result)).toContain("Parameter tidak dikenal");
  });
});

describe("ResponseDepartmentSchema", () => {
  const item = { id: "d1", slug: "gudang", display_name: null, created_at: "2026-12-16T01:00:00.000Z" };

  test("accepts a null display name and returns the date as a Date", () => {
    const parsed = ResponseDepartmentSchema.parse(item);
    expect(parsed.display_name).toBeNull();
    expect(parsed.created_at).toBeInstanceOf(Date);
  });

  test("is strict: an unknown field is refused", () => {
    expect(ResponseDepartmentSchema.safeParse({ ...item, updated_at: "2026-12-16T01:00:00.000Z" }).success).toBe(false);
  });

  test("the list answer holds the paging fields and the echoed query", () => {
    const list = { items: [item], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } };
    expect(ResponseDepartmentListSchema.safeParse(list).success).toBe(true);
    expect(ResponseDepartmentListSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
  });
});
