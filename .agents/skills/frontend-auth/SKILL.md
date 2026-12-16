---
name: frontend-auth
description: 'Authentication and permission gating in apps/web (TanStack Start): PASETO access token in memory (jotai accessTokenAtom), httpOnly TICKETING-REFRESH-TOKEN cookie with silent bootstrap (resolveAuthToken), the auth bridge into apiFetch, the (application) shell guard (ssr false, /me bootstrap), requirePermission in route beforeLoad, <Can> and usePermissions for buttons, sidebar perm gating, the is_system / wildcard / super-admin bypass, the SSO redirect with `return_to`, logout, and RBAC tests. Use when a route, button, or menu depends on a permission, a new permission key appears, or the user says "halaman ini hanya untuk admin", "sembunyikan tombol kalau tidak punya akses", "kenapa 403", "redirect ke SSO", "logout", "menu tidak muncul", "superadmin bisa tapi staff tidak".'
---

# Frontend — Authentication and Authorization

One permission model, enforced twice. The backend `requirePerm` on every route is the security
boundary (`backend-auth`; S01 exceptions: `me/`, SSO protocol). The frontend hides what the user cannot do (UX). Both read the same
registry in `packages/shared/src/rbac/permissions.ts` (FS01).

Code for every file: `references/files.md`. Test patterns: `references/tests.md`.

Ticketing has no BFF and no server session. The browser holds the access token in memory and calls
the API with `Authorization: Bearer` (`frontend-api-client`). Ticketing has no tenant model; the
organization boundary is an open decision in `AGENTS.md`.

## Fixed design

```
No session: the browser goes to GET /api/auth/sso/login?return_to=<path> (full page navigation)
  API redirects to ERP login → ERP redirects to /api/auth/sso/callback
  callback sets the TICKETING-REFRESH-TOKEN cookie (httpOnly) and redirects to return_to
Reload / direct URL:
  (application)/route.tsx beforeLoad (ssr: false) → bootstrapSession
    resolveAuthToken → POST /api/auth/refresh with the cookie → token (client store only)
    no token → autoSsoLogin(return_to): the loop breaker allows 2 attempts in 30 s, then /auth/sso-error
    GET /api/app/me → currentUserAtom (permissions, is_system, role)
Each request: apiFetch → Bearer token from the auth bridge; 401 → refresh once → retry
Logout: POST /api/auth/logout → end_session_url → hidden form POST to ERP → /auth/signed-out
UI gating (UX only): route requirePermission · <Can> · sidebar perm
Backend: authenticate (token + live session) → requirePerm("ticketing:module:action")  ← the real boundary
```

- **Tokens (FS02).** The access token lives only in `accessTokenAtom`. A reload clears it. The
  refresh token lives only in the httpOnly `TICKETING-REFRESH-TOKEN` cookie (`SameSite=Strict`, path
  `/api/auth`). Never `localStorage`, `sessionStorage`, a URL, or a log. Do not build a new
  persistence layer to "survive F5"; `resolveAuthToken` already does it.
- **SSR (FA07).** `jotaiStore` is one instance per process. On the server, `resolveAuthToken`
  returns the token for the current request and never writes it into the store. The protected
  shell runs with `ssr: false`, because the refresh cookie path does not reach page requests.
- **One refresh at a time.** `dedupRefresh` (`auth.refresh-lock.ts`) makes N concurrent 401s in
  one tab send one refresh. On the server it runs each refresh on its own.
- **429 is not a logout (FS08).** A rate-limited refresh rethrows `ApiClientError` 429. The shell
  does not start the SSO login: a 429 means "try again", not "no session".
- **Ended session.** A 401 from refresh or `/api/app/me` clears the session and starts the SSO
  login with `return_to`. ERP ends the sessions of a suspended person (back-channel logout), and
  `authenticate` answers 401 on the next request.
- **Permission keys** come from `PERMISSIONS` (`@/shared/permissions`, re-exported from
  `@ticketing/shared/rbac/permissions`). Format `module:feature:action`. `PermissionKey` rejects a raw
  string, so a typo is a type error.
- **One bypass source.** `isSuperAdminAtom` is true for `is_system === true` or the wildcard `*`
  permission. The route guard, `<Can>`, and the sidebar all read it. Never re-derive the bypass
  inline.

