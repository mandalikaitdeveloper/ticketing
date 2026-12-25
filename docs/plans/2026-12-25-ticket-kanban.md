# Plan: ticket-kanban

Date: 2026-12-25 · Branch: `feature/ticket-kanban` (flow §2.0) · Tier: Full
Modules: [ticket/board](../modules/ticket/board/README.md)

## Change brief

Each ticket gets an optional kanban board for the IT side: free columns with one done column, cards
with a title, notes, a target date, and a card assignee, the progress, and an open-card warning in
the resolve dialog of the PIC ([README](../modules/ticket/board/README.md) → Business rules BR1–BR26).
The Requester never sees the board (BR4). Board writes never touch the ticket row, its history, or
its version (BR20). Access reuses existing keys through two new `ticketScope` families, so no ERP
registry change is needed ([api.md](../modules/ticket/board/api.md) → Gate). Data: three new tables
with constraints and one board lock per write ([data.md](../modules/ticket/board/data.md),
[flow.md](../modules/ticket/board/flow.md)). Screens: a fourth tab "Papan" on the ticket detail and
the resolve dialog `Alert` ([ui.md](../modules/ticket/board/ui.md)). `docs/product-context.md`
gains the board terms and the scope line (user, Ready stop 2026-12-25).

Non-goals: README → Problem and impact → Non-goals (no notifications, no board data outside the tab,
no version check, no board delete, no new permission key).

