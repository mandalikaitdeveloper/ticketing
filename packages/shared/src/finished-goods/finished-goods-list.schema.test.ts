import { describe, expect, test } from "bun:test";
import {
  FINISHED_GOODS_GENDER_FILTER_VALUES,
  FINISHED_GOODS_STATUS_FILTER_VALUES,
  QueryFinishedGoodsListSchema,
  ResponseFinishedGoodsFilterOptionsSchema,
  ResponseFinishedGoodsListSchema,
  type QueryFinishedGoodsListDTO,
  type ResponseFinishedGoodsFilterOptionsDTO,
  type ResponseFinishedGoodsListDTO,
} from "./finished-goods.schema.ts";

const INT32_MAX = 2147483647;

const product = {
  slug: "parfum-aurora-100ml",
  code: "FG-001",
  name: "Parfum Aurora",
  size: 100,
  unit: "ml",
  gender: "UNISEX",
  is_others: false,
  status: "DISCONTINUE",
  category: "Eau de Parfum",
};

const messagesOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("filter value tuples", () => {
  test("keep the exact ERP values in order", () => {
    expect([...FINISHED_GOODS_STATUS_FILTER_VALUES]).toEqual([
      "PENDING",
      "ACTIVE",
      "FAVOURITE",
      "DISCONTINUE",
      "NEW_LAUNCHING",
    ]);
    expect([...FINISHED_GOODS_GENDER_FILTER_VALUES]).toEqual(["WOMEN", "MEN", "UNISEX"]);
  });
});

