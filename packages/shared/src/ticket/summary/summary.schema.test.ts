import { describe, expect, test } from "bun:test";
import { TICKET_PRIORITY, TICKET_STATUS } from "../../enums.js";
import {
  QueryTicketCountersSchema,
  ResponseTicketCategoryCountsSchema,
  ResponseTicketCountersSchema,
  ResponseTicketPriorityCountsSchema,
  ResponseTicketResolutionTimeSchema,
  ResponseTicketStatusCountsSchema,
} from "./summary.schema.js";

const GENERATED_AT = "2027-01-18T03:00:00.000Z";
const EXTRA_KEYS = ["email", "sub", "requester", "title", "number"];

const counters = { my_tickets: 2, worklist: null, assignment_queue: 0, generated_at: GENERATED_AT };
const statusItems = TICKET_STATUS.map((status, i) => ({ status, count: i }));
const statusCounts = { items: statusItems, total: 21, generated_at: GENERATED_AT };
const priorityItems = [...TICKET_PRIORITY.slice(0, 3), null].map((priority, i) => ({ priority, count: i }));
const priorityCounts = { items: priorityItems, total: 6, generated_at: GENERATED_AT };
const category = { id: "6f1c1f0e-0000-4000-8000-000000000001", name: "Jaringan", is_active: true };
const categoryCounts = { items: [{ category, count: 3 }], total: 3, generated_at: GENERATED_AT };
const byPriority = TICKET_PRIORITY.slice(0, 3).map((priority) => ({
  priority,
  average_minutes: 260,
  ticket_count: 2,
}));
const resolutionTime = {
  overall: { average_minutes: 260, ticket_count: 6 },
  by_priority: byPriority,
  period_start: "2026-12-19T03:00:00.000Z",
  generated_at: GENERATED_AT,
};

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe("QueryTicketCountersSchema", () => {
  test("accepts an empty object", () => {
    expect(ok(QueryTicketCountersSchema, {})).toBe(true);
  });
  test.each(["person_id", "scope", "assignee_id"])("refuses %s", (key) => {
    expect(ok(QueryTicketCountersSchema, { [key]: "x" })).toBe(false);
  });
});

describe("answers refuse an extra key", () => {
  const cases = [
    ["counters", ResponseTicketCountersSchema, counters],
    ["status", ResponseTicketStatusCountsSchema, statusCounts],
    ["priority", ResponseTicketPriorityCountsSchema, priorityCounts],
    ["category", ResponseTicketCategoryCountsSchema, categoryCounts],
    ["resolution time", ResponseTicketResolutionTimeSchema, resolutionTime],
  ] as const;
  for (const [name, schema, sample] of cases) {
    test(`${name} accepts a valid sample`, () => {
      expect(ok(schema, sample)).toBe(true);
    });
    test.each(EXTRA_KEYS)(`${name} refuses %s`, (key) => {
      expect(ok(schema, { ...sample, [key]: "x" })).toBe(false);
    });
  }
  test.each(EXTRA_KEYS)("nested items refuse %s", (key) => {
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: statusItems.map((i) => ({ ...i, [key]: "x" })) })).toBe(false);
    expect(ok(ResponseTicketCategoryCountsSchema, { ...categoryCounts, items: [{ category: { ...category, [key]: "x" }, count: 1 }] })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, overall: { ...resolutionTime.overall, [key]: "x" } })).toBe(false);
  });
});

describe("counters", () => {
  for (const field of ["my_tickets", "worklist", "assignment_queue"] as const) {
    test.each([null, 0, 5])(`${field} accepts %p`, (value) => {
      expect(ok(ResponseTicketCountersSchema, { ...counters, [field]: value })).toBe(true);
    });
    test.each([-1, 1.5])(`${field} refuses %p`, (value) => {
      expect(ok(ResponseTicketCountersSchema, { ...counters, [field]: value })).toBe(false);
    });
  }
});

describe("count, total, and ticket_count", () => {
  test.each([-1, 1.5])("refuse %p", (value) => {
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, total: value })).toBe(false);
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: statusItems.map((i) => ({ ...i, count: value })) })).toBe(false);
    expect(ok(ResponseTicketPriorityCountsSchema, { ...priorityCounts, total: value })).toBe(false);
    expect(ok(ResponseTicketPriorityCountsSchema, { ...priorityCounts, items: priorityItems.map((i) => ({ ...i, count: value })) })).toBe(false);
    expect(ok(ResponseTicketCategoryCountsSchema, { ...categoryCounts, total: value })).toBe(false);
    expect(ok(ResponseTicketCategoryCountsSchema, { ...categoryCounts, items: [{ category, count: value }] })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, overall: { average_minutes: 1, ticket_count: value } })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: byPriority.map((i) => ({ ...i, ticket_count: value })) })).toBe(false);
  });
});

describe("average_minutes", () => {
  test.each([null, 0, 260])("accepts %p", (value) => {
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, overall: { average_minutes: value, ticket_count: 1 } })).toBe(true);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: byPriority.map((i) => ({ ...i, average_minutes: value })) })).toBe(true);
  });
  test.each([-1, 1.5])("refuses %p", (value) => {
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, overall: { average_minutes: value, ticket_count: 1 } })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: byPriority.map((i) => ({ ...i, average_minutes: value })) })).toBe(false);
  });
});

describe("fixed row counts", () => {
  test("status items refuse 6 and 8 items and an unknown status", () => {
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: statusItems.slice(0, 6) })).toBe(false);
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: [...statusItems, statusItems[0]] })).toBe(false);
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: statusItems.map((i, n) => (n === 0 ? { ...i, status: "unknown" } : i)) })).toBe(false);
  });
  test("status answer refuses a null status", () => {
    expect(ok(ResponseTicketStatusCountsSchema, { ...statusCounts, items: statusItems.map((i, n) => (n === 0 ? { ...i, status: null } : i)) })).toBe(false);
  });
  test("priority items refuse 3 and 5 items and accept a null priority", () => {
    expect(ok(ResponseTicketPriorityCountsSchema, { ...priorityCounts, items: priorityItems.slice(0, 3) })).toBe(false);
    expect(ok(ResponseTicketPriorityCountsSchema, { ...priorityCounts, items: [...priorityItems, priorityItems[0]] })).toBe(false);
    expect(priorityItems.some((i) => i.priority === null)).toBe(true);
    expect(ok(ResponseTicketPriorityCountsSchema, priorityCounts)).toBe(true);
  });
  test("by_priority refuses 2 and 4 items and a null priority", () => {
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: byPriority.slice(0, 2) })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: [...byPriority, byPriority[0]] })).toBe(false);
    expect(ok(ResponseTicketResolutionTimeSchema, { ...resolutionTime, by_priority: byPriority.map((i, n) => (n === 0 ? { ...i, priority: null } : i)) })).toBe(false);
  });
});
