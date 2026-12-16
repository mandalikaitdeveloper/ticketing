import { afterEach, describe, expect, it, vi } from "vitest";

const LOGIN = "http://localhost:4000/api/auth/sso/login";

// registerAuthBridge is idempotent per module instance, so each test loads fresh modules.
async function load() {
  vi.resetModules();
  const api = await import("@/lib/api");
  const authService = await import("@/features/auth/auth.service");
  const { registerAuthBridge } = await import("@/features/auth/auth.bridge");
  const setAuthBridge = vi.spyOn(api, "setAuthBridge");
  registerAuthBridge();
  return { ApiClientError: api.ApiClientError, authService, bridge: setAuthBridge.mock.calls[0][0] };
}

// The loop breaker needs a working sessionStorage; without one the SSO error page opens (FS04).
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("auth bridge", () => {
  it("starts a new SSO login with the current path when refresh gets 401 (AC26)", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign, pathname: "/activity-log", search: "?page=2" }, sessionStorage: memoryStorage() });
    const { ApiClientError, authService, bridge } = await load();
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));

    const err = await bridge.refresh().catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiClientError);
    expect(assign.mock.calls).toEqual([[`${LOGIN}?return_to=%2Factivity-log%3Fpage%3D2`]]);
  });

  it("does not start an SSO login when refresh is rate limited", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign, pathname: "/", search: "" }, sessionStorage: memoryStorage() });
    const { ApiClientError, authService, bridge } = await load();
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(429, "Too many requests"));

    const err = await bridge.refresh().catch((e: unknown) => e);

    expect((err as InstanceType<typeof ApiClientError>).status).toBe(429);
    expect(assign).not.toHaveBeenCalled();
  });

  it("starts the SSO login once for parallel 401 responses (one page, one navigation)", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign, pathname: "/", search: "" }, sessionStorage: memoryStorage() });
    const { ApiClientError, authService, bridge } = await load();
    vi.spyOn(authService, "refresh").mockRejectedValue(new ApiClientError(401, "Unauthorized"));

    await Promise.all([bridge.refresh().catch(() => {}), bridge.refresh().catch(() => {}), bridge.refresh().catch(() => {})]);

    expect(assign).toHaveBeenCalledTimes(1);
  });
});
