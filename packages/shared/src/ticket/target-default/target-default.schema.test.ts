import { describe, expect, test } from "bun:test";
import { RequestTargetDefaultSchema, ResponseTargetDefaultSchema } from "./target-default.schema.js";

const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];
const hours = { high_hours: 8, medium_hours: 24, low_hours: 48 };

describe("RequestTargetDefaultSchema (AC28, AC29)", () => {
  test("accepts the three values and the limits 1 and 720", () => {
    expect(RequestTargetDefaultSchema.parse(hours)).toEqual(hours);
    expect(RequestTargetDefaultSchema.safeParse({ high_hours: 1, medium_hours: 720, low_hours: 720 }).success).toBe(true);
    expect(RequestTargetDefaultSchema.safeParse({ high_hours: 1, medium_hours: 1, low_hours: 720 }).success).toBe(true);
  });

  test("refuses 0, 721, a fraction, text, and null in each field (A12)", () => {
    for (const field of ["high_hours", "medium_hours", "low_hours"] as const) {
      for (const bad of [0, -1, 721, 1.5, "8", null]) {
        const result = RequestTargetDefaultSchema.safeParse({ ...hours, [field]: bad });
        expect(result.success).toBe(false);
        expect(result.error?.issues.map((i) => i.path[0])).toEqual([field]);
      }
    }
  });

  test("AC72: refuses a broken order with one message on each field that is too big (BR24)", () => {
    const result = RequestTargetDefaultSchema.safeParse({ high_hours: 100, medium_hours: 48, low_hours: 24 });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ["high_hours", "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang"],
      ["medium_hours", "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah"],
    ]);
  });

  test("AC73: names only the broken pair", () => {
    const high = RequestTargetDefaultSchema.safeParse({ high_hours: 30, medium_hours: 24, low_hours: 48 });
    expect(high.error?.issues.map((i) => i.path[0])).toEqual(["high_hours"]);
    const medium = RequestTargetDefaultSchema.safeParse({ high_hours: 8, medium_hours: 60, low_hours: 48 });
    expect(medium.error?.issues.map((i) => i.path[0])).toEqual(["medium_hours"]);
  });

  test("AC74: accepts equal values and a valid order", () => {
    expect(RequestTargetDefaultSchema.safeParse({ high_hours: 24, medium_hours: 24, low_hours: 24 }).success).toBe(true);
    expect(RequestTargetDefaultSchema.safeParse({ high_hours: 6, medium_hours: 24, low_hours: 720 }).success).toBe(true);
  });

  test("a range error on one field gives no order message", () => {
    const result = RequestTargetDefaultSchema.safeParse({ high_hours: 721, medium_hours: 24, low_hours: 48 });
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(["high_hours"]);
  });

  test("needs all three values, with one message for each missing field", () => {
    const result = RequestTargetDefaultSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual(["high_hours", "low_hours", "medium_hours"]);
    expect(RequestTargetDefaultSchema.safeParse({ high_hours: 8, medium_hours: 24 }).success).toBe(false);
  });

  test("is strict: it refuses a priority key, a version, and any other key", () => {
    for (const extra of [{ priority: "high" }, { version: 1 }, { updated_at: "2026-12-16T01:00:00Z" }]) {
      const result = RequestTargetDefaultSchema.safeParse({ ...hours, ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("ResponseTargetDefaultSchema", () => {
  test("holds the three values and nothing else (AC27)", () => {
    expect(ResponseTargetDefaultSchema.parse(hours)).toEqual(hours);
    expect(ResponseTargetDefaultSchema.safeParse({ ...hours, version: 1 }).success).toBe(false);
    expect(ResponseTargetDefaultSchema.safeParse({ high_hours: 8, medium_hours: 24 }).success).toBe(false);
  });
});
