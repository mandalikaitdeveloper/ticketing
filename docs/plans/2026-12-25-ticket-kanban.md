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
[flow.md](../modules/ticket/board/flow.md)). Screens: a fourth tab "Papan" (hash `#papan`) on the
ticket detail and the resolve dialog `Alert` ([ui.md](../modules/ticket/board/ui.md)).
`docs/product-context.md` gains the board terms and the scope line (user, Ready stop 2026-12-25).

Non-goals: README → Problem and impact → Non-goals (no notifications, no board data outside the tab,
no version check, no board delete, no new permission key).

Scope of the first pipeline run (user, 2026-12-25): discovery → design → this plan → reviews → start
bundle → contract lock → `be` track → CODE review of `be` → push `feature/ticket-kanban`. The `fe`
track (FE Kujangga), the records step, and the `qa` group (QA Mikael) follow later from the GitHub
milestone. No PR into `dev` in this run.

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA (`docs/team.md` → Hand-offs). Every
position appends its own rows to the ledger of this plan on the branch it works on (`docs/plans/**`
is `all` in `docs/team.md` → Path ownership).

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | T1–T3 | Ready stop passed (2026-12-25); `ui.md` requirements written; SA hand-off note with the self-review | ARC (Mikael) |
| ARC | Mikael | T4–T6, T26, T18–T20 | Start bundle approved, `self-review ARC` row, contract SHA (`packages/shared` gate green, migration applied, existing migration suite green). Records: track merges, strict parity, module docs `implemented`, PRD row, rbac guard rows, Postman | BE (Mikael), FE (Kujangga); after T20: QA (Mikael) |
| BE | Mikael | T7–T13 | `be` tasks in the ledger, affected tests and API type check green, security evidence file, `be` CODE review `APPROVED`, branch `feature/ticket-kanban-be` ready | ARC (Mikael), who merges it (T26) |
| FE | Kujangga | T14–T17 | `fe` tasks in the ledger, affected tests and web type check green, non-strict parity, security evidence file, `fe` CODE review `APPROVED`, branch `feature/ticket-kanban-fe` ready | ARC (Mikael), who merges it (T18) |
| QA | Mikael | T21–T25 | Full gate baseline after T20 (`orchestrator` O7 step 1, `docs/team.md` → Hand-offs), CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once, in the QA holder's session, after the
records commit (T20) and before the CODE branch review and T23–T24. `branch-finish` §2 reuses that
evidence when later commits only add the QA report, review records, or ledger rows.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/ticket/board/README.md`, `docs/modules/ticket/board/ui.md`, `docs/product-context.md`, `docs/prd/README.md` (row) | `feature-discovery`, `feature-design`, `module-documentation` | – | Ready stop recorded 2026-12-25 (commit `f62bd983`); ui.md in `ddfa646b`; DESIGN review APPROVED at `73b72137` | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`: every BR has an AC, every rejecting BR has a negative AC, every ui.md element names its data and endpoint, no empty permission cell | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note in README `## Ready`: commit, self-review, next ARC (Mikael). SA stops | T2 |
| T4 | contract | ARC | migration, shared contract | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_ticket_board/migration.sql`, `apps/api/src/test/setup.ts` (reset of the three tables before `tickets` and `persons`, L144), `packages/shared/src/ticket/board/board.schema.ts`, `packages/shared/src/ticket/board/board.schema.test.ts`, `packages/shared/src/rbac/scope.ts`, `packages/shared/src/rbac/scope.test.ts` | `backend-database`, `backend-module`, `backend-auth` | D01, D02, D11, D13, H01, H06, H07, S01, S10, L014, L131, L144, L148 | One contract-lock commit (L111). Two phases (`orchestrator` O4, N1). From `apps/api`: `env DATABASE_URL=<dev db> bunx prisma migrate deploy`; `env DATABASE_URL=<dev db> bunx prisma migrate status`; `bunx prisma generate`; `env DATABASE_URL=<test db> bunx prisma migrate deploy`; `bun run test:migration` (the existing suites stay green with the new RESTRICT tables, which proves the reset). Then `cd packages/shared && bun test src/ticket/board src/rbac` (fails first; N3); `bun run --cwd packages/shared gate`; `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck`; `bun run check:parity` | T5 |
| T5 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist, every endpoint has a consumer, every BR, AC, and AB maps to a Verification (N4, N7) | T3 |
| T6 | contract | ARC | hand-off | – | none (hand-off) | – | Contract SHA recorded in Execution Context; PRD row `contract-locked`, `Next: BE, FE`; next BE (Mikael) and FE (Kujangga). ARC stops until the T13 hand-off (then T26) and the T17 hand-off (then T18) | T4, T5 |
| T7 | be | BE | migration test | `apps/api/src/test/migration/ticket-board.migration.test.ts` | `backend-database`, `backend-testing` | D13, L021, L210, L214 | `bun run --cwd apps/api test:migration` against the migrated track test database (no RED step: the migration exists from T4, so this test verifies it; testing policy, contract verification): constraint names, partial unique `ticket_board_columns_one_done`, `ticket_board_columns_name_ci`, the four CHECKs, the composite FK refusing a column of another board, RESTRICT on a column with a card (23001 or 23503, assert the constraint name, L214) | T6 |
| T8 | be | BE | service (read, access) | `apps/api/src/modules/application/ticket/board/board.schema.ts`, `apps/api/src/modules/application/ticket/board/board.service.ts`, `apps/api/src/test/ticket/board/board-read.service.test.ts` | `backend-module`, `backend-auth`, `backend-testing` | A01, A04, A05, D09, S05, S09, T09, T10 | `bun run --cwd apps/api test src/test/ticket/board/board-read.service.test.ts` (fails first): AC1, AC4, AC5, AC31 (read part: the mark), AC32, AC33 (board part), AC34, AC42, AC43, AB2; `can_edit` per window and per family; `is_late` with `businessNow()` at 2026-12-25 Asia/Jakarta; `target_date` round trip `2026-12-24` with no day shift; `bun run --cwd apps/api typecheck` | T7 |
| T9 | be | BE | service (writes) | `apps/api/src/modules/application/ticket/board/board.service.ts`, `apps/api/src/test/ticket/board/board-write.service.test.ts`, `apps/api/src/test/ticket/board/board-race.service.test.ts` | `backend-database`, `backend-testing` | D09, D11, D12, D13, D14, S10, S11, T07, T11, L042, L061 | `bun run --cwd apps/api test src/test/ticket/board/` (fails first): AC2, AC3, AC7, AC9, AC11–AC24, AC26, AC27, AC29, AC30, AC31 (write part: a title edit that keeps the former helper passes), AC37 (version, `updated_at`, change count unchanged, then a resolve with the old version succeeds), AC38 (creator and editor), AC39, AC41, AC44; the error branches of N6; races (N2): AC3, AC16, AC19, AC21, AC39 and AB5 with 20 parallel creates at 199 cards; done mark on the done column = no change, no log (flow.md → Done mark); `bun run --cwd apps/api typecheck` | T8 |
| T10 | be | BE | endpoint | `apps/api/src/modules/application/ticket/board/board.route.ts`, `apps/api/src/modules/application/ticket/board/board.controller.ts`, `apps/api/src/modules/application/ticket/ticket.route.ts` (mount), `apps/api/src/test/ticket/ticket-route-keys.table.ts` (11 rows), `apps/api/src/test/ticket/route-keys.route.test.ts` (`urlOf` replaces `:column_id` and `:card_id` with a UUID), `apps/api/src/test/ticket/board/board.route.test.ts`, `apps/api/docs/DATABASE.md` (three tables) | `backend-endpoint`, `backend-auth`, `backend-testing` | A01, R002, S01, S02, S05, S10, H06, T11 | `bun run --cwd apps/api test src/test/ticket/board/board.route.test.ts src/test/ticket/route-keys.route.test.ts` (fails first). The route-key rows prove 401, 403, and "not 401, not 403" only (a 422 for the missing body passes that check); the scope and service cases live in `board.route.test.ts` with valid bodies. N5 fixtures (guard 403, scope 404, `BOARD_EDIT_FORBIDDEN`); AC6 and AB1, AB10 as Rina through `GET /tickets`, `/tickets/:number`, `/changes`, the thread, and the notifications; 404 AC28, AB3; 422 strict body AB11 and timestamp `target_date`; the status and body of every row of N6; activity log row per changing write with the actor email (AC38, Q17 title on delete); the done mark on the done column answers 200 with the same board and adds no log row (the service returns a changed flag; the controller logs only a change); a failed log insert (`spyOn` on `prisma.loggingActivity.create` rejecting) keeps the change, answers 2xx, and calls `logger.error` with the description (BR21, Q18); AC33 (no notification row, no Dasbor IT count change); `bun run --cwd apps/api check:arch`; `bun run --cwd apps/api typecheck`; `bun run --cwd apps/web typecheck` | T9 |
| T11 | be | BE | self-review | – | `backend-security-review` | – | Affected tests and `bun run --cwd apps/api typecheck` green; `docs/reviews/2026-12-25-ticket-kanban-be-security.md` (label lines per L222); ledger row `self-review BE` with the security checklist. No full gate here | T10 |
| T12 | be | BE | review | – | `backend-code-review` (run by the reviewer) | – | CODE review of `git diff <contract SHA>..<be head>` by a reviewer of another model family than the `be` executor (N8), loop until `APPROVED` (cap 3) | T11 |
| T13 | be | BE | hand-off | – | none (hand-off) | – | Branch `feature/ticket-kanban-be` ready with the review record; ledger row; next ARC (Mikael), who merges it (T26). BE stops | T12 |
| T14 | fe | FE | api-client | `apps/web/src/features/ticket/board/board.service.ts`, `apps/web/src/features/ticket/board/board.queries.ts`, `apps/web/src/features/ticket/board/use.board.ts`, `apps/web/src/test/ticket/board/board.service.test.ts`, `apps/web/src/test/ticket/board/use.board.test.tsx` | `frontend-api-client`, `frontend-testing` | FA01, FA02, FA05, FQ01, FQ07, FT02 | `bun run --cwd apps/web test:logic src/test/ticket/board` (fails first): exact `apiFetch` calls per endpoint; `useAction*` mutations share the scope `board-<number>`; two mutations and a delayed `GET`: the writes run in order, the final cache is the last write answer, one invalidation after the queue settles, also when one mutation fails; optimistic move with rollback; `refetchOnMount: "always"`; `bun run --cwd apps/web typecheck` | T6 |
| T15 | fe | FE | ui | `apps/web/src/features/ticket/board/components/`, `apps/web/src/features/ticket/components/ticket-detail-page.tsx`, `apps/web/src/features/ticket/components/ticket-section-nav.tsx`, `apps/web/src/app/(application)/ticket/$number.tsx` (hash `papan`), `apps/web/src/test/ticket/board/board-tab.test.tsx` | `frontend-design`, `frontend-ui`, `frontend-forms`, `frontend-auth`, `frontend-testing` | FU01–FU10, FF01–FF08, FS01, DS-F03, DS-F04, DS-B01, DS-O02, DS-O03, DS-O05, DS-O06, DS-M03, DS-G06 | `bun run --cwd apps/web test:ui src/test/ticket/board` (fails first): tab hidden without IT read keys; hidden until a 200 of this visit (a cached 200 of an earlier visit does not show it); hidden after a 404; `#papan` direct link; switching to `#balasan` and `#riwayat` keeps `page` and `reply_page`; empty states; read-only `Alert`; quick add; card dialog with the non-member option; move dialog; ConfirmDialogs; column name and card title with HTML render as text (AC1, AC12, AC25, AC31, AC40, AB8); `visual: /ticket/$number#papan` at 375, 768, 1440 px; keyboard move path; `bun run --cwd apps/web typecheck` | T14 |
| T16 | fe | FE | ui | `apps/web/src/features/ticket/work/components/resolve-dialog.tsx`, `apps/web/src/features/ticket/work/components/work-text-dialog.tsx` (a slot above the text field), `apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx` | `frontend-design`, `frontend-ui`, `frontend-testing` | FU01, FU10, DS-M01 | `bun run --cwd apps/web test:ui src/test/ticket/work/resolve-dialog-board.test.tsx src/test/ticket/work/text-dialogs.test.tsx` (the new file fails first): AC35, AC36; a failed board read shows no `Alert`; a PIC without an IT read key sends no board `GET` and still resolves; the existing dialog tests stay green; `bun run --cwd apps/web typecheck`; `bun run check:parity` (non-strict in the `fe` worktree) | T14 |
| T17 | fe | FE | self-review, hand-off | – | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `docs/reviews/2026-12-25-ticket-kanban-fe-security.md`; ledger row `self-review FE`; `fe` CODE review `APPROVED` by a reviewer of another model family than the `fe` executor; branch `feature/ticket-kanban-fe` ready; next ARC (Mikael), who merges it (T18). FE stops | T15, T16 |
| T26 | docs | ARC | integration | `feature/ticket-kanban` (merge only) | `orchestrator` (O7) | – | `git merge --no-ff feature/ticket-kanban-be` without `-m`; ledger row `hand-off be`; `bun run --cwd apps/api typecheck` and `bun run check:parity` (non-strict; the `fe` folder is missing until T18) on `feature/ticket-kanban`; then the first push of `feature/ticket-kanban` | T13 |
| T18 | docs | ARC | integration | `feature/ticket-kanban` (merge only) | `orchestrator` (O7) | – | `git merge --no-ff feature/ticket-kanban-fe` without `-m`; a ledger conflict keeps every row of both tracks (count the `be` and `fe` rows before and after); ledger row `hand-off fe`; PRD row `built`; `bun scripts/check-parity.ts --strict` on `feature/ticket-kanban` | T17, T26 |
| T19 | docs | ARC | docs | `docs/modules/ticket/board/`, `docs/prd/README.md`, `docs/modules/rbac/api.md` (Guard per route rows), `apps/api/docs/postman/ticketing.postman_collection.json` | `module-documentation` | – | Links resolve; status `implemented`; PRD row `qa`, `Next: QA`; `bun run --cwd apps/api postman:validate`; committed before the full gate and the CODE branch review | T18 |
| T20 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit, next QA (Mikael). ARC stops | T19 |
| T21 | qa | QA | baseline | – | `backend-verify`, `frontend-verify` | – | Full gate once on the records commit (AGENTS.md → Definition of done, backend and frontend); ledger row with the SHA; then the CODE branch review loop (QA coordinates, another model family) until `APPROVED`. T22 and T23 start only after T21 passes | T20 |
| T22 | qa | QA | black box | `docs/qa/2026-12-25-ticket-kanban.md` → Black box | `frontend-testing`, `backend-testing` | – | `docs/qa/README.md` → Black box: one case per AC1–AC44, with permission cases for Requester, IT Staff off the ticket, read-only IT Admin; every row PASS | T21 |
| T23 | qa | QA | white box | `docs/qa/2026-12-25-ticket-kanban.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | One WB row per BR1–BR26 with `path:line` and its test; both security evidence files PASS; CODE branch review `APPROVED` | T21 |
| T24 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` (`.agents/prompt-review.md` → Team mode) | T22, T23 |
| T25 | qa | QA | hand-off | `docs/qa/2026-12-25-ticket-kanban.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish` (reuses the T21 evidence), end stop to the user. QA stops | T24 |

