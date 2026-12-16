# Route Test Helpers — Tokens, `app.request`, Fixtures

Ticketing has no shared HTTP test helper module. Each route test file builds its tokens and header
helpers at the top, from the pieces below. Do not invent a `signTestToken` helper; use
`createSessionToken`.

## Building blocks

| Piece | Source | Use |
|---|---|---|
| `app` | `src/app.ts` (default export) | `await app.request(path, init)` runs the full middleware chain in process |
| `createSessionToken(options)` | `src/test/helpers/session.ts` | Creates an `SsoSession` with one refresh token and returns `{ session, accessToken, refreshToken, jti }`. The access token carries `fid` (the session id) |
| `encryptAccess(claims)` | `src/lib/paseto.ts` | Mints a bare access token. It has no live session unless you set `fid` to one |
| `TEST_SUPERADMIN_ID`, `TEST_STAFF_ID` | `src/test/setup.ts` | Fixed `sub` values. Ticketing keeps no account table, so they seed nothing |
| `getAllPermissions()` | `src/lib/permissions.ts` | All keys, for a broad system token |
| `prisma` | `src/config/prisma.ts` | Arrange data and assert persisted state |

## Tokens

```ts
import { beforeAll } from "bun:test";
import { getAllPermissions } from "../../lib/permissions.js";
import { createSessionToken } from "../helpers/session.js";

const ALL_PERMS = getAllPermissions().map((p) => p.key);
let superToken: string;      // broad setup and happy paths
let noPermToken: string;     // 403 tests: is_system false, no keys
let readerToken: string;     // exact-key tests

beforeAll(async () => {
    superToken = (await createSessionToken({ is_system: true, permissions: ALL_PERMS, email: "superadmin@test.local" })).accessToken;
    noPermToken = (await createSessionToken({ is_system: false, permissions: [], email: "staff@test.local" })).accessToken;
    readerToken = (await createSessionToken({ is_system: false, permissions: ["ticketing:activity-log:read"], email: "reader@test.local" })).accessToken;
});
```

- `authenticate` checks the session, so a token needs a live `SsoSession`. A token with an
  arbitrary `sub` and no `fid` fails with 401 ("Session ended"). Pass `endedAt` or `expiresAt`
  to `createSessionToken` to test an ended or expired session.
- `perms` and `is_system` in the token decide `requirePerm`; the session snapshot is the source.
- A 403 test always uses `is_system: false` (T02).
- The `email` claim becomes `actorEmail` and the activity-log `email`; give each token a distinct
  email when the test asserts who acted.

## Requests

```ts
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const json = (t: string) => ({ ...auth(t), "content-type": "application/json" });

const res = await app.request("/api/app/activity-logs?search=login", { headers: auth(readerToken) });
const created = await app.request("/api/app/integration-clients", { method: "POST", headers: json(superToken), body: JSON.stringify(payload) });
```

Multipart upload:

```ts
// Example only: Ticketing has no import endpoint yet.
const form = new FormData();
form.append("file", new File([csvText], "demand-forecast.csv", { type: "text/csv" }));
const res = await app.request("/api/app/demand-forecast/import/preview", { method: "POST", headers: auth(superToken), body: form });
```

## Envelopes

```ts
// success: { status: "success", data }
const body = (await res.json()) as { data: { slug: string } };
expect(res.status).toBe(201);
expect(ResponseIntegrationClientSchema.safeParse(body.data).success).toBe(true);

// error: { success: false, error, message, code, details?, requestId }
const err = (await res.json()) as { code: string; details?: unknown };
expect(res.status).toBe(409);
expect(err.code).toBe("STALE_VERSION");
```

Always assert `res.status` explicitly, not only the body.

## Pattern for one endpoint

| Case | Assertion |
|---|---|
| Happy path | Status, envelope, DTO `safeParse`, persisted state, activity-log row for a mutation |
| Missing or invalid input | 422 with `details`, or 400 for a module rule; no side effect |
| No token | 401, no side effect |
| Token without the key | 403, no data in the body |
| Missing resource | 404 |
| State or version conflict | 409 with the module's code; the row unchanged |
| Race or unique constraint | Two parallel requests: one success, one expected error |
| Idempotency | Exact retry → no second effect; another payload with the same key → 409 |

Source: `docs/testing/api-integration.md`. Global rate limiting is off in tests; do not assert 429
through the global limiter.

## Spying inside a route test

A route test may `spyOn` a service function to force an error path the data cannot reach
or to observe the call (for example `spyOn(integrationClientService, "<function>")`). Restore it in `afterEach` (`mockRestore()`). Never `mock.module` on a
module that other test files import.
