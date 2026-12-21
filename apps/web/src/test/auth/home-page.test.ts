import { describe, expect, it } from "vitest";
import { homeFor } from "@/features/auth/home-page";
import { PERMISSIONS } from "@/shared/permissions";

const K = PERMISSIONS.ticketing;

// docs/modules/dashboard/README.md → Business rules BR2–BR5. The first matching rule decides.
describe("homeFor", () => {
  it("sends a person with dashboard:read to Dasbor IT, before the ticket keys (BR2, AC2)", () => {
    expect(homeFor([K.ticketReadAll, K.dashboardRead])).toEqual({ kind: "dashboard", path: "/ticket/dashboard" });
  });

  it("sends a person with only dashboard:read to Dasbor IT (BR2, AC3)", () => {
    expect(homeFor([K.dashboardRead])).toEqual({ kind: "dashboard", path: "/ticket/dashboard" });
  });

  it("sends an is_system account without a key to Dasbor IT through the system exception (BR2, AC4)", () => {
    expect(homeFor([], true)).toEqual({ kind: "dashboard", path: "/ticket/dashboard" });
  });

  it("never sends an is_system account to a ticket page, whatever ticket keys it holds (BR2, BR6, AC12)", () => {
    // dashboard:read is a non-actor key, so effectiveKeys always adds it for is_system: the ticket guards never run.
    for (const keys of [[K.ticketReadOwn], [K.ticketReadAssigned], [K.ticketReadAll], [K.ticketReadOwn, K.ticketReadAssigned]]) {
      expect(homeFor(keys, true)).toEqual({ kind: "dashboard", path: "/ticket/dashboard" });
    }
  });

  it("sends a person with ticket:read-all and no dashboard key to Penugasan tiket (BR3, AC5)", () => {
    const home = homeFor([K.ticketReadOwn, K.ticketReadAssigned, K.ticketReadAll]);
    expect(home).toEqual({ kind: "assignments", path: "/ticket/assignment" });
  });

  it("sends a person with ticket:read-assigned (no read-all) to Antrean saya (BR3, AC6)", () => {
    expect(homeFor([K.ticketReadOwn, K.ticketReadAssigned])).toEqual({ kind: "worklist", path: "/ticket/worklist" });
  });

  it("sends a person with only ticket:read-own to Tiket saya (BR3, AC7)", () => {
    expect(homeFor([K.ticketCreate, K.ticketReadOwn])).toEqual({ kind: "mine", path: "/ticket" });
  });

  it("sends a person with another Ticketing key to the first visible destination (BR4, AC8)", () => {
    expect(homeFor([K.activityLogRead], false, "/activity-log")).toEqual({ kind: "first", path: "/activity-log" });
  });

  it("sends a person with another Ticketing key and no visible destination to Profil (BR4, AC9)", () => {
    expect(homeFor([K.notificationRead])).toEqual({ kind: "profile", path: "/me" });
  });

  it("denies a person without a Ticketing key (BR5, AC10)", () => {
    expect(homeFor([])).toEqual({ kind: "denied", path: null });
  });

  it("ignores a key outside the Ticketing prefix, even with a destination (BR5)", () => {
    expect(homeFor(["erp:something:read"], false, "/activity-log")).toEqual({ kind: "denied", path: null });
  });
});
