# QA: software request types and categories (#185)

Date: 2026-12-18 · Branch: `feature/ticket-software-types` · Plan: [2026-12-18-ticket-software-types](../plans/2026-12-18-ticket-software-types.md)
Modules: [ticket](../modules/ticket/README.md#software-request-types-and-categories), [category](../modules/category/README.md), [it-calendar](../modules/it-calendar/README.md)
Head commit: `5ebe9a2` · Team mode: team · QA holder: Mikael
Result: PASS · Sign-off: Mikael, 2026-12-18

## Environment

- API: in-process `app.request()` (route tests); migrations on PostgreSQL 18.4 · Web: Vitest + jsdom (component tests), `vite build` · Database: `ticketing_swtypes_test` (worktree test database, never production)
- Accounts per role: the test fixtures Rina (Requester), A1 / admin (IT Admin), S1 (IT Staff); PASETO tokens from `createSessionToken`
- Tools: `bun test`, Vitest 5. No manual browser run: browser checks need the user's yes (testing policy). The black box cases below run through the HTTP routes and the rendered components, without reading the code under test.

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC67 | main | Rina opens "Buat Tiket" | five radios: Error Sistem, Permintaan Perubahan, Permintaan Akses, Pengembangan Baru, Pengadaan | as expected | PASS | `ticket-create-page.test.tsx` → "ticket AC67" |
| BB2 | AC68 | main | Rina sends `POST /tickets` with `type=procurement`, category of the fixture | 201, status `new` | 201, `new`, `priority: null` | PASS | `ticket.route.test.ts` → "ticket AC68: a procurement ticket is 201" |
| BB3 | AC68, AB17 | negative | `type=purchase`; `type=Pengadaan` | 422 on `type`, no ticket | 422, path `type`, count unchanged | PASS | `ticket.route.test.ts` → "ticket AC68, AB17" |
| BB4 | AC69 | main | open a detail of an `incident` ticket | Jenis "Error Sistem" | as expected | PASS | `ticket-detail.test.tsx` → "ticket AC69, AC72" |
| BB5 | AC70 | main | read the examples on "Buat Tiket" | no "Printer"; Pengadaan example text | as expected | PASS | `ticket-create-page.test.tsx` → "ticket AC70" |
| BB6 | AC71 | main | A1 asks the suggestion of a `procurement` ticket with "Tinggi" | `suggested_at: null`, hours 8; helper "Tiket pengadaan tidak punya usulan. Isi target sendiri." | as expected | PASS | `ticket.route.test.ts` → "ticket AC71: a procurement ticket gives suggested_at null"; `assignment-gaps.test.tsx` → "shows the procurement helper" |
| BB7 | AC71 | negative | A1 assigns a `procurement` ticket without `target_at` | 422 on `target_at`, no assignee | as expected | PASS | `ticket.route.test.ts` → "ticket AC71: ... without a target is 422" |
| BB8 | AC72 | main | A1 changes `service` to `procurement` | 200, status `new`; history "Permintaan Perubahan → Pengadaan" | as expected | PASS | `ticket.route.test.ts` → "ticket AC72"; `ticket-detail.test.tsx` → "ticket AC69, AC72" |
| BB9 | AC73 | main | Rina filters her list by `procurement`; A1 filters the queue | only the procurement tickets | as expected | PASS | `ticket.route.test.ts` → "ticket AC73"; `ticket.queue.service.test.ts` → "ticket AC73" |
| BB10 | AB18 | permission | Rina calls the calendar with `type=procurement`; S1 does the same | 403 `CALENDAR_FILTER_FORBIDDEN`; 200 | as expected | PASS | `it-calendar.route.test.ts` → "ticket AB18" |
| BB11 | AC74, AC76 | main | every migration on the S1 seed state | options ERP, POS, HRIS, DRP, Lainnya; three old rows inactive after Lainnya | as expected | PASS | `ticket-software-types.migration.test.ts` → "AC74, AC76" |
| BB12 | AC75 | main | old state, a "Jaringan" and an "Aplikasi" ticket, run the move | "Jaringan" stays; "Aplikasi" shows "ERP"; no history row; version and `updated_at` unchanged | as expected | PASS | same file → "AC75" |
| BB13 | AC77 | boundary | "pos" typed by hand before the move | no failure; one active "POS" with the same id | as expected | PASS | same file → "AC77" |
| BB14 | AC78 | main | reactivate "Jaringan" after the move | "Jaringan" is an option again | as expected | PASS | same file → "AC78"; category AC15 service test |
| BB15 | BR43 | boundary | "erp" typed by hand next to "Aplikasi"; Lainnya renamed or inactive; a second run | Aplikasi tickets on the ERP row; Lainnya active; same rows | as expected | PASS | same file, three edge cases |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR35, BR36 | `packages/shared/src/enums.ts:13`, `apps/api/prisma/schema.prisma` enum `TicketType` | five values, `procurement` last; parity | `ticket.schema.test.ts` → "enum lists"; `check-parity --strict` 0 error; migration test "adds only the enum value" | PASS | |
| WB2 | BR39 | no type branch in the status paths | create and change type treat every type alike | BB2, BB8 | PASS | grep: no other `"project"` reader in `apps/api/src` (backend slice review) |
| WB3 | BR40 | `ticket.service.ts` `suggestTarget`, `MANUAL_TARGET_TYPES` | both sides: `project`/`procurement` → null; other types → a date | `ticket.suggestion.service.test.ts` → "AC21", "ticket AC71", "AC20" | PASS | RED evidence in the ledger |
| WB4 | BR37 | `ticket.labels.ts` `TICKET_TYPE_LABELS`; `calendar-filters.tsx` | one label map, `CALENDAR_TYPE_TEXT` removed | `ticket.labels.test.ts` → "ticket BR35, AC69"; `calendar-filters.test.tsx` → "a Jenis Permintaan pick writes type" | PASS | FA03 import |
| WB5 | BR38 | `ticket-fields.tsx` `examples` | five examples equal to ui.md | BB1, BB5; frontend slice review checked the words | PASS | |
| WB6 | BR40 (UI) | `assignment-dialog.tsx` `manualTargetHelp` | `project`, `procurement`, other type (no helper) | `assignment-gaps.test.tsx` → "AC21", "shows the procurement helper" | PASS | |
| WB7 | BR42 to BR44 | `20261218101400_category_software_list/migration.sql` steps 1 to 5 | rename or move; insert or keep; canonical spelling; deactivate | `ticket-software-types.migration.test.ts` (10 cases); mutation of step 2 caught | PASS | |
| WB8 | – | `apps/api/src/test/setup.ts` | the API fixture keeps the S1 names (data.md → Test reset) | full API suite green | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-18-ticket-software-types-be-security.md` | 0 | PASS |
| fe | `docs/reviews/2026-12-18-ticket-software-types-fe-security.md` | 0 | PASS |

CODE review (another model family): codex:gpt-6-luna, effort medium. Slices migration r2 APPROVED, backend r1 APPROVED, frontend r1 APPROVED; records `docs/reviews/2026-12-18-ticket-software-types-code-*.md`. The whole-track round r1 was BLOCKED (scope too large) and is recorded.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | release | The move shows every "Aplikasi" ticket as "ERP". Production may hold "Aplikasi" tickets that are not ERP work (SA Check 2) | user | accepted by the user, 2026-12-21: every production "Aplikasi" ticket is ERP work |
| Q2 | low | process | Issue #183 (BR28, manual finish for `project`) must add `procurement` when the second branch merges | ARC | fixed in `e94a476` (PR #192): names `procurement` in BR28 and AC82 of `ticket/assignment` |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael (QA, by this session), 2026-12-18.
