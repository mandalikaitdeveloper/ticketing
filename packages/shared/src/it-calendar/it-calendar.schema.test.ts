import { describe, expect, test } from "bun:test";
import {
  CALENDAR_LABEL,
  QueryCalendarEntriesSchema,
  ResponseCalendarEntriesSchema,
  ResponseCalendarEntrySchema,
  ResponseCalendarItStaffSchema,
} from "./it-calendar.schema.js";

const GUID = "11111111-1111-4111-8111-111111111111";

describe("QueryCalendarEntriesSchema", () => {
  const parse = (value: unknown) => QueryCalendarEntriesSchema.safeParse(value);

  test("accepts a window of 62 days", () => {
    expect(parse({ from: "2027-01-01", to: "2027-03-03" }).success).toBe(true);
  });
  test("refuses a window of 63 days", () => {
    expect(parse({ from: "2027-01-01", to: "2027-03-04" }).success).toBe(false);
  });
  test("refuses to before from", () => {
    expect(parse({ from: "2027-01-02", to: "2027-01-01" }).success).toBe(false);
  });
  test("accepts one day", () => {
    expect(parse({ from: "2027-01-01", to: "2027-01-01" }).success).toBe(true);
  });
  test("refuses a 100-year window", () => {
    expect(parse({ from: "2027-01-01", to: "3027-01-01" }).success).toBe(false);
  });
  test.each(["2027-02-30", "2027-01-01T00:00:00Z", "01/01/2027"])("refuses date %s", (bad) => {
    expect(parse({ from: bad, to: "2027-01-31" }).success).toBe(false);
    expect(parse({ from: "2027-01-01", to: bad }).success).toBe(false);
  });
  test.each(["role", "viewer", "fields"])("refuses unknown key %s", (key) => {
    expect(parse({ from: "2027-01-01", to: "2027-01-31", [key]: "x" }).success).toBe(false);
  });
  test("accepts mine as a string", () => {
    expect(parse({ from: "2027-01-01", to: "2027-01-31", mine: "true" })).toMatchObject({ success: true, data: { mine: true } });
    expect(parse({ from: "2027-01-01", to: "2027-01-31", mine: "false" })).toMatchObject({ success: true, data: { mine: false } });
  });
  test("refuses an unknown label", () => {
    expect(parse({ from: "2027-01-01", to: "2027-01-31", label: "late" }).success).toBe(false);
    expect(parse({ from: "2027-01-01", to: "2027-01-31", label: "done" }).success).toBe(true);
  });
  test("accepts staff_id and type", () => {
    expect(parse({ from: "2027-01-01", to: "2027-01-31", staff_id: GUID, type: "incident" }).success).toBe(true);
  });
});

describe("CALENDAR_LABEL", () => {
  test("has exactly four values", () => {
    expect(CALENDAR_LABEL).toEqual(["scheduled", "in_progress", "waiting_requester", "done"]);
  });
});

describe("ResponseCalendarEntrySchema", () => {
  const entry = {
    title: "Printer rusak",
    department: { slug: "finance", display_name: "Keuangan" },
    assignee: { id: GUID, name: "Budi" },
    helpers: [{ id: "22222222-2222-4222-8222-222222222222", name: "Eka" }],
    label: "in_progress",
    start_date: "2027-01-05",
    end_date: "2027-01-07",
    can_open: true,
    detail: { number: 12, priority: "high", is_overdue: false },
  };

  test("parses an entry with detail", () => {
    expect(ResponseCalendarEntrySchema.safeParse(entry).success).toBe(true);
  });
  test("parses an entry with detail null and department null", () => {
    expect(ResponseCalendarEntrySchema.safeParse({ ...entry, detail: null, department: null }).success).toBe(true);
  });
  test("holds helpers as a required list of id and name (AC93)", () => {
    expect(ResponseCalendarEntrySchema.parse({ ...entry, helpers: [] }).helpers).toEqual([]);
    const { helpers: _helpers, ...rest } = entry;
    expect(ResponseCalendarEntrySchema.safeParse(rest).success).toBe(false);
    expect(ResponseCalendarEntrySchema.safeParse({ ...entry, helpers: [{ id: GUID, name: "Eka", email: "e@x" }] }).success).toBe(false);
  });
  test("refuses an entry without the detail key", () => {
    const { detail: _detail, ...rest } = entry;
    expect(ResponseCalendarEntrySchema.safeParse(rest).success).toBe(false);
  });
  test.each([
    ["description", "x"],
    ["type", "incident"],
    ["requester", { id: GUID }],
    ["target_at", "2027-01-01T00:00:00.000Z"],
    ["status", "open"],
  ])("refuses the extra key %s", (key, value) => {
    expect(ResponseCalendarEntrySchema.safeParse({ ...entry, [key]: value }).success).toBe(false);
  });
  test("refuses an extra key in detail", () => {
    expect(ResponseCalendarEntrySchema.safeParse({ ...entry, detail: { ...entry.detail, status: "open" } }).success).toBe(false);
  });
});

describe("ResponseCalendarEntriesSchema", () => {
  test("parses entries and holidays", () => {
    const value = { entries: [], holidays: [{ date: "2027-01-01", name: "Tahun Baru" }] };
    expect(ResponseCalendarEntriesSchema.safeParse(value).success).toBe(true);
  });
  test("refuses an extra key and a holiday extra key", () => {
    expect(ResponseCalendarEntriesSchema.safeParse({ entries: [], holidays: [], total: 0 }).success).toBe(false);
    expect(ResponseCalendarEntriesSchema.safeParse({ entries: [], holidays: [{ date: "2027-01-01", name: "x", id: 1 }] }).success).toBe(false);
  });
});

describe("ResponseCalendarItStaffSchema", () => {
  test("parses items", () => {
    expect(ResponseCalendarItStaffSchema.safeParse({ items: [{ id: GUID, name: "Budi" }] }).success).toBe(true);
  });
  test("refuses an extra email", () => {
    expect(ResponseCalendarItStaffSchema.safeParse({ items: [{ id: GUID, name: "Budi", email: "b@x.id" }] }).success).toBe(false);
  });
});
