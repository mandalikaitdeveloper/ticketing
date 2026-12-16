# Plan: rename the DRP foundation to Ticketing

Date: 2026-12-16 · Branch: `refactor/rename-drp-to-ticketing` (flow §2.0) · Tier: Full
Modules: none (platform change). Input: [ADR 0011](../architecture/0011-ticketing-foundation.md)
and `## Discovery` below. Module docs and the discovery Ready stop are skipped on the user's
explicit instruction (2026-12-16): the change designs no module behavior.

## Change brief

Ticketing starts from a copy of the DRP foundation (baseline commit `e0478a1`). This change
gives the code base its own names and removes the DRP business code, as ADR 0011 decides:

- Rename the package scope `@drp/*` → `@ticketing/*`, the permission catalog group and keys
  (`PERMISSIONS.drp` → `PERMISSIONS.ticketing`, `drp:` → `ticketing:`), and the runtime names:
  client id, refresh and SSO login cookies, BullMQ prefix, `APP_NAME`, brand, web app manifest,
  browser storage keys, print channel, databases.
- Remove the modules `fg-grouping`, `finished-goods`, `outlet`, `warehouse` (shared, api, web),
  and the ERP Integration API client with its `ERP_INTEGRATION_*` variables.
- Isolate Ticketing from DRP on one host: own Redis database index, own PASETO key, own cookie
  names, a test guard that accepts only `ticketing…_test` databases.
- Produce the ERP permission manifest file of Ticketing.
- Pin Bun 1.4.5 (ERP-FLAMBOYAN). Fix the default SSO redirect URI to the API origin.
- Rename living docs, skills, and agent docs. Historical records keep their wording (N5).

The kept foundation modules (`auth`, `me`, `activity-log`, `integration-client`, `dashboard`)
keep their behavior. Their tests pass at the baseline (T0) and after the change.

Non-goals: any Ticketing feature, any Prisma model change, data migration, the ERP client
registration itself (an ERP admin task), a GitHub remote.

## Discovery

Codebase findings at baseline `e0478a1` (`git grep -l` per row; no CodeGraph index in this repo):

| Finding | Evidence (command → count) | Task |
|---|---|---|
| `@drp/` in TypeScript source | `git grep -l -F '@drp/' e0478a1 -- 'apps/*.ts' 'apps/*.tsx' 'packages/*.ts' 'scripts/*.ts'` → 106 files (imports, fixtures, convention matchers such as `apps/web/scripts/conventions/f005-no-schema-mirror.ts:11`) | T2 |
| `@drp/` in manifests | `package.json` files and `turbo.json:9,16` → 4 files | T2 |
| Permission catalog | `packages/shared/src/rbac/permissions.ts:2` group `drp`; `PERMISSIONS.drp` access → 44 files; `"drp:` key strings → 21 files; `module: "drp"` in `permissions.test.ts:21` | T2 rename, T12 delete removed keys |
| No permission manifest | `git ls-files` has no manifest; ERP requires `format: 1` JSON per app (`ERP-FLAMBOYAN/docs/integration/sso.md`, ERP ADR 0006 items 10–13) | T12 |
| Runtime names | `apps/api/src/config/env.ts:18,44,50,53,54`, `config/queue.ts:16`, `modules/auth/sso/sso.controller.ts:13` (`SSO-LOGIN`), `apps/web/src/lib/brand.ts:5`, `apps/web/public/manifest.json:2`, `app/(application)/route.tsx:11`, `features/auth/auth.sso.ts:13`, `public/print-host.html:34` | T5, T9 |
| Default redirect URI points at the web port | `apps/api/src/config/env.ts:53` (`:4001`) while `apps/api/.env.example:43` and `AGENTS.md` use the API origin `:4000` | T5 |
| Redis keys without the BullMQ prefix | `apps/api/src/lib/session-cache.ts:26` (`session:active:<id>`), `lib/integration-auth-registry.ts:31` | T0, T5 (own `REDIS_DB`) |
| Test guard | `apps/api/src/test/test-environment.ts:15` accepts any `_test` name; `preload.ts:14` and `setup.ts:10` reset tables and `flushdb()` after it; the `drp` pattern (`:37-59`) guards only the migration helper | T5 |
| Test database fallback and CI | `apps/api/package.json:20` (`drp_test` fallback), `.github/workflows/sop-gate.yml:209-305` (user `drp`, `drp_test`, port `55439`) | T2 (`package.json`), T5 (CI) |
| Web type check reads the API build | `apps/web/src/lib/api-client.ts:2` imports `@drp/api/client` → `apps/api/dist/rpc.d.ts` (`apps/api/package.json:5`); `turbo.json:4` runs `^build` first | Verification uses `bun run typecheck` (Turbo) |
| DRP modules outside their folders | api: `app.routes.ts`, `config/env.ts`, `lib/erp-integration-client.ts`, `test/integration/integration-auth.test.ts`, `test/lib/logger.test.ts`, `.env.example`, `README.md`; web: `components/layout/sidebar.config.ts`, `routeTree.gen.ts`, `test/layout/*`, `test/components/table/data-table-grid.test.tsx`, `test/integration-client/*`, `.env.example` | T4, T8 |
| Helpers that lose their callers | `packages/shared/src/lib/list-query.ts`, `apps/web/src/lib/list-page.ts`, `lib/detail-page.ts`: kept (ADR 0011 item 6). Already without a caller at baseline: `apps/web/src/shared/period-month-options.ts`, shared `lib/{unit-price,decimal,ambiguous-number,sanitize-number}.ts` (N3) | T8 |
| Postman | `apps/api/scripts/sync-postman.ts:8` opens `drp.postman_collection.json`; `:10` holds the DRP collection UID as the push default | T13 |
| Docs and skills | `git grep -l -i drp e0478a1 -- .agents` → 134 files; `-- docs '*.md' ':!.agents'` → 40 files; no skill names a removed module | T13, T14 |
| Historical identity | migration `20261117090000_drp_baseline`, `apps/api/src/test/migration/drp-baseline.test.ts:24` | N5 (never renamed) |

