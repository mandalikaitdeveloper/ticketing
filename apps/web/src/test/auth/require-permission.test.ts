// @vitest-environment jsdom
import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { requirePermission } from "@/features/auth/require-permission";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "./session.fixture";

describe("requirePermission", () => {
  it("does nothing when no user is loaded yet (bootstrap race)", () => {
    const store = createStore();
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).not.toThrow();
  });

  it("passes when the user holds the required permission", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.integrationRead] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).not.toThrow();
  });

  it("passes when the user holds at least one of an array of required permissions", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.activityLogRead] }));
    expect(() =>
      requirePermission(store, [PERMISSIONS.ticketing.integrationRead, PERMISSIONS.ticketing.activityLogRead]),
    ).not.toThrow();
  });

  it("redirects when the user lacks the required permission", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).toThrow();
  });

  it("gives the wildcard string no bypass", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: ["*"] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).toThrow();
  });

  it("passes an is_system account on a non-actor key", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ is_system: true, permissions: [] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).not.toThrow();
  });

  it("redirects an is_system account on an actor key it does not hold (BR8)", () => {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ is_system: true, permissions: [] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.ticketReadOwn)).toThrow();
  });
});
