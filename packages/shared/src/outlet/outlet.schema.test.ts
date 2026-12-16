import { describe, expect, test } from "bun:test";
import {
  OUTLET_SORT_KEYS,
  OUTLET_SUPPLIERS_MAX,
  OUTLET_TYPE_VALUES,
  ParamOutletSchema,
  QueryOutletListSchema,
  ResponseOutletDetailSchema,
  ResponseOutletListSchema,
  ResponseOutletSchema,
  ResponseOutletSupplierSchema,
} from "./outlet.schema.ts";

const supplier = { slug: "gudang-pusat", name: "Gudang Pusat", priority: 1 };

const item = {
  slug: "outlet-a",
  code: "OA",
  name: "Outlet A",
  type: "RETAIL",
  phone: "021-555",
  updated_at: "2026-11-19T03:00:00.000Z",
  suppliers: [supplier],
};

const detail = {
  slug: "outlet-a",
  code: "OA",
  name: "Outlet A",
  type: "RETAIL",
  phone: null,
  address: "Jl. Mawar No. 1",
  latitude: -6.2,
  longitude: 106.8,
  created_at: "2026-11-01T03:00:00.000Z",
  updated_at: "2026-11-19T03:00:00.000Z",
  suppliers: [supplier],
};

const messageOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("outlet value lists", () => {
  test("match the ERP values", () => {
    expect(OUTLET_TYPE_VALUES).toEqual(["RETAIL", "ONLINE", "POPUP"]);
    expect(OUTLET_SORT_KEYS).toEqual(["code", "name", "type", "updated_at"]);
    expect(OUTLET_SUPPLIERS_MAX).toBe(100);
  });
});

