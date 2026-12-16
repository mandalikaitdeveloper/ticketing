---
name: backend-auth
description: Authentication and RBAC in the backend — PASETO access and refresh tokens, the authenticate middleware (token plus live SSO session), requirePerm / requireAnyPerm on routes, the shared permission registry (packages/shared/src/rbac/permissions.ts), is_system bypass, hasPerm for field gating, permission keys that come from the ERP ID token (Ticketing has no local division, position, role, or account), ownership and scope checks (IDOR), integration API keys and scopes, and 401/403 tests. Use whenever you add a permission key, gate a new module or endpoint, pass the actor into a service, touch token or session handling, write auth tests, or review access control — "tambah permission", "endpoint ini harus admin saja", "user hanya boleh lihat datanya sendiri", "kenapa 403", "add RBAC".
---

# Authentication and Authorization

Rules: S01 (explicit `requirePerm` on every route, with two exceptions below), S05 (scope checks), S14 (separation of
duties), T02 (401/403 tests). Code walk: `references/implementation.md`. Permission registry,
roles, and known gaps: `references/rbac.md`. Test tokens: `../backend-testing/references/http-helpers.md`.
UI gating (route guard, `<Can>`, sidebar) is `frontend-auth`. The backend is the security
boundary; the frontend only hides what the user cannot do.

## How a request is authorized

```
Authorization: Bearer <PASETO v3.local access token>
  → app.routes.ts: authenticate      no header / bad token / expired → 401
                                     session ended or past 12 h (SsoSession, `isSessionActive`) → 401
                                     valid → c.set("user", { id, role, perms, is_system, email, fid })
  → route: requirePerm(key)          key not in perms → 403 (is_system: true bypasses)
  → validate(...) → controller → service: scope check (S05) → 404 when out of scope
```

Public endpoints are only `/api/auth/*` (SSO login and callback, refresh, logout, back-channel logout) and `/health`. Ticketing has no local login and no account status check: ERP owns the person, and an ERP suspend ends the Ticketing session (back-channel logout), so the next request gets 401. Integration
clients use `/api/integration/v1/*` with an API key, `authenticateIntegration`, and
`requireScope(scope)`, never a user token.

**S01 exception, authenticated-only.** A self-service route under `modules/application/me/`
(for example `GET /api/app/me`, the identity of the session) has no `requirePerm`; BSEC001 skips
that folder. It reads only the own SSO session of the token, and another person's data
returns 404 (S05). Use it only when no permission key fits. Tests: 401 without a token, and own-session
scope. No 403 test (`../backend-dev-flow/references/rules/security.md` → S01).

**S01 exception, SSO protocol.** The routes under `modules/auth/` have no `requirePerm`:
`/api/auth/sso/login`, `/api/auth/sso/callback`, `/api/auth/sso/backchannel-logout`, `/api/auth/refresh`, and
`/api/auth/logout`. The authority is the state cookie, the signed logout token, or the refresh
cookie. BSEC001 skips that folder. Tests: each route rejects a missing, wrong, or replayed
credential. No 403 test.

Ticketing has no global lookup read route. Add a row to the S01 catalog before you add one.

## Add a permission (checklist A)

1. Add the key to `CATALOG` in `packages/shared/src/rbac/permissions.ts`:
   `<leaf>: { key: "<module>:<feature>:<action>", description: "<Indonesian label>", group: "<Indonesian group>" }`.
   Every leaf has a `group`: the ERP manifest refuses a key without one (ADR 0011 item 2).
2. Key format: flat, colon-namespaced, lowercase (`ticketing:activity-log:read`). The Ticketing keys start
   with `ticketing:`. No wildcards, no hierarchy.
