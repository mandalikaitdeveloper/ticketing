import { createStore } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import {
  accessTokenAtom,
  clearSessionAtom,
  currentUserAtom,
  isAuthenticatedAtom,
  isSuperAdminAtom,
  setTokensAtom,
} from "@/features/auth/auth.store";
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

  it("isSuperAdminAtom is true for an is_system account regardless of permissions (AC16)", () => {
    store.set(currentUserAtom, makeSession({ is_system: true, permissions: [] }));
    expect(store.get(isSuperAdminAtom)).toBe(true);
  });

  it("isSuperAdminAtom is true for the wildcard permission", () => {
    store.set(currentUserAtom, makeSession({ permissions: ["*"] }));
    expect(store.get(isSuperAdminAtom)).toBe(true);
  });

  it("isSuperAdminAtom stays false for a plain account", () => {
    store.set(currentUserAtom, makeSession());
    expect(store.get(isSuperAdminAtom)).toBe(false);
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
