import { QueryClient } from "@tanstack/react-query";
import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { bootstrapSession, resolveAuthToken } from "@/features/auth/auth.guard";
import { currentUserAtom } from "@/features/auth/auth.store";
import * as authService from "@/features/auth/auth.service";
import * as meService from "@/features/me/me.service";
import { makeSession } from "./session.fixture";

const TOKENS = {
  accessToken: "access-1",
  accessTokenExpiresIn: 60,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("resolveAuthToken", () => {
  it("rethrows a 429 from refresh instead of collapsing it to null", async () => {
    vi.spyOn(authService, "refresh").mockRejectedValue(
      new ApiClientError(429, "Too many requests"),
    );

    const err = await resolveAuthToken(createStore()).catch((e) => e);

    expect(err).toBeInstanceOf(ApiClientError);
    expect((err as ApiClientError).status).toBe(429);
  });

  it("collapses a genuine refresh failure (e.g. invalid/expired session) to null", async () => {
    vi.spyOn(authService, "refresh").mockRejectedValue(
      new ApiClientError(401, "Invalid credentials"),
    );

    await expect(resolveAuthToken(createStore())).resolves.toBeNull();
  });
});

describe("bootstrapSession on the server", () => {
  it("does nothing: no refresh, no store write, no window use (the client re-runs the guard)", async () => {
    // Node env: `window` is undefined, so any window use would throw.
    const refresh = vi.spyOn(authService, "refresh").mockResolvedValue(TOKENS);
    const getSession = vi.spyOn(meService, "getSession").mockResolvedValue(makeSession());
    const store = createStore();

    await expect(
      bootstrapSession({ store, queryClient: new QueryClient(), returnTo: "/me" }),
    ).resolves.toBeUndefined();

    expect(refresh).not.toHaveBeenCalled();
    expect(getSession).not.toHaveBeenCalled();
    expect(store.get(currentUserAtom)).toBeNull();
  });
});