describe("QueryFinishedGoodsListSchema", () => {
  test("defaults page to 1 and take to 25", () => {
    const parsed = QueryFinishedGoodsListSchema.parse({});
    expect(parsed).toEqual({ page: 1, take: 25 });
  });

  test("accepts every filter together and parses URL strings", () => {
    const parsed: QueryFinishedGoodsListDTO = QueryFinishedGoodsListSchema.parse({
      page: "3",
      take: "50",
      search: "  aurora ",
      category_slug: " eau-de-parfum ",
      size: "100",
      status: "DISCONTINUE",
      gender: "WOMEN",
    });
    expect(parsed).toEqual({
      page: 3,
      take: 50,
      search: "aurora",
      category_slug: "eau-de-parfum",
      size: 100,
      status: "DISCONTINUE",
      gender: "WOMEN",
    });
  });

  test("accepts every status and gender value", () => {
    for (const status of FINISHED_GOODS_STATUS_FILTER_VALUES) {
      expect(QueryFinishedGoodsListSchema.parse({ status }).status).toBe(status);
    }
    for (const gender of FINISHED_GOODS_GENDER_FILTER_VALUES) {
      expect(QueryFinishedGoodsListSchema.parse({ gender }).gender).toBe(gender);
    }
  });

  test("treats a blank search as absent and keeps wildcard characters", () => {
    expect(QueryFinishedGoodsListSchema.parse({ search: "   " }).search).toBeUndefined();
    expect(QueryFinishedGoodsListSchema.parse({ search: "50%_x" }).search).toBe("50%_x");
  });

  test("bounds search at 100 characters", () => {
    expect(QueryFinishedGoodsListSchema.safeParse({ search: "a".repeat(100) }).success).toBe(true);
    const tooLong = QueryFinishedGoodsListSchema.safeParse({ search: "a".repeat(101) });
    expect(tooLong.success).toBe(false);
    expect(messagesOf(tooLong)).toContain("Pencarian maksimal 100 karakter");
  });

  test("bounds take between 1 and 500", () => {
    expect(QueryFinishedGoodsListSchema.parse({ take: 1 }).take).toBe(1);
    expect(QueryFinishedGoodsListSchema.parse({ take: 500 }).take).toBe(500);
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ take: 0 }))).toContain("Jumlah data minimal 1");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ take: 501 }))).toContain("Jumlah data maksimal 500");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ take: 1.5 }))).toContain("Jumlah data harus bilangan bulat");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ take: "abc" }))).toContain("Jumlah data harus berupa angka");
  });

  test("bounds page between 1 and the int32 maximum", () => {
    expect(QueryFinishedGoodsListSchema.parse({ page: 1 }).page).toBe(1);
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ page: 0 }))).toContain("Halaman minimal 1");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ page: 1.5 }))).toContain("Halaman harus bilangan bulat");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ page: "abc" }))).toContain("Halaman harus berupa angka");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ page: INT32_MAX + 1, take: 1 }))).toContain(
      "Halaman terlalu besar",
    );
  });

  test("bounds the row offset at the int32 maximum", () => {
    // INT32_MAX is prime: an offset of exactly INT32_MAX is unreachable with take <= 500 and page <= INT32_MAX.
    // Check both sides of the bound instead.
    expect(QueryFinishedGoodsListSchema.safeParse({ page: INT32_MAX, take: 1 }).success).toBe(true); // offset INT32_MAX - 1
    expect(QueryFinishedGoodsListSchema.safeParse({ page: 1073741824, take: 2 }).success).toBe(true); // offset 2147483646
    expect(QueryFinishedGoodsListSchema.safeParse({ page: 715827883, take: 3 }).success).toBe(true); // offset 2147483646
    for (const input of [
      { page: 1073741825, take: 2 }, // offset 2147483648
      { page: 715827884, take: 3 }, // offset 2147483649
    ]) {
      const outside = QueryFinishedGoodsListSchema.safeParse(input);
      expect(outside.success).toBe(false);
      expect(messagesOf(outside)).toContain("Halaman melebihi batas data");
      expect(outside.error?.issues[0]?.path).toEqual(["page"]);
    }
  });

  test("validates size as a positive int32", () => {
    expect(QueryFinishedGoodsListSchema.parse({ size: 1 }).size).toBe(1);
    expect(QueryFinishedGoodsListSchema.parse({ size: INT32_MAX }).size).toBe(INT32_MAX);
    for (const size of [0, -1, 1.5, INT32_MAX + 1]) {
      expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ size }))).toContain(
        "Ukuran harus bilangan bulat positif",
      );
    }
  });

  test("validates category_slug length", () => {
    expect(QueryFinishedGoodsListSchema.parse({ category_slug: "a".repeat(100) }).category_slug).toBe("a".repeat(100));
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ category_slug: "   " }))).toContain("Kategori tidak valid");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ category_slug: "a".repeat(101) }))).toContain(
      "Kategori maksimal 100 karakter",
    );
  });

  test("rejects unknown status and gender values", () => {
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ status: "DELETED" }))).toContain("Status tidak valid");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ status: "active" }))).toContain("Status tidak valid");
    expect(messagesOf(QueryFinishedGoodsListSchema.safeParse({ gender: "OTHER" }))).toContain("Gender tidak valid");
  });

  test("rejects unsupported keys, including cursor and trash", () => {
    for (const key of ["cursor", "trash", "foo"]) {
      const result = QueryFinishedGoodsListSchema.safeParse({ [key]: "x" });
      expect(result.success).toBe(false);
      expect(messagesOf(result)).toContain("Parameter tidak dikenal");
    }
  });
});

