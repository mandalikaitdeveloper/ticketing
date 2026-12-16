# QA: rename the DRP foundation to Ticketing

Date: 2026-12-16 · Branch: `refactor/rename-drp-to-ticketing` · Plan: [2026-12-16-rename-drp-to-ticketing](../plans/2026-12-16-rename-drp-to-ticketing.md)
Modules: none (platform change, [ADR 0011](../architecture/0011-ticketing-foundation.md))
Head commit: code head `7fdc998` (the rename up to `ffe3864`, then the Q1 tests). Later commits change only `docs/qa/`, `docs/reviews/`, and `docs/plans/` · Team mode: solo · QA holder: Mikael
Result: PASS · Sign-off: Mikael, 2026-12-16

## Environment

- API: `127.0.0.1:4000` (smoke run, development env) · Web: no live run (build and Vitest only) · Database: `ticketing` (smoke), `ticketing_test` (tests), Postgres `localhost:5432`
- Redis: own instance `127.0.0.1:6390`, development `REDIS_DB=0`, test `REDIS_DB=1`
- Accounts per role: no ERP account. Route tests mint PASETO sessions with fixed permission sets; UI tests mock the session (plan N6: a live ERP login is out of scope)
- Tools: `bun test` (Bun 1.4.5), Vitest (web logic and UI projects), `curl` against the local API, `git grep`
- Worktree: `qa-rename-drp-to` at `ffe3864` (the branch is checked out in the main checkout). `apps/api/.env` and `.env.test` copied from the main checkout

## Black box

Cases from the plan AC rows. Every API test ran in the full serial suite (`bun run --cwd apps/api test`: 451 pass, 0 fail) and again per file (36 pass, 0 fail).

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | N8 scan from the repo root (plan N8 command) | No line | One line: `bun.lock:852`, a base64 integrity hash of `crossws` that contains `dRp` by chance | PASS | False positive, the same one T15 recorded; no name |
| BB2 | AC2 | negative | `bun test scripts/__tests__/ticketing-scope.test.ts` | No source file names `@drp/` or a `drp:` key outside the two fixtures | 3 pass | PASS | `ticketing-scope.test.ts` → "no source file names the DRP package scope", "no source file names a DRP permission key, apart from the historical fixtures" |
| BB3 | AC3 | main | `bun test src/rbac` in `packages/shared` | Manifest has `format` 1, `app` `ticketing`, every catalog key once; committed file equals builder output | 19 pass | PASS | `sso-manifest.test.ts` → "has format 1 and the app ticketing", "the committed file equals the builder output byte for byte" |
| BB4 | AC3 | negative | Same run | Manifest never lists `sso:ticketing:access` | pass | PASS | `sso-manifest.test.ts` → "never lists the app access key, which ERP sets itself" |
| BB5 | AC3 | permission | Session with `drp:activity-log:read`, `GET /api/app/activity-logs`; then with `ticketing:activity-log:read` | 403, then 200 | 403, then 200 | PASS | `legacy-permission.test.ts` (both tests) |
| BB6 | AC4 | negative | Guard with `drp_test`, `other_test`, missing or blank test `REDIS_DB` | Refused | Refused | PASS | `test-environment.test.ts` → "rejects a test database of another product…", "rejects a missing or blank test REDIS_DB instead of using index 0" |
| BB7 | AC4 | negative | API start without `REDIS_DB`, and with invalid values | Start fails | Start fails | PASS | `env.defaults.test.ts` → "the start fails without REDIS_DB…", "the start fails for REDIS_DB=…" |
| BB8 | AC4 | main | SSO callback with both `SSO-LOGIN` and `TICKETING-SSO-LOGIN` cookies | Reads and clears only `TICKETING-SSO-LOGIN` | As expected | PASS | `legacy-audience.test.ts` → "with a DRP login cookie on the same host, reads and clears only the Ticketing login cookie" |
| BB9 | AC5 | permission | Session with the removed module's `ticketing:<module>:read` and `ticketing:activity-log:read`: `GET` `/api/app/finished-goods`, `/warehouses`, `/outlets`, `/fg-grouping`; control `/api/app/activity-logs` | 404 x4; control 200 | 404 x4; 200 | PASS | `removed-routes.test.ts` → "answers 404 on <path> with a session that holds its old read key", "keeps the activity log list as the control route" |
| BB10 | AC5 | permission | Same paths without a session (route test and live `curl` on `127.0.0.1:4000`) | 401 | 401 on all four paths, also live | PASS | `removed-routes.test.ts` → "answers 401 on <path> without a session"; `curl -w '%{http_code}'` → `401` x4 |
| BB11 | AC6 | main | Count the four removed module names in `apps/web/src/routeTree.gen.ts` (`grep -c -E`); sidebar tests | 0; sidebar has no removed module | 0; tests pass | PASS | `sidebar.permissions.test.ts` → "holds Dashboard, Integrasi API, and Log Aktivitas", "has no Data master group…" |
| BB12 | AC7 | main | Full suites: API, web logic, web UI, shared | All pass | API 451, web logic 253, web UI 161, shared 76 pass; 0 fail. After Q1 (`7fdc998`): web UI 167 pass | PASS | `/tmp/qa-rename/*.log` (not committed) |
| BB13 | AC7 | main | Open each kept screen with a valid (mocked) session: Dashboard, Profil (`me`), Integrasi API list and detail, Log Aktivitas | Each screen renders | Every screen renders as a full page. The two list pages show title, a row, the gated action (shown with the manage or clean key, hidden without it), and the loading skeleton | PASS | `dashboard.test.tsx`, `profile-page.test.tsx`, `integration-client-detail.test.tsx`; since `7fdc998`: `activity-log-page.test.tsx`, `integration-client-list.test.tsx` (3 tests each); Q1 fixed |
| BB14 | AC7 | main | Live API smoke: `GET /health`; anonymous `GET` on `/api/app/me`, `/activity-logs`, `/integration-clients` | `healthy`, database and Redis `true`; 401 x3 | As expected | PASS | `{"status":"healthy","database":true,"redis":true,…}` |
| BB15 | AC8 | main | Web logic and UI tests for brand, manifest, storage keys, print channel | Ticketing names | Pass | PASS | `brand.test.ts`, `public-assets.test.ts` (3 tests), `topbar.test.tsx` (`ticketing.sidebar.collapsed`), `auth.bootstrap.test.ts` |
| BB16 | AC9 | main / negative | `bun run check:bun`; `check-bun-version.test.ts` | Pin `bun@1.4.5` matches; another version fails | `Bun 1.4.5: sesuai packageManager`; tests pass | PASS | `scripts/__tests__/check-bun-version.test.ts` |
| BB17 | AC10 | negative | `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts` in `apps/api` | Empty UID and DRP UID refused, no network call | 6 pass | PASS | `sync-postman.test.ts` → "refuses an empty or missing collection UID", "refuses the collection UID of the DRP foundation", "a refused target makes no network call" |
| BB18 | AC11 | main / negative | SSO login redirect; ID token with audience `drp` | `client_id=ticketing`, API callback; audience `drp` refused | As expected | PASS | `legacy-audience.test.ts` → "asks ERP for client ticketing", "refuses an ID token for the audience drp"; `env.defaults.test.ts` → callback `http://localhost:4000/api/auth/sso/callback`. Live `GET /api/auth/sso/login` → 302 to `/auth/sso-error?reason=provider_error`: no local ERP (N6, out of scope) |