## Acceptance criteria

| AC | Criterion | Negative or boundary case | Task |
|---|---|---|---|
| AC1 | No active `drp` name remains | The N8 scan prints nothing | T15 |
| AC2 | Every workspace import uses `@ticketing/*` | A source file with `@drp/` fails `ticketing-scope.test.ts` | T2 |
| AC3 | The catalog holds only `ticketing:` keys of the kept modules; the manifest file equals the catalog | A token with `drp:activity-log:read` gets 403 on the activity log list; the manifest never lists `sso:ticketing:access` | T2, T5, T12 |
| AC4 | Ticketing never shares a cookie name, a Redis database index, a PASETO key, or a test database with DRP | The test guard refuses `drp_test` and `other_test`; the API does not start without `REDIS_DB`; the callback deletes only `TICKETING-SSO-LOGIN` | T0, T5 |
| AC5 | The removed API routes do not exist | With a token that holds the removed module's `ticketing:<module>:read` key and `ticketing:activity-log:read`: 404 on `/api/app/finished-goods`, `/warehouses`, `/outlets`, `/fg-grouping`; anonymous: 401; control `/api/app/activity-logs` 200 | T4 |
| AC6 | The removed screens do not exist | The route tree and the sidebar have no removed module | T8 |
| AC7 | The kept modules keep their behavior | Their existing tests pass at T0 and at the end | T0, T4, T5, T8 |
| AC8 | The web app shows Ticketing | Brand fallback, web app manifest, storage keys, and print channel use the new names | T9 |
| AC9 | Bun 1.4.5 is the pin | `bun run check:bun` fails on another runtime | T2 |
| AC10 | Postman cannot write to the DRP collection | `postman:push` without `POSTMAN_COLLECTION_UID` stops before any network call | T13 |
| AC11 | SSO login asks ERP for client `ticketing` with the API callback | The authorize redirect has `client_id=ticketing` and `redirect_uri=http://localhost:4000/api/auth/sso/callback` by default; an ID token for audience `drp` is refused | T5 |

## Per position