Notes (only decisions a skill template cannot show):

- N1 (migration phases): the contract executor edits `schema.prisma` (the partial unique
  `ticket_board_columns_one_done` is in `schema.prisma`, data.md) and stops with
  `Outcome: checkpoint`. The orchestrator writes `migration.sql` with
  `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` against
  the fully migrated contract dev database (L085). Then the executor adds only the hand SQL of
  data.md: the expression unique `ticket_board_columns_name_ci` and the four CHECKs. It checks that
  the final SQL creates `ticket_board_columns_one_done` once. It edits `setup.ts`, applies, tests,
  and commits. When the contract executor is this orchestrator session, both phases run here.
- N2 (lock order and races): every board write locks `tickets` `FOR SHARE`, reads `ticket_helpers`,
  then locks `ticket_boards` `FOR UPDATE` (flow.md → Lock order). A race test holds the board lock in
  one transaction and starts the second call with `.then()` before the wait (L042). AC39 sets the
  commit order this way and expects the later title.
- N3 (contract content): `board.schema.ts` exports the param schemas (`number`, `column_id`,
  `card_id`), the request schemas of api.md (all `.strict()`, trimmed text, `target_date` with
  `zCalendarDate` in the request and a `YYYY-MM-DD` string in the answer, never `zDate`; `position`
  int ranges), the board answer schema, and the error code constants of api.md. Its test proves:
  a timestamp `target_date` is refused, `null` is accepted on PATCH, an unknown key is refused.
  `scope.ts` gains the families `board` and `boardEdit`. `scope.test.ts` asserts the whole
  `ticketScope` object at line 57 and at lines 103–108; both list the new families, plus a case that
  no key and an unknown key give no rows in both families (L148). The other `ticketScope` callers
  (`it-calendar`, `ticket`, `reply`, `work`, `summary` services, `ticket-access.ts`) read single
  families only and need no change.
