import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { numberInput, queryPage, queryTake, rejectUnknownField, rejectUnknownKey } from "./list-query.ts";

const messageOf = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  result.error?.issues.map((i) => i.message).join("|") ?? "";

describe("numberInput", () => {
  const schema = numberInput("Jumlah harus berupa angka");

  test("parses numbers and numeric strings through zQueryNumber", () => {
    expect(schema.parse(5)).toBe(5);
    expect(schema.parse("12")).toBe(12);
    expect(schema.parse(" 7 ")).toBe(7);
  });

  test("reports the field-specific message instead of Invalid input", () => {
    for (const bad of ["abc", "", "1e3", null, undefined, {}, [], Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = schema.safeParse(bad);
      expect(result.success).toBe(false);
      expect(messageOf(result)).toBe("Jumlah harus berupa angka");
    }
  });

  test("keeps the message the caller passes", () => {
    expect(messageOf(numberInput("Halaman harus berupa angka").safeParse("x"))).toBe("Halaman harus berupa angka");
  });

  test("pipes into a bound check", () => {
    const bounded = schema.pipe(z.number().int("Harus bulat").min(1, "Minimal 1"));
    expect(bounded.safeParse("0").success).toBe(false);
    expect(messageOf(bounded.safeParse(1.5))).toBe("Harus bulat");
    expect(bounded.parse("3")).toBe(3);
  });
});

describe("rejectUnknownKey", () => {
  const strict = z.strictObject({ page: z.number().optional() }, { error: rejectUnknownKey });

  test("maps an unrecognized key to the Indonesian message", () => {
    const result = strict.safeParse({ trash: "x" });
    expect(result.success).toBe(false);
    expect(messageOf(result)).toBe("Parameter tidak dikenal");
  });

  test("maps a whole input of the wrong type to the Indonesian message", () => {
    expect(rejectUnknownKey({ code: "invalid_type" })).toBe("Parameter tidak valid");
    expect(messageOf(strict.safeParse("text"))).toBe("Parameter tidak valid");
  });

  test("returns undefined for every other issue code", () => {
    expect(rejectUnknownKey({ code: "custom" })).toBeUndefined();
    expect(rejectUnknownKey({ code: "unrecognized_keys" })).toBe("Parameter tidak dikenal");
  });

  test("leaves the message of a field to the field", () => {
    expect(messageOf(strict.safeParse({ page: "x" }))).not.toBe("Parameter tidak dikenal");
    expect(messageOf(strict.safeParse({ page: "x" }))).not.toBe("Parameter tidak valid");
  });
});

describe("rejectUnknownField", () => {
  const strict = z.strictObject({ name: z.string() }, { error: rejectUnknownField });

  test("maps an unknown key and a body of the wrong type", () => {
    expect(messageOf(strict.safeParse({ name: "a", trash: 1 }))).toBe("Field tidak dikenal");
    expect(messageOf(strict.safeParse(null))).toBe("Isi permintaan tidak valid");
    expect(messageOf(strict.safeParse([]))).toBe("Isi permintaan tidak valid");
  });
});

describe("queryPage and queryTake", () => {
  const schema = z.object({ page: queryPage, take: queryTake(50) });

  test("accept numeric strings", () => {
    expect(schema.parse({ page: "2", take: "50" })).toEqual({ page: 2, take: 50 });
  });

  test("name the field in every message", () => {
    expect(messageOf(schema.safeParse({ page: "0", take: "10" }))).toBe("Halaman minimal 1");
    expect(messageOf(schema.safeParse({ page: "1.5", take: "10" }))).toBe("Halaman harus bilangan bulat");
    expect(messageOf(schema.safeParse({ page: "abc", take: "10" }))).toBe("Harus berupa angka");
    expect(messageOf(schema.safeParse({ page: "1", take: "0" }))).toBe("Jumlah data minimal 1");
    expect(messageOf(schema.safeParse({ page: "1", take: "51" }))).toBe("Jumlah data maksimal 50");
  });
});
