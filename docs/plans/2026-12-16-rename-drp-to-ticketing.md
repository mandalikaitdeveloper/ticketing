# Plan: rename the DRP foundation to Ticketing

Date: 2026-12-16 · Branch: `refactor/rename-drp-to-ticketing` (flow §2.0) · Tier: Full
Modules: none (platform change). Input: [ADR 0011](../architecture/0011-ticketing-foundation.md)
and `## Discovery` below. Module docs are skipped on the user's explicit instruction
(2026-12-16): the change designs no module behavior.

## Change brief

Ticketing starts from a copy of the DRP foundation (baseline commit `e0478a1`). This change
gives the code base its own names and removes the DRP business code, as ADR 0011 decides:

- Rename the package scope `@drp/*` → `@ticketing/*`, the permission prefix `drp:` →
  `ticketing:` (`PERMISSIONS.DRP` → `PERMISSIONS.TICKETING`), and the runtime names (client id,
  refresh cookie, BullMQ prefix, `APP_NAME`, brand fallback, sidebar storage key, databases).
- Remove the modules `fg-grouping`, `finished-goods`, `outlet`, `warehouse` (shared, api, web),
  and the ERP Integration API client with its `ERP_INTEGRATION_*` variables.
- Pin Bun 1.4.5 (ERP-FLAMBOYAN).
- Rename living docs, skills, and agent docs. Historical records (ADRs 0001–0010, the lessons
  index) keep their wording (`docs/conventions/writing-standard.md`).

Same behavior for the kept foundation modules: `auth`, `me`, `activity-log`,
`integration-client`, `dashboard`. Their existing tests pass before and after.

Non-goals: any Ticketing feature, any Prisma model change, data migration, registering the
`ticketing` SSO client in ERP (an ERP admin task, ADR 0011 → Consequences), a GitHub remote.

## Discovery

Codebase findings (2026-12-16, `git grep`; no CodeGraph index in this new repo):

| Finding | Evidence | Plan |
|---|---|---|
| 1,497 hits of `drp` in 384 tracked files | `.agents` 134 files (661 hits), `apps/web` 123, `apps/api` 72, `docs` 31, `packages/shared` 15, root and `scripts` 8 | T2 (code names), T5, T9, T13, T14 |
| Package scope in 3 `package.json` files, `turbo.json`, every import | `@drp/shared` 19 files, `@drp/api` 3; `turbo.json:9,16` | T2 |
| Permission keys `drp:*` and `PERMISSIONS.DRP.*` | `packages/shared/src/rbac/permissions.ts`, `permission-dependencies.ts`, `permission-levels.ts` and their tests (76 hits) | T2 rename, T12 delete the removed modules' keys |
| Runtime names | `apps/api/src/config/env.ts:18,44,50`, `config/queue.ts:16`, `apps/web/src/lib/brand.ts:5`, `drp.sidebar.collapsed` (3 hits) | T5, T9 |
| Test database guard accepts only `drp…_test` | `apps/api/src/test/test-environment.ts:37-59`, `apps/api/package.json:20`, `.github/workflows/sop-gate.yml:209-305` | T5 |
| Scope guard test | `scripts/__tests__/drp-scope.test.ts` checks the `@erp/` scope and the `DRP` brand | T2 extends it to `@drp/` and `drp:` (fails first), T9 changes the brand assertion |
| DRP modules outside their folders | api: `app.routes.ts`, `config/env.ts`, `lib/erp-integration-client.ts`, `test/integration/integration-auth.test.ts`, `test/lib/logger.test.ts`, `.env.example`, `README.md`, Postman; web: `sidebar.config.ts`, `lib/detail-page.ts`, `lib/list-page.ts`, `routeTree.gen.ts`, `shared/period-month-options.ts`, 6 tests under `test/layout`, `test/components/table`, `test/integration-client`, `.env.example` | T4, T8 |
| `ERP_INTEGRATION_*` used only by the removed modules | `git grep ERP_INTEGRATION` → `env.ts`, `erp-integration-client.ts`, the removed module tests | T4 |
| Shared helpers | `lib/list-query.ts` loses its only callers (kept: ADR 0011 item 6). `unit-price`, `decimal`, `ambiguous-number`, `sanitize-number` have no caller before this change (dead code; mentioned, not removed) | N3 |
| Skills name no removed module | `git grep -E "fg-grouping|finished-goods|outlet|warehouse" -- .agents` → 0 | T14 is a name change only |