describe("QueryOutletListSchema", () => {
  test("applies the defaults", () => {
    expect(QueryOutletListSchema.parse({})).toEqual({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
  });

  test("reads numbers from query strings without z.coerce", () => {
    const parsed = QueryOutletListSchema.parse({ page: "2", take: "50" });
    expect(parsed.page).toBe(2);
    expect(parsed.take).toBe(50);
  });

  test("rejects page and take outside their bounds, with Indonesian messages", () => {
    for (const bad of [{ page: 0 }, { page: 1.5 }, { page: 2147483648 }, { take: 0 }, { take: 501 }, { take: "abc" }]) {
      expect(QueryOutletListSchema.safeParse(bad).success).toBe(false);
    }
    expect(messageOf(QueryOutletListSchema.safeParse({ take: "abc" }))).toBe("Jumlah data harus berupa angka");
    expect(messageOf(QueryOutletListSchema.safeParse({ page: "abc" }))).toBe("Halaman harus berupa angka");
    expect(QueryOutletListSchema.safeParse({ take: 500 }).success).toBe(true);
  });

  test("rejects an offset past the int32 limit", () => {
    const result = QueryOutletListSchema.safeParse({ page: 2147483647, take: 500 });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Halaman melebihi batas data");
  });

  test("trims search, turns blank into absent, and caps it at 100 characters", () => {
    expect(QueryOutletListSchema.parse({ search: "  outlet  " }).search).toBe("outlet");
    expect(QueryOutletListSchema.parse({ search: "   " }).search).toBeUndefined();
    expect(QueryOutletListSchema.safeParse({ search: "a".repeat(100) }).success).toBe(true);
    expect(QueryOutletListSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
  });

  test("accepts each type and sort key, and rejects others", () => {
    for (const type of OUTLET_TYPE_VALUES) expect(QueryOutletListSchema.parse({ type }).type).toBe(type);
    for (const sortBy of OUTLET_SORT_KEYS) expect(QueryOutletListSchema.parse({ sortBy }).sortBy).toBe(sortBy);
    expect(QueryOutletListSchema.parse({ sortOrder: "asc" }).sortOrder).toBe("asc");
    for (const bad of [{ type: "SHOP" }, { type: "retail" }, { sortBy: "slug" }, { sortOrder: "up" }]) {
      expect(QueryOutletListSchema.safeParse(bad).success).toBe(false);
    }
  });

  test("D1: created_at is not a sort key", () => {
    expect(QueryOutletListSchema.safeParse({ sortBy: "created_at" }).success).toBe(false);
  });

  test("rejects unknown keys such as trash, updated_since, and cursor", () => {
    for (const key of ["trash", "updated_since", "cursor"]) {
      const result = QueryOutletListSchema.safeParse({ [key]: "x" });
      expect(result.success).toBe(false);
      expect(messageOf(result)).toContain("Parameter tidak dikenal");
    }
  });
});

describe("ParamOutletSchema", () => {
  test("accepts a code of 1 to 50 characters without trimming", () => {
    expect(ParamOutletSchema.parse({ code: "OA" })).toEqual({ code: "OA" });
    expect(ParamOutletSchema.safeParse({ code: "a" }).success).toBe(true);
    expect(ParamOutletSchema.safeParse({ code: "A".repeat(50) }).success).toBe(true);
    expect(ParamOutletSchema.parse({ code: "Out-1_a.b" }).code).toBe("Out-1_a.b");
  });

  test("rejects an empty code and a code over 50 characters", () => {
    expect(ParamOutletSchema.safeParse({ code: "" }).success).toBe(false);
    expect(ParamOutletSchema.safeParse({ code: "A".repeat(51) }).success).toBe(false);
    expect(ParamOutletSchema.safeParse({}).success).toBe(false);
  });

  test("rejects whitespace and control characters, and does not trim", () => {
    for (const code of [" OA", "OA ", "O A", "O\tA", "O\nA", "O\u0000A", "O\u007fA", "O\u0085A", "O A", "O A"]) {
      expect(ParamOutletSchema.safeParse({ code }).success).toBe(false);
    }
  });

  test("AB4: rejects . and .. but accepts a longer dotted code", () => {
    for (const code of [".", ".."]) expect(ParamOutletSchema.safeParse({ code }).success).toBe(false);
    expect(ParamOutletSchema.safeParse({ code: "..." }).success).toBe(true);
    expect(ParamOutletSchema.safeParse({ code: ".a" }).success).toBe(true);
  });

  test("rejects a non-string code and an unknown key", () => {
    expect(ParamOutletSchema.safeParse({ code: 1 }).success).toBe(false);
    expect(ParamOutletSchema.safeParse({ code: "OA", slug: "x" }).success).toBe(false);
  });
});

describe("ResponseOutletSupplierSchema", () => {
  test("accepts a supplier", () => {
    expect(ResponseOutletSupplierSchema.parse(supplier)).toEqual(supplier);
  });

  test("rejects a non-integer priority, a missing field, and unknown keys", () => {
    expect(ResponseOutletSupplierSchema.safeParse({ ...supplier, priority: 1.5 }).success).toBe(false);
    expect(ResponseOutletSupplierSchema.safeParse({ slug: "a", name: "A" }).success).toBe(false);
    expect(ResponseOutletSupplierSchema.safeParse({ ...supplier, id: "1" }).success).toBe(false);
    expect(ResponseOutletSupplierSchema.safeParse({ ...supplier, deleted_at: null }).success).toBe(false);
  });
});

describe("ResponseOutletSchema", () => {
  test("accepts a list item and parses updated_at to a Date", () => {
    expect(ResponseOutletSchema.parse(item).updated_at).toBeInstanceOf(Date);
  });

  test("accepts a null phone and an empty supplier list (BR11)", () => {
    expect(ResponseOutletSchema.safeParse({ ...item, phone: null, suppliers: [] }).success).toBe(true);
  });

  test("requires every field", () => {
    for (const field of Object.keys(item)) {
      const { [field as keyof typeof item]: _omit, ...rest } = item;
      expect(ResponseOutletSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("rejects an unknown type and more than 100 suppliers (AB6)", () => {
    expect(ResponseOutletSchema.safeParse({ ...item, type: "SHOP" }).success).toBe(false);
    const suppliers = (count: number) => Array.from({ length: count }, () => supplier);
    expect(ResponseOutletSchema.safeParse({ ...item, suppliers: suppliers(100) }).success).toBe(true);
    expect(ResponseOutletSchema.safeParse({ ...item, suppliers: suppliers(101) }).success).toBe(false);
  });

  test("BR12 / AC20: rejects id, updated_by, deleted_at, and created_at", () => {
    for (const extra of [{ id: "1" }, { updated_by: "someone@example.com" }, { deleted_at: null }, { created_at: "2026-11-01T03:00:00.000Z" }]) {
      expect(ResponseOutletSchema.safeParse({ ...item, ...extra }).success).toBe(false);
    }
  });
});

describe("ResponseOutletListSchema", () => {
  const list = { items: [item], total: 1, page: 1, take: 25, query: QueryOutletListSchema.parse({}) };

  test("accepts a consistent page", () => {
    expect(ResponseOutletListSchema.safeParse(list).success).toBe(true);
    expect(ResponseOutletListSchema.safeParse({ ...list, items: [], total: 0 }).success).toBe(true);
  });

  test("accepts an out-of-range page with empty items and the matching total", () => {
    expect(ResponseOutletListSchema.safeParse({ ...list, items: [], total: 3, page: 9 }).success).toBe(true);
  });

  test("rejects more items than take or total", () => {
    expect(ResponseOutletListSchema.safeParse({ ...list, take: 1, items: [item, item], total: 2 }).success).toBe(false);
    expect(ResponseOutletListSchema.safeParse({ ...list, total: 0 }).success).toBe(false);
  });

  test("rejects more than 500 items and an unknown key", () => {
    const items = Array.from({ length: 501 }, () => item);
    expect(ResponseOutletListSchema.safeParse({ ...list, items, take: 500, total: 501 }).success).toBe(false);
    expect(ResponseOutletListSchema.safeParse({ ...list, updated_by: "x" }).success).toBe(false);
  });

  test("requires the validated query echo", () => {
    const { query: _omit, ...withoutQuery } = list;
    expect(ResponseOutletListSchema.safeParse(withoutQuery).success).toBe(false);
  });

  test("accepts the page body that ERP sends once the query echo is added", () => {
    const erpBody = { items: [item], total: 1, page: 1, take: 25 };
    expect(ResponseOutletListSchema.safeParse({ ...erpBody, query: QueryOutletListSchema.parse({ type: "RETAIL" }) }).success).toBe(true);
  });
});

describe("ResponseOutletDetailSchema", () => {
  test("accepts a detail and parses both dates", () => {
    const parsed = ResponseOutletDetailSchema.parse(detail);
    expect(parsed.created_at).toBeInstanceOf(Date);
    expect(parsed.updated_at).toBeInstanceOf(Date);
    expect(parsed.suppliers).toHaveLength(1);
  });

  test("accepts null phone, address, and coordinates", () => {
    expect(ResponseOutletDetailSchema.safeParse({ ...detail, phone: null, address: null, latitude: null, longitude: null }).success).toBe(true);
  });

  test("requires every field", () => {
    for (const field of Object.keys(detail)) {
      const { [field as keyof typeof detail]: _omit, ...rest } = detail;
      expect(ResponseOutletDetailSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("rejects a non-numeric coordinate and an unknown type", () => {
    expect(ResponseOutletDetailSchema.safeParse({ ...detail, latitude: "-6.2" }).success).toBe(false);
    expect(ResponseOutletDetailSchema.safeParse({ ...detail, type: "SHOP" }).success).toBe(false);
  });

  test("rejects more than 100 suppliers (AB6)", () => {
    const suppliers = Array.from({ length: 101 }, () => supplier);
    expect(ResponseOutletDetailSchema.safeParse({ ...detail, suppliers }).success).toBe(false);
  });

  test("BR12 / AC20: a body with id, updated_by, or deleted_at fails the strict parse", () => {
    for (const extra of [{ id: "1" }, { updated_by: "someone@example.com" }, { deleted_at: null }]) {
      expect(ResponseOutletDetailSchema.safeParse({ ...detail, ...extra }).success).toBe(false);
    }
  });
});
