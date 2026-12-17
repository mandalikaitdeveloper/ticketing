import { describe, expect, test } from "bun:test";
import { QueryPersonSchema, ResponsePersonListSchema, ResponsePersonSchema } from "./person.schema.js";

const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];

describe("QueryPersonSchema", () => {
  test("defaults to page 1, take 20, and all persons (it_staff false)", () => {
    expect(QueryPersonSchema.parse({})).toEqual({ it_staff: false, page: 1, take: 20 });
  });

  test("reads it_staff, department, search, page, and take from the URL strings (BR7)", () => {
    expect(QueryPersonSchema.parse({ it_staff: "true", department: " gudang ", search: " rina ", page: "3", take: "10" })).toEqual({
      it_staff: true,
      department: "gudang",
      search: "rina",
      page: 3,
      take: 10,
    });
    expect(QueryPersonSchema.parse({ it_staff: "false" }).it_staff).toBe(false);
  });

  test("refuses a bad it_staff value, a department over 100, and a search over 100", () => {
    expect(QueryPersonSchema.safeParse({ it_staff: "yes" }).success).toBe(false);
    expect(QueryPersonSchema.safeParse({ department: "a".repeat(101) }).success).toBe(false);
    expect(QueryPersonSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
  });

  test("keeps page at 1 or more and take from 1 to 100", () => {
    for (const bad of [{ page: "0" }, { take: "0" }, { take: "101" }]) {
      expect(QueryPersonSchema.safeParse(bad).success).toBe(false);
    }
  });

  test("refuses an unknown parameter, such as role or sub (AB1)", () => {
    for (const extra of [{ role: "it_admin" }, { sub: "u-1" }, { sortBy: "name" }]) {
      const result = QueryPersonSchema.safeParse(extra);
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Parameter tidak dikenal");
    }
  });
});

describe("ResponsePersonSchema", () => {
  const item = {
    id: "p1",
    name: "Rina",
    email: "rina@example.test",
    position: null,
    department: { slug: "gudang", display_name: null },
    last_login_at: "2026-12-16T01:00:00.000Z",
    open_tickets: 0,
  };

  test("accepts a person with and without a department", () => {
    expect(ResponsePersonSchema.safeParse(item).success).toBe(true);
    expect(ResponsePersonSchema.safeParse({ ...item, department: null }).success).toBe(true);
    expect(ResponsePersonSchema.parse(item).last_login_at).toBeInstanceOf(Date);
  });

  test("never names sub, a permission list, or a key flag (H04, BSEC004)", () => {
    for (const extra of [{ sub: "u-1" }, { permissions: [] }, { holds_it_staff_key: true }, { is_system: false }]) {
      expect(ResponsePersonSchema.safeParse({ ...item, ...extra }).success).toBe(false);
    }
  });

  test("has no role field (rbac BR1)", () => {
    for (const role of ["requester", "it_admin", null]) {
      expect(ResponsePersonSchema.safeParse({ ...item, role }).success).toBe(false);
    }
  });

  test("holds open_tickets as a whole number of 0 or more (A7)", () => {
    expect(ResponsePersonSchema.parse({ ...item, open_tickets: 7 }).open_tickets).toBe(7);
    const { open_tickets: _count, ...withoutCount } = item;
    expect(ResponsePersonSchema.safeParse(withoutCount).success).toBe(false);
    for (const bad of [-1, 1.5, "3", null]) expect(ResponsePersonSchema.safeParse({ ...item, open_tickets: bad }).success).toBe(false);
  });

  test("the list answer holds the paging fields and the echoed query", () => {
    const list = { items: [item], total: 1, page: 1, take: 20, query: { it_staff: false, page: 1, take: 20 } };
    expect(ResponsePersonListSchema.safeParse(list).success).toBe(true);
  });
});
