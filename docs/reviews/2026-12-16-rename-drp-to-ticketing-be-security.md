# Security Review — rename-drp-to-ticketing, track be (T6)

Scope: apps/api (removed modules fg-grouping, finished-goods, outlet, warehouse; src/lib/erp-integration-client.ts; config/env.ts, config/queue.ts, modules/auth/sso/sso.controller.ts, src/test/test-environment.ts, scripts/prisma-test-target.sh, .env.example, .github/workflows/sop-gate.yml) and packages/shared (rbac catalog, sso-manifest.ts, removed module schemas)
Skill: backend-security-review
Branch range: `e0478a1..8c33b6d` (merge base of `origin/main` and `HEAD`)
Reviewer: claude:claude-opus-5-5 (builder self-review; the CODE review by agy follows)

Routes reviewed: 13 remaining. Application: `GET /api/app/me`; `GET /api/app/activity-logs`,
`POST /api/app/activity-logs/clean`, `GET /api/app/activity-logs/clean/:jobId`; the
`integration-client` routes (unchanged). SSO protocol: `/api/auth/sso/login`,
`/api/auth/sso/callback`, `/api/auth/sso/backchannel-logout`, `/api/auth/refresh`,
`/api/auth/logout`. Integration API auth (no resource route). Removed: `GET /api/app/finished-goods`,
`/warehouses`, `/outlets`, `/fg-grouping` and their sub-routes.

Findings:
1. 🟡 Pre-existing, not introduced by this change: `bun audit` reports 9 advisories (1 critical,
   4 high, 4 moderate) in `cross-spawn`, `effect`, `minimatch`, `semver`, and `ws` (S08). The
   `bun.lock` diff of this branch renames only the workspace entries (`@drp/*` → `@ticketing/*`)
   and changes no package version, so the same advisories exist in the DRP foundation copy.
2. 🟡 Outside the be track, tracked by T13: `apps/api/scripts/sync-postman.ts` still holds the DRP
   collection UID as the push default, so `postman:push` with a Postman key could overwrite the
   DRP collection (S24). T13 removes the default and refuses an empty or DRP UID (plan AC10).

Remediation:
- Finding 1: none in this branch (no dependency change is in scope). Follow-up: a `chore/` branch
  runs `bun audit fix` and records the result. Reported to the user at the end stop.
- Finding 2: fixed by T13 (docs track) before the branch CODE review.

Re-review: after the CODE review r1 fixes (`090b8cc` be, `3731454` contract), at `106d61c`:
`bun run check:security -- --base e0478a16318214e74caf3589ab1c8c7d7d339bdb --head HEAD` printed
`security-quality: PASS (145 changed files, 2 security scope(s))`. The first scan at `8c33b6d` failed only for this missing file. Route gates rechecked by
hand: every `.get/.post` in `modules/application/*/*.route.ts` has `requirePerm` except
`me.route.ts` (S01 exception). The r1 fixes add a `REDIS_DB` integer validator, an empty
`REDIS_DB=` in `.env.example`, and a guard that refuses a blank index; all are covered by tests
(`env.defaults.test.ts`, `test-environment.test.ts`).
After T13–T15 (`a2ad942`: Postman push guard, API wording and fixture renames, no route or auth change), the same scan printed `security-quality: PASS (330 changed files, 2 security scope(s))`.
Status: PASS

## Changes with a security effect

| Change | Effect | Evidence |
|---|---|---|
| Removed the four ERP-backed catalog modules and `erp-integration-client.ts` | Removes an outbound call surface to the ERP Integration API and its API key (S21, S23, API10) | `apps/api/src/test/app/removed-routes.test.ts`: 404 with a session, 401 anonymous |
| Login cookie `SSO-LOGIN` → `TICKETING-SSO-LOGIN` | A DRP login on the same host can no longer collide with or clear the Ticketing login transaction (S25) | `legacy-audience.test.ts` → callback with both cookies |
| Client id `ticketing`; audience `drp` refused | A DRP ID token cannot start a Ticketing session (S25, A07) | `legacy-audience.test.ts`; existing `sso.callback.test.ts` wrong-aud case |
| Permission prefix `ticketing:`; `drp:` keys get 403 | A DRP grant never opens a Ticketing route (S01, A01) | `legacy-permission.test.ts` |
| `REDIS_DB` required, no index 0 fallback; test guard accepts only `ticketing…_test` | Tests cannot flush another app's Redis index or reset another product's `_test` database (A02) | `env.defaults.test.ts`, `test-environment.test.ts` |
| Refresh cookie `TICKETING-REFRESH-TOKEN`, queue prefix `ticketing` | No shared cookie or queue keys with DRP on one host | `env.defaults.test.ts`, `job-schedule.test.ts` |
| ERP permission manifest generated from the catalog | The ERP grant list equals the code catalog; no `sso:` key | `packages/shared/src/rbac/sso-manifest.test.ts` |

### Coverage (owasp.md)
- Idempotency: n/a: the change adds no POST that posts stock, money, or a document; the only mutating route (`POST /activity-logs/clean`) is unchanged.
- Race conditions: n/a: no new state change; cookie and config renames only.
- N+1: not found: no new query; removed modules' list queries are gone.
- A01 Access control / API1 / API5 / API7: not found: route gates rechecked; DRP keys get 403 (test); removed routes 404 with a session.
- A02 Misconfiguration / API8: not found: `REDIS_DB` now required; CI sets it in both API jobs; CORS and `secureHeaders` unchanged.
- A03 Supply chain: found: finding 1 (pre-existing advisories; no version change in this branch).
- A04 Cryptography: not found: PASETO code unchanged; `.env.example` asks for an own key per app.
- A05 Injection: not found: no new raw SQL; the manifest builder writes JSON from code constants.
- A06 Insecure design / API6: not found: isolation from DRP is explicit (ADR 0011 item 9).
- A07 Authentication / API2: not found: SSO checks unchanged; audience `ticketing` enforced; own login cookie.
- A08 Data integrity: not found: manifest equals the catalog byte for byte (test).
- A09 Logging and alerting: not found: activity log unchanged; no new log of user values.
- A10 Exceptional conditions: not found: missing `REDIS_DB` stops the start (test) instead of a silent fallback.
- API3 Object properties: not found: no response DTO changed apart from the removed modules.
- API4 Resource consumption: not found: no new endpoint or query.
- API9 Inventory: found then tracked: the removed routes are gone from `app.routes.ts`; the Postman collection and its push default are updated in T13 (finding 2).
- API10 Third-party APIs: not found: the ERP Integration API client is removed; OIDC discovery and JWKS handling unchanged.

### Abuse-case walk
| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| `GET /api/auth/sso/callback` (cookie rename) | ok: state, PKCE, nonce, aud checked (tests) | ok: login record used once (test) | n/a | ok: a DRP login cookie is ignored (test) | n/a | n/a | n/a |
| Removed `GET /api/app/<catalog>` | n/a | n/a | ok: 404 | n/a | n/a | n/a | n/a |
