# Auth Files — Source

Excerpts of the real files. Read the full file before you change it. Every file here is a
"Frontend wiring" or auth file with one writer per plan (flow §6.3).

Ticketing has no local login. ERP-FLAMBOYAN is the only login (ADR 0007). The files below start the
SSO login, keep the session, and gate the UI.

## `apps/web/src/features/auth/auth.store.ts` — atoms

```ts
export const accessTokenAtom = atom<string | null>(null);
export const accessTokenExpiresAtAtom = atom<number | null>(null); // epoch ms
export const currentUserAtom = atom<ResponseMeSessionDTO | null>(null);
export const isAuthenticatedAtom = atom((get) => !!get(accessTokenAtom));
export const permissionsAtom = atom((get) => get(currentUserAtom)?.permissions ?? []);

export const isSuperAdminAtom = atom((get) => {
  const user = get(currentUserAtom);
  if (!user) return false;
  return user.is_system || user.permissions.includes(WILDCARD_PERMISSION);
});
// setTokensAtom (after refresh), clearSessionAtom (logout, failed 401)
```

- `ResponseMeSessionDTO` comes from `@ticketing/shared/me/me.schema`: `sub`, `email`, `name`,
  `is_system`, `division`, `position`, `permissions`, `erp_profile_url`. It is a snapshot of the
  ERP ID token claims. `auth.schema.ts` only re-exports types from `@ticketing/shared`.
- There is no `setSessionAtom`: the session identity comes from `GET /api/app/me`, and
  `bootstrapSession` writes it to `currentUserAtom`.

## `apps/web/src/features/auth/auth.sso.ts` — SSO login, loop breaker, end session

```ts
const SSO_LOGIN_PATH = "/api/auth/sso/login"; // a browser navigation, not an apiFetch call
const ATTEMPTS_KEY = "ticketing.sso.attempts";      // time stamps only (FS02)
const ATTEMPT_WINDOW_MS = 30_000;
const MAX_ATTEMPTS = 2;

export function ssoLoginUrl(returnTo?: string | null): string;  // drops an unsafe return_to
export function startSsoLogin(returnTo?: string | null): void;  // window.location.assign
export function currentReturnTo(): string;                      // path + query of this page
export function autoSsoLogin(returnTo?: string | null): void;   // loop breaker
export function redirectToSsoLogin(returnTo?: string | null): Promise<never>; // never settles
export function goToEndSession(endSessionUrl: string): void;    // hidden form POST
export function clearSsoAttempts(): void;
```

- `isSafeReturnTo` (FS04) accepts a same-origin relative path only. It rejects `//host`,
  a backslash, control characters, and `/auth/*`.
- `autoSsoLogin` allows 2 attempts in 30 s, then goes to `/auth/sso-error?reason=provider_error`
  and resets the count. When `sessionStorage` cannot be read or written, it goes to the error
  page too, because the loop cannot stop. One page navigates once: parallel 401 responses count
  as one attempt.
- `goToEndSession` posts a hidden form to the `end_session_url` of the logout response, so the
  `id_token_hint` never sits in a URL (FS02). An URL that is not http(s) goes to
  `/auth/signed-out`.

## `apps/web/src/features/auth/auth.service.ts` — `/api/auth/*`

`authFetch` is a small fetch for the auth endpoints. It does not use `apiFetch`, because a
refresh must not trigger another refresh.

```ts
const authBase = () => `${backendOrigin()}/api/auth`;

/** The server reads the TICKETING-REFRESH-TOKEN cookie. Only the access token fields leave this function. */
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
```

`ResponseRefreshDTO` comes from `@ticketing/shared/auth/auth.schema`. The service has no `login` and no
`me`; the identity comes from `meQueries.session()` (`features/me/me.queries.ts`). The API sets
the cookie with `httpOnly: true`, `sameSite: "Strict"`, `path: "/api/auth"`, and `secure` in
production (`apps/api/src/modules/auth/`). The cookie name is `REFRESH_COOKIE_NAME` (default
`TICKETING-REFRESH-TOKEN`).

## `apps/web/src/features/auth/auth.bridge.ts` — wire auth into `apiFetch`

`@/lib/api` never imports `features/`. The bridge injects the store instead. `getRouter()`
calls `registerAuthBridge()` once (idempotent).

```ts
setAuthBridge({
  getToken: () => jotaiStore.get(accessTokenAtom),
  refresh: async () => {
    try {
      const tokens = await dedupRefresh(() => authService.refresh());
      jotaiStore.set(setTokensAtom, tokens);
    } catch (err) {
      // 401: the Ticketing session ended or passed its 12 h limit. A 429 is not a logout.
      if (err instanceof ApiClientError && err.status === 401) {
        jotaiStore.set(clearSessionAtom);
        autoSsoLogin(currentReturnTo());
      }
      throw err;
    }
  },
  onAuthFail: () => jotaiStore.set(clearSessionAtom),
});
```

There is no `onAccountInactive`: Ticketing has no local account status. ERP ends the session of a
suspended person (back-channel logout), and the next refresh answers 401.

## `apps/web/src/features/auth/auth.guard.ts` — `resolveAuthToken` and `bootstrapSession`

