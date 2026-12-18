# Plan: software request types and categories (#185)

Date: 2026-12-18 · Branch: `feature/ticket-software-types` (flow §2.0) · Tier: Full (Prisma enum and migration, `@ticketing/shared` contract, BE and FE) · Job: feature
Modules: `ticket` (create, list, assignment, change type), `it-calendar` (type filter), `category` (data move)
Requirements: [ticket README → Software request types and categories](../modules/ticket/README.md#software-request-types-and-categories), BR35 to BR44, AC67 to AC78, AB17, AB18 (SA Epheyy, 2026-12-18).

## Design

- Contract (ARC): `TICKET_TYPE` and the Prisma enum `TicketType` get `procurement` as the last value. Additive, no field or code changes ([ticket api.md](../modules/ticket/api.md#software-request-types-and-categories-arc-2026-12-18)).
- Migration (ARC): `20261218120000_ticket_software_types` adds the enum value and moves the category list in four `lower(name)` statements, safe for names typed by hand ([ticket data.md](../modules/ticket/data.md#software-request-types-and-categories-arc-2026-12-18)).
- Backend: the target proposal returns `suggested_at: null` for `project` and `procurement` (BR40). Nothing else in the API reads the type value.
- Frontend: one label map (`TICKET_TYPE_LABELS`); the calendar imports it under FA03 and `CALENDAR_TYPE_TEXT` goes. New examples, no printer. The assign dialog helper for `procurement`.
- Test fixture: `resetDatabase()` keeps the five S1 names (SA hand-off). Only the migration tests read the migrated list.
- Out of scope: issue #183 BR28 (manual finish). The branch that merges second adds `procurement` to it ([ticket flow.md](../modules/ticket/flow.md#software-request-types-and-categories-arc-2026-12-18)).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | contract | ARC | shared enum + Prisma enum + migration | `packages/shared/src/enums.ts`, its test; `apps/api/prisma/schema.prisma`; `apps/api/prisma/migrations/20261218120000_ticket_software_types/migration.sql` | backend-database, backend-endpoint | BR35, BR36, BR42 to BR44, H06, D06 | RED shared test for `procurement`; `bun run --cwd packages/shared gate`; `prisma validate`; migrate deploy on the dev and test databases; `bun scripts/check-parity.ts --strict` | – |
| T2 | be | BE | migration tests | `apps/api/src/test/migration/ticket-software-types.migration.test.ts`; AC26 case of `directory-tables.migration.test.ts` | backend-testing | AC74 to AC78 | `bun run --cwd apps/api test:migration` on a fresh `_test` database | T1 |
| T3 | be | BE | service + tests | `ticket.service.ts` (`suggestTarget`); ticket, assignment and calendar tests | backend-testing | BR39 to BR41, AC68, AC71 to AC73, AB17, AB18 | RED on the suggestion test, then the touched test files pass | T1 |
| T4 | fe | FE | labels, examples, filters, assign helper + tests | `ticket.labels.ts`, `ticket-fields.tsx`, `assignment-dialog.tsx`, `it-calendar.labels.ts`, `calendar-filters.tsx`; web tests | frontend-dev-flow, frontend-ui, frontend-testing | BR35 to BR38, BR41, AC67, AC69, AC70 | RED on the label and create page tests; `bun run --cwd apps/web gate`; `test:ui` | T1 |
| T5 | docs | ARC | module docs status | `docs/prd/README.md` row; README status lines | module-documentation | – | rows re-read against the code | T2–T4 |
| T6 | all | QA | gates and hand-off | `docs/reviews/`, `docs/qa/` | backend-security-review, frontend-security-review, backend-verify, frontend-verify, branch-finish | – | security evidence; CODE review by codex; full backend and frontend verify; PR to `dev` and CI green | T1–T5 |

## Open question for the user (before the release, not a build blocker)

Check 2 of the SA hand-off: the move shows every "Aplikasi" ticket as "ERP". If the production database holds "Aplikasi" tickets that are not ERP work, decide before the release.

## Execution Context

- Plan approved: PENDING (start bundle)
- Execution mode: PENDING
- Transport: inline
- Orchestrator: none
- Doc author: claude:opus-5.5 (this session)
- Contract executor (ARC): claude:opus-5.5 (this session), user answer 2026-12-18
- be executor (BE): claude:opus-5.5 (this session), user answer 2026-12-18
- fe executor (FE): claude:opus-5.5 (this session), user answer 2026-12-18
- Doc reviewer and code reviewer: codex:gpt-6-luna, effort medium, read-only
- Review cap: 5
- Finish: push + PR to `dev` + CI check; the user merges
- GitHub tracking: no (issue #185 exists)
- Team mode: team (`origin/dev`)
- Positions: SA=Epheyy (done); ARC, BE, FE, QA = Mikael (`bun run team:whoami`)
- Base commit: PENDING · Environment per track: PENDING

## SA self-review (copied from the hand-off)

Q1 to Q6 map to BR35 to BR44. AC67 to AC78 name a screen and a check. AB17 and AB18 cover a wrong type key and the calendar filter.

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
