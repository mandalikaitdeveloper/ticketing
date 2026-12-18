import { describe, expect, test } from "bun:test";
import { NOTIFICATION_AUDIENCE, NOTIFICATION_TYPE } from "../../enums.js";
import {
  ParamNotificationSchema,
  QueryNotificationListSchema,
  RequestNotificationSeenSchema,
  ResponseNotificationListSchema,
  ResponseNotificationSchema,
  ResponseNotificationSeenSchema,
} from "./notification.schema.js";

const at = "2026-12-16T01:00:00.000Z";
const item = {
  id: 1,
  type: "ticket_assigned",
  audience: "assignee",
  ticket: { number: 7, title: "Printer rusak" },
  staff: { id: "p1", name: "Nia" },
  priority: null,
  created_at: at,
  seen_at: null,
  read_at: null,
};
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ ...item, id: i + 1 }));

describe("enums", () => {
  test("NOTIFICATION_TYPE holds the 18 values in the Prisma order", () => {
    expect([...NOTIFICATION_TYPE]).toEqual([
      "ticket_created", "ticket_cancelled", "ticket_rejected", "ticket_assigned", "ticket_reassigned", "work_started", "info_requested",
      "requester_replied", "it_replied", "target_missed", "ticket_resolved", "ticket_reopened", "ticket_closed",
      "priority_reminder", "priority_dropped", "ticket_closed_no_response", "ticket_helper_added", "ticket_helper_removed",
    ]);
  });

  test("NOTIFICATION_AUDIENCE holds the 5 values in order", () => {
    expect([...NOTIFICATION_AUDIENCE]).toEqual(["requester", "assignee", "previous_assignee", "it_admin", "helper"]);
  });
});

describe("ResponseNotificationSchema priority (BR23)", () => {
  test("holds a ticket priority or null, and is required", () => {
    for (const priority of ["high", "medium", "low", null]) expect(ResponseNotificationSchema.safeParse({ ...item, priority }).success).toBe(true);
    expect(ResponseNotificationSchema.safeParse({ ...item, priority: "urgent" }).success).toBe(false);
    const { priority: _omitted, ...without } = item;
    expect(ResponseNotificationSchema.safeParse(without).success).toBe(false);
  });
});

describe("ResponseNotificationSchema", () => {
  test("accepts an item with a staff object", () => {
    expect(ResponseNotificationSchema.safeParse(item).success).toBe(true);
  });

  test("accepts staff null and date values for seen_at and read_at", () => {
    expect(ResponseNotificationSchema.safeParse({ ...item, staff: null, seen_at: at, read_at: at }).success).toBe(true);
  });

  test("refuses an unknown type", () => {
    expect(ResponseNotificationSchema.safeParse({ ...item, type: "ticket_exploded" }).success).toBe(false);
  });

  test("refuses a staff that is not { id, name }", () => {
    expect(ResponseNotificationSchema.safeParse({ ...item, staff: { name: "Nia" } }).success).toBe(false);
    expect(ResponseNotificationSchema.safeParse({ ...item, staff: "Nia" }).success).toBe(false);
  });

  test("names no recipient_id and no dedupe_key (H04)", () => {
    expect(Object.keys(ResponseNotificationSchema.shape)).not.toContain("recipient_id");
    expect(Object.keys(ResponseNotificationSchema.shape)).not.toContain("dedupe_key");
    expect(ResponseNotificationSchema.safeParse({ ...item, recipient_id: "p2" }).success).toBe(false);
    expect(ResponseNotificationSchema.safeParse({ ...item, dedupe_key: "k" }).success).toBe(false);
  });
});

describe("ResponseNotificationListSchema", () => {
  test("accepts 0 and 20 items, refuses 21", () => {
    expect(ResponseNotificationListSchema.safeParse({ items: [], unseen_count: 0 }).success).toBe(true);
    expect(ResponseNotificationListSchema.safeParse({ items: items(20), unseen_count: 20 }).success).toBe(true);
    expect(ResponseNotificationListSchema.safeParse({ items: items(21), unseen_count: 21 }).success).toBe(false);
  });

  test("refuses an unseen_count of -1 and 1.5", () => {
    for (const unseen_count of [-1, 1.5]) {
      expect(ResponseNotificationListSchema.safeParse({ items: [], unseen_count }).success).toBe(false);
    }
  });

  test("names no recipient_id and no dedupe_key (H04)", () => {
    expect(Object.keys(ResponseNotificationListSchema.shape)).toEqual(["items", "unseen_count"]);
  });
});

describe("QueryNotificationListSchema", () => {
  test("accepts an empty query", () => {
    expect(QueryNotificationListSchema.safeParse({}).success).toBe(true);
  });

  test("refuses any key (S22)", () => {
    for (const extra of [{ page: 1 }, { take: 5 }, { recipient_id: "p1" }]) {
      expect(QueryNotificationListSchema.safeParse(extra).success).toBe(false);
    }
  });
});

describe("RequestNotificationSeenSchema", () => {
  test("accepts a whole number of 1 or more", () => {
    expect(RequestNotificationSeenSchema.parse({ up_to_id: 5 })).toEqual({ up_to_id: 5 });
  });

  test("refuses 0, 1.5, and a string", () => {
    for (const up_to_id of [0, 1.5, "5"]) {
      expect(RequestNotificationSeenSchema.safeParse({ up_to_id }).success).toBe(false);
    }
  });

  test("refuses a missing up_to_id", () => {
    expect(RequestNotificationSeenSchema.safeParse({}).success).toBe(false);
  });

  test("refuses any other key (AB4)", () => {
    for (const extra of [{ recipient_id: "p1" }, { seen_at: at }, { ids: [1] }]) {
      expect(RequestNotificationSeenSchema.safeParse({ up_to_id: 5, ...extra }).success).toBe(false);
    }
  });
});

describe("ResponseNotificationSeenSchema", () => {
  test("accepts a whole count of 0 or more", () => {
    expect(ResponseNotificationSeenSchema.safeParse({ unseen_count: 0 }).success).toBe(true);
    expect(ResponseNotificationSeenSchema.safeParse({ unseen_count: -1 }).success).toBe(false);
  });
});

describe("ParamNotificationSchema", () => {
  test("accepts a path string of a whole number", () => {
    expect(ParamNotificationSchema.parse({ id: "12" })).toEqual({ id: 12 });
  });

  test("refuses abc, 0, and 1.5", () => {
    for (const id of ["abc", "0", "1.5"]) {
      expect(ParamNotificationSchema.safeParse({ id }).success).toBe(false);
    }
  });
});
