# Auth Tests — Patterns

Real examples: `apps/web/src/test/auth/*.test.ts(x)` and
`apps/web/src/test/layout/sidebar.permissions.test.ts`. Tests live in `src/test/<area>/` and run
in `bun run test:logic` (`*.test.ts`, `use.*.test.tsx`) or `bun run test:ui` (other `*.test.tsx`).

## Shared helpers (owned by `frontend-testing`)

`src/test/auth/session.fixture.ts` exports `makeSession(overrides)`. It returns a typed
`ResponseMeSessionDTO`. Each test builds a fresh jotai store:

```ts
import { createStore } from "jotai";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "./session.fixture";

const store = createStore();
store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.activityLogRead] }));
```

- A new `createStore()` per test. Never the app `jotaiStore` (state leaks between tests).
- `requirePermission` reads `isServer`. Files that test the client path start with
  `// @vitest-environment jsdom` (`require-permission.test.ts`). In the Node environment
  `isServer` is true and the guard returns early.

## `requirePermission` — route guard (FQ04)

```ts
// @vitest-environment jsdom
it("does nothing when no user is loaded yet (bootstrap race)", () => {
  expect(() => requirePermission(createStore(), PERMISSIONS.ticketing.activityLogRead)).not.toThrow();
});
it("passes with at least one of an array of permissions", () => {
  const store = createStore();
  store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.integrationRead] }));
  expect(() =>
    requirePermission(store, [PERMISSIONS.ticketing.activityLogRead, PERMISSIONS.ticketing.integrationRead]),
  ).not.toThrow();
});
it("redirects when the user lacks the required permission", () => {
  const store = createStore();
  store.set(currentUserAtom, makeSession({ permissions: [] }));
  expect(() => requirePermission(store, PERMISSIONS.ticketing.activityLogRead)).toThrow();
});
it("bypasses the check for a wildcard-permission super-admin", () => {
  const store = createStore();
  store.set(currentUserAtom, makeSession({ permissions: ["*"] }));
  expect(() => requirePermission(store, PERMISSIONS.ticketing.activityLogRead)).not.toThrow();
});
```

Add the `is_system: true` bypass case when you change the guard.

## Sidebar filtering

`sidebar.permissions.test.ts` builds the same predicate that `sidebar-nav.tsx` passes:

```ts
function canFrom(perms: string[], isSuperAdmin = false): PermPredicate {
  const set = new Set(perms);
  return (perm) => {
    if (isSuperAdmin) return true;
    const keys = Array.isArray(perm) ? perm : [perm];
    return keys.some((k) => set.has(k));
  };
}
```

A new gated item adds its title to the gated list of that test, so an ungated regression fails.

## Auth plumbing (files under `apps/web/src/test/auth/`)

- `auth.guard.test.ts` — `vi.spyOn(authService, "refresh")`: a 429 → `resolveAuthToken`
  rethrows; a 401 → resolves `null`. `bootstrapSession` tests: no token or an identity 401 →
  SSO login; a 429 is rethrown; the session lands in `currentUserAtom`.
- `auth.sso.test.ts` — `ssoLoginUrl` (encoded `return_to`, unsafe value dropped), `startSsoLogin`,
  `goToEndSession` (hidden form POST, no `id_token_hint` in a navigated URL), the `autoSsoLogin`
  loop breaker (2 attempts in 30 s, reset, blocked storage, one navigation per page, only time
  stamps stored).
- `auth.bridge.test.ts` — a refresh 401 starts the SSO login with the current path; a 429 does
  not; parallel 401 responses start one login.
- `auth.service.test.ts` — no `login` or `me` export; `refresh` posts the cookie request with
  an empty JSON body and drops a refresh token from the response; `logout` returns
  `end_session_url`; a non-2xx response throws `ApiClientError`.
- `use.auth.test.tsx` — `useActionAuth` refresh and logout flows.
- `auth.routes.test.ts` — no `/login` route; `/auth/signed-out` and `/auth/sso-error` exist.
- `sso-result-pages.test.tsx` — both result pages; an unknown `reason` is not rendered; the
  retry buttons start the SSO login.
- `auth.refresh-lock.test.ts` — the Node environment is the server, so `dedupRefresh` calls
  `run` once per call (no shared promise across requests).
- `auth.store.test.ts` — `setTokensAtom`, `isSuperAdminAtom` (`is_system` true, plain staff
  false), `clearSessionAtom`.

## Permission-hidden UI — component test (FQ02)

Mock `usePermissions` at the module boundary and render the real component:

```tsx
vi.mock("@/features/auth/use.permissions", () => ({
  usePermissions: () => ({
    has: (permission: string) => permissionState.permissions.has(permission),
    hasAny: (permissions: string[]) => permissions.some((p) => permissionState.permissions.has(p)),
    hasAll: (permissions: string[]) => permissions.every((p) => permissionState.permissions.has(p)),
  }),
}));
```

Then assert that the write button is absent without the key and present with it
(`screen.queryByRole("button", { name: /tambah/i })`). `<Can>` reads the same hook.

## What not to test here

- The backend 401 / 403 behavior. It belongs to `backend-testing`. Its 403 fixtures use a
  token without the key **and** `is_system: false`.
- Route files themselves: they hold no logic. Test the guard function and the sidebar config.
- The SSO redirect to a live ERP: it needs a running ERP-FLAMBOYAN. Browser evidence only after
  the user says yes (FQ06).
