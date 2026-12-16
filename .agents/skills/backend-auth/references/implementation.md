# Auth Implementation — Tokens, Session, Middleware, Actor

```
apps/api/src/
├─ lib/paseto.ts              # encryptAccess/decryptAccess, encryptRefresh/decryptRefresh, newJti
├─ lib/session-cache.ts       # isSessionActive (SsoSession check, Redis cache of 30 s)
├─ lib/permissions.ts         # export * from "@ticketing/shared/rbac/permissions"
├─ lib/validator.ts           # validate(...), hasPerm(c, key) for field gating
├─ middleware/auth.ts         # authenticate
├─ middleware/permission.ts   # requirePerm, requireAnyPerm
├─ middleware/origin.ts       # originGuard (cookie-based refresh and logout)
├─ middleware/integration-auth.ts, integration-scope.ts   # API-key clients
├─ modules/auth/             # refresh, logout, cleanup/, sso/ (login, callback, back-channel logout)
├─ modules/application/me/   # GET /api/app/me: the identity of the session
└─ types/index.ts             # RequestUser, IntegrationClientContext
```

Ticketing has no password, account table, role, or division. ERP-FLAMBOYAN owns them. The user signs
in through the ERP SSO (`modules/auth/sso/`). Ticketing keeps one `SsoSession` row per session with a
snapshot of the ID token claims. The ERP claims are `erp_is_system`, `erp_division`,
`erp_position`, and `app_permissions` (ADR 0007, ERP `docs/modules/sso/api.md`). `sso.service.ts`
maps them to the `SsoSession` fields `is_system`, `division`, `position`, and `permissions`.
It keeps only the permission keys that exist in the registry. `sub`, `email`, and `name` keep
their names. Details: `docs/modules/auth/` and ADR 0007.

## Tokens — `src/lib/paseto.ts`

PASETO **v3.local** (symmetric, encrypted) with `PASETO_LOCAL_KEY` (32 bytes as 64 hex
characters; `env.ts` refuses another format).

```ts
export type AccessClaims = { sub: string; role: string; perms: string[]; is_system: boolean; email: string; fid?: string; type: "access" };
export type RefreshClaims = { sub: string; jti: string; fid: string; type: "refresh" };

encryptAccess(claims)   // exp = now + ACCESS_TOKEN_TTL_SEC (default 900 s)
encryptRefresh(claims)  // exp = now + REFRESH_TOKEN_TTL_SEC (default 30 days)
decryptAccess(token)    // throws on a bad token, an expired token, or type ≠ "access"
```

- `fid` is the id of the `SsoSession`. `perms` and `is_system` come from the session snapshot.
  Permissions therefore change only at the next login (ERP edits reach Ticketing after a new session).
- A session lasts at most 12 h (`SSO_SESSION_MAX_AGE_SEC`, default 43200).
- Refresh tokens rotate: each refresh issues a new `jti` in the same session. A reused `jti`
  ends the session. The refresh token travels in the `REFRESH_COOKIE_NAME` cookie; cookie paths
  use `originGuard`.

## `authenticate` — `src/middleware/auth.ts`

```ts
export const authenticate: MiddlewareHandler<{ Variables: { user: RequestUser } }> = async (c, next) => {
    // Bearer header → 401 "Bearer token required" / "Empty bearer token"
    // decryptAccess → 401 "Invalid or expired access token"
    // !claims.fid || !(await isSessionActive(claims.fid, claims.sub)) → 401 "Session ended"
    c.set("user", { id: claims.sub, role: claims.role, perms: claims.perms, is_system: claims.is_system, email: claims.email, fid: claims.fid });
    await next();
};
```

`app.routes.ts` applies `authenticate` once to everything under `/api/app`. There is no
`requireActive`: the session check replaces it. `isSessionActive` reads Redis first (30 s) and
then the `SsoSession` row (`ended_at` null, `expires_at` in the future). Every path that ends a
session deletes the cache key, so a logout or a back-channel logout takes effect at once.

## `requirePerm`, `requireAnyPerm` — `src/middleware/permission.ts`

```ts
export const requirePerm = (key: PermissionKey) => async (c, next) => {
    const user = c.get("user");
    if (user?.is_system) { await next(); return; }      // is_system comes from the ERP ID token
    if (!user?.perms?.includes(key)) throw new ForbiddenError(`Permission required: ${key}`);
    await next();
};
export const requireAnyPerm = (...keys: PermissionKey[]) => /* passes on any one key, or is_system */;
```

## The actor in a handler

```ts
type RequestUser = { id: string; role: string; perms: string[]; email: string; is_system: boolean; fid?: string };

const user = c.get("user") as RequestUser;
await service.create(body, user.email);                     // actorEmail for created_by, logActivity
```

`id` is the ERP `sub`. Never trust an actor id or email from the body or the path (S10).

## Field gating — `hasPerm(c, key)`

```ts
const canSee = hasPerm(c, PERMISSIONS.ticketing.integrationManage);
return sendSuccess(c, canSee ? data : stripManageFields(data), 200);
```

It mirrors `requirePerm` (is_system → true) and reads `user.perms`, never `user.permissions`.

## Integration clients — `/api/integration/v1`

`authenticateIntegration` verifies the API key from the Bearer header and sets
`c.get("integrationClient")` (`{ id, code, scopes, keyId }`). `requireScope(scope)` returns 403
`INTEGRATION_FORBIDDEN_SCOPE` when the client lacks the scope. A per-client rate limiter follows
the authentication. Clients and keys are managed under `/api/app/integration-clients` with
`ticketing:integration:read|manage`. `modules/integration/` has the auth only and no resource route yet.

## Rate limits (S15)

- SSO routes: per IP (`sso.route.ts`). Refresh: per IP and per session (`auth.route.ts`).
- Blocking is on in production only (`enableBlocking: env.isProduction`).
- All limiters are off under `NODE_ENV=test`.
