# Plan: rbac-per-action-keys

Date: 2026-12-17 · Branch: `feature/rbac-per-action-keys` (flow §2.0) · Tier: Full
Modules: [rbac](../modules/rbac/README.md) (touches `ticket`, `department`, `auth`, `me`, `category`, `holiday`, `it-calendar`, `notification`)
Base: `main` at `a781edf`. Code tasks wait until wave 1 of FRM Rev.01 is merged (the orchestrator decides the day). Each code task rebases on the new `main` first.

## Change brief

- What: replace the three role keys with 28 per-action and data-scope keys (32 with the foundation keys). Remove `requireRole`, `deriveRole`, `holdsItStaffKey`, and the three `holds_*_key` flags.
  Add `effectiveKeys`, `ticketScope`, and a grants validator. Keep a key snapshot in `person_permissions`. Remove `role` from `/me` and `/persons`. Close gap C6.
- Why: Rev.01 §2 row 6 (user, 2026-12-17). FRM-IT-03 §IV has 15 actions with four scopes. Two checks per route disagree at the edges.
- Design: [README](../modules/rbac/README.md) (BR1 to BR18, AC1 to AC23, AB1 to AB9), [ui.md](../modules/rbac/ui.md), [api.md](../modules/rbac/api.md), [data.md](../modules/rbac/data.md),
  [flow.md](../modules/rbac/flow.md), [ADR 0023](../architecture/0023-per-action-permission-keys.md), [ERP change](../integration/ticketing-rbac-erp-change.md).
- Reviews: DESIGN `APPROVED` in round 2 at `4a328fc` ([r1](../reviews/2026-12-17-rbac-per-action-keys-design-r1.md), [r2](../reviews/2026-12-17-rbac-per-action-keys-design-r2.md)).
- Non-goals: no ticket rule or status change, no ERP code, no organization scope, no new screen. The ticket screens do not exist yet; this plan changes only what gates them.
- Release order (user Q4): ERP manifest and Jabatan first, then the Ticketing deploy. The records task hands the ERP change document to the ERP admin. ERP work is outside this repo.

## Discovery