Hand-off order: ARC → BE / FE → ARC (records) → QA. Solo mode: one holder in every position.
SA is `n/a`: discovery is the `## Discovery` and `## Acceptance criteria` sections.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| ARC | Mikael | T1–T3, T12, T13–T15 | Start bundle approved, `self-review ARC` row, contract SHA (T2, then T12). Records: living docs, skills, ADR 0011 `Accepted`, Postman, branch CODE review `APPROVED` | BE, FE (Mikael); after T15: QA (Mikael) |
| BE | Mikael | T0, T4, T5, T6, T7 | `be` tasks in the ledger, affected tests and type check green, BE security evidence, BE CODE review `APPROVED` | ARC (Mikael) |
| FE | Mikael | T8–T11 | `fe` tasks in the ledger, affected tests, type check, and web build green, FE security evidence, FE CODE review `APPROVED` | ARC (Mikael) |
| QA | Mikael | T16–T19 | QA report PASS (every BB and WB row PASS; a live ERP login is out of scope), no open high or medium finding, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in
`branch-finish` §2. It is not a task. T14 edits the skills, so T16–T19 and `branch-finish` run in
a new session that loads the renamed skills (`AGENTS.md` → Skills, L013).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle | – |
| T0 | be | BE | tests | no tracked file: `apps/api/.env`, `apps/api/.env.test` (gitignored), databases `ticketing` and `ticketing_test`, own `REDIS_DB` for development and test, own `PASETO_LOCAL_KEY`; `.env` holds the Ticketing values (`ERP_OIDC_CLIENT_ID=ticketing`, `REFRESH_COOKIE_NAME=TICKETING-REFRESH-TOKEN`, API callback) | `backend-testing`, `backend-database` | S04 | Ask the user before `createdb` (N2). `bun install`; `bunx prisma generate` from `apps/api`; print host, port, and database of each URL before any write; `env DATABASE_URL=<dev url> bunx prisma migrate deploy` and `migrate status`, the same with `<test url>` (not `prisma-test-target.sh`); `bun run --cwd apps/api test` (baseline, result recorded); `bun run --cwd apps/web test:logic`; `bun run --cwd apps/web test:ui`; `bun run --cwd packages/shared gate`. T0 writes `Environment per track` (N7) | T1 |
| T2 | contract | ARC | shared contract | `package.json` (`name`, `packageManager` → `bun@1.4.5`), `bun.lock`, `turbo.json`, `apps/api/package.json` (`name`, deps, `test:setup` fallback URL user and database `ticketing` / `ticketing_test`), `apps/web/package.json`, `packages/shared/package.json`, `packages/shared/src/rbac/` (group `drp` → `ticketing`, keys `drp:` → `ticketing:`, tests), every `.ts`/`.tsx` file in `apps/`, `packages/`, `scripts/` with `@drp/`, `PERMISSIONS.drp`, or an active `"drp:` key (N1 exceptions), `apps/api/src/test/activity-log/permissions.test.ts`, `scripts/__tests__/default-ports.test.ts` (`TICKETING_SCOPE_ROOT`), `scripts/__tests__/drp-scope.test.ts` → `ticketing-scope.test.ts` (brand assertion removed) | `backend-auth`, `frontend-auth`, `backend-dev-flow` | H07, G12, G13, FD01, S08 | `bun test scripts/__tests__/ticketing-scope.test.ts` fails first (new `@drp/` and `"drp:` assertions), then passes; `bun run check:bun`; `bun install`, then `bun install --frozen-lockfile`; `bun run --cwd packages/shared gate`; `bun run typecheck` (Turbo, API build first); from `apps/api`: `NODE_ENV=test bun test --serial --timeout 60000 src/test/activity-log src/test/lib/paseto.test.ts`; `bun run check:parity`; `bun run test:scripts` | T0 |
| T3 | contract | ARC | hand-off | – | none (hand-off) | – | Contract SHA of T2 in `Execution Context`; next BE and FE (Mikael) | T2 |
| T4 | be | BE | module scaffold | delete `apps/api/src/modules/application/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/api/src/test/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/api/src/lib/erp-integration-client.ts`; edit `apps/api/src/modules/application/app.routes.ts`, `apps/api/src/config/env.ts` (`ERP_INTEGRATION_*` only), `apps/api/.env.example` (`ERP_INTEGRATION_*` only), `apps/api/src/test/integration/integration-auth.test.ts`, `apps/api/src/test/lib/logger.test.ts`; new `apps/api/src/test/app/removed-routes.test.ts` | `backend-module`, `backend-testing` | A01, A08, S24, G13 | `removed-routes.test.ts` (AC5) fails first: with a token that holds the removed modules' `ticketing:<module>:read` keys (after T2) and `ticketing:activity-log:read`, `/api/app/finished-goods`, `/warehouses`, `/outlets`, `/fg-grouping` answer a status other than 404; control `/api/app/activity-logs` answers 200. After the deletion: 404, 401 anonymous, control 200. `bun run typecheck`; from `apps/api`: `NODE_ENV=test bun test --serial --timeout 60000 src/test/app src/test/integration src/test/lib src/test/arch`; `bun run --cwd apps/api check:conventions` | T3 |
| T5 | be | BE | auth, jobs | `apps/api/src/config/env.ts` (defaults: `APP_NAME`, `REFRESH_COOKIE_NAME`, `ERP_OIDC_CLIENT_ID`, `ERP_OIDC_REDIRECT_URI` → `:4000`; `REDIS_DB` required, no default), `apps/api/src/modules/auth/sso/sso.controller.ts` (`TICKETING-SSO-LOGIN`), `apps/api/src/config/queue.ts` (`BULL_PREFIX`), `apps/api/src/test/test-environment.ts` and `test-environment.test.ts` (guard accepts only `ticketing…_test`; no `REDIS_DB` fallback to `"0"`), `apps/api/scripts/prisma-test-target.sh`, `apps/api/.env.example` (Ticketing values, own `REDIS_DB` values, `PASETO_LOCAL_KEY` note, `POSTMAN_COLLECTION_UID` hint without the DRP UID), `.github/workflows/sop-gate.yml` (user, databases, and health checks `ticketing`; explicit `REDIS_DB` in both API jobs), `apps/api/src/test/lib/env.defaults.test.ts`, `apps/api/src/test/queues/job-schedule.test.ts`, `apps/api/src/test/auth/**` (incl. `sso/helpers.ts`), `apps/api/src/test/middleware/**`, new `apps/api/src/test/activity-log/legacy-permission.test.ts` (403 for a `drp:` key), new `apps/api/src/test/auth/sso/legacy-audience.test.ts` (audience `drp` refused) | `backend-auth`, `backend-jobs`, `backend-testing` | S04, S15, S20, J01, G13 | Tests fail first, then pass: literal defaults (cookie names, `APP_NAME`, client id, redirect URI); start fails without `REDIS_DB`; `redisClient` and `bullConnection` use `env.REDIS_DB`; guard refuses `drp_test` and `other_test`; callback with both `SSO-LOGIN` and `TICKETING-SSO-LOGIN` reads and deletes only the Ticketing cookie; a token with `drp:activity-log:read` gets 403; authorize redirect has `client_id=ticketing`; ID token audience `drp` refused (AC3, AC4, AC11). From `apps/api`: `NODE_ENV=test bun test --serial --timeout 60000 src/test/auth src/test/middleware src/test/queues src/test/lib src/test/activity-log src/test/test-environment.test.ts`; `bun run test:setup` (with `.env.test`); `bun run test:migration`; effective config printed (`client id`, callback, cookie, `REDIS_DB`). From the repo root: `grep -n -e POSTGRES_USER -e POSTGRES_DB -e DATABASE_URL -e pg_isready -e REDIS_DB .github/workflows/sop-gate.yml` shows only `ticketing` values and an explicit `REDIS_DB` for both API jobs (port `55439` kept). The `test:setup` fallback without `.env.test` runs in CI (local role `ticketing` is not assumed) | T4 |
| T12 | contract | ARC | shared contract | delete `packages/shared/src/{fg-grouping,finished-goods,outlet,warehouse}/`; edit `packages/shared/src/rbac/{permissions,permission-dependencies,permission-levels}.ts` and their tests (keys of the removed modules out; a `group` on each kept leaf: `Log Aktivitas`, `Integrasi`), `packages/shared/src/index.ts`, `packages/shared/src/enums.ts` when it holds their enums; new `packages/shared/src/rbac/sso-manifest.ts` with `sso-manifest.test.ts`, a `manifest` script in `packages/shared/package.json`, generated `docs/integration/ticketing-permissions.json` | `backend-auth`, `backend-module` | H06, H07, D06, S01 | `sso-manifest.test.ts` fails first: output equals catalog, levels, dependencies, and groups; `format` 1, `app` `ticketing`, no `sso:` key; ERP rules hold (key pattern, description and group length, no control characters, `level`, `depends_on` in the file, no cycle); the committed file equals the builder output (AC3). Generate twice to `/tmp` and `cmp` the bytes; `bun run --cwd packages/shared gate`; `bun run typecheck`; `bun scripts/check-parity.ts --strict`. Its commit is the final contract SHA (N4) | T4, T8 |
| T6 | be | BE | self-review | – | `backend-security-review` | – | `bun run typecheck` green; evidence `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`; ledger row `self-review BE` | T5, T12 |
| T7 | be | BE | hand-off | – | none (hand-off) | – | CODE review of the `be` commits by codex `APPROVED` (`docs/reviews/2026-12-16-rename-drp-to-ticketing-code-be-r<n>.md`); next ARC (Mikael) | T6 |
| T8 | fe | FE | route, ui | delete `apps/web/src/features/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/web/src/app/(application)/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/web/src/test/{fg-grouping,finished-goods,outlet,warehouse}/`; edit `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/routeTree.gen.ts` (generated), `apps/web/.env.example` (`VITE_GOOGLE_*_SHEET_URL`), `apps/web/src/test/layout/*`, `apps/web/src/test/components/table/data-table-grid.test.tsx`, `apps/web/src/test/integration-client/*` | `frontend-route`, `frontend-ui`, `frontend-testing` | FA01, FT02, FD01 | The sidebar and route tests that list the removed modules change first and fail, then pass (AC6). Order: delete, then `bun run --cwd apps/web build` (regenerates `routeTree.gen.ts`; its diff removes only the four modules), then `bun run typecheck`, `bun run --cwd apps/web test:logic`, `bun run --cwd apps/web test:ui` | T3 |
| T9 | fe | FE | ui | `apps/web/src/lib/brand.ts`, `apps/web/src/test/lib/brand.test.ts` (edit the fallback expectation), new `apps/web/src/test/lib/public-assets.test.ts`, `apps/web/public/manifest.json`, `apps/web/public/print-host.html` (`ticketing-print:`), `apps/web/src/app/(application)/route.tsx` (sidebar key), `apps/web/src/features/auth/auth.sso.ts` (`ticketing.sso.attempts`), `apps/web/src/lib/ssr.ts` comment, other `DRP` UI strings and comments in `apps/web/src/`, `apps/web/src/test/layout/topbar.test.tsx`, `apps/web/src/test/auth/auth.bootstrap.test.ts` | `frontend-ui`, `frontend-testing` | FU01, FT03 | Fail first with the new names, then pass (AC8): `brand.test.ts`, `auth.bootstrap.test.ts`, `public-assets.test.ts` (`name`, `short_name`, print channel prefix) via `bun run --cwd apps/web test:logic`; `topbar.test.tsx` via `bun run --cwd apps/web test:ui`; `bun run typecheck` | T8 |
| T10 | fe | FE | self-review | – | `frontend-security-review` | – | `bun run typecheck` green; evidence `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md`; ledger row `self-review FE` | T9, T12 |
| T11 | fe | FE | hand-off | – | none (hand-off) | – | CODE review of the `fe` commits by codex `APPROVED` (`docs/reviews/2026-12-16-rename-drp-to-ticketing-code-fe-r<n>.md`); next ARC (Mikael) | T10 |
| T13 | docs | ARC | docs | `AGENTS.md`, `GEMINI.md`, `POLICY.md`, `docs/ai-development-flow.md`, `docs/conventions/`, `docs/testing/`, `docs/DESIGN.md`, `docs/modules/README.md`, `docs/modules/navigation.md`, `docs/modules/auth/` (`flow.md` → Configuration lists the ERP client values, AC11), `docs/product-context.md`, `docs/architecture/0011-ticketing-foundation.md` (`Accepted`), `docs/architecture/README.md`, `apps/api/README.md`, `apps/api/docs/`, `apps/web/README.md`, `apps/api/docs/postman/drp.postman_collection.json` → `ticketing.postman_collection.json` (removed requests out), `apps/api/scripts/sync-postman.ts` (file name; no default UID; exported config check and push step), new `apps/api/scripts/sync-postman.test.ts` | `module-documentation`, `backend-testing` | – | `sync-postman.test.ts` fails first: with a dummy key and a fake `fetch`, an empty UID and the old DRP UID are refused with zero network calls (AC10), run from `apps/api` with `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts` (no database reset); the real `postman:push` never runs. `bun run --cwd apps/api postman:validate`; `git grep -n -i drp` on these paths lists only N5 history; links resolve | T7, T11 |
| T14 | docs | ARC | docs | `.agents/` (134 files), `.claude/CLAUDE.md`, `.gemini/` | `module-documentation`, `lessons-learned` | – | `git grep -n -F '@drp/' -- .agents .claude .gemini`, the same with `drp:`, `PERMISSIONS.drp`, and `drp-print` → no hit; `bun run test:scripts` | T13 |
| T15 | docs | ARC | hand-off | – | none (hand-off) | – | AC1: the N8 scan prints nothing. Branch CODE review `APPROVED` (`docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r<n>.md`). Next QA (Mikael) in a new session | T14 |
| T16 | qa | QA | black box | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → Black box | `frontend-testing`, `backend-testing` | – | One BB row per AC with evidence that runs without ERP (route tests with a PASETO session, UI tests with a mocked session). AC5 with a valid session and anonymous. One row opens each kept screen with a valid session. A live ERP login is out of scope (non-goal) | T15 |
| T17 | qa | QA | white box | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | One WB row per ADR 0011 decision with `path:line` and its test; both security evidence files PASS; the three CODE reviews `APPROVED` | T15 |
| T18 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA` | T16, T17 |
| T19 | qa | QA | hand-off | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → Sign-off | none (hand-off) | – | Sign-off only when every BB and WB row is PASS (`docs/qa/README.md`); then `branch-finish`, end stop (stop before push) | T18 |

Notes:
- N1: T2 changes names only. Its scripted replacement covers these exact tokens: `@drp/`,
  the catalog group `drp:` inside `CATALOG`, `PERMISSIONS.drp`, the `"drp:` key strings,
  `module: "drp"` in the catalog tests and in `apps/api/src/test/activity-log/permissions.test.ts:9`,
  `DRP_SCOPE_ROOT`, the root package name, and `packageManager`. Historical literals stay: the
  decrypted claim in `apps/api/src/test/lib/paseto.test.ts:24` and the old-key fixture of the T5
  403 test. It runs
  `bun install` after the replacement. T2 changes no runtime value (cookies, prefix, brand). The
  scope test checks only `.ts`, `.tsx`, and `package.json` files for `@drp/` and `"drp:`; it
  keeps the `@erp/` check and its self-match guard. Its allowlist names the two historical
  fixture files only: `apps/api/src/test/lib/paseto.test.ts` and the T5 403 test
  `apps/api/src/test/activity-log/legacy-permission.test.ts`.
