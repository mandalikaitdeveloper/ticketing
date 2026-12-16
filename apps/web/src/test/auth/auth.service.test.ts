import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import * as authService from "@/features/auth/auth.service";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// In the node test env backendOrigin() resolves to the server fallback.
const BASE = "http://localhost:4000/api/auth";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("auth.service", () => {
  it("exports no login or auth-me call", () => {
    expect(Object.keys(authService).sort()).toEqual(["logout", "refresh"]);
  });

  it("logout posts to /api/auth/logout and returns the ERP end-session URL (AC24)", async () => {
    const data = { end_session_url: "https://erp.example/api/oidc/session/end?id_token_hint=abc" };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse(200, { status: "success", data }));

    const result = await authService.logout();

    expect(result).toEqual(data);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/logout`);
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("include");
  });

  it("refresh posts to /api/auth/refresh with the cookie and an empty JSON body (F2)", async () => {
    const tokens = { accessToken: "a", accessTokenExpiresIn: 60 };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse(200, { status: "success", data: tokens }));

    const result = await authService.refresh();

    expect(result).toEqual(tokens);
    expect(fetchMock.mock.calls).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/refresh`);
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("include");
    expect(JSON.parse(String(init?.body))).toEqual({});
  });

  it("refresh drops a refresh token that a legacy response still carries (F2, FS02)", async () => {
    const legacy = { accessToken: "a", accessTokenExpiresIn: 60, refreshToken: "r", refreshTokenExpiresIn: 600 };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(200, { status: "success", data: legacy }));

    const result = await authService.refresh();

    expect(result).toEqual({ accessToken: "a", accessTokenExpiresIn: 60 });
    expect(JSON.stringify(result)).not.toContain("refreshToken");
  });

  it("throws ApiClientError with the status on a non-2xx response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(401, { success: false, message: "Unauthorized" }),
    );

    const err = await authService.refresh().catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiClientError);
    expect((err as ApiClientError).status).toBe(401);
  });
});