describe("ResponseFinishedGoodsListSchema", () => {
  const valid: ResponseFinishedGoodsListDTO = {
    items: [product],
    total: 1,
    page: 1,
    take: 25,
    query: { page: 1, take: 25, status: "DISCONTINUE" },
  };

  test("accepts a page with a validated query echo", () => {
    expect(ResponseFinishedGoodsListSchema.parse(valid)).toEqual(valid);
  });

  test("accepts an empty page beyond the total", () => {
    const empty = { items: [], total: 3, page: 9, take: 25, query: { page: 9, take: 25 } };
    expect(ResponseFinishedGoodsListSchema.safeParse(empty).success).toBe(true);
  });

  test("rejects a cursor field and extra keys", () => {
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, next_cursor: null }).success).toBe(false);
  });

  test("requires the query and rejects an invalid one", () => {
    const { query: _query, ...withoutQuery } = valid;
    expect(ResponseFinishedGoodsListSchema.safeParse(withoutQuery).success).toBe(false);
    expect(
      ResponseFinishedGoodsListSchema.safeParse({ ...valid, query: { page: 1, take: 25, status: "DELETED" } }).success,
    ).toBe(false);
  });

  test("limits items to 500 rows and to take", () => {
    const rows = (n: number) => Array.from({ length: n }, () => product);
    expect(
      ResponseFinishedGoodsListSchema.safeParse({ ...valid, items: rows(500), total: 500, take: 500, query: { page: 1, take: 500 } })
        .success,
    ).toBe(true);
    expect(
      ResponseFinishedGoodsListSchema.safeParse({ ...valid, items: rows(501), total: 501, take: 500, query: { page: 1, take: 500 } })
        .success,
    ).toBe(false);
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, items: rows(2), total: 2, take: 1 }).success).toBe(false);
  });

  test("rejects items above total, a bad total, and a bad page", () => {
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, total: 0 }).success).toBe(false);
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, total: -1 }).success).toBe(false);
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, total: INT32_MAX + 1 }).success).toBe(false);
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, page: 0 }).success).toBe(false);
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, take: 501 }).success).toBe(false);
  });

  test("reuses the public item schema", () => {
    expect(ResponseFinishedGoodsListSchema.safeParse({ ...valid, items: [{ ...product, slug: "" }] }).success).toBe(false);
  });
});

describe("ResponseFinishedGoodsFilterOptionsSchema", () => {
  const valid: ResponseFinishedGoodsFilterOptionsDTO = {
    categories: [{ slug: "eau-de-parfum", name: "Eau de Parfum" }],
    sizes: [30, 50, 100],
  };

  test("accepts categories and sizes", () => {
    expect(ResponseFinishedGoodsFilterOptionsSchema.parse(valid)).toEqual(valid);
    expect(ResponseFinishedGoodsFilterOptionsSchema.parse({ categories: [], sizes: [] })).toEqual({ categories: [], sizes: [] });
  });

  test("limits each list to 500 entries", () => {
    const categories = (n: number) => Array.from({ length: n }, (_, i) => ({ slug: `c-${i}`, name: `C ${i}` }));
    const sizes = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: categories(500), sizes: sizes(500) }).success).toBe(true);
    expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: categories(501), sizes: [] }).success).toBe(false);
    expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: [], sizes: sizes(501) }).success).toBe(false);
  });

  test("bounds category slug and name to 1–100 characters", () => {
    const one = (slug: string, name: string) =>
      ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: [{ slug, name }], sizes: [] }).success;
    expect(one("a".repeat(100), "b".repeat(100))).toBe(true);
    expect(one("", "x")).toBe(false);
    expect(one("x", "")).toBe(false);
    expect(one("a".repeat(101), "x")).toBe(false);
    expect(one("x", "b".repeat(101))).toBe(false);
  });

  test("accepts only positive int32 sizes", () => {
    const sizes = (value: number) => ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: [], sizes: [value] }).success;
    expect(sizes(INT32_MAX)).toBe(true);
    expect(sizes(0)).toBe(false);
    expect(sizes(1.5)).toBe(false);
    expect(sizes(INT32_MAX + 1)).toBe(false);
  });

  test("rejects extra keys", () => {
    expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse({ ...valid, genders: [] }).success).toBe(false);
    expect(
      ResponseFinishedGoodsFilterOptionsSchema.safeParse({ categories: [{ slug: "a", name: "b", id: 1 }], sizes: [] }).success,
    ).toBe(false);
  });
});