Scope of the first pipeline run (user, 2026-12-25): discovery → design → this plan → reviews → start
bundle → contract lock → `be` track → CODE review of `be` → push `feature/ticket-kanban`. The `fe`
track (FE Kujangga) and the `qa` group (QA Mikael) follow later from the GitHub milestone. No PR into
`dev` in this run.

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA (`docs/team.md` → Hand-offs).

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | T1–T3 | Ready stop passed (2026-12-25); `ui.md` requirements written; SA hand-off note with the self-review | ARC (Mikael) |
| ARC | Mikael | T4–T6, T17–T18 | Start bundle approved, `self-review ARC` row, contract SHA (`packages/shared` gate green, migration applied and tested). Records: module docs `implemented`, PRD row, rbac guard rows, Postman | BE (Mikael), FE (Kujangga); after T17: QA (Mikael) |
| BE | Mikael | T7–T11 | `be` tasks in the ledger, affected tests and API type check green, security evidence file, `be` CODE review `APPROVED`, `feature/ticket-kanban-be` merged into `feature/ticket-kanban` | ARC (Mikael) for records, after FE |
| FE | Kujangga | T12–T16 | `fe` tasks in the ledger, affected tests and web type check green, security evidence file, `fe` CODE review `APPROVED`, `feature/ticket-kanban-fe` merged into `feature/ticket-kanban` | ARC (Mikael) for records |
| QA | Mikael | T19–T22 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in
`branch-finish` §2, in the QA holder's session (flow §1 principle 8). It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/ticket/board/README.md`, `docs/modules/ticket/board/ui.md`, `docs/product-context.md`, `docs/prd/README.md` (row) | `feature-discovery`, `feature-design`, `module-documentation` | – | Ready stop recorded 2026-12-25 (commit `f62bd983`); ui.md in `ddfa646b` | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`: every BR has an AC, every rejecting BR has a negative AC, every ui.md element names its data and endpoint, no empty permission cell | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note in README `## Ready`: commit, self-review, next ARC (Mikael). SA stops | T2 |
| T4 | contract | ARC | migration, shared contract | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_ticket_board/migration.sql`, `apps/api/src/test/migration/ticket-board.migration.test.ts`, `packages/shared/src/ticket/board/board.schema.ts`, `packages/shared/src/ticket/board/board.schema.test.ts`, `packages/shared/src/rbac/scope.ts`, `packages/shared/src/rbac/scope.test.ts` | `backend-database`, `backend-module`, `backend-auth` | D01, D11, D13, H01, H06, H07, S01, S10, L014, L131 | One contract-lock commit (L111). Two phases (`orchestrator` O4, see N1): schema edit → `migrate diff` by the main session (L085) → SQL reviewed (no unintended `DROP`; hand SQL of data.md added). From `apps/api`: `env DATABASE_URL=<dev db> bunx prisma migrate deploy`; `env DATABASE_URL=<dev db> bunx prisma migrate status`; `bunx prisma generate`; `env DATABASE_URL=<test db> bunx prisma migrate deploy`; `bun run test:migration` (the new file fails first: constraint names, partial unique, composite FK, RESTRICT 23001 or 23503 per L214). Then `cd packages/shared && bun test src/ticket/board src/rbac` (fails first); `bun run --cwd packages/shared gate`; `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck`; `bun run check:parity` | T5 |
| T5 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist, every endpoint has a consumer, every BR and AC maps to a Verification (N4) | T3 |
| T6 | contract | ARC | hand-off | – | none (hand-off) | – | Contract SHA recorded in Execution Context; PRD row `contract-locked`, `Next: BE, FE`; next BE (Mikael) and FE (Kujangga). ARC stops until the T11 and T16 hand-offs | T4, T5 |
| T7 | be | BE | service (read, access) | `apps/api/src/modules/application/ticket/board/board.schema.ts`, `apps/api/src/modules/application/ticket/board/board.service.ts`, `apps/api/src/test/setup.ts` (reset order, L144), `apps/api/src/test/ticket/board/board-read.service.test.ts` | `backend-module`, `backend-auth`, `backend-testing` | A01, A04, A05, D09, S05, S09, T09, T10 | `bun run --cwd apps/api test src/test/ticket/board/board-read.service.test.ts` (fails first): AC1, AC4–AC6, AC31–AC34, AC42, AC43, AB1, AB2 at service level; `can_edit` per window and per family; `is_late` with `businessNow()` at 2026-12-25 Asia/Jakarta; `bun run --cwd apps/api typecheck` | T6 |
| T8 | be | BE | service (writes) | `apps/api/src/modules/application/ticket/board/board.service.ts`, `apps/api/src/test/ticket/board/board-write.service.test.ts`, `apps/api/src/test/ticket/board/board-race.service.test.ts` | `backend-database`, `backend-testing` | D09, D11, D12, D13, D14, S10, S11, T07, T11, L042, L061 | `bun run --cwd apps/api test src/test/ticket/board/` (fails first): AC2, AC3, AC7, AC9, AC11–AC24, AC26–AC30, AC37–AC39, AC41; races AC3, AC16, AC19, AC21, AC26, AC39 with `Promise.all` (AB5–AB7); AC37 asserts `tickets.version`, `updated_at`, and the change count unchanged; `bun run --cwd apps/api typecheck` | T7 |
| T9 | be | BE | endpoint | `apps/api/src/modules/application/ticket/board/board.route.ts`, `apps/api/src/modules/application/ticket/board/board.controller.ts`, `apps/api/src/modules/application/ticket/ticket.route.ts` (mount), `apps/api/src/test/ticket/ticket-route-keys.table.ts` (11 rows), `apps/api/src/test/ticket/board/board.route.test.ts` | `backend-endpoint`, `backend-auth`, `backend-testing` | A01, R002, R011, S01, S02, S05, S10, H06, T11 | `bun run --cwd apps/api test src/test/ticket/board/board.route.test.ts src/test/ticket/route-keys.route.test.ts` (fails first): 401, 403 per route group, 403 `BOARD_EDIT_FORBIDDEN` (AC8, AC10, AB12), 404 (AC5, AC9, AC28, AC44, AB3), 422 strict body (AB11), AC6 and AB10 through `GET /tickets/:number`, `/changes`, the list, and notifications as Rina, activity log row per write (AC38); `bun run --cwd apps/api check:arch`; `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck` | T8 |
| T10 | be | BE | self-review | – | `backend-security-review` | – | Affected tests and `bun run --cwd apps/api typecheck` green; `docs/reviews/2026-12-25-ticket-kanban-be-security.md`; ledger row `self-review BE` with the security checklist. No full gate here | T9 |
| T11 | be | BE | hand-off | – | none (hand-off) | – | `be` CODE review `APPROVED` (Codex reviewer, N5); `feature/ticket-kanban-be` merged into `feature/ticket-kanban` with `git merge --no-ff`; next ARC (Mikael) for records after FE. BE stops | T10 |
| T12 | fe | FE | api-client | `apps/web/src/features/ticket/board/board.service.ts`, `apps/web/src/features/ticket/board/board.queries.ts`, `apps/web/src/features/ticket/board/use.board.ts`, `apps/web/src/test/ticket/board/board.service.test.ts`, `apps/web/src/test/ticket/board/use.board.test.tsx` | `frontend-api-client`, `frontend-testing` | FA01, FA02, FA05, FQ01, FQ07, FT02 | `bun run --cwd apps/web test:logic src/test/ticket/board` (fails first): exact `apiFetch` calls per endpoint, `useAction*` mutations write the board answer with `setQueryData`, optimistic move with rollback on error; `bun run --cwd apps/web typecheck` | T6 |
| T13 | fe | FE | ui | `apps/web/src/features/ticket/board/components/`, `apps/web/src/features/ticket/components/ticket-detail-page.tsx`, `apps/web/src/features/ticket/components/ticket-section-nav.tsx`, `apps/web/src/app/(application)/ticket/$number.tsx` (tab `papan` in the search schema), `apps/web/src/test/ticket/board/board-tab.test.tsx` | `frontend-design`, `frontend-ui`, `frontend-forms`, `frontend-auth`, `frontend-testing` | FU01–FU10, FF01–FF08, FS01, DS-F03, DS-F04, DS-B01, DS-O03, DS-O05, DS-O06, DS-M03, DS-G06 | `bun run --cwd apps/web test:ui src/test/ticket/board` (fails first): tab hidden without IT read keys, empty states, read-only `Alert`, quick add, card dialog with the non-member option, move dialog, ConfirmDialogs (AC1, AC12, AC25, AC31, AC40); `visual: /ticket/$number?tab=papan` at 375, 768, 1440 px; keyboard move path; `bun run --cwd apps/web typecheck` | T12 |
| T14 | fe | FE | ui | `apps/web/src/features/ticket/work/components/resolve-dialog.tsx`, `apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx` | `frontend-ui`, `frontend-testing` | FU01, DS-M01 | `bun run --cwd apps/web test:ui src/test/ticket/work/resolve-dialog-board.test.tsx` (fails first): AC35, AC36, failed board read shows no `Alert`; `bun run --cwd apps/web typecheck`; `bun scripts/check-parity.ts --strict` after the `be` merge | T12 |
| T15 | fe | FE | self-review | – | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `docs/reviews/2026-12-25-ticket-kanban-fe-security.md`; ledger row `self-review FE`. No full gate here | T13, T14 |
| T16 | fe | FE | hand-off | – | none (hand-off) | – | `fe` CODE review `APPROVED` by a reviewer of another model family than the `fe` executor; `feature/ticket-kanban-fe` merged into `feature/ticket-kanban`; next ARC (Mikael) for records. FE stops | T15 |
| T17 | docs | ARC | docs | `docs/modules/ticket/board/`, `docs/prd/README.md`, `docs/modules/rbac/api.md` (Guard per route rows), `apps/api/docs/DATABASE.md`, `apps/api/docs/postman/ticketing.postman_collection.json` | `module-documentation` | – | Links resolve; status `implemented`; PRD row `qa`, `Next: QA`; `bun run --cwd apps/api postman:validate`; committed before the CODE branch review | T11, T16 |
| T18 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit, next QA (Mikael). ARC stops | T17 |
| T19 | qa | QA | black box | `docs/qa/2026-12-25-ticket-kanban.md` → Black box | `frontend-testing`, `backend-testing` | – | `docs/qa/README.md` → Black box: one case per AC1–AC44, with permission cases for Requester, IT Staff off the ticket, read-only IT Admin; every row PASS | T18 |
| T20 | qa | QA | white box | `docs/qa/2026-12-25-ticket-kanban.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | One WB row per BR1–BR26 with `path:line` and its test; both security evidence files PASS; CODE branch review `APPROVED` | T18 |
| T21 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` (`.agents/prompt-review.md` → Team mode) | T19, T20 |
| T22 | qa | QA | hand-off | `docs/qa/2026-12-25-ticket-kanban.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T21 |