- N4 (traceability): AC1–AC44 map to T8–T10 (backend), T14–T16 (screens), and T22 (black box);
  BR1–BR26 map to T23 (white box). AC25, AC35, AC36, AC40 are FE tests; AC34 is also visual.
- N5 (403 and 404 fixtures, T10): guard 403 = a person with no key of the route group (AC8: only
  `ticket:read-all` on a write; AC10: Sari without `ticket:work`; AB12). Scope 404 = a write key but
  no board read scope (AC9: Dodi with `ticket:work` off the ticket; AC44). `BOARD_EDIT_FORBIDDEN` =
  a person with `ticket:read-all` and `ticket:work`, not PIC or helper, without `ticket:assign`.
- N6 (error matrix per endpoint; precedence of api.md → Error codes):

  | Endpoint | Success | Error codes the test hits |
  |---|---|---|
  | `GET /board` | 200 board answer (`board` null or set) | guard 403, `TICKET_NOT_FOUND`, 422 param |
  | `POST /board` | 201 | guard 403, `TICKET_NOT_FOUND`, `BOARD_EDIT_FORBIDDEN`, `BOARD_READ_ONLY` (also with a board on a `resolved` ticket), `BOARD_EXISTS`, 422 body |
  | `POST /board/columns` | 201 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_LIMIT` (also with a used name), `BOARD_COLUMN_NAME_TAKEN`, 422 |
  | `PATCH /board/columns/:column_id` | 200 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND`, `BOARD_COLUMN_NAME_TAKEN`, 422 |
  | `POST /board/columns/:column_id/move` | 200 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND`, 422 (`position` out of 0..9) |
  | `POST /board/columns/:column_id/done` | 200 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND` |
  | `DELETE /board/columns/:column_id` | 200 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND`, `BOARD_DONE_COLUMN` (also when it holds cards), `BOARD_COLUMN_NOT_EMPTY` |
  | `POST /board/cards` | 201 | + `BOARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND`, `BOARD_CARD_LIMIT`, 422 |
  | `PATCH /board/cards/:card_id` | 200 | + `BOARD_NOT_FOUND`, `BOARD_CARD_NOT_FOUND`, `BOARD_CARD_ASSIGNEE_INVALID`, 422 (empty body, timestamp date) |
  | `POST /board/cards/:card_id/move` | 200 | + `BOARD_NOT_FOUND`, `BOARD_CARD_NOT_FOUND`, `BOARD_COLUMN_NOT_FOUND`, 422 |
  | `DELETE /board/cards/:card_id` | 200 | + `BOARD_NOT_FOUND`, `BOARD_CARD_NOT_FOUND` |

  "+" means the codes of `POST /board` except `BOARD_EXISTS` and the body 422 also apply. Every
  route with `:column_id` or `:card_id` answers 422 for a non-UUID param (`validate("param")`).
  `:number` answers 422 for a non-positive or non-integer value, and 404 `TICKET_NOT_FOUND` for an
  integer above the Postgres `int` range (H03, `assertTicketNumber`; CODE review be r1 A-F2). The two `DELETE` routes take no body. Every
  successful write answers the same board answer as `GET /board`. Every route answers 401 without a
  token (route-key test).
- N7 (abuse cases → tests): AB1, AB10 → T10 (Rina); AB2 → T8; AB3 → T10 (AC28); AB4 → T9 (AC30);
  AB5 → T9 (20 parallel creates at 199); AB6 → T9 (AC21); AB7 → T9 (AC19); AB8 → T15 (column name
  and card title); AB9 → T9 (AC12 on `closed`); AB11 → T10; AB12 → T10 (N5).
- N8 (review roster): DESIGN, PLAN, and CODE reviews use Codex `gpt-6.2-sol`, effort medium, cap 3,
  read-only, launched with `env CODEX_HOME=/Users/mandalika/.codex`. If a contract or `be` executor is
  Codex, its CODE review needs another family (AGY `gemini-4-neon-high` or Claude); the user chooses
  then.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | `ARC` Mikael; executor `claude:sonnet` | `feature/ticket-kanban` (this worktree) | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`, `apps/api/src/test/setup.ts`, `packages/shared/src/ticket/board/`, `packages/shared/src/rbac/scope.ts`, `packages/shared/src/rbac/scope.test.ts`. ARC keeps these after the lock (team mode) | `apps/web/`, `apps/api/src/modules/`, other `apps/api/src/test/` paths |
