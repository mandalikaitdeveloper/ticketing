import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { zCalendarDate, zDate, zDateTime, zQueryBool, zQueryNumber } from "./boundary.js";

describe("explicit boundary schemas", () => {
  test("query number accepts numeric URL strings and native numbers", () => {
    expect(zQueryNumber.parse("25")).toBe(25);
    expect(zQueryNumber.parse(25)).toBe(25);
  });

  test("query number rejects blank, non-numeric, and boolean input", () => {
    expect(zQueryNumber.safeParse("").success).toBe(false);
    expect(zQueryNumber.safeParse("abc").success).toBe(false);
    expect(zQueryNumber.safeParse(true).success).toBe(false);
    expect(zQueryNumber.safeParse("0x10").success).toBe(false);
    expect(zQueryNumber.safeParse("1e2").success).toBe(false);
    expect(zQueryNumber.safeParse(Number.NaN).success).toBe(false);
    expect(zQueryNumber.safeParse(Number.POSITIVE_INFINITY).success).toBe(false);
  });

  test("query number accepts signed decimal values and surrounding whitespace", () => {
    expect(zQueryNumber.parse(" -1.25 ")).toBe(-1.25);
    expect(zQueryNumber.parse("+.5")).toBe(0.5);
  });

  test("optional query number accepts an omitted value", () => {
    const schema = z.object({ page: zQueryNumber.optional() });
    expect(schema.parse({})).toEqual({});
  });

  test("query boolean accepts only booleans and true/false URL strings", () => {
    expect(zQueryBool.parse("true")).toBe(true);
    expect(zQueryBool.parse("false")).toBe(false);
    expect(zQueryBool.parse(true)).toBe(true);
    expect(zQueryBool.safeParse("1").success).toBe(false);
  });

  test("date boundary accepts native and wire dates and rejects invalid strings", () => {
    const native = new Date("2026-08-21T00:00:00.000Z");
    expect(zDate.parse(native)).toEqual(native);
    expect(zDate.parse("2026-08-21T00:00:00.000Z")).toEqual(native);
    expect(zDate.safeParse("not-a-date").success).toBe(false);
    expect(zDate.safeParse(new Date("invalid")).success).toBe(false);
    expect(zDate.safeParse("2026-02-29").success).toBe(false);
    expect(zDate.safeParse("2026-02-30").success).toBe(false);
    expect(zDate.safeParse("2026-02-30T00:00:00Z").success).toBe(false);
    expect(zDate.parse("2028-02-29")).toEqual(new Date("2028-02-29"));
    expect(zDate.safeParse("08/21/2026").success).toBe(false);
    expect(zDate.safeParse("2026-08-21T10:00:00").success).toBe(false);
  });
});

describe("zDateTime (AC19)", () => {
  test("accepts a full timestamp with Z or an offset and returns a Date", () => {
    expect(zDateTime.parse("2026-12-16T10:00:00Z")).toEqual(new Date("2026-12-16T10:00:00Z"));
    expect(zDateTime.parse("2026-12-16T10:00:00.123Z")).toEqual(new Date("2026-12-16T10:00:00.123Z"));
    expect(zDateTime.parse("2026-12-16T17:00:00+07:00")).toEqual(new Date("2026-12-16T10:00:00Z"));
    expect(zDateTime.parse(" 2026-12-16T17:00:00-05:30 ")).toEqual(new Date("2026-12-16T22:30:00Z"));
  });

  test("refuses a date without a time and a time without an offset", () => {
    expect(zDateTime.safeParse("2026-12-16").success).toBe(false);
    expect(zDateTime.safeParse("2026-12-16T10:00:00").success).toBe(false);
    expect(zDateTime.safeParse("2026-12-16T10:00").success).toBe(false);
    expect(zDateTime.safeParse("2026-12-16 10:00:00Z").success).toBe(false);
  });

  test("refuses a calendar date that does not exist and a bad offset", () => {
    expect(zDateTime.safeParse("2026-02-30T10:00:00Z").success).toBe(false);
    expect(zDateTime.safeParse("2026-12-16T24:00:00Z").success).toBe(false);
    expect(zDateTime.safeParse("2026-12-16T10:00:00+25:00").success).toBe(false);
  });

  test("refuses empty text, a number, a Date, and null", () => {
    for (const bad of ["", "   ", 1_765_875_600_000, new Date("2026-12-16T10:00:00Z"), null, undefined]) {
      expect(zDateTime.safeParse(bad).success).toBe(false);
    }
  });

  test("refuses a value whose UTC instant is outside 1970-01-01 to 9999-12-31", () => {
    for (const bad of [
      "0100-01-01T00:00:00+07:00",
      "9999-12-31T22:00:00-03:00",
      "1969-12-31T23:59:59Z",
      "1970-01-01T00:00:00+01:00",
    ]) {
      const result = zDateTime.safeParse(bad);
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues[0]?.message).toBe("Waktu tidak valid");
    }
  });

  test("accepts the range edges and reads them back through zDate", () => {
    for (const good of [
      "1970-01-01T00:00:00Z",
      "9999-12-31T23:59:59.999Z",
      "9999-12-31T20:59:59+03:00",
    ]) {
      const out = zDateTime.parse(good);
      expect(out.getTime()).toBe(new Date(good).getTime());
      expect(zDate.parse(out.toISOString()).getTime()).toBe(out.getTime());
    }
  });
});

describe("zCalendarDate (ADR 0017 decision 2)", () => {
  test("accepts a real calendar date and outputs the same string", () => {
    const out = zCalendarDate.parse("2026-12-25");
    expect(out).toBe("2026-12-25");
    expect(typeof out).toBe("string");
  });

  test("refuses a date that does not exist, a timestamp, a wrong order, blank, and a Date", () => {
    for (const bad of ["2027-02-30", "2026-12-25T00:00:00Z", "25-12-2026", "", new Date("2026-12-25")]) {
      expect(zCalendarDate.safeParse(bad).success).toBe(false);
    }
  });
});