## is_system semantics

| Context | Behavior |
|---|---|
| Backend `requirePerm` | An `is_system: true` claim skips the key check |
| Frontend `isSuperAdminAtom` | `is_system === true`, or the `*` permission |
| Source of the claim | The ERP ID token (`is_system`, `app_permissions`). Ticketing stores no position, role, or account (ADR 0007) |

## Files

| File | Owns |
|---|---|
| `src/features/auth/auth.store.ts` | `accessTokenAtom`, `currentUserAtom`, `permissionsAtom`, `isSuperAdminAtom`, `setTokensAtom`, `clearSessionAtom` |
| `src/features/auth/auth.service.ts` | `authFetch` for `/api/auth/*`: `refresh` (`ResponseRefreshDTO`), `logout` |
| `src/features/auth/auth.bridge.ts` | `registerAuthBridge()`: wires the store into `apiFetch` (called in `getRouter`) |
| `src/features/auth/auth.guard.ts` | `resolveAuthToken(store)`, `bootstrapSession` |
| `src/features/auth/auth.refresh-lock.ts` | `dedupRefresh` |
| `src/features/me/me.queries.ts` | `meQueries.session()`: the identity of the session (`GET /api/app/me`) |
| `src/features/auth/use.auth.ts` | `useActionAuth` (refresh, logout), `useAuthQuery` |
| `src/features/auth/use.permissions.ts` | `usePermissions()` → `has`, `hasAny`, `hasAll`, `isSuperAdmin` |
| `src/features/auth/require-permission.ts` | `requirePermission(store, keys, { redirectTo })` for `beforeLoad` |
| `src/components/auth/can.tsx` | `<Can perm anyOf allOf fallback>` |
| `src/components/layout/sidebar.config.ts` | `SIDEBAR_GROUPS` with `perm` / `allOf`, `filterSidebarGroups` |
| `src/shared/permissions.ts` | `PERMISSIONS`, `PermissionKey`, `WILDCARD_PERMISSION` |
| `src/app/(application)/route.tsx` | Shell guard: `bootstrapSession` and the `/me` identity |
| `src/features/auth/auth.sso.ts` | `ssoLoginUrl`, `autoSsoLogin` (loop breaker), `redirectToSsoLogin`, `goToEndSession`, `isSafeReturnTo` |
| `src/app/(auth)/auth/signed-out.tsx`, `sso-error.tsx` | Public result pages: after a logout, after a refused or failed login |

`apiFetch` and `ApiClientError` belong to `frontend-api-client`. Test helpers belong to
`frontend-testing`.

## Checklist A — use a new permission key

1. The backend owner adds the key to `CATALOG` in `packages/shared/src/rbac/permissions.ts`
   (`backend-auth`). Never invent a key outside the registry: the API rejects unregistered keys
   (422) and `PermissionKey` does not compile them.
2. The backend owner regenerates the ERP manifest (`bun run --cwd packages/shared manifest`, ADR 0011).
   Permissions come from the ERP ID token (`app_permissions`). After the ERP admin uploads the
   manifest, an admin grants the key in the ERP Jabatan editor, not in Ticketing. Ticketing has no
   endpoint to grant a key.
3. Use the key as `PERMISSIONS.<module>.<camelKey>` in the route guard, `<Can>`, and the
   sidebar item.

## Checklist B — gate a screen (all three, or the feature works only for superadmin)

- [ ] Route entry: `beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.<module>.<read>)`.
      Without it the page shell renders before the API answers 403.
      Exception, authenticated-only (the frontend side of backend S01): a self-service screen
      under `(application)/me/` has only the shell guard and no `requirePermission`. It calls only
      `/api/app/me/*`, which scopes each call to the SSO session of the token.
      The SSO protocol routes (backend S01) belong to the login flow, not to a gated screen.
- [ ] Write controls (create, edit, delete, row actions, bulk bar) inside
      `<Can perm={PERMISSIONS.<module>.<write>}>`. A read-only user must not see a button that
      always fails with 403.
- [ ] Sidebar entry in `sidebar.config.ts` with `perm:` (one key, or an array = any-of; `allOf`
      for every-of). A branch with no visible leaf is pruned automatically.
