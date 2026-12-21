/** @vitest-environment jsdom */
import { QueryClient } from "@tanstack/react-query";
import { createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSession } from "./session.fixture";

const LOGIN = "http://localhost:4000/api/auth/sso/login";
// The loop breaker has its own web-only reason: "provider_error" would blame ERP for a stopped loop.
const ERROR_PAGE = "/auth/sso-error?reason=auto_login_stopped";
const ATTEMPTS = "ticketing.sso.attempts";
const TOKENS = {
  accessToken: "access-1",
  accessTokenExpiresIn: 60,
};

let assign: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://localhost:4000");
  assign = vi.fn();
  vi.stubGlobal("location", { assign });
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Fresh modules per test: the SSO redirect keeps in-page state, like a new page load.
async function load() {
  vi.resetModules();
  const api = await import("@/lib/api");
  const authService = await import("@/features/auth/auth.service");
  const meService = await import("@/features/me/me.service");
  const { bootstrapSession } = await import("@/features/auth/auth.guard");
  const { currentUserAtom } = await import("@/features/auth/auth.store");
  return { ApiClientError: api.ApiClientError, authService, meService, bootstrapSession, currentUserAtom };
}

describe("bootstrapSession", () => {
  it("sends the browser to the SSO login with the current path when refresh gets 401 (AC11)", async () => {
    const { ApiClientError, authService, bootstrapSession } = await load();
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));
    const settled = vi.fn();

    void bootstrapSession({
      store: createStore(),
      queryClient: new QueryClient(),
      returnTo: "/activity-log?page=2",
    }).then(settled);

    await vi.waitFor(() =>
      expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Factivity-log%3Fpage%3D2`]]),
    );
    // The page is leaving: the route load must not continue and render the shell.
    expect(settled).not.toHaveBeenCalled();
  });

  it("loads the session identity into the store and resets the loop counter when refresh succeeds", async () => {
    const { authService, meService, bootstrapSession, currentUserAtom } = await load();
    window.sessionStorage.setItem(ATTEMPTS, JSON.stringify([Date.now()]));
    vi.spyOn(authService, "refresh").mockResolvedValue(TOKENS);
    const getSession = vi.spyOn(meService, "getSession").mockResolvedValue(makeSession());
    const store = createStore();

    await bootstrapSession({ store, queryClient: new QueryClient(), returnTo: "/" });

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(store.get(currentUserAtom)).toEqual(makeSession());
    expect(assign).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(ATTEMPTS)).toBeNull();
  });

  it("starts a new SSO login when the identity request gets 401", async () => {
    const { ApiClientError, authService, meService, bootstrapSession, currentUserAtom } = await load();
    vi.spyOn(authService, "refresh").mockResolvedValue(TOKENS);
    vi.spyOn(meService, "getSession").mockRejectedValue(new ApiClientError(401, "Unauthorized"));
    const store = createStore();
    store.set(currentUserAtom, makeSession());

    void bootstrapSession({ store, queryClient: new QueryClient(), returnTo: "/me" });

    await vi.waitFor(() => expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Fme`]]));
    expect(store.get(currentUserAtom)).toBeNull();
  });

  it("goes to the SSO error page, not the SSO login, after 2 attempts in 30 s (loop breaker)", async () => {
    const { ApiClientError, authService, bootstrapSession } = await load();
    const now = Date.now();
    window.sessionStorage.setItem(ATTEMPTS, JSON.stringify([now - 20_000, now - 10_000]));
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));

    void bootstrapSession({ store: createStore(), queryClient: new QueryClient(), returnTo: "/" });

    await vi.waitFor(() => expect(assign.mock.calls).toEqual([[ERROR_PAGE]]));
    expect(window.sessionStorage.getItem(ATTEMPTS)).toBeNull();
  });

  it("rethrows a 429 from refresh without leaving the page", async () => {
    const { ApiClientError, authService, bootstrapSession } = await load();
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(429, "Too many requests"));

    const err = await bootstrapSession({
      store: createStore(),
      queryClient: new QueryClient(),
      returnTo: "/",
    }).catch((e: unknown) => e);

    expect((err as { status: number }).status).toBe(429);
    expect(assign).not.toHaveBeenCalled();
  });

  it("rethrows an identity failure that is not a 401", async () => {
    const { ApiClientError, authService, meService, bootstrapSession } = await load();
    vi.spyOn(authService, "refresh").mockResolvedValue(TOKENS);
    vi.spyOn(meService, "getSession").mockRejectedValue(new ApiClientError(500, "Boom"));

    const err = await bootstrapSession({
      store: createStore(),
      queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      returnTo: "/",
    }).catch((e: unknown) => e);

    expect((err as { status: number }).status).toBe(500);
  });
});
