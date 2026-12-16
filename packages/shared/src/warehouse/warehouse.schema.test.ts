import { describe, expect, test } from "bun:test";
import { OUTLET_TYPE_VALUES } from "../outlet/outlet.schema.ts";
import {
  ParamWarehouseSchema,
  QueryWarehouseListSchema,
  ResponseWarehouseDetailSchema,
  ResponseWarehouseListSchema,
  ResponseWarehouseOutletSchema,
  ResponseWarehouseSchema,
  WAREHOUSE_SORT_KEYS,
  WAREHOUSE_STOCK_ROLE_VALUES,
  WAREHOUSE_TYPE_VALUES,
} from "./warehouse.schema.ts";

const warehouse = {
  slug: "gudang-pusat",
  name: "Gudang Pusat",
  type: ["FINISH_GOODS"],
  address: "Jl. Industri No. 1",
  latitude: -6.2,
  longitude: 106.8,
  updated_at: "2026-11-19T03:00:00.000Z",
};

const outlet = { slug: "outlet-a", code: "OA", name: "Outlet A", type: "RETAIL", priority: 1 } as const;

const detail = {
  slug: "gudang-pusat",
  name: "Gudang Pusat",
  type: ["FINISH_GOODS", "RAW_MATERIAL"],
  stock_role: "STANDARD",
  address: null,
  latitude: null,
  longitude: null,
  created_at: "2026-11-01T03:00:00.000Z",
  updated_at: "2026-11-19T03:00:00.000Z",
  outlets: [outlet],
};

const messageOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("warehouse value lists", () => {
  test("match the ERP values", () => {
    expect(WAREHOUSE_TYPE_VALUES).toEqual(["FINISH_GOODS", "RAW_MATERIAL"]);
    expect(WAREHOUSE_STOCK_ROLE_VALUES).toEqual(["STANDARD", "QC_INCOMING"]);
    expect(OUTLET_TYPE_VALUES).toEqual(["RETAIL", "ONLINE", "POPUP"]);
    expect(WAREHOUSE_SORT_KEYS).toEqual(["name", "created_at", "updated_at"]);
  });
});

