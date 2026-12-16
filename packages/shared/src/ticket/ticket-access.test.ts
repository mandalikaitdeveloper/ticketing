import { describe, expect, test } from "bun:test";
import { canOpenTicketDetail } from "./ticket-access.js";

const VIEWER = "viewer-1";
const OTHER = "other-1";

describe("canOpenTicketDetail", () => {
  test("Requester opens an own ticket", () => {
    expect(canOpenTicketDetail("requester", VIEWER, { requester_id: VIEWER, assignee_id: OTHER })).toBe(true);
  });
  test("Requester does not open another ticket", () => {
    expect(canOpenTicketDetail("requester", VIEWER, { requester_id: OTHER, assignee_id: VIEWER })).toBe(false);
  });
  test("IT Admin opens any ticket", () => {
    expect(canOpenTicketDetail("it_admin", VIEWER, { requester_id: OTHER, assignee_id: null })).toBe(true);
  });
  test("IT Staff opens a ticket assigned to self", () => {
    expect(canOpenTicketDetail("it_staff", VIEWER, { requester_id: OTHER, assignee_id: VIEWER })).toBe(true);
  });
  test("IT Staff does not open a ticket of another assignee", () => {
    expect(canOpenTicketDetail("it_staff", VIEWER, { requester_id: OTHER, assignee_id: OTHER })).toBe(false);
  });
  test("IT Staff does not open an unassigned ticket, even as requester", () => {
    expect(canOpenTicketDetail("it_staff", VIEWER, { requester_id: VIEWER, assignee_id: null })).toBe(false);
  });
  test("no role opens nothing", () => {
    expect(canOpenTicketDetail(null, VIEWER, { requester_id: VIEWER, assignee_id: VIEWER })).toBe(false);
  });
});
