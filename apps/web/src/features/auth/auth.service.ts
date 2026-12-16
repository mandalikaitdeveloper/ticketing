// app/src/features/auth/auth.service.ts
import { ApiClientError, type ApiEnvelope } from "@/lib/api";
import { backendOrigin, forwardedCookieHeader } from "@/lib/ssr";
import type { ResponseRefreshDTO } from "@ticketing/shared/auth/auth.schema";
import type { ResponseLogoutDTO } from "./auth.schema";

// Client (dev): VITE_API_URL="" → same-origin "/api/auth" via Vite proxy.
// Server: absolute backend origin (proxy is browser-only). Resolved per-call.
const authBase = () => `${backendOrigin()}/api/auth`;

interface RequestOptions extends Omit<RequestInit, "body"> {
  json?: unknown;
}

async function authFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { json, headers, ...init } = options;
  const cookie = forwardedCookieHeader();

  const res = await fetch(`${authBase()}${path}`, {
    ...init,
    credentials: init.credentials ?? "include",
    headers: {
      Accept: "application/json",
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });

  const payload: unknown = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload
        ? String((payload as { message: unknown }).message)
        : `Auth request gagal (${res.status})`;
    throw new ApiClientError(res.status, message, payload);
  }

  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as ApiEnvelope<T>).data;
  }
  return payload as T;
}

/**
 * Web SPA: the server reads the TICKETING-REFRESH-TOKEN cookie. Only the access token fields leave this
 * function, so a refresh token in a response body would never reach the store (FS02).
 */
export const refresh = async (): Promise<ResponseRefreshDTO> => {
  const { accessToken, accessTokenExpiresIn } = await authFetch<ResponseRefreshDTO>("/refresh", {
    method: "POST",
    json: {},
  });
  return { accessToken, accessTokenExpiresIn };
};

/** Ends the Ticketing session. The response holds the ERP end-session URL the browser must follow. */
export const logout = (): Promise<ResponseLogoutDTO> =>
  authFetch<ResponseLogoutDTO>("/logout", { method: "POST", json: {} });