QA scope: the removed endpoints and screens, and the kept foundation screens (`QA report` below).

## Per position

Hand-off order: ARC → BE / FE → ARC (records) → QA. Solo mode: one holder in every position.
SA is `n/a`: discovery is the `## Discovery` section, on the user's instruction.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| ARC | Mikael | T1–T3, T13–T15 | Start bundle approved, `self-review ARC` row, contract SHA (T2). Records: living docs, skills, ADR 0011 `Accepted`, Postman | BE, FE (Mikael); after T15: QA (Mikael) |
| BE | Mikael | T4–T7, T12 | `be` tasks in the ledger, affected tests and API type check green, security evidence | ARC (Mikael) |
| FE | Mikael | T8–T11 | `fe` tasks in the ledger, affected tests, web type check, and web build green, security evidence | ARC (Mikael) |
| QA | Mikael | T16–T19 | CODE review `APPROVED`, QA report PASS or `PENDING (user black box sign-off)`, no open high or medium finding | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in
`branch-finish` §2. It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist, every hit group of `## Discovery` has a task | – |
| T2 | contract | ARC | shared contract | `package.json`, `bun.lock`, `turbo.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `packages/shared/src/rbac/` (rename only), every file under `apps/`, `packages/`, `scripts/` that imports `@drp/*` or names `PERMISSIONS.DRP` or a `drp:` key, `scripts/__tests__/drp-scope.test.ts` → `ticketing-scope.test.ts` | `backend-auth`, `frontend-auth`, `backend-dev-flow` | H07, G12, G13, FD01, S08 | `bun test scripts/__tests__/ticketing-scope.test.ts` fails first on the new `@drp/` and `drp:` assertions, then passes; `bun run check:bun`; `bun install` (lockfile updated); `bun run --cwd packages/shared gate`; `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck`; `bun run check:parity`. See N1 | T1 |
| T3 | contract | ARC | hand-off | – | none (hand-off) | – | Contract SHA recorded in `Execution Context`; next BE and FE (Mikael) | T2 |
| T4 | be | BE | module scaffold | delete `apps/api/src/modules/application/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/api/src/test/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/api/src/lib/erp-integration-client.ts`; edit `apps/api/src/modules/application/app.routes.ts`, `apps/api/src/config/env.ts` (`ERP_INTEGRATION_*`), `apps/api/.env.example`, `apps/api/src/test/integration/integration-auth.test.ts`, `apps/api/src/test/lib/logger.test.ts` | `backend-module`, `backend-testing` | A01, A08, S24, G13 | `bun run --cwd apps/api typecheck`; `NODE_ENV=test bun test --serial --timeout 60000 src/test/integration src/test/lib src/test/arch` from `apps/api`; `bun run --cwd apps/api check:conventions` | T3 |
| T5 | be | BE | auth, jobs | `apps/api/src/config/env.ts` (`APP_NAME`, `REFRESH_COOKIE_NAME`, `ERP_OIDC_CLIENT_ID` defaults), `apps/api/src/config/queue.ts` (`BULL_PREFIX`), `apps/api/src/test/queues/job-schedule.test.ts`, `apps/api/src/test/test-environment.ts`, `apps/api/scripts/prisma-test-target.sh`, `apps/api/package.json` (`test:setup`), `apps/api/.env.example`, `.github/workflows/sop-gate.yml`, the API tests that assert these names | `backend-auth`, `backend-jobs`, `backend-testing` | S04, S20, G13 | The tests that assert the cookie name, the queue prefix, and the test-database guard fail first with the new names, then pass: `NODE_ENV=test bun test --serial --timeout 60000 src/test/queues src/test/auth src/test/test-environment*` from `apps/api` (needs `ticketing_test`, N2) | T4 |
| T12 | be | BE | shared contract | delete `packages/shared/src/{fg-grouping,finished-goods,outlet,warehouse}/`; edit `packages/shared/src/rbac/permissions.ts`, `permission-dependencies.ts`, `permission-levels.ts` and their tests (remove the keys of the removed modules), `packages/shared/src/index.ts`, `packages/shared/src/enums.ts` when it holds their enums | `backend-auth`, `backend-module` | H06, H07, D06, S01 | `bun run --cwd packages/shared gate` (the permission tests list the kept keys only); `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck`; `bun scripts/check-parity.ts --strict`. See N4 | T4, T11 |
| T6 | be | BE | self-review | – | `backend-security-review` | – | `bun run --cwd apps/api typecheck` green; evidence `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`; ledger row `self-review BE` | T5, T12 |
| T7 | be | BE | hand-off | – | none (hand-off) | – | Commits on `<branch>` (inline, no track branch); next ARC (Mikael) for records | T6 |
| T8 | fe | FE | route, ui | delete `apps/web/src/features/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/web/src/app/(application)/{fg-grouping,finished-goods,outlet,warehouse}/`, `apps/web/src/test/{fg-grouping,finished-goods,outlet,warehouse}/`; edit `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/lib/detail-page.ts`, `apps/web/src/lib/list-page.ts`, `apps/web/src/shared/period-month-options.ts` (delete if no caller is left), `apps/web/src/routeTree.gen.ts` (generated), `apps/web/.env.example` (`VITE_GOOGLE_*_SHEET_URL`), `apps/web/src/test/layout/*`, `apps/web/src/test/components/table/data-table-grid.test.tsx`, `apps/web/src/test/integration-client/*` | `frontend-route`, `frontend-ui`, `frontend-testing` | FA01, FT02, FD01 | `bun run --cwd apps/web typecheck`; `bun run --cwd apps/web test:logic`; `bun run --cwd apps/web test:ui`; `bun run --cwd apps/web build` (routes changed) | T3 |
| T9 | fe | FE | ui | `apps/web/src/lib/brand.ts` (`DEFAULT_BRAND_NAME = "Ticketing"`), the sidebar storage key, `apps/web/src/lib/ssr.ts` comment, other `DRP` UI strings and comments in `apps/web/src/`, `scripts/__tests__/ticketing-scope.test.ts` (brand assertion), the web tests that assert these names | `frontend-ui`, `frontend-testing` | FU01, FT03 | The brand assertion in `ticketing-scope.test.ts` and the sidebar storage test fail first, then pass; `bun run --cwd apps/web test:logic`; `bun run --cwd apps/web typecheck` | T8 |
| T10 | fe | FE | self-review | – | `frontend-security-review` | – | `bun run --cwd apps/web typecheck` green; evidence `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md`; ledger row `self-review FE` | T9 |
| T11 | fe | FE | hand-off | – | none (hand-off) | – | Commits on `<branch>`; next BE (Mikael) for T12 | T10 |
| T13 | docs | ARC | docs | `AGENTS.md`, `GEMINI.md`, `POLICY.md`, `docs/ai-development-flow.md`, `docs/conventions/`, `docs/testing/`, `docs/DESIGN.md`, `docs/team.md`, `docs/modules/README.md`, `docs/modules/navigation.md`, `docs/modules/auth/`, `docs/product-context.md` (Implementation Status), `docs/architecture/0011-ticketing-foundation.md` (`Accepted`), `docs/architecture/README.md`, `apps/api/README.md`, `apps/api/docs/`, `apps/web/README.md`, `apps/api/docs/postman/drp.postman_collection.json` → `ticketing.postman_collection.json` (removed module requests deleted) | `module-documentation` | – | `git grep -n -i drp -- <these paths>` lists only historical references named in N5; links resolve; `bun run --cwd apps/api postman:validate` | T7, T12 |
| T14 | docs | ARC | docs | `.agents/` (134 files), `.claude/CLAUDE.md`, `.gemini/` | `lessons-learned`, `module-documentation` | – | `git grep -n -F "@drp/" -- .agents .claude .gemini`, the same with `drp:` and with `PERMISSIONS.DRP` → no hit; `bun run test:scripts`; the remaining `DRP` words are history only (N5) | T13 |
| T15 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit SHA; next QA (Mikael) | T14 |
| T16 | qa | QA | black box | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → Black box | `frontend-testing`, `backend-testing` | – | BB rows: the removed API routes answer 404; the removed screens are not in the sidebar or the route tree; the kept screens open; login redirects to ERP with client id `ticketing`. A row that needs an ERP session is `PENDING (user black box sign-off)` until the ERP client exists (N6) | T15 |
| T17 | qa | QA | white box | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | WB rows for each ADR 0011 decision with `path:line` and its test; both security evidence files PASS; CODE review by codex `APPROVED` | T15 |
| T18 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA` | T16, T17 |
| T19 | qa | QA | hand-off | `docs/qa/2026-12-16-rename-drp-to-ticketing.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop (stop before push) | T18 |

Notes:
- N1: T2 is a pure rename. It changes names only, never behavior, so every caller fix in
  `apps/api` and `apps/web` belongs to T2 (solo mode, `feature-plan` → Ownership rules). It uses
  one scripted replacement of the exact tokens `@drp/`, `PERMISSIONS.DRP`, `drp:`, and the root
  package name, then `bun install`. No hand edits beyond what the type check flags.
- N2: The API tests need PostgreSQL databases `ticketing` and `ticketing_test` and a Redis
  `REDIS_DB` for tests. T5 asks the user before it creates them (`createdb` asks). Until they
  exist, a test step reports `BLOCKED (no test database)`, never PASS.
- N3: `unit-price`, `decimal`, `ambiguous-number`, and `sanitize-number` in
  `packages/shared/src/lib/` had no caller before this change. AGENTS.md guideline 6: mention,
  do not delete. `list-query.ts` stays for the ticket list (ADR 0011 item 6).
- N4: Deletion order is consumers first: `be` (T4) and `fe` (T8) remove the callers, then T12
  removes the shared schemas and keys. This reverses "contract first", which is for additions;
  it keeps every commit type-clean.
- N5: Historical records keep `DRP`: ADRs 0001–0010, the lessons index rows, and the words
  "DRP foundation" or "copied from DRP" where they describe the origin. Every other hit is a
  name to change.
- N6: Login needs the ERP `IntegrationClient` `ticketing` and its secret. Until the ERP admin
  registers it, QA checks the redirect URL only, not a full session.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | Claude (this session) | `refactor/rename-drp-to-ticketing` | T2 files: package manifests, `bun.lock`, `turbo.json`, `packages/shared/src/rbac/`, import specifiers and permission names in `apps/`, `packages/`, `scripts/` (rename only) | deletions; runtime name values |
| be | Claude (this session) | same branch, after T3 | `apps/api/` (T4, T5), `.github/workflows/sop-gate.yml`, `packages/shared/src/` (T12, after T11) | `apps/web/`, `docs/`, `.agents/` |
| fe | Claude (this session) | same branch, after T3 | `apps/web/` (T8, T9), `apps/web/src/routeTree.gen.ts`, `scripts/__tests__/ticketing-scope.test.ts` brand assertion (T9) | `apps/api/`, `packages/`, `docs/`, `.agents/` |
| docs | plan owner (ARC) | same branch, after T7 and T12 | T13 and T14 paths, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | QA (Mikael) | same branch, after T15 | `docs/qa/2026-12-16-rename-drp-to-ticketing.md`, its review records, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

The tracks run one after another in one session (inline), so no two tracks edit a file at the
same time. T9 edits the scope test that T2 renamed; T2 is committed before T9 starts.

## Execution Context

- Execution mode: `PENDING`
- Transport: `inline`
- Orchestrator: `none`
- Doc author: `claude:claude-opus-5-5`
- Doc reviewer: `codex:default, effort high` (one combined DESIGN+PLAN review, user instruction 2026-12-16)
- Main executor (contract, or the only track; solo: may also run `be`): `claude:claude-opus-5-5 (this session)` (user choice 2026-12-16)
- Parallel executors: `be = claude:claude-opus-5-5 (this session); fe = claude:claude-opus-5-5 (this session)` (user choice: inline, this session runs every track)
- Code reviewer: `codex:default, effort high`
- Review cap: `5`
- Finish: `stop before push`
- GitHub tracking: `no` (no GitHub remote; `origin` is the local bare repo `../.remotes/ticketing.git`)
- Team mode: `solo`
- Positions: `SA=n/a (discovery in this plan, user instruction); ARC=Mikael; BE=Mikael; FE=Mikael; QA=Mikael`
- QA report: `docs/qa/2026-12-16-rename-drp-to-ticketing.md`
- Contract SHA: `PENDING`
- Fork SHA: `n/a` (inline, one branch)
- Base commit: `e0478a1`
- Environment per track: `PENDING` (N2)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review ARC | – | claude:claude-opus-5-5 | e0478a1 → (this commit) | plan checklist (`feature-plan` → Checklist) | 0 | Every task has Owner, REQUIRED SKILL, Rules or `–`, Verification. Groups in hand-off order; each ends with self-review and hand-off. SA `n/a` by user instruction. QA report path set. Every Discovery row maps to a task. One writer per path (inline, sequential). No pasted code |
