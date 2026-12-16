import { describe, expect, test } from "bun:test";
import {
  ParamHolidaySchema,
  QueryHolidayListSchema,
  RequestHolidayCreateSchema,
  RequestHolidayRenameSchema,
  ResponseHolidayCreateSchema,
  ResponseHolidayDeleteSchema,
  ResponseHolidayListSchema,
  ResponseHolidayRenameSchema,
} from "./holiday.schema.js";

const paths = (result: { error?: { issues: Array<{ path: PropertyKey[] }> } }) =>
  result.error?.issues.map((i) => i.path[0]) ?? [];

describe("RequestHolidayCreateSchema", () => {
  test("accepts one date and a 14-date range", () => {
    expect(RequestHolidayCreateSchema.parse({ start_date: "2027-03-01", name: "Nyepi" })).toEqual({ start_date: "2027-03-01", name: "Nyepi" });
    expect(RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-01", end_date: "2027-03-14", name: "Nyepi" }).success).toBe(true);
  });

  test("counts a range across a year as 2 dates", () => {
    expect(RequestHolidayCreateSchema.safeParse({ start_date: "2026-12-31", end_date: "2027-01-01", name: "Tahun Baru" }).success).toBe(true);
  });

  test("refuses an end before the start at end_date", () => {
    const result = RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-05", end_date: "2027-03-04", name: "Nyepi" });
    expect(result.success).toBe(false);
    expect(paths(result)).toEqual(["end_date"]);
  });

  test("refuses a 15-date range at end_date", () => {
    const result = RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-01", end_date: "2027-03-15", name: "Nyepi" });
    expect(result.success).toBe(false);
    expect(paths(result)).toEqual(["end_date"]);
  });

  test("refuses a blank name and a 101-character name at name", () => {
    for (const name of ["", "   ", "a".repeat(101)]) {
      const result = RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-01", name });
      expect(result.success).toBe(false);
      expect(paths(result)).toEqual(["name"]);
    }
  });

  test("trims the name", () => {
    expect(RequestHolidayCreateSchema.parse({ start_date: "2027-03-01", name: "  Nyepi  " }).name).toBe("Nyepi");
  });

  test("refuses an unknown key", () => {
    expect(RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-01", name: "Nyepi", extra: 1 }).success).toBe(false);
  });

  test("refuses a timestamp in a date field", () => {
    expect(RequestHolidayCreateSchema.safeParse({ start_date: "2027-03-01T00:00:00Z", name: "Nyepi" }).success).toBe(false);
  });
});

describe("RequestHolidayRenameSchema", () => {
  test("accepts name only and trims it", () => {
    expect(RequestHolidayRenameSchema.parse({ name: " Nyepi " })).toEqual({ name: "Nyepi" });
  });

  test("refuses date in the body, a blank name, and a missing name", () => {
    expect(RequestHolidayRenameSchema.safeParse({ name: "Nyepi", date: "2027-03-01" }).success).toBe(false);
    expect(RequestHolidayRenameSchema.safeParse({ name: " " }).success).toBe(false);
    expect(RequestHolidayRenameSchema.safeParse({}).success).toBe(false);
  });
});

describe("ParamHolidaySchema", () => {
  test("reads date as a calendar date string", () => {
    expect(ParamHolidaySchema.parse({ date: "2027-03-01" })).toEqual({ date: "2027-03-01" });
    expect(ParamHolidaySchema.safeParse({ date: "2027-02-30" }).success).toBe(false);
  });
});

describe("QueryHolidayListSchema", () => {
  test("year is optional and a whole number", () => {
    expect(QueryHolidayListSchema.parse({})).toEqual({});
    expect(QueryHolidayListSchema.parse({ year: "2027" })).toEqual({ year: 2027 });
    expect(QueryHolidayListSchema.safeParse({ year: "2027.5" }).success).toBe(false);
    expect(QueryHolidayListSchema.safeParse({ year: "abc" }).success).toBe(false);
  });
});

describe("holiday answers are strict (H04)", () => {
  const item = { date: "2027-03-01", name: "Nyepi" };
  const list = { year: 2027, years: [2026, 2027, 2028, 2029], missing_years: [], items: [item] };

  test("list answer", () => {
    expect(ResponseHolidayListSchema.parse(list)).toEqual(list);
    expect(ResponseHolidayListSchema.safeParse({ ...list, created_at: "x" }).success).toBe(false);
    expect(ResponseHolidayListSchema.safeParse({ ...list, items: [{ ...item, created_at: "x" }] }).success).toBe(false);
    expect(ResponseHolidayListSchema.safeParse({ ...list, items: Array.from({ length: 367 }, () => item) }).success).toBe(false);
  });

  test("create, rename, and delete answers", () => {
    expect(ResponseHolidayCreateSchema.parse({ items: [item] })).toEqual({ items: [item] });
    expect(ResponseHolidayCreateSchema.safeParse({ items: [item], created_at: "x" }).success).toBe(false);
    expect(ResponseHolidayRenameSchema.parse(item)).toEqual(item);
    expect(ResponseHolidayRenameSchema.safeParse({ ...item, created_at: "x" }).success).toBe(false);
    expect(ResponseHolidayDeleteSchema.parse({ date: "2027-03-01" })).toEqual({ date: "2027-03-01" });
    expect(ResponseHolidayDeleteSchema.safeParse({ date: "2027-03-01", created_at: "x" }).success).toBe(false);
  });
});