| be | `BE` Mikael; executor `claude:sonnet` | `feature/ticket-kanban-be` (worktree from the contract SHA) | `apps/api/src/modules/application/ticket/board/`, `apps/api/src/modules/application/ticket/ticket.route.ts`, `apps/api/src/test/migration/ticket-board.migration.test.ts`, `apps/api/src/test/ticket/board/`, `apps/api/src/test/ticket/ticket-route-keys.table.ts`, `apps/api/src/test/ticket/route-keys.route.test.ts`, `apps/api/docs/DATABASE.md`, `docs/reviews/2026-12-25-ticket-kanban-be-*`, ledger rows of the plan | `apps/web/`, `packages/`, `apps/api/prisma/`, `apps/api/src/test/setup.ts` |
| fe | `FE` Kujangga; executor `claude:sonnet` (answered for Kujangga's session) | `feature/ticket-kanban-fe` (from the contract SHA) | `apps/web/src/features/ticket/board/`, `apps/web/src/features/ticket/components/ticket-detail-page.tsx`, `apps/web/src/features/ticket/components/ticket-section-nav.tsx`, `apps/web/src/features/ticket/work/components/resolve-dialog.tsx`, `apps/web/src/features/ticket/work/components/work-text-dialog.tsx`, `apps/web/src/app/(application)/ticket/$number.tsx`, `apps/web/src/test/ticket/board/`, `apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx`, `apps/web/src/routeTree.gen.ts`, `docs/reviews/2026-12-25-ticket-kanban-fe-*`, ledger rows of the plan | `apps/api/`, `packages/` |
| docs | `ARC` Mikael (orchestrator) | `feature/ticket-kanban`: T26 after the `be` hand-off (T13); T18–T20 after the `fe` hand-off (T17) | merges (T26, T18), `docs/modules/ticket/board/`, `docs/prd/README.md`, `docs/modules/rbac/api.md`, Postman collection, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | `QA` Mikael | `feature/ticket-kanban`, after the records commit | `docs/qa/2026-12-25-ticket-kanban.md`, its review records in `docs/reviews/`, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Execution mode: `1` (Full execution; user, start bundle 2026-12-25)
- Transport: `cli` (orchestrator session; reviewers through `codex exec`)
- Orchestrator: `claude:claude-opus-5-5` (this session)
- Doc author: `claude:claude-opus-5-5` (orchestrator)
- Doc reviewer: `codex:gpt-6.2-sol`, effort medium, read-only, `CODEX_HOME=/Users/mandalika/.codex`
- Main executor (contract): `claude:sonnet` subagent (Agent tool) in this worktree; migration phase A/B per N1 (user, start bundle)
- Parallel executors: `be = claude:sonnet` subagent in worktree `feature/ticket-kanban-be`; `fe = claude:sonnet` for Kujangga's session (user, start bundle)
- Code reviewer: `codex:gpt-6.2-sol`, effort medium, read-only (another family when an executor is Codex, N8)
- Review cap: 3
- Finish: push `feature/ticket-kanban` (docs, contract, be) and keep the milestone current; no PR into `dev` in this run
- GitHub tracking: yes
- Team mode: team (`bun run team:whoami`, 2026-12-25)
- Positions: `SA=Mikael; ARC=Mikael; BE=Mikael; FE=Kujangga; QA=Mikael` (this run: SA, ARC, BE; FE and QA later)
- QA report: `docs/qa/2026-12-25-ticket-kanban.md` (black box AC1–AC44, white box BR1–BR26)
- Contract SHA: `00cad07e` (T4 `41bc2126`, fix `a5476436`, security fix F1 `90533b73`, CODE r1 fix `e93eb83b`, CODE r2 fix `00cad07e`, after the lock)
- Fork SHA (track worktrees start here): `a5476436` plus the docs-only records commit of T6 (the `be` worktree branches from the T6 commit)
- Base commit: `882d610f` (`origin/dev`)
- Environment per track (O3, 2026-12-25): one slot, used by the contract track in this worktree, then by the `be` worktree after the contract settles (never at the same time). Dev database `ticketing_ticket_kanban`, test database `ticketing_ticket_kanban_test` (createdb approved by the user). Redis: a second instance `redis-server --port 6380 --save '' --appendonly no` (user choice; the host Redis on 6379 and 6390 have no free index, L105); `.env` `REDIS_DB=0`, `.env.test` `REDIS_DB=1`, both `REDIS_PORT=6380`. API port 4010 (`.env`). Baseline 2026-12-25 on `089d8259`: `test:migration` 207 pass; `route-keys.route.test.ts` 4 pass

## GitHub

Filled by `github-tracking` after the approval.

- Milestone: #13 (`ticket-kanban`, https://github.com/mandalikaitdeveloper/ticketing/milestone/13)
- Issues: contract #223, be #224, fe #225, qa #226 (qa also holds the ARC records tasks T19–T20; T26 is in be #224, T18 in fe #225). No assignee and no @-mention (ask the user first)
- Branch cleanup: ask after merge (repo setting `delete_branch_on_merge` off, `POLICY.md`)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | claude:claude-opus-5-5 (SA Mikael) | `f62bd983` → `ddfa646b` | `feature-design` step 6 part A checklist | PASS | README `## Ready` → SA hand-off: every BR has an AC, every rejecting BR a negative AC, every Elements row names data and endpoint, no empty matrix cell |
| review-DESIGN | r1 | codex:gpt-6.2-sol (medium) | `ddfa646b` | `codex exec -s read-only` (prompt `/tmp/ticket-kanban/design-r1.txt`) | REVISE, 2 high, 12 medium, 4 low | `docs/reviews/2026-12-25-ticket-kanban-design-r1.md`; all fixed in `bfdc6269` (F6 partly rejected with evidence) |
| review-DESIGN | r2 | codex:gpt-6.2-sol (medium) | `bfdc6269` | `codex exec -s read-only` (delta `ddfa646b..bfdc6269`) | REVISE, 0 high, 3 medium, 2 low | `docs/reviews/2026-12-25-ticket-kanban-design-r2.md`; fixed in `3e69beb1`, F6 rejected with evidence |
| review-DESIGN | r3 | codex:gpt-6.2-sol (medium) | `3e69beb1` | `codex exec -s read-only` (delta `bfdc6269..3e69beb1`) | REVISE, 0 high, 2 medium (cap) | `docs/reviews/2026-12-25-ticket-kanban-design-r3.md`; F5 fixed, F6 user decision Q18 (accepted risk), in `73b72137` |
| review-DESIGN | r4 | codex:gpt-6.2-sol (medium) | `73b72137` | `codex exec -s read-only` (fix-only, delta `3e69beb1..73b72137`) | APPROVED, 0 high, 0 medium, 1 low | `docs/reviews/2026-12-25-ticket-kanban-design-r4.md`; low fixed in the next commit |
| self-review ARC | – | claude:claude-opus-5-5 (ARC Mikael) | `73b72137` → `063b1b84` | `feature-plan` checklist; `feature-design` step 6 part B | PASS | Every task has Owner, REQUIRED SKILL, Rules, Verification; groups in hand-off order with self-review and hand-off rows; QA group complete; no two tracks share a path; every endpoint has a consumer (ui.md Elements); AC1–AC44 and BR1–BR26 map to T7–T9, T12–T14, T19, T20 (N4); `fe` tasks depend on T6 |
| review-PLAN | r1 | codex:gpt-6.2-sol (medium) | `063b1b84` | `codex exec -s read-only` (prompt `/tmp/ticket-kanban/plan-r1.txt`) | REVISE, 2 high, 15 medium, 1 low | `docs/reviews/2026-12-25-ticket-kanban-plan-r1.md`; all accepted, fixed in the next commit |
| review-PLAN | r2 | codex:gpt-6.2-sol (medium) | `06ef1c9b` | `codex exec -s read-only` (delta `063b1b84..06ef1c9b`) | REVISE, 0 high, 6 medium, 2 low | `docs/reviews/2026-12-25-ticket-kanban-plan-r2.md`; all accepted, fixed in the next commit |
| review-PLAN | r3 | codex:gpt-6.2-sol (medium) | `e9ef007a` | `codex exec -s read-only` (delta `06ef1c9b..e9ef007a`) | REVISE, 0 high, 1 medium, 1 low (cap) | `docs/reviews/2026-12-25-ticket-kanban-plan-r3.md`; fixed in the next commit |
| review-PLAN | r4 | codex:gpt-6.2-sol (medium) | `38126a7e` | `codex exec -s read-only` (fix-only, delta `e9ef007a..38126a7e`) | APPROVED, 0 findings | `docs/reviews/2026-12-25-ticket-kanban-plan-r4.md` |
| lesson | – | claude:claude-opus-5-5 | `38126a7e` → this commit | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | ok | L245 (DESIGN r1 F5, PLAN r1 F12) |
| start-bundle | – | user | `db615260` | AskUserQuestion | approved | Docs + plan approved with BR4, BR5, BR19, BR21, AC44 changes; mode 1; executors contract, be, fe = `claude:sonnet`; createdb yes; Redis = second instance on port 6380 |
| readiness | – | claude:sonnet (Agent tool) | `089d8259` | smoke probe: read, write `/tmp/ticket-kanban/sonnet-probe.txt`, `bun --version`, `git status` | pass | Sonnet 5.5 subagent; Codex `gpt-6.2-sol` reviewer probe passed earlier (read ran, write refused) |
| baseline | – | claude:claude-opus-5-5 | `089d8259` | `bun run --cwd apps/api test:migration`; `bun run --cwd apps/api test src/test/ticket/route-keys.route.test.ts` | 0, 0 | 207 pass; 4 pass (worktree env: databases `ticketing_ticket_kanban*`, Redis 6380) |
| contract | T4 | claude:sonnet (subagent) | `c5e35a0d` → `41bc2126` | migrate deploy dev/test, status, generate, `test:migration`, shared tests and gate, api/web typecheck, `check:parity` | 0 | RED→GREEN scope (8 fail → 26 pass), board schema (no module → 19 pass); shared gate 786 pass; migration suite 207 pass; `ticket_board_columns_one_done` once. Orchestrator check: migration checksum `398123e4…` equals `shasum -a 256` on dev and test DB; shared tests rerun 79 pass |
| contract-fix | T4 | claude:sonnet (subagent) | `41bc2126` → `a5476436` | `bun test src/ticket/board`; `bun run --cwd packages/shared gate` | 0, 0 | Orchestrator finding: assignee message used "Penanggung jawab"; now "Pelaksana kartu" |
| hand-off | T6 | claude:claude-opus-5-5 (ARC Mikael) | `a5476436` → this commit | – | – | Contract SHA `a5476436`; PRD `contract-locked`, `Next: BE, FE`; next BE (Mikael) now, FE (Kujangga) later from issue #225 |
| launch | T7–T11 | claude:sonnet (subagent, background) | `1abcf863` | spec `/tmp/ticket-kanban/spec-be.txt`, worktree `ticket-kanban-be`, branch `feature/ticket-kanban-be` | running | Unit: tasks up to the security checkpoint (T11) |
| be | T7 | claude:sonnet | `1abcf863` → `30977028` | `bun run --cwd apps/api test:migration` | 0 | 224 pass; no RED step (plan T7) |
| be | T8 | claude:sonnet | `30977028` → `11f82c43` | `bun run --cwd apps/api test src/test/ticket/board/board-read.service.test.ts` | 0 | RED missing module → GREEN 31 pass |
| be | T9 | claude:sonnet | `11f82c43` → `ff886773` | `bun run --cwd apps/api test src/test/ticket/board/` | 0 | RED export not found → GREEN 55 + 11 race pass; mutation check: 9 of 11 race tests fail without `FOR UPDATE` |
| be | T10 | claude:sonnet | `ff886773` → `af8f5e08` → `db272286` | board route tests + route-key test; `apps/api gate`; web typecheck; `check:parity` | 0 | RED 57 fail → GREEN 71 pass; gate 0 error; `db272286` refactor for R003. Deviation: failed-log test uses a temporary DB trigger (Prisma proxy hides the delegate from `spyOn`) |
| security | T11 | claude:sonnet | `db272286` → `3cdbd534` | backend-security-review on `1abcf863..HEAD` | checkpoint | `docs/reviews/2026-12-25-ticket-kanban-be-security.md`: F1 high (no control-character check on name, title, notes in the contract: NUL → 500), F2 low (test helper raw call). Orchestrator check: commits exist; board tests rerun 164 pass; test titles cover AC rows and races |
| disposition | T11 | claude:claude-opus-5-5 (orchestrator) | `3cdbd534` | – | – | F1 accepted: contract change after the lock = ARC dispatch to the contract executor (fe not started, nothing to pause); then merge into the `be` worktree and a `be` continuation with NUL/LF/bidi 422 route tests. F2 accepted |
| contract-fix | T4 (F1) | claude:sonnet (subagent) | `1abcf863` → `90533b73` | `bun test src/ticket/board`; `packages/shared gate`; api/web typecheck | 0 | RED 2 fail → GREEN 21 pass; gate 788 pass. New contract SHA `90533b73`; lesson L246 |
| be-fix | F1 BE part | claude:sonnet | `e42f81c3` → `d56ec536` | `bun run --cwd apps/api test src/test/ticket/board/board.route.test.ts` | 0 | 76 pass; mutation without the title check: 3 card-title tests fail |
| be-fix | F2 | claude:sonnet | `d56ec536` → `031f3eb4` | api typecheck; Q18 test | 0 | No unsafe raw call in the board tests |
| security | T11 re-review | claude:sonnet | `031f3eb4` → `4422b233` | `docs/reviews/2026-12-25-ticket-kanban-be-security.md` | PASS | F1, F2 fixed. Orchestrator: `check:security` on `882d610f..4422b233` PASS (41 files); route tests rerun 76 pass |
| be-final | track checks | claude:sonnet | `4422b233` | board tests, route-keys, `test:migration`, `apps/api gate`, shared test, web typecheck, `check:parity` | 0 | 173 / 4 / 224 pass; gate 0 error; shared 788 pass; parity 0 error |
| review-CODE be | r1 launch | codex:gpt-6.2-sol (medium) | `4422b233` | 4 slices (A contract, B source, C1, C2 tests), diff `c5e35a0d..4422b233`, prompts `/tmp/ticket-kanban/code/prompt-*.txt` | running | – |
| review-CODE be | r1 | codex:gpt-6.2-sol (medium), 4 slices | `4422b233` | `codex exec -s read-only` per slice | REVISE: 0 high, 11 medium, 16 low | `docs/reviews/2026-12-25-ticket-kanban-code-be-r1-{A,B,C1,C2}.md`; dispositions there; 3 low accepted risks (A-F3, A-F4, B-F3); N6 fixed in this commit |
| contract-fix | CODE r1 A-F1, F5, F6 | claude:sonnet (subagent) | `2a5aac30` → `e93eb83b` | `bun test src/ticket/board`; shared gate; api/web typecheck | 0 | Code-point length limits; one base column-name schema; fixture progress. New contract SHA `e93eb83b`. Orchestrator rerun: board schema tests pass |
| be-fix | CODE r1 (all accepted) | claude:sonnet | `34f93ad4` → `1c33bcd3` | board tests, route-keys, `test:migration`, api gate, shared test, web typecheck, parity | 0 | 229 / 4 / 226 pass; mutation runs for B-F1, B-F2, C1-F2/C2-F2, C1-F3, C1-F4. Orchestrator rerun: race file 15 pass |
| review-CODE be | r2 | codex:gpt-6.2-sol (medium), 2 slices | `1c33bcd3` | delta `4422b233..1c33bcd3` | S APPROVED (3 low); T REVISE (4 medium, 3 low) | `docs/reviews/2026-12-25-ticket-kanban-code-be-r2-{S,T}.md` |
| be-fix | CODE r2 (all accepted) | claude:sonnet | `5543f828` → `e8e96485` | board tests (race ×3), route-keys, `test:migration`, api gate, shared test, web typecheck, parity | 0 | 230 / 4 / 226 pass; mutation runs for T-F1, T-F4 |
| contract-fix | CODE r2 S-F1, S-F2 | claude:sonnet (subagent) | `00cad07e` | shared board test, shared gate, web typecheck | 0 | Aliases removed; `.max` restored (zod counts code points; issue code `too_big`). New contract SHA `00cad07e` |
| review-CODE be | r3 (cap) | codex:gpt-6.2-sol (medium) | `894039e0` | delta `1c33bcd3..894039e0` | REVISE: 0 high, 1 medium, 2 low | `docs/reviews/2026-12-25-ticket-kanban-code-be-r3.md`; all accepted; fix-only r4 next |
| be-fix | CODE r3 F1–F3 | claude:sonnet | `7754e696` → `dfbcdcb4` | race file ×3; board tests; api gate; parity | 0 | 16 pass ×3; 230 pass; gate 0 error. Orchestrator rerun: race file 16 pass |
| review-CODE be | r4 (fix-only) | codex:gpt-6.2-sol (medium) | `dfbcdcb4` | delta `894039e0..dfbcdcb4` | APPROVED, 0 high, 0 medium, 1 low (accepted risk) | `docs/reviews/2026-12-25-ticket-kanban-code-be-r4.md` (T12 done) |
| hand-off | T13 | claude:claude-opus-5-5 (BE Mikael) | `dfbcdcb4` | – | – | Branch `feature/ticket-kanban-be` ready; next ARC (Mikael) merges it (T26) |
| hand-off be | T26 | claude:claude-opus-5-5 (ARC Mikael) | `dfbcdcb4` → `a4807d7a` | `git merge --no-ff feature/ticket-kanban-be`; `bun run --cwd apps/api typecheck`; `bun run check:parity`; `check:security` (merge-base..HEAD); board tests; `check-commit-msg` | 0 | Parity 0 error (non-strict; `fe` folder pending); security-quality PASS (51 files); 230 board tests pass; 52 subjects ok, 2 length warnings. PRD row stays `contract-locked` until the `fe` merge (T18 sets `built`) |
| baseline fe | – | claude:claude-opus-5-6 (coordinator Kujangga) | `6c8fbec4` | `apps/web gate`; `test:ui src/test/ticket` | 0, 0 | 857 logic, 10 arch, 405 ticket UI tests pass |
| launch | T14–T17 | claude:sonnet (subagent) | `6c8fbec4` | worktree `kanban-board`, branch `feature/ticket-kanban-fe` | done | Unit: tasks up to the security evidence (T17) |
| fe | T14 | claude:sonnet (subagent) | `6c8fbec4` → `319ca84f` | `test:logic src/test/ticket/board`; web typecheck | 0 | RED → GREEN; service, queries, hooks |
| fe | T15 | claude:sonnet (subagent) | `319ca84f` → `65c96a1b` | `test:ui src/test/ticket/board`; web typecheck | 0 | RED → GREEN; tab `#papan`, columns, cards, dialogs, drag |
| fe | T16 | claude:sonnet (subagent) | `65c96a1b` → `e0f96d54` | `test:ui` resolve-dialog-board, text-dialogs; web typecheck; `check:parity` | 0 | RED → GREEN; `e0f96d54` renames a handler that verify-greps flagged |
| security | T17 | claude:sonnet (subagent) | `e0f96d54` → `fd9d99b5` | frontend-security-review | checkpoint | `docs/reviews/2026-12-25-ticket-kanban-fe-security.md`. `fd9d99b5` names Sonnet as co-author |
| fe-fix | V1–V3, F1, F2 | claude:sonnet (subagent) | `fd9d99b5` → `ec84337f` | affected tests, typecheck | 0 | V1–V3 come from the browser check of the coordinator (arrow keys, focus after a move, column ring) |
| security | T17 re-review | claude:sonnet (subagent) | `ec84337f` → `8724b176` | frontend-security-review | PASS | Coordinator rerun of `apps/web gate`; `test:ui src/test/ticket`; `check:parity`; `verify-greps.ts --include-ui`; `check:security`: 0; 896 logic, 442 UI tests |
| review-CODE fe | r1 | codex:gpt-6.2-sol (medium), 4 slices | `8724b176` | `codex exec -s read-only` per slice | REVISE: 0 high, 22 medium, 16 low | `docs/reviews/2026-12-25-ticket-kanban-code-fe-r1-{A,B,C,D}.md`; 35 accepted, 3 rejected with reason (A-F7, C-F7, C-F8) |
| fe-fix | CODE r1 | claude:sonnet (subagent) | `ecae6b92` → `3a1229f5` | `apps/web gate`; `test:ui src/test/ticket`; `check:parity`; `verify-greps.ts --include-ui`; `check:security` | 0 | 912 logic, 478 UI tests; security delta. `d109e6e3` has an 82-character subject (warning only) |
| review-CODE fe | r2 | codex:gpt-6.2-sol (medium), 2 slices | `3a1229f5` | delta `8724b176..3a1229f5` | REVISE: 0 high, 8 medium, 6 low | `docs/reviews/2026-12-25-ticket-kanban-code-fe-r2-{S,T}.md`; own finding R2-V4 (auto-scroll at 768 px) added |
| fe-fix | CODE r2 | claude:sonnet (subagent) | `1d060a40` → `7860868d` | `apps/web gate`; `test:ui src/test/ticket`; `check:parity`; `verify-greps.ts --include-ui`; `check:security` | 0 | 919 logic, 487 UI tests. `548dcb3e`: a refused read asks again on window focus (`ui.md`) |
| browser | T15 | claude:claude-opus-5-6 (coordinator Kujangga) | `7860868d` | Playwright, Chromium: 375, 390, 768, 1440 px; mouse, touch, keyboard | pass | R2-V4 fixed: 468 px in about 2.5 s (before: 0.2 s). The release over the sticky header follows in the second browser row |
| review-CODE fe | r3 (cap) | codex:gpt-6.2-sol (medium) | `7860868d` | delta `3a1229f5..7860868d` | REVISE: 0 high, 2 medium, 1 low | `docs/reviews/2026-12-25-ticket-kanban-code-fe-r3.md`; all accepted; R2-S-F2 reopened and accepted; fix-only r4 next |
| fe-fix | CODE r3 | claude:sonnet (subagent) | `c6786e5b` → `90651e11` | `apps/web gate`; `test:ui src/test/ticket`; `check:parity`; `verify-greps.ts --include-ui`; `check:security` | 0 | 919 logic, 10 arch, 495 UI tests; each new test fails without its fix. Browser rerun: second finger sends 0 writes, normal drops save |
| review-CODE fe | r4 (fix-only) | codex:gpt-6.2-sol (medium) | `90651e11` | delta `7860868d..90651e11` | APPROVED, 0 findings | `docs/reviews/2026-12-25-ticket-kanban-code-fe-r4.md` |
| browser | T15, T16 | claude:claude-opus-5-6 (coordinator Kujangga) | `90651e11` | Playwright, Chromium: 768, 1440 px; board answers faked in the browser, no write reached the server | pass | Release on the sticky header: 0 writes, 12 px below it: 1 write. Edit right lost during a mouse and a touch drag: 0 writes, announced as cancelled. Resolve warning: hidden after a 500 and a late write, back after the next GET 200 |
| self-review FE | T17 | claude:claude-opus-5-6 (coordinator Kujangga) | `90651e11` | `frontend-security-review`; T14–T17 Verifications; `apps/web gate`; `test:ui src/test/ticket`; `check:parity`; `verify-greps.ts --include-ui`; `check:security` | PASS | `docs/reviews/2026-12-25-ticket-kanban-fe-security.md` Status PASS. Accepted risks: A-F7, C-F8, R2-S-F6, R2-T-F5. Outside the track: C-F7 (`date-picker.tsx`). Lessons L247, L248 |
| hand-off | T17 | claude:claude-opus-5-6 (coordinator Kujangga) | `90651e11` → this commit | – | – | Branch `feature/ticket-kanban-fe` ready; next ARC (Mikael) merges it (T18). `docs/ticket-kanban-done-mark` (`de4d17c1`, one line in `ui.md`) also waits for ARC. FE stops |
| hand-off fe | T18 | claude:claude-opus-5-5 (ARC Mikael) | `a1dab6fd` → `7acf0642`, `de4d17c1` → `0ceb62a5` | `git merge --no-ff feature/ticket-kanban-fe`; `git merge --no-ff docs/ticket-kanban-done-mark`; `check-positions` on PR #227; `apps/web gate`; `test:ui`; `bun scripts/check-parity.ts --strict`; `verify-greps.ts --include-ui`; `check:security` (merge-base..HEAD) | 0 | Ledger rows 26 before, 45 after (19 `fe` rows kept); positions 0 error (46 files); 919 logic, 10 arch, 910 UI tests pass; conventions 0 error, 3 warnings; strict parity 0 error; verify-greps no hit (3858 lines); security-quality PASS (95 files). ARC review of PR #227: scope only `apps/web` and docs, DTOs from `@ticketing/shared`, card move position 199 is clamped by the server (api.md). Done-mark `ui.md` line accepted (the code follows it). PRD row `built`, `Next: ARC`; next ARC records (T19, T20) |
| docs | T19 | claude:claude-opus-5-5 (ARC Mikael) | `efc5cfdf` → this commit | `bun run --cwd apps/api postman:validate`; links checked by hand | 0 | Board docs `implemented` (README status, the `planned` cells of README, api, data, ui; AB test column filled); ui.md gets the three FE texts (drag outside the board, column gone in Pindahkan); rbac api.md section Ticket board (route-key table 58 → 69 rows); Postman folder "Ticket board (IT)" with 11 requests and the variables `board_column_id`, `board_card_id`; PRD row `qa`, `Next: QA` |
| hand-off | T20 | claude:claude-opus-5-5 (ARC Mikael) | this commit | – | – | Records done; next QA (Mikael): T21 full gate, CODE branch review, then T22–T25 with a browser E2E run (user yes, 2026-12-28). ARC stops |
| baseline QA | T21 | claude:claude-opus-5-5 (QA Mikael) | `8059ef45` | `check:bun`; `prisma validate`; `migrate status` (dev); `apps/api gate`; `packages/shared gate`; `apps/api test`; `test:migration`; `apps/web build`; `bun audit`; (web gate, `test:ui`, strict parity, verify-greps, `check:security` ran on `0ceb62a5`, T18) | 0, 0, 0, 0, 0, **1**, 0, 0, 1 | API test 3338 pass, 2 fail (G1, G2 of CODE branch r1); the first run failed on Redis 6380 down (restarted without persistence, 2026-12-28); 226 migration tests; web build ok; `bun audit` lists existing advisories (mysql2, parse5, minimatch); the branch changes no dependency, so the DoD does not require it |
| review-CODE branch | r1 | codex:gpt-6.2-sol (medium), 2 slices | `8059ef45` | `codex exec -s read-only` per slice | BLOCKED: 0 high, 2 medium, 7 low | `docs/reviews/2026-12-25-ticket-kanban-code-branch-r1.md`; both slices refused to sign the OWASP rows; S1-F3 no change, S2-F4 partly |
| qa-fix | CODE branch r1, G1, G2 | claude:claude-opus-5-5 (QA Mikael, acting as FE and BE holder) | `8059ef45` → `fe706b4e` | `test:logic src/test/ticket/board`; `bun test` of the TX check and both route-key tests; `postman:validate` | 0 | 67 board logic tests (4 fail without the fix); 8 api tests pass |
| self-review BE | T11 (written late, 2026-12-28) | claude:claude-opus-5-5 (BE Mikael) | `dfbcdcb4` | `backend-security-review` (T11); `bun run --cwd apps/api typecheck`; board tests | PASS | Written late: the be track closed without this row (found at QA T21). Evidence it rests on: `docs/reviews/2026-12-25-ticket-kanban-be-security.md` Status PASS (security T11 re-review row); CODE be r4 APPROVED at `dfbcdcb4`. The QA gaps G1, G2 were be test gaps, fixed in `32206381` |
| review-CODE branch | r2 | codex:gpt-6.2-sol (medium) | `5492bedc` | delta `8059ef45..5492bedc`, `codex exec -s read-only` | REVISE: 0 high, 2 medium, 4 low | `docs/reviews/2026-12-25-ticket-kanban-code-branch-r2.md`; all accepted |
| qa-fix | CODE branch r2 | claude:claude-opus-5-5 (QA Mikael, acting as FE and BE holder) | `5492bedc` → `b59182a6` | `test:logic src/test/ticket/board`; `test:ui src/test/ticket`; TX check `bun test` | 0 | 70 board logic tests (the new tests fail without `f70a88fe`); 495 UI tests; the TX guard probe rejects `timeout` and `maxWait` overrides |
| review-CODE branch | r3 (cap) | codex:gpt-6.2-sol (medium) | `b59182a6` | delta `5492bedc..b59182a6` | APPROVED: 0 high, 0 medium, 3 low | `docs/reviews/2026-12-25-ticket-kanban-code-branch-r3.md`; F1 accepted risk (QA Q4), F2 and F3 fixed in `ui.md` (QA records commit) |
| black box | T22 | claude:claude-opus-5-5 (QA Mikael) | `b59182a6` | Playwright (Chrome) on the dev servers with minted sessions, scratch in `/tmp/kanban-e2e/`; 390 px visual check | PASS | AC1–AC44 PASS (`docs/qa/2026-12-25-ticket-kanban.md` BB1–BB46). AC26 and AC42 needed a rerun after a setup fault (load timeout, ticket state precondition); not app defects |
| white box | T23 | claude:claude-opus-5-5 (QA Mikael) | `b59182a6` | BR1–BR26 and AB read against the source and the tests | PASS | `docs/qa/2026-12-25-ticket-kanban.md` WB1–WB28; findings Q1–Q4 (2 medium fixed, 2 low accepted) |
| final gate | T21 (code head) | claude:claude-opus-5-5 (QA Mikael) | `b59182a6` (no code change after it) | `apps/api gate`; `apps/web gate`; `test:ui`; `check-parity --strict`; `verify-greps.ts --include-ui`; `packages/shared gate`; `apps/api test` (3 runs) | 0, 0, 0, 0, 0, 0; API test **1**, **1**, 0 | 927 logic, 10 arch, 910 UI, 792 shared tests; parity 0 error; greps no hit (3971 lines). API test run 1: 569 fail, the local Postgres server restarted and was in crash recovery (connections refused). Run 2: 3337 pass, 4 fail, all in `board.route.test.ts` "activity log" (the log insert failed, cause not seen in the log); the file alone passed 125 of 125. Run 3: 3341 pass, 0 fail. The flake of run 2 is not reproduced |
| review-QA final | r1 | codex:gpt-6.2-sol (medium) | `8dc1db38` | diff `882d610f..8dc1db38`, QA report, review files | REVISE: 0 high, 3 medium, 5 low | `docs/reviews/2026-12-25-ticket-kanban-qa-final-r1.md`; all accepted |
| qa-fix | QA final r1 | claude:claude-opus-5-5 (QA Mikael) | `8dc1db38` → this commit | `/tmp/kanban-e2e/rerun2.mjs`, `rerun3.mjs` on the running app (tickets 66 to 72) | PASS | AC6, AC12 (rejected, closed, create on rejected), AC32–AC34 (AC fixture), AC44 (state before and after), AC39 (held lock, Budi then Sari), 401 on 10 routes; first `rerun2` attempt broke the Budi session (a second browser context reused the refresh token; the server ended the session as designed) and a script wait hung; both were script faults |
| review-QA final | r2 | codex:gpt-6.2-sol (medium) | `d23455ce` | delta `8dc1db38..d23455ce` and the `ui.md` lines of `8dc1db38` | REVISE: 0 high, 1 medium, 4 low | `docs/reviews/2026-12-25-ticket-kanban-qa-final-r2.md`; `ui.md` lines approved; all findings accepted |
| qa-fix | QA final r2 | claude:claude-opus-5-5 (QA Mikael) | `d23455ce` → this commit | `/tmp/kanban-e2e/rerun4.mjs` on the running app (tickets 68, 76) | PASS | AC39 lock chain (Budi blocked by the holder, Sari by Budi); AC6 and AC33 answers 200 with data; 401 on 11 routes. Correction to the `white box` T23 row: Q3 and Q4 are proposed accepted risks that wait for the user decision at the end stop, not accepted |
| review-QA final | r3 (cap) | codex:gpt-6.2-sol (medium) | `538c7ee4` | delta `d23455ce..538c7ee4` | APPROVED: 0 high, 0 medium, 2 low | `docs/reviews/2026-12-25-ticket-kanban-qa-final-r3.md`; both low fixed in the wording |
| self-review QA | T24 | claude:claude-opus-5-5 (QA Mikael) | this commit | `docs/qa/README.md` checklist; QA final review r1–r3 | PASS | BB rows for AC1–AC44 plus visual and 401; WB rows for BR1–BR26 and AB; findings Q1, Q2 (medium) fixed; Q3, Q4 (low) wait for the user decision; `check:security` PASS on `d23455ce` (104 files); final gate on `b59182a6` (API test run 3 green). Result PASS, sign-off pending the user |
| hand-off | T25 | claude:claude-opus-5-5 (QA Mikael) | this commit | – | – | QA report Result PASS; next: the user end stop (QA sign-off, Q3 and Q4 decision, PR into `dev`). QA stops |
| sign-off | T25 | user (QA Mikael) | `9cea3229` → this commit | end stop answer, 2026-12-28 | – | QA sign-off yes; Q3 and Q4 accepted risks; PR into `dev` approved. Finish checks: protected branch 0, positions 0 error (102 commits), commit-msg ok, lessons check ok, `check:bun` ok. Lessons: no lesson for the QA retries (scratch script faults: a reused refresh token in a second browser context, a late `close` listener, an expired access token; the Postgres crash and the run 2 flake are environment events without a known cause) |
