# Plan: ticket target start

Date: 2026-12-18 · Branch: `feature/ticket-target-start` (flow §2.0) · Tier: Full · Issue: #183
Modules: [ticket/assignment](../modules/ticket/assignment/README.md#planned-start-and-finish), [it-calendar](../modules/it-calendar/README.md)

## Change brief

An IT Admin sets "Target Mulai" and "Target Selesai" in WIB on every new assignment (BR25–BR35, AC77–AC92, AB19–AB21).
The start is "Mulai sekarang" (server `now`) or "Jadwalkan" (a future time). The finish proposal anchors on the start.
The start can change only while the ticket is `new` (validator action `change_start`). The calendar starts a scheduled bar on the planned day.
Design: [ADR 0024](../architecture/0024-ticket-planned-start.md), assignment [api.md](../modules/ticket/assignment/api.md#planned-start-and-finish), [data.md](../modules/ticket/assignment/data.md#planned-start-and-finish), [flow.md](../modules/ticket/assignment/flow.md#planned-start-and-finish), [ui.md](../modules/ticket/assignment/ui.md#planned-start-and-finish), calendar [data.md](../modules/it-calendar/data.md#planned-start-and-finish), [flow.md](../modules/it-calendar/flow.md#planned-start-and-finish), [ui.md](../modules/it-calendar/ui.md#planned-start-and-finish).
User decision Q10 (2026-12-18): after work begins, a finish change only needs to follow the save time.

Non-goals: no new endpoint, permission key, error code, queue, job, notification, or status. No backfill of older assignments (BR34). No calendar wire change.

Codebase findings (ARC, dev `97e2216`): `target_at` has four writers: assign, reassign, change priority (`ticket.service.ts:715–950`), and the wait shift (`reply.service.ts:316–340`), which only moves it later. No transition returns to `new` (`ticket.utils.ts:55–76`). `loadHolidayDates(from)` already takes an anchor (`internal/holiday-window.shared.ts:13`). The scheduled bar start is set in two places that must agree: `candidateQuery` (`it-calendar.service.ts:128–137`) and `calendarBar` (`it-calendar.utils.ts:38–40`). No web code invalidates the calendar after a ticket write (`use.ticket.ts`).

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA (`docs/team.md` → Hand-offs).

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Kujangga | T1–T3 | Ready stop passed (2026-12-18, `48868d6`); SA hand-off note with the self-review | ARC (Mikael) |
| ARC | Mikael | T4–T6, T18–T19 | Start bundle approved, `self-review ARC` row, contract SHA with `packages/shared gate` green. Records: module docs `implemented`, ADR 0024 `Accepted`, PRD row, Postman | BE (Mikael), FE (Mikael); after T18: QA (Mikael) |
| BE | Mikael | T7–T12 | `be` tasks in the ledger, affected tests and API type check green, security evidence, track merged into the branch | ARC (Mikael) for records |
| FE | Mikael | T13–T17 | `fe` tasks in the ledger, affected tests and web type check green, security evidence, track merged into the branch | ARC (Mikael) for records |
| QA | Mikael | T20–T23 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in `branch-finish` §2, in the QA holder's session. It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/ticket/assignment/README.md`, `docs/modules/ticket/assignment/ui.md`, `docs/modules/it-calendar/ui.md`, `docs/modules/it-calendar/README.md` | `feature-discovery`, `module-documentation` | – | Ready stop recorded (`142afbd`, `48868d6`) | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`, copied from the SA hand-off note | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note in README → Ready, commit `48868d6`, next ARC (Mikael). SA stops | T2 |
| T4 | contract | ARC | migration, shared contract | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_ticket_planned_start/migration.sql`, `packages/shared/src/ticket/ticket.schema.ts`, `packages/shared/src/ticket/ticket.schema.test.ts` | `backend-database`, `backend-endpoint` | D01, D13, H01, H06, S02 | One contract-lock commit (L111), two phases (`orchestrator` O4, see N1). From `apps/api`: `env DATABASE_URL=<contract dev db> bunx prisma migrate deploy`; same with `migrate status`; `bunx prisma generate`; `env DATABASE_URL=<contract test db> bunx prisma migrate deploy`; `bun run test:migration`. Then `bun test packages/shared/src/ticket/ticket.schema.test.ts` (fails first, see N2); `bun run --cwd packages/shared gate`; `bun run check:parity`; `bun run --cwd apps/api typecheck` and `bun run --cwd apps/web typecheck` with errors only in the callers of N3 | T5 |
| T5 | contract | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist, every changed endpoint has a consumer, every BR and AC maps to a Verification | T3 |
| T6 | contract | ARC | hand-off | – | none (hand-off) | – | Hand-off: contract SHA in Execution Context, the N3 caller list, next BE (Mikael) and FE (Mikael). ARC stops until T12 and T17 | T4, T5 |
| T7 | be | BE | service | `apps/api/src/modules/application/ticket/ticket.utils.ts`, `apps/api/src/modules/application/ticket/ticket.service.ts`, `apps/api/src/modules/application/ticket/ticket.schema.ts`, `apps/api/src/test/ticket/ticket.utils.test.ts`, `apps/api/src/test/ticket/ticket.assign.service.test.ts`, `apps/api/src/test/ticket/ticket.reassign.service.test.ts`, `apps/api/src/test/ticket/ticket.reprioritize.service.test.ts`, `apps/api/src/test/ticket/ticket.read.service.test.ts`, `apps/api/src/test/ticket/ticket.queue.service.test.ts`, `apps/api/src/test/ticket/ticket.fixture.ts`, `apps/api/src/test/migration/ticket-planned-start.migration.test.ts`, the other N3 API callers | `backend-endpoint`, `backend-database`, `backend-testing` | A05, D03, D08, D12, D13, D14, S10, T07 | First: the N3 API callers, so `bun run --cwd apps/api typecheck` is green. Then `bun run --cwd apps/api test src/test/ticket/ticket.utils.test.ts src/test/ticket/ticket.assign.service.test.ts src/test/ticket/ticket.reassign.service.test.ts src/test/ticket/ticket.reprioritize.service.test.ts src/test/ticket/ticket.read.service.test.ts src/test/ticket/ticket.queue.service.test.ts` (fails first): AC77, AC79–AC81, AC86, AC87, AC90, AC92 (parallel requests), AB20, Q10, history keys. `bun run --cwd apps/api test:migration`: `tickets_planned_start_assigned` refuses a start without an assignee; `tickets_planned_start_order` refuses a `new` row with the finish at or before the start, and accepts a null start and an `in_progress` row with the finish before the start (Q10) | T6 |
| T8 | be | BE | service | `apps/api/src/modules/application/ticket/ticket.service.ts` (`suggestTarget` only), `apps/api/src/test/ticket/ticket.suggestion.service.test.ts` | `backend-endpoint`, `backend-testing` | D09, S10 | `bun run --cwd apps/api test src/test/ticket/ticket.suggestion.service.test.ts` (fails first): AC82, AC83 (holiday Monday after a Friday start, holiday row outside today's 400-day window), project null, `start_at` echo; `bun run --cwd apps/api typecheck` | T7 |
| T9 | be | BE | service | `apps/api/src/modules/application/it-calendar/it-calendar.service.ts`, `apps/api/src/modules/application/it-calendar/it-calendar.utils.ts`, `apps/api/src/test/it-calendar/it-calendar.utils.test.ts`, `apps/api/src/test/it-calendar/it-calendar.service.test.ts`, `apps/api/src/test/it-calendar/it-calendar.fixture.ts` | `backend-database`, `backend-testing` | D02, D04, D09 | `bun run --cwd apps/api test src/test/it-calendar/` (fails first): AC84 (window of 11 Jan only gives no bar; 12–13 Jan gives it), AC85 (early start on 11 Jan), AC91 (null start uses the assignment day), SQL and pure bar agree (N5); `bun run --cwd apps/api typecheck` | T7 |
| T10 | be | BE | endpoint | `apps/api/src/test/ticket/ticket.route.test.ts`, `apps/api/src/test/ticket/route-keys.route.test.ts` (only when a case fits its table) | `backend-endpoint`, `backend-auth`, `backend-testing` | S01, S02, S05 | `bun run --cwd apps/api test src/test/ticket/ticket.route.test.ts` (fails first): AC78 (missing start or finish → 422, nothing saved), the start pairing 422 cases, AB19 (Requester → 403, dates and history unchanged), 401 on the three writes, `start_at` query 422 for a bad value; `bun run --cwd apps/web typecheck` | T7, T8 |
| T11 | be | BE | self-review | – | `backend-security-review` | – | Affected tests and `bun run --cwd apps/api typecheck` green; `docs/reviews/2026-12-18-ticket-target-start-be-security.md`; ledger row `self-review BE` | T9, T10 |
| T12 | be | BE | hand-off | – | none (hand-off) | – | Track branch `feature/ticket-target-start-be` merged into the branch after its CODE review loop; next ARC (Mikael) for records. BE stops | T11 |
| T13 | fe | FE | api-client | `apps/web/src/features/ticket/ticket.service.ts`, `apps/web/src/features/ticket/ticket.queries.ts`, `apps/web/src/features/ticket/use.ticket.ts`, `apps/web/src/test/ticket/ticket.service.test.ts`, `apps/web/src/test/ticket/ticket.queries.test.ts`, `apps/web/src/test/ticket/use.ticket.test.tsx`, `apps/web/src/test/ticket/ticket.fixture.ts`, `apps/web/src/test/ticket/work/work.fixture.ts`, the other N3 web callers | `frontend-api-client`, `frontend-testing` | FA01, FA02, FQ01, FT02 | First: the N3 web callers, so `bun run --cwd apps/web typecheck` is green. Then `bun run --cwd apps/web test:logic src/test/ticket/ticket.service.test.ts src/test/ticket/ticket.queries.test.ts src/test/ticket/use.ticket.test.tsx` (fails first): the suggestion call sends `start_at` only when scheduled (exact call list); the query key holds priority and anchor; the three write hooks invalidate detail, queue, history, and `it-calendar` entries | T6 |
| T14 | fe | FE | form | `apps/web/src/features/ticket/assignment-form.schema.ts`, `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx`, `apps/web/src/test/ticket/assignment-target-field.test.ts`, `apps/web/src/test/ticket/assignment-form-required.test.ts`, `apps/web/src/test/ticket/assignment-dialog.test.tsx`, `apps/web/src/test/ticket/gaps/assignment-gaps.test.tsx` | `frontend-forms`, `frontend-design`, `frontend-ui`, `frontend-testing` | FF01–FF06, DS-F04, DS-N01 | `bun run --cwd apps/web test:logic src/test/ticket/assignment-target-field.test.ts src/test/ticket/assignment-form-required.test.ts` (fails first): AC78, AC80, AC81 (order check only while `new`; no order error after work begins, Q10), AC88 (manual finish kept and flagged; an edit opens `manual`), AC89 (failed proposal), stale proposal ignored for `now → scheduled → now` with answers in reverse order (N4), converter sends `start_mode` and `planned_start_at` only on change. `bun run --cwd apps/web test:ui src/test/ticket/assignment-dialog.test.tsx src/test/ticket/gaps/assignment-gaps.test.tsx`: "Mulai sekarang" hides the start inputs, project note, the assign dialog shows the start without `change_start`, an edit dialog shows it read-only without `change_start`, "Gunakan usulan" on a manual finish; `bun run --cwd apps/web typecheck` | T13 |
| T15 | fe | FE | ui | `apps/web/src/features/ticket/components/ticket-detail-page.tsx`, `apps/web/src/features/ticket/components/ticket-history.tsx`, `apps/web/src/features/ticket/ticket.labels.ts`, `apps/web/src/test/ticket/ticket-detail.test.tsx`, `apps/web/src/test/ticket/ticket.labels.test.ts` | `frontend-ui`, `frontend-testing` | DS-F03, FU01 | `bun run --cwd apps/web test:ui src/test/ticket/ticket-detail.test.tsx` (fails first): "Jadwal (WIB)" shows both targets (AC77), "Belum ditetapkan" for null (AC91), "Lewat Target" beside the finish only; `bun run --cwd apps/web test:logic src/test/ticket/ticket.labels.test.ts` (history label for `planned_start_at`, AC86); `bun run --cwd apps/web typecheck`; visual: ticket detail and assignment dialog at 1280 px and 390 px | T13 |
| T16 | fe | FE | self-review | – | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `bun run check:parity`; `docs/reviews/2026-12-18-ticket-target-start-fe-security.md`; ledger row `self-review FE` | T14, T15 |
| T17 | fe | FE | hand-off | – | none (hand-off) | – | Track branch `feature/ticket-target-start-fe` merged into the branch after its CODE review loop; next ARC (Mikael) for records. FE stops | T16 |
| T18 | docs | ARC | docs | `docs/modules/ticket/assignment/`, `docs/modules/it-calendar/`, `docs/architecture/0024-ticket-planned-start.md`, `docs/architecture/README.md`, `docs/prd/README.md`, `apps/api/docs/postman/ticketing.postman_collection.json` | `module-documentation` | – | Planned sections set to `implemented`; ADR 0024 `Accepted`; PRD row `qa` with `Next: QA`; Postman bodies of assign, reassign, change priority, and the suggestion query; `bun run --cwd apps/api postman:validate`; `bun scripts/check-parity.ts --strict`; committed before the CODE branch review | T12, T17 |
| T19 | docs | ARC | hand-off | – | none (hand-off) | – | Hand-off: records commit, next QA (Mikael). ARC stops | T18 |
| T20 | qa | QA | black box | `docs/qa/2026-12-18-ticket-target-start.md` → Black box | `frontend-testing`, `backend-testing` | – | One BB case per AC77–AC92 and AB19–AB21, with negative, boundary, and permission cases; every row PASS | T19 |
| T21 | qa | QA | white box | `docs/qa/2026-12-18-ticket-target-start.md` → White box, Security review | `backend-security-review`, `frontend-security-review`, `backend-code-review`, `frontend-code-review` | – | One WB row per BR25–BR35 and Q10 with `path:line` and its test; security evidence files PASS; CODE branch review `APPROVED` | T19 |
| T22 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` | T20, T21 |
| T23 | qa | QA | hand-off | `docs/qa/2026-12-18-ticket-target-start.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T22 |

Notes:
- N1: T4 migration. The worker edits `schema.prisma` (column `planned_start_at DateTime?` on `Ticket`) and stops. The orchestrator writes the SQL with `migrate diff` (L085). The worker appends the two hand CHECKs of data.md (`tickets_planned_start_assigned`, `tickets_planned_start_order`) and removes any unintended statement.
- N2: T4 shared tests, first red: assign requires `start_mode`; `scheduled` requires `planned_start_at`; `now` with `planned_start_at` fails; a start without `start_mode` fails on `start_mode`; reassign and change priority accept no start; change priority accepts a start alone; the suggestion query accepts an optional `start_at`; the detail and the queue item parse `planned_start_at: null`; `TICKET_ACTIONS` holds `change_start`.
- N3: Callers that the lock breaks (L115, L121). ARC lists the exact type errors in the T6 hand-off. Expected: API `ticket.service.ts` (detail and queue mappers, the parsed request types) and `apps/api/src/test/ticket/ticket.fixture.ts`; web `apps/web/src/test/ticket/ticket.fixture.ts`, `apps/web/src/test/ticket/work/work.fixture.ts`, `assignment-dialog.tsx`, and every literal `ResponseTicketDTO` in `apps/web/src/test/`. T7 and T13 fix them first.
- N4: The form keeps a `finish_source` (`auto` or `manual`) field outside the request DTO. A new assignment starts `auto`; an edit dialog opens `manual`. A proposal answer applies only when it answers the latest request (the existing sequence counter), the source is `auto`, and for `scheduled` its `start_at` echo equals the sent start. On a manual finish the proposal shows as helper text with "Gunakan usulan" (flow.md → Web flow). Start inputs: the `assign` action covers the assign dialog; edits need `change_start`. The order check runs in the form only while the ticket is `new` (Q10).
- N5: One test case runs the same fixture through `candidateQuery` and `calendarBar` for a planned start before, inside, and after the window (it-calendar flow.md).
- N6: AC → task map. AC77: T7, T10, T15. AC78: T10, T14. AC79–AC81: T7, T14. AC82–AC83: T8. AC84–AC85: T9. AC86–AC87: T7, T15. AC88–AC89: T14. AC90: T7 (fixture: targets 09:00 and 17:00, `waiting_since` 10:00, answer 12:00; the finish shifts to 19:00 and `planned_start_at` stays). AC91: T9, T15. AC92: T7. AB19: T10. AB20: T7. AB21: T9 (answer shape unchanged).

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | ARC Mikael (claude:sonnet) | `feature/ticket-target-start` (this worktree) | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`, `packages/shared/src/ticket/ticket.schema.ts`, `packages/shared/src/ticket/ticket.schema.test.ts`. ARC keeps them after the lock | `apps/web/`, `apps/api/src/` |
| be | BE Mikael (claude:sonnet) | `feature/ticket-target-start-be` | `apps/api/src/modules/application/ticket/` (only the files of T7–T8), `apps/api/src/modules/application/it-calendar/`, `apps/api/src/test/ticket/`, `apps/api/src/test/it-calendar/`, `apps/api/src/test/migration/ticket-planned-start.migration.test.ts` | `apps/web/`, `packages/`, `apps/api/prisma/` |
| fe | FE Mikael (claude:sonnet) | `feature/ticket-target-start-fe` | `apps/web/src/features/ticket/`, `apps/web/src/test/ticket/` | `apps/api/`, `packages/`, `apps/web/src/features/it-calendar/` |
| docs | ARC Mikael (orchestrator) | `feature/ticket-target-start`, after the tracks merge | `docs/modules/ticket/assignment/`, `docs/modules/it-calendar/`, `docs/architecture/`, `docs/prd/README.md`, Postman collection, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | QA Mikael | `feature/ticket-target-start`, after the records commit | `docs/qa/2026-12-18-ticket-target-start.md`, its review records in `docs/reviews/`, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Execution mode: `PENDING`
- Transport: `cli` (`ORCA_TERMINAL_HANDLE` unset)
- Orchestrator: `claude:claude-opus-5-5` (this session)
- Doc author: `claude:claude-opus-5-5` (ARC Mikael)
- Doc reviewer: `codex:gpt-6.2-astra`, effort `medium`
- Main executor (contract, ARC): `claude:sonnet`, `--max-budget-usd 30` per launch
- Parallel executors: `be = claude:sonnet` (BE Mikael); `fe = claude:sonnet` (FE Mikael); `--max-budget-usd 30` per launch
- Code reviewer: `codex:gpt-6.2-astra`, effort `medium`
- Review cap: 5 per stage (Full)
- Finish: push + draft PR + CI check
- GitHub tracking: `no` (issue #183 exists)
- Team mode: `team`
- Positions: `SA=Kujangga; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Mikael`
- QA report: `docs/qa/2026-12-18-ticket-target-start.md` (AC77–AC92, AB19–AB21)
- Contract SHA: `PENDING`
- Fork SHA (track worktrees start here): `PENDING`
- Base commit: `PENDING`
- Environment per track (development database, test database, `REDIS_DB` index, API port, Vite port): `PENDING`

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | Kujangga (SA) | – → `48868d6` | – | pass | SA hand-off note (assignment README → Ready, 2026-12-18): nine decisions map to BR25–BR35; AC77–AC92 name screens and checks; AB19–AB21 cover access, concurrent edits, calendar privacy |
| review-DESIGN | r1 | codex:gpt-6.2-astra (medium) | `9ccc3cc` | `codex exec -s read-only` | REVISE, 1 high + 6 medium open | `docs/reviews/2026-12-18-ticket-target-start-design-r1.md` |
| review-DESIGN | r2 | codex:gpt-6.2-astra (medium) | `cc41a1f` | `codex exec -s read-only` | REVISE, 1 medium open | `docs/reviews/2026-12-18-ticket-target-start-design-r2.md` |
| review-DESIGN | r3 | codex:gpt-6.2-astra (medium) | `14280f6` | `codex exec -s read-only` | APPROVED, 0 open | `docs/reviews/2026-12-18-ticket-target-start-design-r3.md` |
| self-review ARC | – | claude:claude-opus-5-5 (ARC Mikael) | `14280f6` | `feature-plan` checklist, `feature-design` step 6 part B | pass | Every task has Owner, REQUIRED SKILL, Rules, Verification; groups in hand-off order with self-review and hand-off rows; no fe task before T6; no shared path between tracks; every changed endpoint has a consumer (assign, reassign, change priority dialogs; detail; queue; history; proposal); N6 maps AC77–AC92 and AB19–AB21; BR25–BR35 and Q10 covered by T7–T15 and the QA WB rows |
