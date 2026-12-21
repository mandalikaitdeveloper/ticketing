# Plan: software request types and categories (#185)

Date: 2026-12-18 · Branch: `feature/ticket-software-types` (flow §2.0) · Tier: Full (Prisma enum and migration, `@ticketing/shared` contract, BE and FE) · Job: feature
Modules: `ticket` (create, list, assignment, change type), `it-calendar` (type filter), `category` (data move)
Requirements: [ticket README → Software request types and categories](../modules/ticket/README.md#software-request-types-and-categories), BR35 to BR44, AC67 to AC78, AB17, AB18 (SA Epheyy, 2026-12-18).

## Design

- Contract (ARC): `TICKET_TYPE` and the Prisma enum `TicketType` get `procurement` as the last value. Additive, no field or code changes ([ticket api.md](../modules/ticket/api.md#software-request-types-and-categories-arc-2026-12-18)).
- Migration (ARC): `20261218101352_ticket_type_procurement` adds the enum value; `20261218101400_category_software_list` moves the category list in five `lower(name)` statements, safe for names typed by hand and for an "ERP" row next to "Aplikasi" ([ticket data.md](../modules/ticket/data.md#software-request-types-and-categories-arc-2026-12-18)).
- Backend: the target proposal returns `suggested_at: null` for `project` and `procurement` (BR40). Nothing else in the API reads the type value.
- Frontend: one label map (`TICKET_TYPE_LABELS`); the calendar imports it under FA03 and `CALENDAR_TYPE_TEXT` goes. New examples, no printer. The assign dialog helper for `procurement`.
- Test fixture: `resetDatabase()` keeps the five S1 names (SA hand-off). Only the migration tests read the migrated list.
- Out of scope: issue #183 BR28 (manual finish). The branch that merges second adds `procurement` to it ([ticket flow.md](../modules/ticket/flow.md#software-request-types-and-categories-arc-2026-12-18)).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | contract | ARC | shared enum + Prisma enum + migration | `packages/shared/src/enums.ts`, its test; `apps/api/prisma/schema.prisma`; `apps/api/prisma/migrations/20261218101352_ticket_type_procurement/`, `apps/api/prisma/migrations/20261218101400_category_software_list/` | backend-database, backend-endpoint | BR35, BR36, BR42 to BR44, H06, D06 | RED shared test for `procurement`; `bun run --cwd packages/shared gate`; `prisma validate`; `migrate deploy` on the worktree dev and test databases, then `SELECT 'procurement'::"TicketType"` on each; `bun scripts/check-parity.ts --strict` | – |
| T2 | be | BE | migration tests | `apps/api/src/test/migration/ticket-software-types.migration.test.ts`; AC26 case of `directory-tables.migration.test.ts` | backend-testing | BR42 to BR44, AC74 to AC78, H06 | `bun run --cwd apps/api test:migration` on a fresh `_test` database (the worktree test database after `migrate deploy`) | T1 |
| T3 | be | BE | service + tests | `ticket.service.ts` (`suggestTarget`); ticket, assignment and calendar tests (table below) | backend-testing | BR39 to BR41, AC68, AC71 to AC73, AB17, AB18 | RED on the suggestion test, then `bun run --cwd apps/api test <files of the table>` | T1 |
| T4 | fe | FE | labels, examples, filters, assign helper + tests | `ticket.labels.ts`, `ticket-fields.tsx`, `assignment-dialog.tsx`, `it-calendar.labels.ts`, `calendar-filters.tsx`; web tests (table below); `apps/api/.../work/work.service.ts` (one unused type import, added during T4) | frontend-dev-flow, frontend-ui, frontend-testing | BR35 to BR38, BR40, BR41, AC67, AC69 to AC73 (labels) | RED on the label and create page tests; `bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui` | T1 |
| T5 | docs | ARC | module docs status | `docs/prd/README.md` row; README status lines | module-documentation | – | rows re-read against the code | T2–T4 |
| T6 | all | QA | gates and hand-off | `docs/reviews/`, `docs/qa/` | backend-security-review, frontend-security-review, backend-verify, frontend-verify, branch-finish | – | security evidence; CODE review by codex; full backend and frontend verify; PR to `dev` and CI green | T1–T5 |

## Verification per AC and AB

| Case | Task | Test file | Check |
|---|---|---|---|
| AC67 | T4 | `apps/web/src/test/ticket/ticket-create-page.test.tsx` | five radio labels in order |
| AC68, AB17 | T3 | `apps/api/src/test/ticket/ticket.route.test.ts` (or the create route file) | `procurement` → 201, `new`; `purchase` and `Pengadaan` → 422 on `type`, no row |
| AC69 | T4 | `apps/web/src/test/ticket/ticket.labels.test.ts`; detail UI test | `incident` shows "Error Sistem" in the detail fact |
| AC70 | T4 | `ticket-create-page.test.tsx` | no "Printer"; the Pengadaan example text |
| AC71 | T3, T4 | assignment suggestion service test; assign dialog UI test | `suggested_at: null` for `procurement`; assign without `target_at` → 422; helper text shows |
| AC72 | T3, T4 | change type route test; `ticket-history` UI test | `service` → `procurement` keeps `new`; history shows both labels |
| AC73 | T3 | ticket list and queue service tests | filter `procurement` returns only those tickets |
| AB18 | T3 | it-calendar route test | Requester + `type=procurement` → 403 `CALENDAR_FILTER_FORBIDDEN` |
| AC74 | T2 | `ticket-software-types.migration.test.ts` | fresh DB: active rows ERP, POS, HRIS, DRP, Lainnya in order |
| AC75 | T2 | same | old state with a "Jaringan" and an "Aplikasi" ticket, run the file: names "Jaringan" and "ERP"; "Jaringan" not active; plus the "ERP next to Aplikasi" edge |
| AC76 | T2 | same | the settings order query (`sort_order`, `name`): five active, then the three old inactive rows |
| AC77 | T2 | same | old state with "pos" typed by hand: the file succeeds; one active `lower(name) = 'pos'` named "POS" |
| AC78 | T2 | same, plus category AC15 service test (existing) | after the move, the reactivate write makes "Jaringan" an active option again |
| H06 | T2 | same | `'procurement'::"TicketType"` and a `procurement` ticket insert after the deploy |

## Release condition (user, 2026-12-18)

Check 2 of the SA hand-off: the move shows every "Aplikasi" ticket as "ERP". The user said production may hold "Aplikasi" tickets that are not ERP work. The user checks them and decides before the release. The build goes on. The PR names this condition.

Checked (user, 2026-12-21): every production "Aplikasi" ticket is ERP work. The condition is met; the release date is the user's choice.

## Execution Context

- Plan approved: user, 2026-12-18, start bundle (design and plan at 575e824)
- Execution mode: 1 (Full execution)
- Transport: inline
- Orchestrator: none
- Doc author: claude:opus-5.5 (this session)
- Contract executor (ARC): claude:opus-5.5 (this session), user answer 2026-12-18
- be executor (BE): claude:opus-5.5 (this session), user answer 2026-12-18
- fe executor (FE): claude:opus-5.5 (this session), user answer 2026-12-18
- Main executor: claude:opus-5.5 (this session) · Parallel executors: none (inline)
- Doc reviewer and code reviewer: codex:gpt-6-luna, effort medium, read-only
- Review cap: 5
- Finish: push + PR to `dev` + CI check; the user merges
- GitHub tracking: no (issue #185 exists)
- Team mode: team (`origin/dev`)
- Positions: SA=Epheyy (done); ARC, BE, FE, QA = Mikael (`bun run team:whoami`)
- QA report: `docs/qa/2026-12-18-ticket-software-types.md`
- Base commit: 575e824 · Environment per track: worktree `ticketing-software-types`; dev DB `ticketing_swtypes`, test DB `ticketing_swtypes_test`, `REDIS_DB` 5

## SA self-review (copied from the hand-off)

Q1 to Q6 map to BR35 to BR44. AC67 to AC78 name a screen and a check. AB17 and AB18 cover a wrong type key and the calendar filter.

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1 | claude:opus-5.5 | 575e824 | `bun test src/ticket/ticket.schema.test.ts` (packages/shared) | 1 | enum list without `procurement`; `procurement` refused on `type` |
| T1 | T1 | claude:opus-5.5 | 575e824 → 3874701 | `packages/shared gate`; `prisma validate`; `migrate deploy` on `ticketing_swtypes` and `ticketing_swtypes_test` + `SELECT 'procurement'::"TicketType"`; `check-parity --strict`; `apps/api typecheck` | 0; 0; 0; 0; 0 | 725 pass; both databases return `procurement`; parity 0 error. Web typecheck fails on the three `Record<TicketTypeDTO>` maps (expected baseline for T4). Plan change: two migrations, not one (backend-database → a new enum value in its own migration). No lesson |
| T2 first run | T2 | claude:opus-5.5 | 3874701 | `bun run --cwd apps/api test:migration` | 1 | 4 fail: the stored list was the S1 fixture, because `resetDatabase()` of `ticket-notification.migration.test.ts` runs first. Lesson L210 |
| T2 | T2 | claude:opus-5.5 | 3874701 → (this commit) | `bun run --cwd apps/api test:migration` | 0 | 179 pass, 0 fail |
| mutation | T2 | claude:opus-5.5 | (this commit) | step 2 removed from the move file, then the new test file; restored with `cp` | 1 | the "erp next to Aplikasi" case fails; 8 pass (L009) |
| RED | T3 | claude:opus-5.5 | aa76761 | `bun run --cwd apps/api test src/test/ticket/ticket.suggestion.service.test.ts` | 1 | ticket AC71: `suggested_at` was `2027-01-11T11:00:00.000Z`, expected null |
| T3 | T3 | claude:opus-5.5 | aa76761 → (this commit) | the suggestion file; then `ticket.route.test.ts`, `ticket.queue.service.test.ts`, `it-calendar.route.test.ts`; `apps/api gate` | 0; 0; 0 | 21 pass; 236 pass, 0 fail; conventions, arch, typecheck green. No lesson |
| RED | T4 | claude:opus-5.5 | 2a2d784 | `bun run test:ui -- src/test/ticket ... src/test/it-calendar ...`; `bun run test:logic -- ticket.labels, it-calendar.labels` | 1; 1 | 10 UI and 2 logic cases fail on the old labels, the missing radio, the printer example, and the missing procurement helper |
| T4 | T4 | claude:opus-5.5 | 2a2d784 → (this commit) | `test:ui -- src/test/ticket src/test/it-calendar`; `test:logic -- src/test/ticket src/test/it-calendar`; `apps/web gate` | 0; 0; 0 | 348 pass; 288 pass; gate green (783 logic tests). The web typecheck also failed on `work.service.ts:19` (unused `TransitionAction`), also on a clean `origin/dev` checkout; the import was removed (plan Files updated). No lesson: a one-off, the CI job passed on dev |
| security be | T1–T3 | claude:opus-5.5 | 2a2d784 | `backend-security-review`; `check:security` | 0 | PASS, F1 low accepted; `docs/reviews/2026-12-18-ticket-software-types-be-security.md`. Self-review ARC and BE |
| review-CODE be r1 | T1–T3 | codex:gpt-6-luna medium | 2a2d784 | `codex exec -s read-only` | 0 | BLOCKED (scope too large); `...-be-code-r1.md`. No lesson (rule 8 exists) |
| security fe | T4 | claude:opus-5.5 | e8e64ee | `frontend-security-review`; `check:security` | 0 | PASS, no finding; `...-fe-security.md`. Self-review FE |
| review-CODE slices r1 | T1–T4 | codex:gpt-6-luna medium | e8e64ee | three `codex exec -s read-only` runs | 0 | migration REVISE (F1, F3 rejected with evidence; F2 accepted in part); backend APPROVED; frontend APPROVED |
| review-CODE migration r2 | T2 | codex:gpt-6-luna medium | 5abf2cf | `codex exec -s read-only` | 0 | APPROVED; the three slices are the whole-branch review |
| T5 | T5 | claude:opus-5.5 | 86bfe81 | status rows re-read | – | PRD row `built`, README and ui.md status lines |
| verify | all | claude:opus-5.5 | 5ebe9a2 | `check:bun`; `shared gate`; `check-parity --strict`; `apps/web gate`; `apps/web test:ui`; `apps/web build`; `apps/api test`; `apps/api test:migration`; `apps/api gate`; `migrate status` dev and test | 0 each | 725; 0 error; 783; 684; build ok; 2894 pass 0 fail; 180 pass; green; up to date |
| QA | all | claude:opus-5.5 (QA) | 5ebe9a2 | QA report | – | PASS; Q1 release condition, Q2 #183 follow-up; `docs/qa/2026-12-18-ticket-software-types.md` |