```ts
export async function resolveAuthToken(store: Store): Promise<string | null> {
  if (!isServer) {
    const existing = store.get(accessTokenAtom);
    if (existing) return existing;
  }
  try {
    const tokens = await dedupRefresh(() => authService.refresh());
    if (!isServer) store.set(setTokensAtom, tokens); // never persist on the server (FA07)
    return tokens.accessToken;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 429) throw err; // rate limit ≠ no session
    return null;
  }
}

export async function bootstrapSession({ store, queryClient, returnTo }: BootstrapSessionInput) {
  if (isServer) return; // the shell is ssr: false; the client runs the guard on hydration
  const token = await resolveAuthToken(store);
  if (!token) return redirectToSsoLogin(returnTo);
  try {
    const session = await queryClient.query({ ...meQueries.session(), staleTime: "static" });
    store.set(currentUserAtom, session); // without this a reload hides every gated surface
    clearSsoAttempts();
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      store.set(clearSessionAtom);
      return redirectToSsoLogin(returnTo);
    }
    throw err;
  }
}
```

A 429 from refresh is rethrown (FS08). No token, or a 401 from the identity call, starts the SSO
login with `returnTo`. The returned promise never settles, so the shell does not render.

## `apps/web/src/features/auth/auth.refresh-lock.ts` — `dedupRefresh`

A per-tab in-flight promise. N concurrent 401s send one `/api/auth/refresh`. On the server it
runs each call on its own, because a shared promise would leak one user's tokens to another.

## `apps/web/src/app/(application)/route.tsx` — shell guard

```tsx
export const Route = createFileRoute("/(application)")({
  ssr: false, // the TICKETING-REFRESH-TOKEN cookie (path /api/auth) does not reach page requests
  beforeLoad: ({ context, location }) =>
    bootstrapSession({ store: context.store, queryClient: context.queryClient, returnTo: location.href }),
  component: AppLayout,
});
```

## `apps/web/src/app/(auth)/auth/` — public result pages

| File | Shows |
|---|---|
| `signed-out.tsx` | The message after a logout; a "Masuk lagi" button starts the SSO login |
| `sso-error.tsx` | A refused or failed login (`reason` query value); a "Coba lagi" button starts the SSO login |

The pages render `SignedOutPage` and `SsoErrorPage` from `features/auth/components/`. They show
only a known `reason` value. There is no `/login` route: the router answers with the not-found
page. `isSafeReturnTo` rejects `/auth/*`, so a login never returns to a result page.

## `apps/web/src/features/auth/use.auth.ts` — hooks

- `useActionAuth()` — ACTION `refresh` (a 401 clears the session and calls `autoSsoLogin`; a
  429 or a network error keeps the session, FS08) and `logout` (`onSuccess`: clear the session,
  remove the `[ME_KEY]` queries, `clearSsoAttempts`, `goToEndSession(end_session_url)`; `onError`:
  keep the session and show "Gagal keluar. Coba lagi.").
- `useAuthQuery()` — wrapper: `user`, `isAuthenticated`, `isLoading`, `isError`, `error`.
  It reads `meQueries.session()`.
- There is no `useFormAuth`: no login form exists.

## `apps/web/src/features/auth/require-permission.ts` — route guard

```ts
export function requirePermission(store: Store, keys: PermissionKey | PermissionKey[], options: RequirePermissionOptions = {}): void {
  if (isServer) return;                       // shell is ssr: false; the client re-runs the guard
  const user = store.get(currentUserAtom);
  if (!user) return;                          // bootstrap race: the identity is not loaded yet
  if (store.get(isSuperAdminAtom)) return;    // one bypass source
  const required = Array.isArray(keys) ? keys : [keys];
  if (required.some((k) => user.permissions.includes(k))) return;
  throw redirect({ to: options.redirectTo ?? "/" });
}
```

Use it in each gated route, after the shell guard
(`apps/web/src/app/(application)/activity-log/index.tsx`):

```tsx
export const Route = createFileRoute("/(application)/activity-log/")({
  beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.activityLogRead),
  // validateSearch, loaderDeps, loader, component — frontend-route
});
```

An array means any-of. A user without the key lands on `/`. That is a missing permission, not
a broken route.

## `apps/web/src/features/auth/use.permissions.ts` and `apps/web/src/components/auth/can.tsx`

`usePermissions()` reads `permissionsAtom` and `isSuperAdminAtom` and returns a memoized
`{ perms, isSuperAdmin, has, hasAny, hasAll }`. A super-admin passes every check.

```tsx
<Can perm={PERMISSIONS.ticketing.integrationManage}>
  <Button size="sm" onClick={openCreate}>Tambah Client</Button>
</Can>
<Can anyOf={[PERMISSIONS.ticketing.integrationRead, PERMISSIONS.ticketing.integrationManage]}>…</Can>
```

`<Can>` props: `perm` (one key), `anyOf`, `allOf`, `fallback` (default nothing). All given
constraints must pass. Use `usePermissions()` directly when a value, not a subtree, depends on
the permission. Hide controls the user can never use; do not render a disabled button for a
missing permission.

## `apps/web/src/components/layout/sidebar.config.ts` — navigation gating

```ts
{ title: "Log Aktivitas", url: "/activity-log", icon: History, perm: PERMISSIONS.ticketing.activityLogRead },
```

- `perm`: one key, or an array (any-of). `allOf`: every listed key, on top of `perm`.
- An item without `perm` always shows (the Dashboard).
- `filterSidebarGroups(groups, can)` drops denied items, prunes empty branches and orphan
  labels, and drops empty groups. `sidebar-nav.tsx` passes `hasAny` from `usePermissions()`.
