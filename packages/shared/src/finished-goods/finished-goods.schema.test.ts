import { describe, expect, test } from "bun:test";
import { ResponseFinishedGoodsSchema } from "./finished-goods.schema.ts";

const product = {
  slug: "parfum-aurora-100ml",
  code: "FG-001",
  name: "Parfum Aurora",
  size: 100,
  unit: "ml",
  gender: "UNISEX",
  is_others: false,
  status: "ACTIVE",
  category: "Eau de Parfum",
};

const messageOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("ResponseFinishedGoodsSchema", () => {
  test("accepts a full product", () => {
    expect(ResponseFinishedGoodsSchema.parse(product)).toEqual(product);
  });

  test("accepts null for size, unit, and category only", () => {
    const parsed = ResponseFinishedGoodsSchema.parse({ ...product, size: null, unit: null, category: null });
    expect(parsed.size).toBeNull();
    expect(parsed.unit).toBeNull();
    expect(parsed.category).toBeNull();
    for (const field of ["slug", "code", "name", "gender", "is_others", "status"] as const) {
      expect(ResponseFinishedGoodsSchema.safeParse({ ...product, [field]: null }).success).toBe(false);
    }
  });

  test("requires every field", () => {
    for (const field of Object.keys(product)) {
      const { [field as keyof typeof product]: _omit, ...rest } = product;
      expect(ResponseFinishedGoodsSchema.safeParse(rest).success).toBe(false);
    }
  });

  test("requires a nonempty slug, gender, and status", () => {
    for (const field of ["slug", "gender", "status"] as const) {
      const result = ResponseFinishedGoodsSchema.safeParse({ ...product, [field]: "" });
      expect(result.success).toBe(false);
    }
    expect(messageOf(ResponseFinishedGoodsSchema.safeParse({ ...product, slug: "" }))).toContain("Slug wajib diisi");
  });

  test("preserves new ERP gender and status values", () => {
    const parsed = ResponseFinishedGoodsSchema.parse({ ...product, gender: "KIDS", status: "FUTURE_STATUS" });
    expect(parsed.gender).toBe("KIDS");
    expect(parsed.status).toBe("FUTURE_STATUS");
  });

  test("preserves code and name exactly, with no trim or case change", () => {
    const parsed = ResponseFinishedGoodsSchema.parse({ ...product, code: " fg-001 ", name: "  Aurora  " });
    expect(parsed.code).toBe(" fg-001 ");
    expect(parsed.name).toBe("  Aurora  ");
  });

  test("rejects a wrong type with an Indonesian message", () => {
    const result = ResponseFinishedGoodsSchema.safeParse({ ...product, size: "100", is_others: "no" });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toContain("Ukuran harus berupa angka");
    expect(messageOf(result)).toContain("Others harus berupa boolean");
  });

  test("rejects a non-finite size", () => {
    expect(ResponseFinishedGoodsSchema.safeParse({ ...product, size: Infinity }).success).toBe(false);
    expect(ResponseFinishedGoodsSchema.safeParse({ ...product, size: NaN }).success).toBe(false);
  });

  test("drops fields the contract does not list, such as deleted_at", () => {
    const parsed = ResponseFinishedGoodsSchema.parse({ ...product, deleted_at: null, extra: 1 });
    expect(parsed).toEqual(product);
  });
});