Notes (only decisions a skill template cannot show):

- N1 (migration phases): the contract executor edits `schema.prisma` and stops with
  `Outcome: checkpoint`. The orchestrator writes `migration.sql` with
  `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` against
  the fully migrated contract dev database (L085), then the executor adds the hand SQL of data.md
  (partial unique `ticket_board_columns_one_done`, expression unique `ticket_board_columns_name_ci`,
  four CHECKs), applies, tests, and commits. When the contract executor is the orchestrator session
  itself (inline), both phases run in this session.
- N2 (lock order): every board write locks `tickets` `FOR SHARE`, reads `ticket_helpers`, then locks
  `ticket_boards` `FOR UPDATE` (flow.md → Lock order). The race tests hold the board lock in one
  transaction and start the second call with `.then()` before the wait (L042).
- N3 (contract content): `board.schema.ts` exports the param schemas (`number`, `columnId`,
  `cardId`), the request schemas of api.md (all `.strict()`, trimmed text, `zDate` date-only target,
  `position` int ranges), the board answer schema, and the error code constants of api.md. `scope.ts`
  gains the families `board` and `boardEdit`; `scope.test.ts` line 57 asserts the whole
  `ticketScope` object and must list the new families (L148). The other `ticketScope` callers
  (`it-calendar`, `ticket`, `reply`, `work`, `summary` services, `ticket-access.ts`) read single
  families only and need no change.