describe("QueryWarehouseListSchema", () => {
  test("applies the defaults", () => {
    expect(QueryWarehouseListSchema.parse({})).toEqual({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
  });

  test("reads numbers from query strings without z.coerce", () => {
    const parsed = QueryWarehouseListSchema.parse({ page: "2", take: "50" });
    expect(parsed.page).toBe(2);
    expect(parsed.take).toBe(50);
  });

  test("rejects page and take outside their bounds", () => {
    for (const bad of [{ page: 0 }, { page: 1.5 }, { page: 2147483648 }, { take: 0 }, { take: 501 }, { take: "abc" }]) {
      expect(QueryWarehouseListSchema.safeParse(bad).success).toBe(false);
    }
    expect(QueryWarehouseListSchema.safeParse({ take: 500 }).success).toBe(true);
  });

  test("rejects an offset past the int32 limit", () => {
    const result = QueryWarehouseListSchema.safeParse({ page: 2147483647, take: 500 });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Halaman melebihi batas data");
  });

  test("trims search, turns blank into absent, and caps it at 100 characters", () => {
    expect(QueryWarehouseListSchema.parse({ search: "  gudang  " }).search).toBe("gudang");
    expect(QueryWarehouseListSchema.parse({ search: "   " }).search).toBeUndefined();
    expect(QueryWarehouseListSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
  });

  test("accepts a known type and sort, and rejects others", () => {
    expect(QueryWarehouseListSchema.parse({ type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" })).toMatchObject({
      type: "RAW_MATERIAL",
      sortBy: "name",
      sortOrder: "asc",
    });
    for (const bad of [{ type: "OTHER" }, { sortBy: "slug" }, { sortOrder: "up" }]) {
      expect(QueryWarehouseListSchema.safeParse(bad).success).toBe(false);
    }
  });

  test("rejects unknown keys such as trash and stock_role", () => {
    for (const key of ["trash", "stock_role", "cursor"]) {
      const result = QueryWarehouseListSchema.safeParse({ [key]: "x" });
      expect(result.success).toBe(false);
      expect(messageOf(result)).toContain("Parameter tidak dikenal");
    }
  });
});

describe("ParamWarehouseSchema", () => {
  test("accepts a lowercase slug", () => {
    expect(ParamWarehouseSchema.parse({ slug: "gudang-pusat-2" })).toEqual({ slug: "gudang-pusat-2" });
    expect(ParamWarehouseSchema.safeParse({ slug: "a".repeat(255) }).success).toBe(true);
  });

  test("rejects path tricks, uppercase, empty, and too long slugs", () => {
    for (const slug of ["a/b", "..", "?x=1", "%2F", "Gudang", "", "a b", "a".repeat(256)]) {
      expect(ParamWarehouseSchema.safeParse({ slug }).success).toBe(false);
    }
  });
});

describe("ResponseWarehouseSchema", () => {
  test("accepts a list item and parses updated_at to a Date", () => {
    const parsed = ResponseWarehouseSchema.parse(warehouse);
    expect(parsed.updated_at).toBeInstanceOf(Date);
  });

  test("accepts null address and coordinates, and requires at least one type", () => {
    expect(ResponseWarehouseSchema.safeParse({ ...warehouse, address: null, latitude: null, longitude: null }).success).toBe(true);
    expect(ResponseWarehouseSchema.safeParse({ ...warehouse, type: [] }).success).toBe(false);
    expect(ResponseWarehouseSchema.safeParse({ ...warehouse, type: ["OTHER"] }).success).toBe(false);
  });

  test("requires every field", () => {
    for (const field of Object.keys(warehouse)) {
      const { [field as keyof typeof warehouse]: _omit, ...rest } = warehouse;
      expect(ResponseWarehouseSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("BR11 / AC19: rejects updated_by, deleted_at, and id", () => {
    for (const extra of [{ updated_by: "someone@example.com" }, { deleted_at: null }, { id: "1" }]) {
      expect(ResponseWarehouseSchema.safeParse({ ...warehouse, ...extra }).success).toBe(false);
    }
  });
});

describe("ResponseWarehouseListSchema", () => {
  const list = { items: [warehouse], total: 1, page: 1, take: 25, query: QueryWarehouseListSchema.parse({}) };

  test("accepts a consistent page", () => {
    expect(ResponseWarehouseListSchema.safeParse(list).success).toBe(true);
  });

  test("rejects more items than take or total", () => {
    expect(ResponseWarehouseListSchema.safeParse({ ...list, take: 1, items: [warehouse, warehouse], total: 2 }).success).toBe(false);
    expect(ResponseWarehouseListSchema.safeParse({ ...list, total: 0 }).success).toBe(false);
  });

  test("rejects more than 500 items and an unknown key", () => {
    const items = Array.from({ length: 501 }, () => warehouse);
    expect(ResponseWarehouseListSchema.safeParse({ ...list, items, take: 500, total: 501 }).success).toBe(false);
    expect(ResponseWarehouseListSchema.safeParse({ ...list, updated_by: "x" }).success).toBe(false);
  });
});

describe("ResponseWarehouseOutletSchema", () => {
  test("accepts an outlet", () => {
    expect(ResponseWarehouseOutletSchema.parse(outlet)).toEqual(outlet);
  });

  test("rejects a non-integer priority, an unknown type, and unknown keys", () => {
    expect(ResponseWarehouseOutletSchema.safeParse({ ...outlet, priority: 1.5 }).success).toBe(false);
    expect(ResponseWarehouseOutletSchema.safeParse({ ...outlet, type: "SHOP" }).success).toBe(false);
    expect(ResponseWarehouseOutletSchema.safeParse({ ...outlet, id: "1" }).success).toBe(false);
    expect(ResponseWarehouseOutletSchema.safeParse({ ...outlet, deleted_at: null }).success).toBe(false);
  });
});

describe("ResponseWarehouseDetailSchema", () => {
  test("accepts a detail with outlets", () => {
    const parsed = ResponseWarehouseDetailSchema.parse(detail);
    expect(parsed.outlets).toHaveLength(1);
    expect(parsed.created_at).toBeInstanceOf(Date);
  });

  test("rejects an unknown stock_role and more than 500 outlets", () => {
    expect(ResponseWarehouseDetailSchema.safeParse({ ...detail, stock_role: "OTHER" }).success).toBe(false);
    const outlets = Array.from({ length: 501 }, () => outlet);
    expect(ResponseWarehouseDetailSchema.safeParse({ ...detail, outlets }).success).toBe(false);
  });

  test("BR11 / AC19: a body with updated_by fails the strict parse", () => {
    const result = ResponseWarehouseDetailSchema.safeParse({ ...detail, updated_by: "someone@example.com" });
    expect(result.success).toBe(false);
    expect(ResponseWarehouseDetailSchema.safeParse({ ...detail, deleted_at: null }).success).toBe(false);
    expect(ResponseWarehouseDetailSchema.safeParse({ ...detail, id: "1" }).success).toBe(false);
  });
});
