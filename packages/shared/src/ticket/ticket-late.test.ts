import { describe, expect, test } from "bun:test";
import { TICKET_LATE_STATUSES, TICKET_STATUS } from "../enums.js";
import { isTicketLate } from "./ticket-late.js";

// Monday 18 Jan 2027 10:00 Asia/Jakarta.
const NOW = new Date("2027-01-18T03:00:00.000Z");
const at = (offsetMs: number): Date => new Date(NOW.getTime() + offsetMs);

describe("isTicketLate (ADR 0020 decision 3, FRM WB-08)", () => {
  test("a late status with a target one millisecond earlier than now is late", () => {
    for (const status of TICKET_LATE_STATUSES) expect(isTicketLate(status, at(-1), NOW)).toBe(true);
  });

  test("a target equal to now is not late", () => {
    for (const status of TICKET_LATE_STATUSES) expect(isTicketLate(status, at(0), NOW)).toBe(false);
  });

  test("a target later than now is not late", () => {
    for (const status of TICKET_LATE_STATUSES) expect(isTicketLate(status, at(1), NOW)).toBe(false);
  });

  test("a null target is never late", () => {
    for (const status of TICKET_LATE_STATUSES) expect(isTicketLate(status, null, NOW)).toBe(false);
  });

  test("a status outside TICKET_LATE_STATUSES is never late", () => {
    const others = TICKET_STATUS.filter((status) => !(TICKET_LATE_STATUSES as readonly string[]).includes(status));
    expect(others).toContain("waiting_requester");
    for (const status of others) expect(isTicketLate(status, at(-60_000), NOW)).toBe(false);
  });
});