- N2: T0 asks the user before it runs `createdb` and before it writes `.env` and `.env.test`. It
  picks Redis database indexes that DRP does not use and generates a new `PASETO_LOCAL_KEY`.
  Without these, every API test step reports `BLOCKED (no test database)`, never PASS.
- N3: These files had no caller before this change; AGENTS.md guideline 6 says mention, not
  delete: `apps/web/src/shared/period-month-options.ts`, and
  `packages/shared/src/lib/{unit-price,decimal,ambiguous-number,sanitize-number}.ts`.
- N4: Deletion order is consumers first: `be` (T4) and `fe` (T8) remove the callers, then T12
  removes the shared schemas and keys. "Contract first" is for additions. T12 is a contract
  re-lock: its commit replaces the T2 SHA as the final `Contract SHA`.
- N5: Historical records keep `DRP`: ADRs 0001–0010, the lessons index rows, the review records,
  the migration folder `20261117090000_drp_baseline` and `drp-baseline.test.ts`, and the words
  "DRP foundation" or "copied from DRP" where they describe the origin.
- N6: A live login needs the ERP `IntegrationClient` `ticketing` and its secret. That is out of
  scope; QA evidence runs without ERP.
- N7: `Environment per track` holds only database names, Redis indexes, and ports. For PASETO it
  says only "own key generated". No secret goes into the plan.
