import { describe, expect, test } from "bun:test";
import { effectiveKeys } from "../rbac/scope.js";
import { canOpenTicketDetail } from "./ticket-access.js";

const VIEWER = "viewer-1";
const OTHER = "other-1";
const OWN = ["ticketing:ticket:read-own"];
const ASSIGNED = ["ticketing:ticket:read-assigned"];
const ALL = ["ticketing:ticket:read-all"];

describe("canOpenTicketDetail", () => {
  test("read-own opens an own ticket", () => {
    expect(canOpenTicketDetail(OWN, VIEWER, { requester_id: VIEWER, assignee_id: OTHER })).toBe(true);
  });
  test("read-own does not open another ticket", () => {
    expect(canOpenTicketDetail(OWN, VIEWER, { requester_id: OTHER, assignee_id: VIEWER })).toBe(false);
  });
  test("read-all opens any ticket", () => {
    expect(canOpenTicketDetail(ALL, VIEWER, { requester_id: OTHER, assignee_id: null })).toBe(true);
  });
  test("read-assigned opens a ticket assigned to self", () => {
    expect(canOpenTicketDetail(ASSIGNED, VIEWER, { requester_id: OTHER, assignee_id: VIEWER })).toBe(true);
  });
  test("read-assigned does not open a ticket of another assignee", () => {
    expect(canOpenTicketDetail(ASSIGNED, VIEWER, { requester_id: OTHER, assignee_id: OTHER })).toBe(false);
  });
  test("read-assigned does not open an unassigned ticket, even as requester", () => {
    expect(canOpenTicketDetail(ASSIGNED, VIEWER, { requester_id: VIEWER, assignee_id: null })).toBe(false);
  });
  test("read-own and read-assigned together open both kinds (AC4)", () => {
    const keys = [...OWN, ...ASSIGNED];
    expect(canOpenTicketDetail(keys, VIEWER, { requester_id: VIEWER, assignee_id: null })).toBe(true);
    expect(canOpenTicketDetail(keys, VIEWER, { requester_id: OTHER, assignee_id: VIEWER })).toBe(true);
    expect(canOpenTicketDetail(keys, VIEWER, { requester_id: OTHER, assignee_id: OTHER })).toBe(false);
  });
  test("no key opens nothing", () => {
    expect(canOpenTicketDetail([], VIEWER, { requester_id: VIEWER, assignee_id: VIEWER })).toBe(false);
  });
  test("an is_system account without a key opens any ticket through read-all (AC10)", () => {
    const keys = effectiveKeys({ is_system: true, keys: [] });
    expect(canOpenTicketDetail(keys, VIEWER, { requester_id: OTHER, assignee_id: null })).toBe(true);
  });
});
