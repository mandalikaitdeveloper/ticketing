import type { QueryClient } from "@tanstack/react-query";
import { ApiClientError } from "@/lib/api";
import { isServer } from "@/lib/ssr";
import type { jotaiStore } from "@/lib/store";
import { meQueries } from "@/features/me/me.queries";
import * as authService from "./auth.service";
import { clearSsoAttempts, redirectToSsoLogin } from "./auth.sso";
import { dedupRefresh } from "./auth.refresh-lock";
import { accessTokenAtom, clearSessionAtom, currentUserAtom, setTokensAtom } from "./auth.store";

type Store = typeof jotaiStore;

/**
 * Resolve the current access token for a route `beforeLoad`. Reads the in-memory
 * token first; if absent (fresh SSR render or reload) it bootstraps once from the
 * httpOnly refresh cookie. Returns null when unauthenticated.
 *
 * Used by `bootstrapSession`, the guard of the protected shell. On the server the
 * in-memory token is always null and only the cookie is present.
 *
 * SECURITY — server: `jotaiStore` is a per-process singleton shared across
 * concurrent SSR requests. We must NOT persist the bootstrapped token into it on
 * the server, or one request's token would leak into another's. The token is
 * returned for the current request to use locally (e.g. `me(token)`); the client
 * re-bootstraps into its own per-tab store on hydration. Only the client persists.
 *
 * Throws `ApiClientError` (status 429) instead of collapsing to `null` when the
 * refresh endpoint is rate-limited — a 429 means "try again shortly", not "no
 * session". Callers must handle it separately from the null (unauthenticated) case,
 * or a rate-limit blip reads to the user as an unexplained logout.
 */
export async function resolveAuthToken(store: Store): Promise<string | null> {
  if (!isServer) {
    const existing = store.get(accessTokenAtom);
    if (existing) return existing;
  }

  try {
    const tokens = await dedupRefresh(() => authService.refresh());
    if (!isServer) store.set(setTokensAtom, tokens);
    return tokens.accessToken;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 429) throw err;
    return null;
  }
}

interface BootstrapSessionInput {
  store: Store;
  queryClient: QueryClient;
  /** Path and query of the page being opened; the SSO login returns the user there. */
  returnTo: string;
}

/**
 * Guard of the protected shell. Resolves the access token from the refresh cookie, then
 * loads the session identity into the store, so `<Can>`, the sidebar, and route guards
 * see the permissions on a reload or a direct URL.
 *
 * No session (refresh 401, or identity 401) → full-page navigation to the SSO login with
 * `returnTo`; the returned promise never settles, so the shell does not render while the
 * browser leaves. A 429 from refresh is rethrown: it is a "try again" and not a logout.
 */
export async function bootstrapSession({ store, queryClient, returnTo }: BootstrapSessionInput): Promise<void> {
  // Server: do nothing. `jotaiStore` is shared by all requests (FA07) and the redirect needs `window`.
  // The shell runs with `ssr: false`; the client runs this guard again on hydration.
  if (isServer) return;

  const token = await resolveAuthToken(store);
  if (!token) return redirectToSsoLogin(returnTo);

  try {
    const session = await queryClient.query({ ...meQueries.session(), staleTime: "static" });
    // Without this, `currentUserAtom` stays null after a reload and every permission-gated
    // surface (sidebar items, `<Can>`, route guards) hides from authorized users.
    store.set(currentUserAtom, session);
    clearSsoAttempts();
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      store.set(clearSessionAtom);
      return redirectToSsoLogin(returnTo);
    }
    throw err;
  }
}