- N4 (traceability): AC1–AC44 and AB1–AB12 map to T7–T9 (backend behavior), T12–T14 (screens), and
  T19 (black box). BR1–BR26 map to T20 (white box). AC25, AC35, AC36, AC40 are FE tests; AC34 is also
  visual.
- N5 (review roster): DESIGN, PLAN, and CODE reviews use Codex `gpt-6.2-sol`, effort medium, cap 3,
  read-only, launched with `env CODEX_HOME=/Users/mandalika/.codex`. If a contract or `be` executor is
  Codex, its CODE review needs another family (AGY `gemini-4-neon-high` or Claude); the user chooses
  then.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | `ARC` Mikael; executor `PENDING` | `feature/ticket-kanban` (this worktree) | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`, `apps/api/src/test/migration/ticket-board.migration.test.ts`, `packages/shared/src/ticket/board/`, `packages/shared/src/rbac/scope.ts`, `packages/shared/src/rbac/scope.test.ts`. Team mode: ARC keeps these after the lock | `apps/web/`, `apps/api/src/modules/`, other `apps/api/src/test/` paths |
| be | `BE` Mikael; executor `PENDING` | `feature/ticket-kanban-be` (worktree from the contract SHA) | `apps/api/src/modules/application/ticket/board/`, `apps/api/src/modules/application/ticket/ticket.route.ts`, `apps/api/src/test/ticket/board/`, `apps/api/src/test/ticket/ticket-route-keys.table.ts`, `apps/api/src/test/setup.ts`, `docs/reviews/2026-12-25-ticket-kanban-be-security.md` | `apps/web/`, `packages/`, `apps/api/prisma/` |
| fe | `FE` Kujangga; executor `PENDING` (answered for Kujangga's session) | `feature/ticket-kanban-fe` (from the contract SHA) | `apps/web/src/features/ticket/board/`, `apps/web/src/features/ticket/components/ticket-detail-page.tsx`, `apps/web/src/features/ticket/components/ticket-section-nav.tsx`, `apps/web/src/features/ticket/work/components/resolve-dialog.tsx`, `apps/web/src/app/(application)/ticket/$number.tsx`, `apps/web/src/test/ticket/board/`, `apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx`, `apps/web/src/routeTree.gen.ts`, `docs/reviews/2026-12-25-ticket-kanban-fe-security.md` | `apps/api/`, `packages/` |
| docs | `ARC` Mikael (orchestrator) | `feature/ticket-kanban`, after the tracks merge | `docs/modules/ticket/board/`, `docs/prd/README.md`, `docs/modules/rbac/api.md`, `apps/api/docs/DATABASE.md`, Postman collection, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | `QA` Mikael | `feature/ticket-kanban`, after the records commit | `docs/qa/2026-12-25-ticket-kanban.md`, its review records in `docs/reviews/`, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Execution mode: `PENDING`
- Transport: `cli` (orchestrator session; reviewers through `codex exec`)
- Orchestrator: `claude:claude-opus-5-5` (this session)
- Doc author: `claude:claude-opus-5-5` (orchestrator)
- Doc reviewer: `codex:gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Main executor (contract): `PENDING`
- Parallel executors: `be = PENDING; fe = PENDING` (the `fe` answer stays for Kujangga's session)
- Code reviewer: `codex:gpt-6.2-sol`, effort medium, read-only (another family when an executor is Codex, N5)
- Review cap: 3
- Finish: push `feature/ticket-kanban` (docs, contract, be) and keep the milestone current; no PR into `dev` in this run
- GitHub tracking: yes
- Team mode: team (`bun run team:whoami`, 2026-12-25)
- Positions: `SA=Mikael; ARC=Mikael; BE=Mikael; FE=Kujangga; QA=Mikael` (this run: SA, ARC, BE; FE and QA later)
- QA report: `docs/qa/2026-12-25-ticket-kanban.md` (black box AC1–AC44, white box BR1–BR26)
- Contract SHA: `PENDING`
- Fork SHA (track worktrees start here): `PENDING`
- Base commit: `882d610f` (`origin/dev`)
- Environment per track: `PENDING` (O3: `ticketing_ticket_kanban` and `ticketing_ticket_kanban_test`, one free `REDIS_DB` pair; the `be` track reuses the slot after the contract settles)

## GitHub

Filled by `github-tracking` after the approval.

- Milestone: `PENDING`
- Issues: `PENDING`
- Branch cleanup: `PENDING`

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | claude:claude-opus-5-5 (SA Mikael) | `f62bd983` → `ddfa646b` | `feature-design` step 6 part A checklist | PASS | README `## Ready` → SA hand-off: every BR has an AC, every rejecting BR a negative AC, every Elements row names data and endpoint, no empty matrix cell |
| review-DESIGN | r1 | codex:gpt-6.2-sol (medium) | `ddfa646b` | `codex exec -s read-only` (prompt `/tmp/ticket-kanban/design-r1.txt`) | REVISE, 2 high, 12 medium, 4 low | `docs/reviews/2026-12-25-ticket-kanban-design-r1.md`; all fixed in `bfdc6269` (F6 partly rejected with evidence) |
| review-DESIGN | r2 | codex:gpt-6.2-sol (medium) | `bfdc6269` | `codex exec -s read-only` (delta `ddfa646b..bfdc6269`) | REVISE, 0 high, 3 medium, 2 low | `docs/reviews/2026-12-25-ticket-kanban-design-r2.md`; fixed in `3e69beb1`, F6 rejected with evidence |
| review-DESIGN | r3 | codex:gpt-6.2-sol (medium) | `3e69beb1` | `codex exec -s read-only` (delta `bfdc6269..3e69beb1`) | REVISE, 0 high, 2 medium (cap) | `docs/reviews/2026-12-25-ticket-kanban-design-r3.md`; F5 fixed, F6 user decision Q18 (accepted risk), in `73b72137` |
| review-DESIGN | r4 | codex:gpt-6.2-sol (medium) | `73b72137` | `codex exec -s read-only` (fix-only, delta `3e69beb1..73b72137`) | APPROVED, 0 high, 0 medium, 1 low | `docs/reviews/2026-12-25-ticket-kanban-design-r4.md`; low fixed in the next commit |
| self-review ARC | – | claude:claude-opus-5-5 (ARC Mikael) | `73b72137` → this commit | `feature-plan` checklist; `feature-design` step 6 part B | PASS | Every task has Owner, REQUIRED SKILL, Rules, Verification; groups in hand-off order with self-review and hand-off rows; QA group complete; no two tracks share a path; every endpoint has a consumer (ui.md Elements); AC1–AC44 and BR1–BR26 map to T7–T9, T12–T14, T19, T20 (N4); `fe` tasks depend on T6 |