- N8: The AC1 scan, from the repo root, in three parts. (a) Excluded paths (history, N5):
  `docs/reviews/`, `docs/plans/`, `docs/architecture/0*` (ADRs 0001–0011), `docs/architecture/README.md` (the ADR index),
  `docs/lessons/README.md`, `apps/api/prisma/migrations/20261117090000_drp_baseline/`,
  `apps/api/src/test/migration/drp-baseline.test.ts`. (b) Excluded negative fixtures that the plan
  requires: `apps/api/src/test/lib/paseto.test.ts`, `scripts/__tests__/ticketing-scope.test.ts`,
  `apps/api/src/test/test-environment.test.ts`, `apps/api/src/test/activity-log/legacy-permission.test.ts`,
  `apps/api/src/test/auth/sso/legacy-audience.test.ts`, `apps/api/scripts/sync-postman.test.ts`.
  (c) In every other file, a remaining line must contain an origin phrase: `DRP foundation`,
  `copied from DRP`, `drp-mwsh`, `0007-drp-foundation`, or `2026-11-17-drp-foundation`. The
  command is `git grep -n -i drp` with the (a) and (b) paths as `:!` pathspecs, filtered by
  `grep -v -i -E` on the (c) phrases. Its output is empty.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | Claude (this session) | `refactor/rename-drp-to-ticketing` | T2 files (names only); T12 files; `docs/integration/ticketing-permissions.json`; its ledger rows | runtime values, other `docs/` |
| be | Claude (this session) | same branch | T0 (untracked env only), T4, T5 files; `.github/workflows/sop-gate.yml`; its own evidence and CODE review files in `docs/reviews/`; its ledger rows and `Environment per track` | `apps/web/`, `packages/`, other `docs/`, `.agents/` |
| fe | Claude (this session) | same branch | T8, T9 files; `apps/web/src/routeTree.gen.ts`; its own evidence and CODE review files in `docs/reviews/`; its ledger rows | `apps/api/`, `packages/`, other `docs/`, `.agents/`, `scripts/` |
| docs | plan owner (ARC) | same branch, after T7 and T11 | T13 and T14 files, `apps/api/scripts/sync-postman.ts`, the plan and its ledger, the branch review files | `apps/*/src/`, `packages/` |
| qa | QA (Mikael), new session | same branch, after T15 | `docs/qa/2026-12-16-rename-drp-to-ticketing.md`, its review records, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

One session runs the tracks one after another, so no two tracks edit a file at the same time.
Each shared file still has one writing track: `scripts/__tests__/ticketing-scope.test.ts` (T2),
`apps/api/package.json` (T2), `packages/shared/**` (contract: T2, then T12), `apps/api/.env.example`
(be: T4, then T5), `apps/api/src/config/env.ts` (be: T4, then T5). Every track may append its own
ledger rows; T0 writes `Environment per track`.

## Execution Context