- [ ] The matching backend route has `requirePerm` with the same key (S01 exceptions aside), on every route including
      preview, status, and export sub-routes (`backend-auth`). Before the `be` track merges,
      compare with the key in `docs/modules/<module>/api.md` or the plan; verify the route after
      the merge.
- [ ] The route uses keys from `PERMISSIONS` only; a key outside the registry hides the screen
      from every real user.
- [ ] Reference: `app/(application)/activity-log/index.tsx` (guard) and
      `features/integration-client/components/` (`<Can>`).

## Checklist C — tests (FQ04)

- [ ] `requirePermission`: no user loaded → no throw (bootstrap race); user with the key →
      pass; user with one of an array → pass; user without the key → throws a redirect.
- [ ] `requirePermission`: `is_system` and wildcard `*` pass.
- [ ] Sidebar: `filterSidebarGroups` with a predicate that denies the key hides the entry.
- [ ] `<Can>` / `usePermissions`: renders children with the key, `fallback` without it.
- [ ] A screen under `(application)/me/` (authenticated-only) has no `requirePermission` test.
- [ ] Permission-hidden UI with risk: a component test renders the screen with a user without
      the write key and checks that the button is absent (FQ02).
- [ ] Auth plumbing changes: `resolveAuthToken` rethrows 429 and returns `null` for 401;
      `dedupRefresh` runs every call on its own in the Node test environment (server bypass).
- [ ] Backend 403 tests use a token with the key removed **and** `is_system: false`. A system
      claim bypasses `requirePerm` and proves nothing (`backend-testing`).

Patterns: `references/tests.md`. Browser runs need the user's yes first (FQ06).

## Login and logout

- **SSO login** has no form. `bootstrapSession` calls `redirectToSsoLogin(returnTo)`, a full-page
  navigation to `GET /api/auth/sso/login?return_to=<path>`. The returned promise never settles, so
  the shell does not render while the browser leaves. After the callback the API redirects back to
  `return_to`. A session that starts clears the attempt counter (`clearSsoAttempts`).
- **Safe redirect (FS04).** Accept `return_to` only when it starts with `/`, does not start with
  `//` or `/auth/`, and has no `\\` or control character (`isSafeReturnTo`). Else drop it; the API
  then returns the user to `/`.
- **Loop breaker (FS04).** `autoSsoLogin` allows 2 attempts in 30 s (`sessionStorage`, time
  stamps only). The third attempt, or a storage that cannot count, shows `/auth/sso-error`. Its
  retry button starts the login by hand.
- **Logout** uses `useActionAuth().logout`. `onSuccess` clears the session and the `[ME_KEY]`
  queries, then `goToEndSession` posts the `end_session_url` fields as a hidden form to ERP, so the
  `id_token_hint` never sits in a URL. ERP then returns the browser to `/auth/signed-out`. Never a
  GET link.
- **Rate limit.** A 429 on refresh is not a logout: keep the session and show the error.
- **Permission changes** reach the user only after refresh or a new login (permissions live in
  the token). An ended session (suspend, logout, back-channel logout) gets 401 at once: `authenticate` checks the session.

## Common mistakes

| Mistake | Consequence | Fix |
|---|---|---|
| Plan wires backend `requirePerm` but no UI layer | Read-only users see pages and buttons that fail with 403 | Checklist B, all three items |
| Nav gated on a key not in the registry | Users with real keys lose the whole nav group | `PERMISSIONS.*` only |
| 403 fixture with `is_system: true` | The test passes after the bypass and proves nothing | `is_system: false` in 403 fixtures |
| Route guard treated as security | The guard is best effort (`ssr: false`, bootstrap race) | Backend 403 is the boundary |
| Bypass logic written inline | Guard, `<Can>`, and sidebar disagree | Read `isSuperAdminAtom` / `usePermissions` |
| Token in Web Storage for reload | Any XSS reads it | In-memory token + cookie bootstrap |

## Known gaps (accepted; do not fix silently)

- `authenticate` asks the database about a session at most once per 30 s (Redis cache). Every
  path that ends a session deletes the cache key (`docs/modules/auth/README.md`).
- Permission edits propagate only on refresh or re-login.

## References

| File | Read when |
|---|---|
| `references/files.md` | Changing the auth store, guard, bridge, `requirePermission`, `<Can>`, sidebar gating, or the login flow |
| `references/tests.md` | Writing permission or auth tests |