3. The type `PermissionKey` now includes it; `requirePerm` and the frontend `PERMISSIONS` accept it.
4. Run the registry tests: `bun run --cwd packages/shared test` (`rbac/permissions.test.ts`).
5. **Regenerate the ERP manifest (ADR 0011 item 2).** Permissions come from the ERP ID token
   (`app_permissions`). Run `bun run --cwd packages/shared manifest` and commit
   `docs/integration/ticketing-permissions.json`; `sso-manifest.test.ts` fails until the file
   matches. After the deploy, the ERP admin uploads the file and grants the key to a Jabatan.
   Ticketing has no endpoint, seed, or screen that grants a key. System accounts (`is_system`)
   bypass every check and need no grant.
6. Lock the key in the module docs (`docs/modules/<module>/api.md`) before the BE and FE tracks start.

## Gate an endpoint (checklist B)

- [ ] `requirePerm(PERMISSIONS.<group>.<leaf>)` is the first middleware of the registration
      (S01 exceptions: authenticated-only under `me/`, SSO protocol under `modules/auth/`).
      read/list/detail/export/preview/status → read key; create → create or write key; update →
      update or write key; delete → delete key; restore → restore key; sensitive action → its own key.
- [ ] Sub-routes (`/import/*`, `/export`, `/report/*`, `/sheet/*`, `/:slug/<action>`) are gated
      too. No route relies on another route or a parent router (BSEC001).
- [ ] Mutating service functions receive the actor (`actorEmail`, or `{ id, email }` when the
      service needs the account id) from `c.get("user")`, never from the body (S10).
- [ ] Data with an owner (an import preview, the actor's own account, a self-service record):
      the service checks scope and returns 404 when out of scope.
- [ ] A response field that only some readers may see is stripped with `hasPerm(c, key)` in the controller.
- [ ] `requireAnyPerm(...keys)` only when several roles legitimately read the same data; write the reason.
- [ ] The frontend gates the page, the actions, and the sidebar entry with the same key (`frontend-auth`).

## Auth tests (checklist C)

Tokens come from `createSessionToken(...)` (`src/test/helpers/session.ts`). It creates an
`SsoSession` and mints the access token with `fid` set to the session id. A hand-built
`encryptAccess` token without a live session fails `authenticate` with 401 ("Session ended").

- [ ] No token → 401.
- [ ] Token **without** the key and `is_system: false` → 403. A system token bypasses
      `requirePerm`, so it can never prove a 403. (Not for a route under `me/`: it has no
      permission. Test 401 and own-session scope instead. Not for an SSO protocol route: test
      its credential instead.)
- [ ] Token with exactly the needed key (`is_system: false`) → success. Use the system token only
      for setup and broad happy paths; it hides a wrong key choice.
- [ ] A read-only token on a write route → 403.
- [ ] Scope: another user's resource → 404.
- [ ] A session that ended (logout, back-channel logout, 12 h limit) → 401 on the next request.
- [ ] A sensitive action (reverse, approve) has its own key, not a generic write (S14).

## Common mistakes

| Mistake | Result | Fix |
|---|---|---|
| Route without `requirePerm` | Any active user can call it; `check:security` fails (BSEC001) | `requirePerm` first; a 403 test per endpoint, except a route under `me/` and an SSO protocol route (S01 exceptions) |
| Read key on a write route | Read-only users can write | Map action → key (checklist B) |
| 403 test token with `is_system: true` | The test gets 200, or passes for the wrong reason | 403 tokens are always `is_system: false` |
| Scope check returns 403 | Confirms that the id exists | Return 404 |
| Key typed as a raw string outside the registry | Does not compile (`PermissionKey`), or users with real keys lose access | Add the key to `CATALOG` first |
| A new key that is not in the uploaded ERP manifest | No user can get the key, because the ID token never carries it | Regenerate the manifest; the ERP admin uploads it (ADR 0011) |
| Actor taken from the request body | A user acts as someone else | `(c.get("user") as RequestUser).email` / `.id` |
| Permission checked only in the frontend | The API is open to any client | The backend `requirePerm` is the boundary |