- Execution mode: `1` (Full execution; user, start bundle 2026-12-16; plan and ADR 0011 approved at `cd2ea18`)
- Transport: `inline`
- Orchestrator: `none`
- Doc author: `claude:claude-opus-5-5`
- Doc reviewer: `codex:gpt-6.2-astra (codex default), effort high` (one combined DESIGN+PLAN review, user instruction 2026-12-16)
- Main executor (contract, or the only track; solo: may also run `be`): `claude:claude-opus-5-5 (this session)` (user choice 2026-12-16)
- Parallel executors: `be = claude:claude-opus-5-5 (this session); fe = claude:claude-opus-5-5 (this session)` (user choice: inline, this session runs every track)
- Code reviewer: `agy:gemini-4-neon-high, effort high` (user choice at the start bundle 2026-12-16, after the Codex quota ran out)
- Review cap: `5`
- Finish: `stop before push`
- GitHub tracking: `no` (no GitHub remote; `origin` is the local bare repo `../.remotes/ticketing.git`)
- Team mode: `solo`
- Positions: `SA=n/a (discovery in this plan, user instruction); ARC=Mikael; BE=Mikael; FE=Mikael; QA=Mikael`
- QA report: `docs/qa/2026-12-16-rename-drp-to-ticketing.md`
- Contract SHA: `a902850` (final, T12 re-lock; T2 was `51a033c`)
- Team mode change: `docs/team-holders` (team mode) merges after this branch (user decision 2026-12-16)
- Fork SHA: `n/a` (inline, one branch)
- Base commit: `e0478a1`
- Environment per track: all tracks inline on one checkout. Postgres `localhost:5432` development `ticketing`, test `ticketing_test`. Redis: own instance `127.0.0.1:6390` (data dir `~/.local/share/ticketing-redis`; the shared `6379` has no free index), development `REDIS_DB=0`, test `REDIS_DB=1`. API port 4000, Vite port 4001. PASETO: own key generated (T0)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review ARC | – | claude:claude-opus-5-5 | e0478a1 → 131af90 | plan checklist (`feature-plan` → Checklist) | 0 | First version checked; superseded by the r1 revision row below |
| review PLAN r1 | – | codex:gpt-6.2-astra high | a78fe35 | `codex exec -s read-only` | 0 | REVISE, 23 findings (6 high); all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r1.md` |
| self-review ARC | – | claude:claude-opus-5-5 | a78fe35 → (this commit) | plan checklist after r1 | 0 | Every task has Owner, REQUIRED SKILL, Rules or `–`, Verification; groups in hand-off order with self-review and hand-off rows; every AC maps to a task; one writing task per shared file; QA in a new session after the skill edit |
| review PLAN r2 | – | codex:gpt-6.2-astra high | b75669c | `codex exec -s read-only` (delta) | 0 | REVISE, 18 findings (4 high), all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r2.md` |
| self-review ARC | – | claude:claude-opus-5-5 | b75669c → (this commit) | plan checklist after r2 | 0 | No pipe in a table cell (board renders without warning); T12 on the contract track; every AC has a task; no secret in the plan; QA evidence runs without ERP |
| review PLAN r3 | – | agy:gemini-4-neon-high high | 979f758 | `agy --mode plan --sandbox` | 0 | REVISE, 7 findings (2 high), 6 accepted, 1 accepted in part (F4): `docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r3.md`. Two Codex attempts failed on quota (not rounds) |
| self-review ARC | – | claude:claude-opus-5-5 | 979f758 → (this commit) | plan checklist after r3 | 0 | One writing track per file; CI sets `REDIS_DB`; QA row matches T16/T19; AC1 scan deterministic (N8) |
| review PLAN r4 | – | agy:gemini-4-neon-high high | 4b218be | `agy --mode plan --sandbox` | 0 | REVISE, 3 findings (0 high, 2 medium), all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r4.md` |
| self-review ARC | – | claude:claude-opus-5-5 | 4b218be → (this commit) | plan checklist after r4 | 0 | T5 runs `src/test/activity-log`; N8 (a) covers ADRs 0001–0011 and the ADR index; notes in order |
| review PLAN r5 | – | agy:gemini-4-neon-high high | f997e84 | `agy --mode plan --sandbox` | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-plan-r5.md` |
| approval | – | user | cd2ea18 | start bundle | – | Plan and ADR 0011 approved; Execution mode 1; Code reviewer agy:gemini-4-neon-high high |
| T0 | T0 | claude:claude-opus-5-5 | 377851d → 377851d (no tracked file) | `createdb` x2 (user approved); Redis `6390`; `bun install`; `prisma generate`; `migrate deploy` and `migrate status` per URL; API `NODE_ENV=test bun test --serial --timeout 60000 --path-ignore-patterns '**/migration/**'`; web `test:logic`, `test:ui`; shared `gate` | 0 (install: prepare `check:bun` 1) | Baseline: API 1330 pass 0 fail; web logic 610 pass; web UI 392 pass; shared gate 195 pass. Deviation: the API `test` script and `bun install` prepare run `check:bun`, which fails on the old pin 1.3.14 until T2; the test command ran directly. Incident: port 6380 had an older Redis on `*:6380`; the own instance moved to 6390. 6379 key counts unchanged. Lesson: L159 candidate (check a port with `lsof` before starting a service) |
| T2 | T2 | claude:claude-opus-5-5 | 6e24191 → 51a033c | `bun test scripts/__tests__/ticketing-scope.test.ts` (RED: 2 fail on `@drp/` and `"drp:`; GREEN 3 pass); `bun install`; `bun install --frozen-lockfile`; `bun run check:bun`; `bun run --cwd packages/shared gate`; `bun run typecheck`; API `src/test/activity-log` + `paseto.test.ts`; `bun run check:parity`; `bun run test:scripts` | 0 | Scripted rename of 151 files (`@drp/` 132, `PERMISSIONS.drp` 147, `"drp:` 120 all permission keys, `module: "drp"` 5). Shared 195 pass; typecheck 4/4; API 43 pass; parity 0 error; scripts 227 pass. Lesson L159 (T0 incident) in this commit. `lessons check` warns L124 missing from the index (entry removed in the reset, 2026-12-16) |
| hand-off contract | T3 | claude:claude-opus-5-5 | 51a033c | – | – | Contract SHA `51a033c`; next BE and FE (Mikael, solo) |
| T4 | T4 | claude:claude-opus-5-5 | 4323c9f → 96fbd09 | `removed-routes.test.ts` (RED: 4 fail, the routes answered non-404); `bun run typecheck`; API `src/test/app src/test/integration src/test/lib src/test/arch`; `check:conventions` | 0 | 4 modules, their tests, and the ERP client deleted; `ERP_INTEGRATION_*` out of `env.ts`, `.env.example`, and the local `.env`. typecheck 4/4; API 115 pass; conventions 0 error. `logger.test.ts` and `integration-auth.test.ts` only use the word "outlet" as sample data: no edit. No lesson |
| T5 | T5 | claude:claude-opus-5-5 | 96fbd09 → 845327b | RED then GREEN: API `src/test/auth src/test/middleware src/test/queues src/test/lib src/test/activity-log src/test/test-environment.test.ts`; `bun run test:setup`; `bun run test:migration`; effective config print; CI grep from the root; `bun run check:workflow` | 0 | RED: env defaults, guard, prefix, and every SSO test that reads the login cookie failed for the old names. GREEN 316 pass. test:setup targets `ticketing_test` and creates `ticketing_shadow`; migration 4 pass. Effective: client `ticketing`, callback `:4000`, cookies `TICKETING-*`, Redis `127.0.0.1:6390/0`, prefix `ticketing`. CI: both API jobs `ticketing` user and database and `REDIS_DB: 1`; `sop-gate` job imports no env (arch tests). Guard keeps the development Redis default `"0"` in `developmentTargets` (stricter); only the test-target fallback is gone. Incident: the first login-cookie test hung 60 s (child kept a Redis connection); fixed with `process.exit(0)` in the child script. No lesson (test-authoring slip, fixed in the same task) |
| T8 | T8 | claude:claude-opus-5-5 | 1b957fb → 13693ff | RED: `vitest run src/test/layout` (8 fail on the four modules); `bun run --cwd apps/web build` (route tree regenerated first); `bun run typecheck`; `test:logic`; `test:ui` | 0 | Route tree diff: 131 lines removed, only the four modules. typecheck 4/4; logic 250 pass; UI 161 pass after `menu-search.test.tsx` was updated (it asserted the menu titles, which the URL and key grep missed; inside `src/test/layout/*`). `list-page.ts` and `detail-page.ts` kept (ADR 0011 item 6); `period-month-options.ts` kept (no caller before, N3). No lesson |
| T4 fix | T4 | claude:claude-opus-5-5 | 13693ff → f71bce4 | API `src/test/app` | 0 | Test name and comment use the N8 origin phrase "DRP foundation" (found by the T8 leftover grep). 12 pass. No lesson |
| T9 | T9 | claude:claude-opus-5-5 | f71bce4 → dea5649 | RED: `test:logic` 5 fail, `test:ui` 5 fail on the old names; GREEN: `test:logic`, `test:ui`, `bun run typecheck` | 0 | Scripted rename in `apps/web` src, public, `.env.example` (storage keys, print channel, cookie name in comments, `DRP` word 20). logic 252 pass; UI 161 pass; typecheck 4/4. No lesson |
| T12 | T12 | claude:claude-opus-5-5 | dea5649 → a902850 | RED: `bun test src/rbac` (module missing, 8 keys without group); GREEN: `bun run --cwd packages/shared gate`; manifest generated three times and compared with `cmp`; `bun run typecheck`; `bun scripts/check-parity.ts --strict`; API `src/test/activity-log src/test/integration-client src/test/app`; web `test:logic` | 0 | Shared 75 pass; typecheck 4/4; parity strict 0 error; manifest byte-identical; API 61 pass; web logic 252 pass. `getAllPermissions()` now types `group` as required (the catalog requires it). Incident: first gate failed with TS2769 (test typed group as optional); fixed in the same task. No lesson |
| hand-off contract | T12 | claude:claude-opus-5-5 | a902850 | – | – | Final contract SHA `a902850` |
| security be | T6 | claude:claude-opus-5-5 | 8c33b6d → c02f76d | `backend-security-review`; `bun audit`; `check:security` | 0 | `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`: 0 BSEC finding; pre-existing `bun audit` advisories (9; no version change in this branch) for a `chore/` follow-up; Postman default UID tracked by T13 |
| self-review BE | T6 | claude:claude-opus-5-5 | c02f76d | security checklist and owasp coverage | 0 | Every remaining application route has `requirePerm` (me exempt); evidence PASS after commit |
| security fe | T10 | claude:claude-opus-5-5 | c02f76d → d3e06ac | `frontend-security-review`; `check:security` | 0 | `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md`: one 🟡 (print-report skill drift, T14); scan `security-quality: PASS (140 changed files, 2 security scope(s))` |
| self-review FE | T10 | claude:claude-opus-5-5 | d3e06ac | security checklist and owasp coverage | 0 | No token, storage, redirect, or rendering change beyond renamed keys |
| review CODE be r1 | T7 | agy:gemini-4-neon-high high | c02f76d | 3 slices, `agy --mode plan --sandbox` | 0 | REVISE: slice 1 (3 medium, 2 low), slice 2 (3 medium, 3 low), slice 3 APPROVED (2 low); all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-be-r1.md`; fixes `090b8cc`, `3731454` |
| review CODE fe r1 | T11 | agy:gemini-4-neon-high high | d3e06ac | 4 slices, `agy --mode plan --sandbox` | 0 | REVISE: slice 1 (1 medium); slices 2–4 APPROVED (2 low); all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-fe-r1.md`; fixes `106d61c`, `3731454` |
| review CODE be r2 | T7 | agy:gemini-4-neon-high high | fa42983 | `agy --mode plan --sandbox` (delta `c02f76d..fa42983`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-be-r2.md` |
| hand-off be | T7 | claude:claude-opus-5-5 | fa42983 | – | – | be track closed (solo, inline); next ARC (Mikael) for records |
| review CODE fe r2 | T11 | agy:gemini-4-neon-high high | fa42983 | `agy --mode plan --sandbox` (delta `d3e06ac..fa42983`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-fe-r2.md` |
| hand-off fe | T11 | claude:claude-opus-5-5 | fa42983 | – | – | fe track closed (solo, inline); next ARC (Mikael) for records |
| T13 | T13 | claude:claude-opus-5-5 | 5cdaaef → d0ffcf9, 11ee3dd | RED: `sync-postman.test.ts` (module shape missing); GREEN: `NODE_ENV=test ARCH_ONLY=1 bun test scripts/sync-postman.test.ts`; `bun run --cwd apps/api postman:validate`; push without UID (exit 1) and with the DRP UID (refused); drp grep on T13 paths; relative link check | 0 | Postman collection renamed, 4 folders removed, push guarded (6 pass). Living docs renamed by script with origin phrases protected; manual rewrites where the script produced wrong text ("Ticketing adalah Distribution Requirements Planning", the rename paragraphs). ADR 0011 Accepted; ERP client values in `docs/modules/auth/flow.md`. 4 links to deleted DRP plans replaced by text. No lesson |
| T14 | T14 | claude:claude-opus-5-5 | 11ee3dd → 8256d11 | `git grep -n -F` for `@drp/`, `drp:`, `PERMISSIONS.drp`, `drp-print` in `.agents .claude .gemini` → 0 each; `bun run test:scripts`; `bun run check:workflow`; `lessons.ts check` | 0 | 134 skill files renamed; planning-run example replaces the DRP run; worktree path `../ticketing-<short-name>`. scripts 227 pass; workflow 0 error. Deviation: this commit also edits T13 files (`docs/product-context.md`, `apps/api/README.md`) and lesson L159 to remove citations of the plan file name, which N8 would flag. No lesson |
| T15 fix | T15 | claude:claude-opus-5-5 | 8256d11 → 23b261b, a2ad942, 39ec187 | N8 scan (RED: 37 lines); API full suite; `bun run typecheck`; `bun install --frozen-lockfile`; `lessons.ts check`; `check:security`; `bun scripts/check-parity.ts --strict` | 0 | Renamed the DRP words left in API comments, test names, fixtures, seed actor, licence, `.gitignore`, `bun.lock` root name; kept origin phrases on one line in three docs. Scan after the fix: one false positive (integrity hash of `crossws` in `bun.lock`). API 451 pass; typecheck 4/4 after the `sync-postman` typing fix (TS5097, TS2741, TS2559); `security-quality: PASS (330 changed files, 2 security scope(s))`; parity strict 0 error. Lessons L160 (scan before the first review), L161 (type check every `.ts` task) |
| review CODE branch r1 | T15 | agy:gemini-4-neon-high high | 39ec187 | 3 slices, `agy --mode plan --sandbox` | 0 | REVISE: 13 medium, 10 low (12 medium, 9 low after removing duplicates), all accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r1.md`; fixes `650760d`, `ced15a8`, `59d5260` |
| review CODE branch r2 | T15 | agy:gemini-4-neon-high high | c8511f3 | `agy --mode plan --sandbox` (delta) | 0 | REVISE: 1 medium, 1 low, accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r2.md`; fix `589ffcd` |
| review CODE branch r3 | T15 | agy:gemini-4-neon-high high | b95c963 | `agy --mode plan --sandbox` (delta) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r3.md` |
| hand-off records | T15 | claude:claude-opus-5-5 | b95c963 | N8 scan (only the `bun.lock` hash false positive); branch CODE review APPROVED | 0 | Next: QA (Mikael) in a new session that loads the renamed skills (L013): T16–T19, then `branch-finish` (stop before push). AC1 status: PASS with one documented false positive |
| T16 | T16 | claude:claude-opus-5-5 | ffe3864 | N8 scan; API full suite; AC test files per file; shared `src/rbac`; `ticketing-scope.test.ts`; `sync-postman.test.ts`; web `test:logic`, `test:ui`; live API smoke on `127.0.0.1:4000` (`/health`, anonymous removed and kept routes, SSO login) | 0 | 18 BB rows PASS (`docs/qa/2026-12-16-rename-drp-to-ticketing.md`). API 451 pass; AC files 36 pass; shared rbac 19 pass; web logic 253, UI 161 pass. Live: healthy, 401 on all removed and kept routes; SSO login → `provider_error` without a local ERP (N6). Q1 low: two kept list screens have no full-page render test (baseline gap). QA ran in worktree `qa-rename-drp-to` at `ffe3864` (the branch is checked out in the main checkout). No lesson |
| T17 | T17 | claude:claude-opus-5-5 | ffe3864 | `git diff e0478a1..ffe3864`; read both security evidence files and the three APPROVED CODE records; `check:security` | 0 | 15 WB rows PASS, one per ADR 0011 decision plus AC10. Security be and fe PASS, 0 high or medium open; `security-quality: PASS (333 changed files, 2 security scope(s))`. No lesson |
| verify | – | claude:claude-opus-5-5 | ffe3864 | `check:bun`; `prisma validate`; `migrate status` dev and test; API `gate`; shared `gate`; API `test`; `test:migration`; `bun run typecheck`; web `gate`, `test:ui`, `build`; `check-parity --strict`; `check:security`; `test:scripts`; `check:workflow`; `check-protected-branch`; `check-commit-msg`; `bun audit`; `lessons.ts check` | 0 (first web `gate` 1) | All green: API 451 + gate 15 pass, conventions 0 error; shared 76 pass; migration 4 pass; typecheck 4/4; web gate 253 pass, UI 161 pass, build ok; parity 0 error; scripts 227 pass; commit-msg 40 ok (6 subject-length warnings). `bun audit` 9 advisories, unchanged from T6 (no dependency change). Incident: the first web `gate` failed with 2 TS errors in `apps/api/src` because the new worktree had no `apps/api/dist/rpc.d.ts`; green after `bun run typecheck` (Turbo builds the API first). Known lesson L024, no new lesson |
| self-review QA | T18 | claude:claude-opus-5-5 | ffe3864 | QA checklist (`docs/qa/README.md`) | 0 | Every AC has a BB row; every ADR 0011 decision has a WB row with `path:line` and a test; both security files PASS; three CODE reviews APPROVED; no secret, token, or cookie value in the evidence; Q1 low open |
| sign-off QA | T19 | user (Mikael) | 8c323f4 | end stop: `Black box OK?` → `ya` | – | QA report `Result: PASS`, black box signed 2026-12-16. Readiness: Ready for PR. Finish: stop before push. Lessons: none new (L024 repeat) |
| fix after sign-off | – | claude:claude-opus-5-5 | 1a0223d → 8cbd024 | read the ERP validators (`client.schema.ts:93`, `sso-session.service.ts:122`, SSO README BR20) | 0 | `docs/modules/auth/flow.md` ERP client values: back-channel URI `http://localhost:4000/...` (ERP refuses `http` on `127.0.0.1`); post-logout URI has no ERP field, its origin must equal the launch URL. Docs only, no behavior change. Lesson: none new (L046 repeat: read the ERP validators before a guide names an ERP action) |
| review CODE branch r7 | – | codex:gpt-6-luna low | 8cbd024 | `codex exec -s read-only` (delta `1a0223d..8cbd024`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r7.md` |
