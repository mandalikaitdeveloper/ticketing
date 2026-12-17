import { createStore } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import {
  accessTokenAtom,
  clearSessionAtom,
  currentUserAtom,
  isAuthenticatedAtom,
  permissionsAtom,
  setTokensAtom,
} from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import type { ResponseRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import { makeSession } from "./session.fixture";

const tokens: ResponseRefreshDTO = {
  accessToken: "access-1",
  accessTokenExpiresIn: 60,
};

// Fresh isolated store per test — atoms are module-defined but state lives in the store.
let store: ReturnType<typeof createStore>;
beforeEach(() => {
  store = createStore();
});

describe("auth.store", () => {
  it("starts unauthenticated with no token or user", () => {
    expect(store.get(accessTokenAtom)).toBeNull();
    expect(store.get(currentUserAtom)).toBeNull();
    expect(store.get(isAuthenticatedAtom)).toBe(false);
  });

  it("setTokensAtom stores the access token and flips isAuthenticated", () => {
    store.set(setTokensAtom, tokens);

    expect(store.get(accessTokenAtom)).toBe("access-1");
    expect(store.get(isAuthenticatedAtom)).toBe(true);
  });

  it("setTokensAtom rotates the access token but keeps the user", () => {
    store.set(currentUserAtom, makeSession());
    store.set(setTokensAtom, tokens);
    store.set(setTokensAtom, { ...tokens, accessToken: "access-2" });

    expect(store.get(accessTokenAtom)).toBe("access-2");
    expect(store.get(currentUserAtom)).toEqual(makeSession());
  });

  it("permissionsAtom is empty without a user", () => {
    expect(store.get(permissionsAtom)).toEqual([]);
  });

  it("permissionsAtom holds the session keys of a plain account", () => {
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.ticketReadOwn] }));
    expect(store.get(permissionsAtom)).toEqual([PERMISSIONS.ticketing.ticketReadOwn]);
  });

  it("permissionsAtom adds every non-actor key and no actor key for an is_system account (BR8, AC16)", () => {
    store.set(currentUserAtom, makeSession({ is_system: true, permissions: [] }));
    const keys = store.get(permissionsAtom);
    expect(keys).toContain(PERMISSIONS.ticketing.ticketAssign);
    expect(keys).not.toContain(PERMISSIONS.ticketing.ticketReadOwn);
  });

  it("clearSessionAtom wipes user and token", () => {
    store.set(currentUserAtom, makeSession());
    store.set(setTokensAtom, tokens);
    store.set(clearSessionAtom);

    expect(store.get(accessTokenAtom)).toBeNull();
    expect(store.get(currentUserAtom)).toBeNull();
    expect(store.get(isAuthenticatedAtom)).toBe(false);
  });
});
