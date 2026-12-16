import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { numberInput, rejectUnknownKey } from "./list-query.ts";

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

  test("returns undefined for every other issue code", () => {
    expect(rejectUnknownKey({ code: "invalid_type" })).toBeUndefined();
    expect(rejectUnknownKey({ code: "custom" })).toBeUndefined();
    expect(rejectUnknownKey({ code: "unrecognized_keys" })).toBe("Parameter tidak dikenal");
  });

  test("leaves the default message for a wrong value type", () => {
    expect(messageOf(strict.safeParse({ page: "x" }))).not.toBe("Parameter tidak dikenal");
  });
});
