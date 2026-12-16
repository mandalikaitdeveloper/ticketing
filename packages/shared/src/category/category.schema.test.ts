import { describe, expect, test } from "bun:test";
import {
  ParamCategorySchema,
  RequestCategoryCreateSchema,
  RequestCategoryUpdateSchema,
  ResponseCategoryItemSchema,
  ResponseCategoryListSchema,
} from "./category.schema.js";

const paths = (result: { error?: { issues: Array<{ path: PropertyKey[] }> } }) =>
  result.error?.issues.map((i) => i.path[0]) ?? [];

describe("RequestCategoryCreateSchema", () => {
  test("accepts a name alone and the order limits 1 and 999", () => {
    expect(RequestCategoryCreateSchema.parse({ name: "Printer" })).toEqual({ name: "Printer" });
    expect(RequestCategoryCreateSchema.safeParse({ name: "Printer", sort_order: 1 }).success).toBe(true);
    expect(RequestCategoryCreateSchema.safeParse({ name: "Printer", sort_order: 999 }).success).toBe(true);
  });

  test("refuses order 0, 1000, and 2.5 at sort_order", () => {
    for (const sort_order of [0, 1000, 2.5]) {
      const result = RequestCategoryCreateSchema.safeParse({ name: "Printer", sort_order });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(["sort_order"]);
    }
  });

  test("refuses a blank and a 101-character name, and trims", () => {
    for (const name of ["", "  ", "a".repeat(101)]) {
      const result = RequestCategoryCreateSchema.safeParse({ name });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(["name"]);
    }
    expect(RequestCategoryCreateSchema.parse({ name: "  Printer  " }).name).toBe("Printer");
  });

  test("refuses an unknown key", () => {
    expect(RequestCategoryCreateSchema.safeParse({ name: "Printer", is_active: true }).success).toBe(false);
  });
});

describe("RequestCategoryUpdateSchema", () => {
  test("accepts name, sort_order, or both", () => {
    expect(RequestCategoryUpdateSchema.safeParse({ name: "Printer" }).success).toBe(true);
    expect(RequestCategoryUpdateSchema.safeParse({ sort_order: 3 }).success).toBe(true);
    expect(RequestCategoryUpdateSchema.safeParse({ name: "Printer", sort_order: 3 }).success).toBe(true);
  });

  test("refuses an empty object", () => {
    expect(RequestCategoryUpdateSchema.safeParse({}).success).toBe(false);
  });

  test("refuses is_active and a bad order", () => {
    expect(RequestCategoryUpdateSchema.safeParse({ name: "Printer", is_active: false }).success).toBe(false);
    expect(RequestCategoryUpdateSchema.safeParse({ sort_order: 0 }).success).toBe(false);
  });
});

describe("ParamCategorySchema", () => {
  test("id is a guid", () => {
    expect(ParamCategorySchema.safeParse({ id: "aaaaaaaa-0000-0000-0000-000000000001" }).success).toBe(true);
    expect(ParamCategorySchema.safeParse({ id: "not-a-guid" }).success).toBe(false);
  });
});

describe("category answers are strict (H04)", () => {
  const item = { id: "aaaaaaaa-0000-0000-0000-000000000001", name: "Printer", sort_order: 1, is_active: true };

  test("item answer", () => {
    expect(ResponseCategoryItemSchema.parse(item)).toEqual(item);
    expect(ResponseCategoryItemSchema.safeParse({ ...item, created_at: "x" }).success).toBe(false);
  });

  test("list answer", () => {
    expect(ResponseCategoryListSchema.parse({ items: [item], limit: 100 })).toEqual({ items: [item], limit: 100 });
    expect(ResponseCategoryListSchema.safeParse({ items: [item], limit: 100, extra: 1 }).success).toBe(false);
    expect(ResponseCategoryListSchema.safeParse({ items: Array.from({ length: 101 }, () => item), limit: 100 }).success).toBe(false);
  });
});