Held in [`docs/modules/rbac/README.md`](../modules/rbac/README.md) (a module folder exists). QA scope: black box AC1 to AC23, white box BR1 to BR18.

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA (`docs/team.md` → Hand-offs).

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | T1–T3 | Ready stop passed (2026-12-17); SA hand-off note with the self-review (copied as the `self-review SA` row) | ARC (Mikael) |
| ARC | Mikael | T4–T6, T18–T21 | Start bundle approved, `self-review ARC` row, contract commit with `packages/shared gate` green and the app type checks showing errors only in the listed callers. Records: module docs, ADR 0023 `Accepted`, PRD row, Postman | BE and FE (Mikael); after T21: QA (Ragel) |
| BE | Mikael | T7–T14 | `be` tasks in the ledger, affected tests and API type check green, security checklist self-review, track PR merged into `<branch>` | ARC (Mikael) for records |
| FE | Mikael | T15–T17 | `fe` tasks in the ledger, affected tests and web type check green, security checklist self-review, track PR merged into `<branch>` | ARC (Mikael) for records |
| QA | Ragel | T22–T25 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in `branch-finish` §2, in the QA holder's session. It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/rbac/README.md`, `docs/modules/rbac/ui.md` | `feature-discovery`, `module-documentation` | – | Ready stop recorded 2026-12-17 (done) | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA` (copied from the SA hand-off note in the README `## Ready`) | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note in `docs/modules/rbac/README.md` → Ready. SA stops | T2 |
| T4 | contract | ARC | migration, shared contract | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_rbac_person_permissions/migration.sql`, `packages/shared/src/rbac/{permissions,permission-levels,permission-dependencies,permission-presets,scope,sso-manifest}.ts` and their `*.test.ts`, `packages/shared/src/rbac/roles.ts` and `roles.test.ts` (deleted), `packages/shared/src/me/me.schema.ts` and `me.schema.test.ts`, `packages/shared/src/department/person/person.schema.ts` and `person.schema.test.ts`, `packages/shared/src/ticket/ticket-access.ts`, `docs/integration/ticketing-permissions.json` | `backend-database`, `backend-auth`, `backend-endpoint` | S01, S05, H06, D11, A08 | One contract-lock commit (L111). Two phases (`orchestrator` O4): edit `schema.prisma`, stop with the migration name `rbac_person_permissions`; the main session runs `migrate dev --create-only`; review the SQL (the backfill of README BR16 with a literal key list, the CHECK `person_permissions_key_prefix`, no unintended `DROP` besides the three flags). Then from `apps/api`: `env DATABASE_URL=<track dev db> bunx prisma migrate deploy`, `migrate status`, `bunx prisma generate`; same `migrate deploy` with the test URL. Shared tests first, RED: `bun test packages/shared/src/rbac` must fail on the new presets test (AC7, AC8), the scope test (AC4, AC5, AC10, AC11), and the manifest test (AC20). Then `bun run --cwd packages/shared gate`; `bun run check:parity`; `bun run --cwd apps/api typecheck` and `bun run --cwd apps/web typecheck` show errors only in the callers of N2; `bun run --cwd apps/api test:migration` fails only in the old migration tests that read the three dropped flags (N2, fixed by T7) | T5 |
| T5 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist, every AC maps to a task, every file has one owner. Runs before T4 | T3 |
| T6 | contract | ARC | hand-off | – | none (hand-off) | – | Hand-off message: contract SHA, the callers of N2 with their type errors, next BE and FE (Mikael). ARC stops until the T14 and T17 hand-offs | T4, T5 |
| T7 | be | BE | auth, identity | `apps/api/src/middleware/permission.ts`, `apps/api/src/lib/validator.ts`, `apps/api/src/lib/person-directory.ts`, `apps/api/src/lib/persons-holding.ts` (new), `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/application/me/me.service.ts`, `apps/api/src/test/middleware/permission.test.ts`, `apps/api/src/test/lib/person-directory.test.ts`, `apps/api/src/test/lib/persons-holding.test.ts` (new), `apps/api/src/test/auth/start-session.test.ts`, `apps/api/src/test/auth/sso/sso.callback.test.ts`, `apps/api/src/test/me/me.route.test.ts`, `apps/api/src/test/setup.reset.test.ts`, `apps/api/src/test/migration/*.migration.test.ts` (callers of the old flags), `apps/api/src/test/migration/rbac-person-permissions.migration.test.ts` (new, real migrated tables, L021) | `backend-auth`, `backend-database`, `backend-testing` | S01, S05, A08, D11 | `bun run --cwd apps/api test src/test/middleware src/test/lib src/test/auth src/test/me` (RED first: AC10, AC11, AC16, AC17, AC22, AB3, AB6, AB7); `bun run --cwd apps/api test:migration` (the script `test` ignores `**/migration/**`; RED first for AC21, then every old migration test green); a test that a session holding all 32 keys makes an access token under 4 KB; `bun run --cwd apps/api typecheck` | T6 |
| T8 | be | BE | endpoint, service | `apps/api/src/modules/application/ticket/{ticket.route,ticket.controller,ticket.service,ticket.utils}.ts`, `apps/api/src/modules/application/ticket/internal/session.shared.ts`, `apps/api/src/test/ticket/{ticket.route.test,ticket.fixture,clock-default.offset.test}.ts`, the `apps/api/src/test/ticket/*.test.ts` files that call `actorKindsOf` or `allowedActions` | `backend-endpoint`, `backend-auth`, `backend-testing` | S01, S05, A01, H06 | `bun run --cwd apps/api test src/test/ticket/ticket.route.test.ts` plus the ticket utility tests (RED first: AC1 to AC3, AC6, AC9, AC15, AB4); the 401, 403, scope cases of README BR18 for each route of `ticket.route.ts`; `bun run --cwd apps/api typecheck` | T7 |
| T9 | be | BE | endpoint, service | `apps/api/src/modules/application/ticket/work/`, `apps/api/src/modules/application/ticket/reply/`, `apps/api/src/modules/application/ticket/internal/reply-record.shared.ts`, `apps/api/src/test/ticket/work/`, `apps/api/src/test/ticket/reply/` | `backend-endpoint`, `backend-auth`, `backend-testing` | S01, S05, A01, D12 | `bun run --cwd apps/api test src/test/ticket/work src/test/ticket/reply` (RED first: AC3, AC5, AB1, AB4); the existing race tests stay green; `bun run --cwd apps/api typecheck` | T8 |
| T10 | be | BE | endpoint, jobs | `apps/api/src/modules/application/ticket/summary/`, `apps/api/src/modules/application/ticket/dashboard/`, `apps/api/src/modules/application/ticket/notification/` (routes, service, `jobs/target-missed.service.ts`), `apps/api/src/modules/application/ticket/work/jobs/ticket-waiting.service.ts`, `apps/api/src/test/ticket/summary/`, `apps/api/src/test/ticket/dashboard/`, `apps/api/src/test/ticket/notification/` | `backend-endpoint`, `backend-jobs`, `backend-testing` | S01, S05, J01, A08 | `bun run --cwd apps/api test src/test/ticket/summary src/test/ticket/dashboard src/test/ticket/notification` (RED first: AC14, AB9); a test that each counter is null without its read key (ADR 0022 decision 2); `bun run --cwd apps/api typecheck` | T8 |
| T11 | be | BE | endpoint | `apps/api/src/modules/application/{department,department/person,category,holiday,it-calendar}/`, `apps/api/src/modules/application/ticket/target-default/`, `apps/api/src/test/department/`, `apps/api/src/test/category/`, `apps/api/src/test/holiday/`, `apps/api/src/test/it-calendar/`, `apps/api/src/test/ticket/target-default/` | `backend-endpoint`, `backend-auth`, `backend-testing` | S01, S05, A01 | `bun run --cwd apps/api test src/test/department src/test/category src/test/holiday src/test/it-calendar src/test/ticket/target-default` (RED first: AC12, AC13, AC18, AC19); `bun run --cwd apps/api typecheck` | T7 |
| T12 | be | BE | tests | `apps/api/src/test/arch/rbac-keys.arch.test.ts` (new route-key table: every route of the guarded route files, its key, its scope), `apps/api/src/test/ticket/ticket-route-keys.table.ts` (new data for the table) | `backend-testing`, `backend-auth` | S01, BSEC001 | `bun run --cwd apps/api test src/test/arch/rbac-keys.arch.test.ts` (RED before T8 to T11 land; AC23, BR18); a repo grep test: no `requireRole`, `deriveRole`, `holdsItStaffKey`, `holds_*_key`, or `ticketing:role:` in `apps/` and `packages/` source | T8, T9, T10, T11 |
| T13 | be | BE | self-review | – | `backend-security-review` | – | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`; affected tests green; `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD`; ledger row `self-review BE` with the security checklist (OWASP API1, API5; AB1 to AB9). No full gate here | T12 |
| T14 | be | BE | hand-off | – | none (hand-off) | – | Track PR `<branch>-be` → `<branch>`, peer CODE review by FE with the agent reviewer; merged; next ARC (Mikael) for records. BE stops | T13 |
| T15 | fe | FE | auth, ui | `apps/web/src/features/auth/{use.permissions,auth.store,auth-display}.ts`, `apps/web/src/features/auth/home-page.ts` (new `homeFor(permissions)`), `apps/web/src/components/auth/can.tsx`, `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/features/me/`, `apps/web/src/shared/permissions.ts`, `apps/web/src/test/auth/`, `apps/web/src/test/layout/` | `frontend-auth`, `frontend-testing`, `frontend-ui` | FA02, FT02, DS-N01 | `bun run --cwd apps/web test:logic src/test/auth` (RED first: AC16, AC17, home table of `ui.md`; `usePermissions` uses `effectiveKeys`, so an `is_system` session shows no "Tiket saya" key); `test:ui` for the Akses Ditolak state; `bun run --cwd apps/web typecheck`; `bun run check:parity` (warnings only in the worktree) | T6 |
| T16 | fe | FE | self-review | – | `frontend-security-review` | – | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; security evidence file; ledger row `self-review FE` (three permission layers, S01 hints only). No full gate here | T15 |
| T17 | fe | FE | hand-off | – | none (hand-off) | – | Track PR `<branch>-fe` → `<branch>`, peer CODE review by BE with the agent reviewer; merged; next ARC (Mikael) for records. `bun scripts/check-parity.ts --strict` runs after the merge. FE stops | T16 |
| T18 | docs | ARC | docs | `docs/modules/rbac/` (status `implemented`), `docs/architecture/0023-per-action-permission-keys.md` (`Accepted`), `docs/architecture/0012-person-directory-and-roles.md` (a status line: decision 2 and 6 replaced by 0023), `docs/architecture/README.md`, `docs/prd/README.md`, `docs/product-context.md`, `docs/prd/frm-it-03-rev01.md` (§1 row "users.role", §2 row 6 "Recorded in", §3.4 C6 fixed, LG-02 and LG-04 notes), `docs/integration/ticketing-rbac-erp-change.md` (status), `apps/api/docs/postman/ticketing.postman_collection.json` | `module-documentation` | – | Links resolve; `bun run --cwd apps/api postman:validate`; `bun run check:workflow`; committed before the CODE branch review | T14, T17 |
| T19 | docs | ARC | docs | `docs/modules/department/`, `docs/modules/auth/`, `docs/modules/category/`, `docs/modules/holiday/`, `docs/modules/it-calendar/`, `docs/modules/navigation.md`, `docs/modules/README.md` (each role-key row replaced by its new key; BR2 and the AC "Eka = 403" of department changed to the union rule) | `module-documentation` | – | `grep -rnE "ticketing:role:\|requireRole\|deriveRole" docs/modules` shows only history lines marked as replaced; `bun run check:workflow` | T18 |
| T20 | docs | ARC | docs | `docs/modules/ticket/` (README, api, flow, ui, data; assignment, work, reply, summary, dashboard, automation), `docs/modules/notification/` | `module-documentation` | – | Same grep as T21 on these folders; each `Permission` row names a key of `api.md`; the committed ticket docs describe `allowed_actions` by grants | T19 |
| T21 | docs | ARC | hand-off | – | none (hand-off) | – | Hand-off message: records commit, the ERP change document sent to the ERP admin with the release order, next QA (Ragel). ARC stops | T20 |
| T22 | qa | QA | black box | `docs/qa/<YYYY-MM-DD>-rbac-per-action-keys.md` → Black box | `backend-testing`, `frontend-testing` | – | One BB case per AC1 to AC23 with negative, boundary, and permission cases; run with a limited-key session, never a super-admin (L054); every row PASS | T21 |
| T23 | qa | QA | white box | `docs/qa/<YYYY-MM-DD>-rbac-per-action-keys.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | One WB row per BR1 to BR18 with `path:line` and its test; security evidence PASS; CODE branch review `APPROVED` | T21 |
| T24 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` | T22, T23 |
| T25 | qa | QA | hand-off | `docs/qa/<YYYY-MM-DD>-rbac-per-action-keys.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T24 |

Numbers are labels, not order (`Depends` sets the order).

Notes:

- N1 (order of the three gates in a single request): the guard is `requirePerm` or `requireAnyPerm`, then `validate`, then the handler. No `requireRole` remains (flow.md → Guard flow).
- N2 (callers broken by the contract lock, L115, team mode): the removal of `roles.ts`, `TicketingRole`, and the three `role*` keys breaks these callers. Each one is fixed by the first task of its owner:
  `apps/api/src/middleware/permission.ts`, `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/lib/person-directory.ts`, `me.service.ts`, `person.service.ts`, `it-calendar.{controller,service}.ts`,
  `ticket.{controller,service,utils}.ts`, `work.service.ts`, `reply.service.ts`, `summary.service.ts`, `internal/session.shared.ts`, `internal/reply-record.shared.ts`, the old migration tests, and the web `me` types (T15).
  The ticket-module callers (T8 to T10) stay red until their task lands. Run the type check per task with `--filter` of the listed files only.
- N3 (migration, D11, user Q4): the migration drops the three flag columns. The ERP release order of `docs/integration/ticketing-rbac-erp-change.md` goes first. Team mode: ARC edits `schema.prisma`; the main session writes the SQL.
- N4 (token size): `perms` in the PASETO access token grows from 3 to at most 32 keys (about 1 KB). T7 has a test with the upper bound.
- N5 (parallel tracks): wave 1 tracks A1, SSO, A3, and B run in parallel. A3 edits `apps/api/prisma/schema.prisma` and `work.service.ts`; SSO edits `modules/auth/sso/` and the web auth feature. T4, T7, T9, and T15 rebase on `main` after wave 1 and re-read those files first.
- N6 (route re-read): `api.md` lists the routes at `a781edf`. Each `be` task re-reads its route files before the first edit, because wave 1 can add or move routes.
- N7 (web callers, L115): `grep -rn "role" apps/web/src` found no reader of `role` or of the three role keys at `a781edf`. T15 still runs the grep again and lists each hit.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | `ARC` holder (Mikael) | `<branch>` | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`, `packages/shared/src/rbac/`, `packages/shared/src/me/`, `packages/shared/src/department/person/`, `packages/shared/src/ticket/ticket-access.ts`, `docs/integration/ticketing-permissions.json`. `ARC` keeps these after the lock | `apps/web/`, `apps/api/src/` |
| be | `BE` holder (Mikael) | `<branch>-be` | `apps/api/src/middleware/`, `apps/api/src/lib/`, `apps/api/src/modules/` (auth, me, the modules of T8 to T11), `apps/api/src/test/`; backend wiring: `apps/api/src/modules/application/app.routes.ts` (no change expected) | `apps/web/`, `packages/`, `apps/api/prisma/` |
| fe | `FE` holder (Mikael) | `<branch>-fe` | `apps/web/src/features/auth/`, `apps/web/src/features/me/`, `apps/web/src/components/`, `apps/web/src/shared/`, `apps/web/src/test/`; frontend wiring: `apps/web/src/routeTree.gen.ts` (no change expected) | `apps/api/`, `packages/` |
| docs | plan owner (`ARC`) | `<branch>`, after the tracks merge | `docs/modules/`, `docs/architecture/`, `docs/prd/`, `docs/product-context.md`, `docs/integration/ticketing-rbac-erp-change.md`, Postman, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | `QA` holder (Ragel) | `<branch>`, after the records commit | `docs/qa/<YYYY-MM-DD>-rbac-per-action-keys.md`, its review records in `docs/reviews/`, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

Dispatch 1 of the fe track also owned `apps/web/src/app/(application)/route.tsx` (the shell gate "Akses Ditolak", AC17; orchestrator decision, ledger row "fe T15b").

T7 and T11 touch the old migration tests under `apps/api/src/test/migration/`; only T7 writes that folder. T11 writes none of it.

## Execution Context

- Plan approved: user, 2026-12-17 (start bundle in the tab of this track). Code tasks wait for the merge of wave 1.
- Plan stop and start bundle: approved by the user 2026-12-17 (blanket instruction via the orchestrator), mode 1. This PR holds docs only; the code tasks are the next feature.
- Execution mode: 1 (Full execution; user, 2026-12-17)
- Transport: `orca` (orchestrator decision, 2026-12-17)
- Orchestrator: claude:claude-opus-5-5, the main Ticketing session of Mikael (coordinates, merges, writes the migration SQL and the ledger)
- Doc author: claude:claude-sonnet-5-5 (Mikael)
- Doc reviewer: codex:gpt-6-luna, effort medium, read-only (roster of wave 1, 2026-12-17)
- Main executor (contract): claude:claude-sonnet-5-5 (user, 2026-12-17)
- Parallel executors: `be = claude:claude-sonnet-5-5; fe = claude:claude-sonnet-5-5` (user, 2026-12-17)
- Code reviewer: codex:gpt-6-luna, effort medium (another model family than the executors; roster of wave 1)
- Review cap: 5
- Finish: push + draft PR, `gh pr ready`, poll `ci-ok`; the orchestrator merges (wave 1 rule)
- GitHub tracking: no (user, 2026-12-17)
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Mikael (`team:whoami` lists Mikael as a QA holder; user, 2026-12-17: Mikael signs off QA. Mikael built the tracks, so the QA final review goes to the agent reviewer, `docs/team.md` → Review rules 4)
- QA report: `docs/qa/<YYYY-MM-DD>-rbac-per-action-keys.md` (black box AC1 to AC23, white box BR1 to BR18)
- Contract SHA: `26e3eb5`
- Fork SHA (track worktrees start here): `26e3eb5`
- Base commit: `5b46f76` (`main` after wave 1 and its QA reports; the plan was written at `a781edf`)
- Environment per track (development database, test database, `REDIS_DB` dev/test on port 6390, command scope): contract = `ticketing_rbac_contract_be`, `ticketing_rbac_contract_be_test`, 2/3, `packages/shared` tests and `test:migration`; be = `ticketing_rbac_be`, `ticketing_rbac_be_test`, 8/9, API tests; fe = no database and no Redis index, Vitest only. No API or Vite dev server runs
- Open FE branches (L181 check, 2026-12-17): Kujangga's draft PRs #89, #103, #104, #107 read `roles.ts`, `user.role`, and `requireRole`. User decision 2026-12-17: RBAC merges first; those branches rebase onto the per-action keys after it. The orchestrator hands Kujangga a migration note

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | T2 | claude:claude-sonnet-5-5 | 4be93b9 → 9f62a5a | SA checklist of `feature-design` part A | 0 | Every answer in the docs; A1 to A6 are rows in Clarifications; each AC testable; no empty matrix cell (copied from the SA hand-off note) |
| design review r1 | – | codex:gpt-6-luna (medium) | 9f62a5a | `codex exec -s read-only` | 0 | REVISE: F1 medium (rollback), F2 low (ERP BR number); both accepted and fixed in 4a328fc |
| design review r2 | – | codex:gpt-6-luna (medium) | 4a328fc | `codex exec -s read-only` (delta) | 0 | APPROVED, no findings |
| plan review r1 | – | codex:gpt-6-luna (medium) | ed9ff1b | `codex exec -s read-only` | 0 | REVISE: F1 medium (T7 ran no migration test; script `test` ignores `migration/**`); accepted, fixed in 08688e4 |
| plan review r2 | – | codex:gpt-6-luna (medium) | 08688e4 | `codex exec -s read-only` (delta) | 0 | APPROVED, no findings |
| self-review ARC | T5 | claude:claude-sonnet-5-5 | 08688e4 → this commit | plan checklist of `feature-plan`: every task has Owner, REQUIRED SKILL, Rules, Verification; groups in hand-off order; every BR and AC maps to a task; no two tracks share a file | 0 | 25 tasks; AC1 to AC23 map to T4 and T7 to T15; BR18 and AB1 to AB9 map to T12 and T13; `bun run check:workflow` 0 error |
| contract phase A | T4 | claude:claude-sonnet-5-5 (Orca 31dab03c) | ae13dda → (no commit) | `bun test packages/shared/src/rbac` RED, then GREEN; `bun run --cwd packages/shared gate` | 1 → 0; 0 | RED: scope and presets tests `Cannot find module`, manifest expected 32 keys got 7; GREEN 50 pass; checkpoint with migration name `rbac_person_permissions` |
| migration SQL | T4 | claude:claude-opus-5-5 (orchestrator) | ae13dda | `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` on `ticketing_rbac_contract_be` | 0 | Only the three flag DROPs, the table, index, and FK; no other DROP |
| contract phase B | T4 | claude:claude-sonnet-5-5 (Orca 31dab03c) | ae13dda → 26e3eb5 | `migrate deploy` dev and test, `migrate status`, `generate`; shared gate; `check:parity`; API and web typecheck; `test:migration` | 0; 0; 0; 1; 1; 1 | Shared gate 0, parity 0. API typecheck 227 errors in 47 files, all N2 callers of T7 to T11; web typecheck 1 error in `session.fixture.ts` (T15); `test:migration` 63 pass, 102 fail in the 9 files that read `holds_*` (T7). SQL order: table, index, FK, BR16 backfill, CHECK, DROP last. Orchestrator re-ran the shared gate on 26e3eb5: 412 pass, 0 fail |
| hand-off ARC | T6 | claude:claude-sonnet-5-5 (Orca 31dab03c) | 26e3eb5 | hand-off report | 0 | Contract SHA 26e3eb5. N2 callers per task: T7 permission.ts, auth.service.ts, me.service.ts, person.service.ts; T8 ticket.*, session.shared.ts, it-calendar/*; T9 work/*, reply/*, reply-record.shared.ts; T10 summary, dashboard, notification, ticket-waiting.service.ts; T11 category, holiday, department, person, target-default routes; T15 `apps/web/src/test/auth/session.fixture.ts:14`. Next BE and FE (Mikael) |
| fe T15 | T15 | claude:claude-sonnet-5-5 (Orca 549d1307) | 26e3eb5 → 007e184 | `test:logic src/test/auth` RED then GREEN; `typecheck` | 1 → 0; 0 | RED 6 fail (home-page import missing); `permissionsAtom` reads `effectiveKeys`; `isSuperAdminAtom` and the `"*"` bypass removed; N7 grep: one real hit, `session.fixture.ts:14` (removed); other hits are ARIA `role=` and print signature fields |
| fe T16 | T16 | claude:claude-sonnet-5-5 (Orca 549d1307) | 007e184 → 7805751 | web `gate`; `test:ui`; `check:parity`; `check:security --base 5b46f76` | 0; 0; 0; 0 | gate: logic 266 pass, arch 10 pass; parity 0 error 0 warn; security PASS; evidence `docs/reviews/2026-12-17-rbac-per-action-keys-fe-security.md` |
| fe T15b (dispatch 1) | T15 | claude:claude-sonnet-5-5 (Orca 549d1307) | 7805751 → 25deb95 | `test:ui application-shell.test.tsx` RED then GREEN; web `gate`; `test:ui`; `build`; `check:security` | 1 → 0; 0; 0; 0; 0 | Orchestrator (ARC) decision: the fe track also owns `apps/web/src/app/(application)/route.tsx`; the shell shows Akses Ditolak for a session with no key and no `is_system` (AC17). The `/` redirect to `homeFor` is deferred to the ticket FE slices (no ticket route on main). `test:ui` 173 pass |
| review-CODE fe r1 | T17 | codex:gpt-6-luna (medium) | 25deb95 | `codex exec -s read-only` | 0 | APPROVED; F1 low (stale "non-super-admin" comment) accepted; `docs/reviews/2026-12-17-rbac-per-action-keys-fe-code-r1.md` |
| fe F1 fix (dispatch 2) | T17 | claude:claude-sonnet-5-5 (Orca 549d1307) | 25deb95 → 8d96224 | web `typecheck` | 0 | comment only |
| review-CODE fe r2 | T17 | codex:gpt-6-luna (medium) | 8d96224 | `codex exec -s read-only` (delta) | 0 | APPROVED, no findings; `docs/reviews/2026-12-17-rbac-per-action-keys-fe-code-r2.md` |
| merge fe | T17 | claude:claude-opus-5-5 (orchestrator) | f70d8f8 → bcc0ff6 | `git merge --no-ff origin/feature/rbac-per-action-keys-fe` | 0 | fe track settled; next: be track, then ARC records |
| be T7 | T7 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | 26e3eb5 → 7447f71 | `test src/test/middleware src/test/lib src/test/auth src/test/me` RED then GREEN; `test:migration` | 1 → 0; 0 | RED 28 fail, 2 pass; guard by `effectiveKeys`, `persons-holding.ts`, person key snapshot |
| be T8 to T11 | T8, T9, T10, T11 | claude:claude-sonnet-5-5 (Orca 14eb84f8, three subagents) | 7447f71 → 7b1a3eb | route and service tests; API typecheck | 0; 0 | Test-after (no RED per task); the L009 mutation evidence is the row "be mutations". Two behavior changes accepted by the orchestrator as BR5 and flow.md Data scope rule 4: a missing key answers 403 before a row read; a non-assignee with `ticket:work` gets 404 on start. Process breaks reported by the worker: one heredoc+cp for `ticket.utils.ts`, one `sed -i` in a test file; output checked |
| be T12 | T12 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | 7b1a3eb → cdee2b4 | `test src/test/arch/rbac-keys.arch.test.ts`; route-key route test | 1 → 0; 0 | Route-key table, arch test, migrated ticket tests; one RED by mutation of the arch test |
| be T13 | T13 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | cdee2b4 → 7f2ee0f | API `gate`; `test`; `test:migration`; `check:security` | 0; 0; 0; 0 | conventions 0, arch 22 pass; 2600 pass, 0 fail; 170 pass; PASS; evidence `docs/reviews/2026-12-17-rbac-per-action-keys-be-security.md` |
| review-CODE be r1 | T14 | codex:gpt-6-luna (medium), 5 slices | 7f2ee0f | `codex exec -s read-only` per slice | 0 | Slices 1 to 4 APPROVED; slice 5 REVISE: F1 medium (the arch test did not require every application route in the table), accepted; `docs/reviews/2026-12-17-rbac-per-action-keys-be-code-r1.md` |
| be mutations (dispatch 1, 3) | T8 to T11 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | 7f2ee0f → 13cc98b | M1 to M8, each restored with an empty `git diff` | – | M1, M2, M4 to M8 each made a test fail (M8: the AC21 backfill test fails without the `it_staff` → `ticket:work` row). M3 (reply scope reads a read key) made no test fail: gap closed by a new test in `reply.post.service.test.ts` (13cc98b) |
| be F1 fix (dispatch 2) | T12 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | 13cc98b → fd90aa5 | arch test RED (row removed) then GREEN; route-key test; typecheck; gate | 1 → 0; 0; 0; 0 | The arch test collects every route under `modules/application/` except `me/`; table 65 rows (11 added: activity-log, integration-client) |
| review-CODE be r2 | T14 | codex:gpt-6-luna (medium) | fd90aa5 | `codex exec -s read-only` (delta) | 0 | APPROVED, no findings; `docs/reviews/2026-12-17-rbac-per-action-keys-be-code-r2.md` |
| be full suite | T14 | claude:claude-sonnet-5-5 (Orca 14eb84f8) | fd90aa5 | `bun run --cwd apps/api test` | 0 | 2601 pass, 0 fail, 156 files |
| merge be + main | T14 | claude:claude-opus-5-5 (orchestrator) | 2345c9c → 0146365 | `git merge --no-ff origin/feature/rbac-per-action-keys-be`; `git merge --no-ff origin/main` (2aff1e3 era main: lessons, CI trigger, vite advisory, slice records) | 0; 0 | be track settled; next ARC records T18 to T21 |
