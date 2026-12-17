import { describe, expect, it } from "vitest";
import { homeFor } from "@/features/auth/home-page";
import { PERMISSIONS } from "@/shared/permissions";

const K = PERMISSIONS.ticketing;

// ui.md → Home page by keys (BR12, AC16, AC17). The first matching row decides.
describe("homeFor", () => {
  it("sends a person with ticket:read-all to Penugasan tiket, before every other key", () => {
    const home = homeFor([K.ticketReadOwn, K.ticketReadAssigned, K.ticketReadAll]);
    expect(home).toEqual({ kind: "assignments", path: "/ticket/assignment" });
  });

  // Antrean saya (S6) has no route on this branch: the kind stays, the path is null until S6 adds the route.
  it("sends a person with ticket:read-assigned (no read-all) to Antrean saya, which has no route yet", () => {
    expect(homeFor([K.ticketReadOwn, K.ticketReadAssigned])).toEqual({ kind: "worklist", path: null });
  });

  it("sends a person with only ticket:read-own to Tiket saya", () => {
    expect(homeFor([K.ticketCreate, K.ticketReadOwn])).toEqual({ kind: "mine", path: "/ticket" });
  });

  it("sends a person with another Ticketing key to the dashboard", () => {
    expect(homeFor([K.holidayRead])).toEqual({ kind: "dashboard", path: "/" });
  });

  it("sends an is_system account without a key to the dashboard", () => {
    expect(homeFor([], true)).toEqual({ kind: "dashboard", path: "/" });
  });

  it("denies a person without a Ticketing key (AC17)", () => {
    expect(homeFor([])).toEqual({ kind: "denied", path: null });
  });

  it("ignores a key outside the Ticketing prefix", () => {
    expect(homeFor(["erp:something:read"])).toEqual({ kind: "denied", path: null });
  });
});