## White box

One row per ADR 0011 decision. Diff read: `git diff e0478a1..ffe3864`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | ADR 1, AC2 | `package.json:2`, `apps/api/package.json:2`, `apps/web/package.json:2`, `packages/shared/package.json:2` | Scope `@ticketing/*`, root `ticketing` | `scripts/__tests__/ticketing-scope.test.ts` → "no source file names the DRP package scope"; `bun run typecheck` 4/4 | PASS | |
| WB2 | ADR 2, AC3 | `packages/shared/src/rbac/permissions.ts:2-6` | Group `ticketing`, `ticketing:` keys only, `group` on each leaf | `permissions.test.ts`, `sso-manifest.test.ts` → "lists every catalog key once, with its description, group, level, and prerequisites" | PASS | Four keys remain: `activity-log:read`, `activity-log:clean`, `integration:read`, `integration:manage` |
| WB3 | ADR 2, AC3 | `packages/shared/src/rbac/sso-manifest.ts:18-24`; `docs/integration/ticketing-permissions.json` | Builder output; no `sso:` key; ERP limits; no cycle | `sso-manifest.test.ts` → "meets the ERP limits", "has no dependency cycle", "the committed file equals the builder output byte for byte" | PASS | |
| WB4 | ADR 2, AC3 | `apps/api/src/modules/application/activity-log/activity-log.route.ts:20` | Old key → 403; new key → 200 | `legacy-permission.test.ts` (both sides) | PASS | |
| WB5 | ADR 3, AC4, AC11 | `apps/api/src/config/env.ts:25,52,58,61`; `apps/api/src/modules/auth/sso/sso.controller.ts:14` | Defaults `Ticketing`, `TICKETING-REFRESH-TOKEN`, `ticketing`, API callback; login cookie `TICKETING-SSO-LOGIN` | `env.defaults.test.ts` → "the defaults name Ticketing…", "the SSO login cookie has the Ticketing name", ".env.example uses the same values"; `legacy-audience.test.ts` (3 tests) | PASS | |
| WB6 | ADR 3 | `apps/api/src/config/queue.ts:16` | `BULL_PREFIX = "ticketing"` | `src/test/queues/job-schedule.test.ts` | PASS | |
| WB7 | ADR 3, AC8 | `apps/web/src/lib/brand.ts:5`, `apps/web/public/manifest.json:2-3`, `apps/web/public/print-host.html:34`, `apps/web/src/app/(application)/route.tsx:11`, `apps/web/src/features/auth/auth.sso.ts:13` | Brand fallback, manifest names, print channel, storage keys | `brand.test.ts`, `public-assets.test.ts`, `topbar.test.tsx`, `auth.bootstrap.test.ts` | PASS | |
| WB8 | ADR 4, AC4 | `apps/api/src/test/test-environment.ts:16,19,40-43` | Not `_test` → refuse; `_test` but not `ticketing…_test` → refuse; `ticketing_test` → accept | `test-environment.test.ts` → "accepts isolated local and CI test targets", "rejects a test database of another product…" | PASS | Both sides tested |
| WB9 | ADR 4 | `.github/workflows/sop-gate.yml:212,218-219,295,301-302` | CI user and database `ticketing`, `ticketing_test`; `REDIS_DB: 1` in both API jobs | `test-environment.test.ts` → "accepts only the Ticketing database of the backend-migration job"; `bun run check:workflow` 0 error | PASS | Baseline migration name kept (N5); `bun run test:migration` 4 pass |
| WB10 | ADR 5, AC5, AC6 | `apps/api/src/modules/application/app.routes.ts:2-11`; `apps/web/src/components/layout/sidebar.config.ts:48-61`; `apps/web/src/routeTree.gen.ts` | Only `me`, `activity-logs`, `integration-clients` mounted; four modules and `erp-integration-client.ts` gone; no `ERP_INTEGRATION_*` in code | `removed-routes.test.ts`; `sidebar.permissions.test.ts`; `git grep ERP_INTEGRATION -- apps packages` → one README sentence that states the removal | PASS | |
| WB11 | ADR 6, AC7 | `packages/shared/src/lib/list-query.ts`, `apps/web/src/lib/list-page.ts`, `apps/web/src/lib/detail-page.ts` | Kept; kept modules unchanged apart from renamed imports and keys (`git diff --stat` on their feature folders: 35 lines in, 35 out) | Full suites (BB12) | PASS | |
| WB12 | ADR 7, AC9 | `package.json:5` | `bun@1.4.5` | `check-bun-version.test.ts`; `bun run check:bun` | PASS | |
| WB13 | ADR 8, AC1 | N8 scan exclusions (plan N8) | History keeps DRP; living files have none | BB1 scan | PASS | One false positive in `bun.lock` |
| WB14 | ADR 9, AC4 | `apps/api/src/config/env.ts:45`, `apps/api/src/config/redis.ts:10`, `apps/api/src/config/queue.ts:10`, `apps/api/src/config/env.ts:48,95` | `REDIS_DB` required, no default; Redis and BullMQ use it; own `PASETO_LOCAL_KEY` (64 hex, no default) | `env.defaults.test.ts` → "the Redis client uses env.REDIS_DB", "the BullMQ connection uses env.REDIS_DB", "the start fails without REDIS_DB…" | PASS | Local key generated at T0 (no value in any doc) |
| WB15 | AC10 | `apps/api/scripts/sync-postman.ts` | Empty or DRP UID → refuse before `fetch`; valid UID → one PUT | `sync-postman.test.ts` (6 tests) | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md` | 0 | PASS |
| fe | `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md` | 0 | PASS |

`check:security` on `e0478a1..ffe3864`: `security-quality: PASS (333 changed files, 2 security scope(s))`.

CODE review (another model family): `agy:gemini-4-neon-high`, effort high:
- be round 2, APPROVED, `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-be-r2.md`
- fe round 2, APPROVED, `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-fe-r2.md`
- branch round 3, APPROVED at `b95c963`, `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r3.md`. The head `ffe3864` adds only that record.
- branch round 4 (delta `b95c963..7fdc998`: QA report and the Q1 tests), `codex:gpt-6-luna` effort low (user choice: AGY quota), `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r4.md`; round 5 record follows it

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB13 | The Log Aktivitas list and the Integrasi API list have no full-page render test; their parts have tests. The gap exists at the baseline; this branch changed only imports and keys there | FE | fixed in `7fdc998` (plan mini `docs/plans/2026-12-16-kept-list-page-tests.md`) |

Outside this branch (no dependency version changed): `bun audit` reports 9 advisories (1 critical, 4 high,
4 moderate), the same count as the BE security evidence. Follow-up: a `chore/` branch.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael (QA, agent claude:claude-opus-5-5), 2026-12-16, for the code head `7fdc998` (BB1–BB18 at `ffe3864`; BB12, BB13, and Q1 re-checked at `7fdc998`).
Black box sign-off (solo mode): Mikael, 2026-12-16, given at `ffe3864`. The Q1 commit `7fdc998` adds two test files and changes no behavior; the user asked for it after the sign-off.
