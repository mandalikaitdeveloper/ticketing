import { describe, expect, test } from "bun:test";
import { TICKET_LATE_STATUSES, TICKET_STATUS } from "../../enums.js";
import {
  QueryTicketDashboardSchema,
  ResponseTicketDashboardFirstResponseSchema,
  ResponseTicketDashboardLateSchema,
  ResponseTicketDashboardWorkloadSchema,
} from "./dashboard.schema.js";

const GENERATED_AT = "2027-01-18T03:00:00.000Z";
const person = { id: "6f1c1f0e-0000-4000-8000-000000000001", name: "Budi" };
const lateItem = {
  number: 101,
  title: "Printer macet",
  target_at: "2027-01-18T01:00:00.000Z",
  late_minutes: 120,
  assignee: person,
};
const late = { count: 1, items: [lateItem], generated_at: GENERATED_AT };
const workload = {
  items: [{ person, is_it_staff: true, open_count: 3, late_count: 1 }],
  generated_at: GENERATED_AT,
};
const firstResponse = {
  average_minutes: 195,
  ticket_count: 4,
  period_start: "2026-12-19T03:00:00.000Z",
  generated_at: GENERATED_AT,
};

describe("QueryTicketDashboardSchema (AB2)", () => {
  test("accepts an empty query", () => {
    expect(QueryTicketDashboardSchema.safeParse({}).success).toBe(true);
  });

  test("refuses scope, take, and assignee_id", () => {
    for (const query of [{ scope: "all" }, { take: "10000" }, { assignee_id: "x" }]) {
      expect(QueryTicketDashboardSchema.safeParse(query).success).toBe(false);
    }
  });
});

describe("answer schemas parse a valid sample", () => {
  test("late, workload, and first-response", () => {
    expect(ResponseTicketDashboardLateSchema.safeParse(late).success).toBe(true);
    expect(ResponseTicketDashboardWorkloadSchema.safeParse(workload).success).toBe(true);
    expect(ResponseTicketDashboardFirstResponseSchema.safeParse(firstResponse).success).toBe(true);
  });
});

describe("answer schemas are strict (AB3, BR13)", () => {
  const extras = ["email", "sub", "requester", "description", "priority"];

  test("the top level refuses an extra key", () => {
    for (const key of extras) {
      expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, [key]: "x" }).success).toBe(false);
      expect(ResponseTicketDashboardWorkloadSchema.safeParse({ ...workload, [key]: "x" }).success).toBe(false);
      expect(ResponseTicketDashboardFirstResponseSchema.safeParse({ ...firstResponse, [key]: "x" }).success).toBe(false);
    }
  });

  test("nested objects refuse an extra key", () => {
    for (const key of extras) {
      expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, items: [{ ...lateItem, [key]: "x" }] }).success).toBe(false);
      expect(
        ResponseTicketDashboardLateSchema.safeParse({ ...late, items: [{ ...lateItem, assignee: { ...person, [key]: "x" } }] }).success,
      ).toBe(false);
      expect(
        ResponseTicketDashboardWorkloadSchema.safeParse({ ...workload, items: [{ ...workload.items[0], [key]: "x" }] }).success,
      ).toBe(false);
      expect(
        ResponseTicketDashboardWorkloadSchema.safeParse({
          ...workload,
          items: [{ ...workload.items[0], person: { ...person, [key]: "x" } }],
        }).success,
      ).toBe(false);
    }
  });
});

describe("late item number", () => {
  test("is the ticket number as a whole number of 1 or more, as in ResponseTicketSchema", () => {
    for (const number of ["TKT-101", "101", 0, 1.5]) {
      const parsed = ResponseTicketDashboardLateSchema.safeParse({ ...late, items: [{ ...lateItem, number }] });
      expect(parsed.success).toBe(false);
    }
    expect(ResponseTicketDashboardLateSchema.safeParse(late).success).toBe(true);
  });
});

describe("whole numbers from 0", () => {
  test("average_minutes accepts null, 0, and 195; refuses -1 and 1.5", () => {
    for (const ok of [null, 0, 195]) {
      expect(ResponseTicketDashboardFirstResponseSchema.safeParse({ ...firstResponse, average_minutes: ok }).success).toBe(true);
    }
    for (const bad of [-1, 1.5]) {
      expect(ResponseTicketDashboardFirstResponseSchema.safeParse({ ...firstResponse, average_minutes: bad }).success).toBe(false);
    }
  });

  test("late_minutes, count, open_count, late_count, and ticket_count refuse -1 and 1.5", () => {
    for (const bad of [-1, 1.5]) {
      expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, items: [{ ...lateItem, late_minutes: bad }] }).success).toBe(false);
      expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, count: bad }).success).toBe(false);
      expect(
        ResponseTicketDashboardWorkloadSchema.safeParse({ ...workload, items: [{ ...workload.items[0], open_count: bad }] }).success,
      ).toBe(false);
      expect(
        ResponseTicketDashboardWorkloadSchema.safeParse({ ...workload, items: [{ ...workload.items[0], late_count: bad }] }).success,
      ).toBe(false);
      expect(ResponseTicketDashboardFirstResponseSchema.safeParse({ ...firstResponse, ticket_count: bad }).success).toBe(false);
    }
  });

  test("accepts 0 for each count", () => {
    expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, count: 0, items: [{ ...lateItem, late_minutes: 0 }] }).success).toBe(true);
    expect(ResponseTicketDashboardFirstResponseSchema.safeParse({ ...firstResponse, ticket_count: 0, average_minutes: null }).success).toBe(true);
  });
});

describe("late answer bound (BR4)", () => {
  test("accepts 0 and 5 items, refuses a sixth", () => {
    const items = (n: number) => Array.from({ length: n }, () => lateItem);
    expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, count: 0, items: [] }).success).toBe(true);
    expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, count: 5, items: items(5) }).success).toBe(true);
    expect(ResponseTicketDashboardLateSchema.safeParse({ ...late, count: 6, items: items(6) }).success).toBe(false);
  });
});

describe("TICKET_LATE_STATUSES (BR3)", () => {
  test("holds new and in_progress, all in TICKET_STATUS", () => {
    expect([...TICKET_LATE_STATUSES]).toEqual(["new", "in_progress"]);
    for (const status of TICKET_LATE_STATUSES) expect(TICKET_STATUS).toContain(status);
  });
});
