# QA: ticket-holiday-category (S8), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #111; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-holiday-category](../plans/2026-12-16-ticket-holiday-category.md)
Modules: [category](../modules/category/README.md), [holiday](../modules/holiday/README.md)
Head commit: `1d08ace` (`origin/main`, merge PR #165; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, BB17 is PASS in the fixed-clock run (`TEST_CLOCK_AT`), and the regression on `b533e56` passed. No row is UNVERIFIED. N/A rows: BB18, BB19 (UI). No finding.

> Scope: backend only. The API and the worker under test were restarted from `1d08ace`, so the code and the module docs are of one commit.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.
> The two modules number their rows from 1 each. The column "Module" says which README a row means.

## Environment

- API `127.0.0.1:4110` (`NODE_ENV=development`, worktree of `1d08ace`), worker running, database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`), reused. No new container. No container of another project was used.
- Provider: scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Every login runs the real API flow.
- Accounts (stub claims, no password exists): P1 (Requester preset), S1 (IT Staff preset), A1 and A2 (IT Admin preset), Z (`is_system`, no key), Eka (Requester + IT Staff presets).
- Clock: the real time (Friday 18 Dec 2026, about 02:00 Asia/Jakarta) for run `y1`. The dated holiday examples ran later with `TEST_CLOCK_AT` (BB17, PASS).
- Shared data: the category table held 21 rows of earlier QA runs (the 5 seed rows and test rows). The run restored what it changed: the first active set after the "last active" case; 69 filler rows of the limit case deleted by SQL (no ticket used them; the API has no delete); every holiday of the run deleted through the API (0 rows at the end). Nine named test categories of the run stay.
- Run: `y1` (16 checks, all PASS at the first run).

### Gate and automated tests (`1d08ace`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/category`, `src/test/holiday`, `src/test/it-calendar`, `src/test/ticket/dashboard`, `src/test/ticket/summary`, `ticket.suggestion.service`, `late-predicate`, `src/test/ticket/notification`, `src/test/lib`, `route-keys.route`, `ticket.text-control.route`, `ticket.text-nul.route` | 0 | 1,070 pass, 0 fail (56 files) |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database (`src/test/test-environment.ts`); port 5432 belongs to another project |

### Regression on `b533e56` (2026-12-18)

`origin/main` moved after the run above. PR #168 to PR #173 merged: the Issue #148 fixes (PR #169, PR #170), the BE gap tests (PR #171), and docs. QA moved the test worktree to `b533e56` (CI "SOP Gate" success, `ci-ok` green). QA restarted the API and the worker from that commit and reset the black box database and Redis db 4 to empty. The containers `ticketing-qa-pg` and `ticketing-qa-redis`, the OpenID Connect stub, and the S3-type fake were reused. Port 5432 was not touched.

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | Bun 1.4.5 matches the pin |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch 22 pass, `tsc --noEmit` clean |
| `bun run --cwd packages/shared gate` | 0 | `tsc --noEmit` clean; 724 pass, 0 fail (36 files) |
| `bun run --cwd apps/api test` (full suite, `ticketing_qa_test`) | 0 | 2,883 pass, 0 fail, 0 skip (170 files) |
| `bun scripts/check-parity.ts --strict` | 0 | 0 error, 0 warn |
| `bun run --cwd apps/api test:migration` | not run locally | The script accepts only a local `:5432` database, and port 5432 belongs to another project. CI ran it on `b533e56`: run `50147767269`, job `backend-migration`, 170 pass, 0 fail (14 files) |
| black box driver of this report, run `g2` on `b533e56` | 0 | 16 checks, 16 PASS |
| fixed-clock driver (BB17), run `g2` on `b533e56` | 0 | 19 checks on an empty database: 18 PASS; the rows of this slice (FC1, FC2, FC4, FC13, FC19) PASS. FC17 (S6 AC51): 409 `GRACE_PERIOD_ACTIVE` with the time Mon 18 Jan 10:00 at 09:59; the step at "10:00" ran a few seconds after the minute but before the resolve second, so it was 409 again (the same timing as the first fixed-clock run). The retry at 10:01 (`fc17`) gave 200 `closed`: PASS |

- Production code changed since `1d08ace` that this slice uses: `holiday-window.shared.ts` (Issue #148 A02: `loadHolidayDates(from, db)`). No change in the category or holiday module.
- Issue #148 items for this slice: A02 and A11 (two guard tests in `holiday.service.test.ts`) are verified and pass in the full suite. A13 (409 for a duplicate) and A18 D13 are recorded decisions (`docs/reviews/2026-12-18-audit-148-decisions.md`); the code stays.
- Limits: the UI rows are N/A (FE QA report).

## Black box

Real HTTP. No token or cookie appears in the evidence.

| ID | Module | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|---|
| BB1 | category | AC1, AC2, BR1, AB1 | permission | A1 and Z read `GET /api/app/categories`. S1, P1, and no token: list, add, rename, deactivate, activate, rename of an unknown id. P1 reads the form options | 200, 200; 403 ×6 for S1 and for P1 (also the unknown id); 401 ×6; list unchanged; options 200 | as expected | PASS | status lines, list compare |
| BB2 | category | AC3, AC4, AC10, AC18, BR2, BR4, BR5, BR9 | main | A1 adds "Printer" with no order; adds "Email" with order 5; reads the settings list and the form options; changes the order of Email to 998 | 201 active with the highest number + 1; 201 with 5, before "Lainnya"; the list holds active and inactive rows in order of number then name; Email moves after every lower number | 201, order 98 (highest 97 + 1); 201; before "Lainnya"; 23 rows (15 inactive), sorted; Email at index 7 of 8 active | PASS | response excerpt. The seed-only numbers (6) need an empty database: WB2 |
| BB3 | category | AC5, AC7, BR3, BR4, AB2, L201, L202 | negative | Add with: order 0, 1000, 2.5, "5"; name of spaces, 101 chars, none, NUL, tab, LF, U+202E, U+0085; extra `id`, `is_active`, `created_at`, `ticket_count`. Edit with `is_active`, empty body, NUL name, order 0, extra `id`. Then order 1, order 999, a name of 100 chars | 422 ×16 on `sort_order` or `name`; 422 ×5; nothing saved; 201 ×3 | as expected | PASS | status per case, row count |
| BB4 | category | AC6, AC9, AC19, BR3, BR5, BR10, AB5, AB6 | negative | Add "jaringan"; "  Jaringan  "; the name of an inactive category in upper case; rename Printer to "JARINGAN"; rename Printer to its own name in upper case; add a script name; rename an unknown id; a malformed id; deactivate an unknown id; activate a malformed id; DELETE; PUT | 409 `CATEGORY_NAME_TAKEN` ×3 naming `name`; 409; 200; 201 as typed; 404; 422; 404; 422; 404 and the row stays; 404 | as expected | PASS | status lines |
| BB5 | category | AC8, AC21, BR5 | main | A1 adds Kat2; P1 sees it in the form options; a ticket is reclassified to Kat2; A1 renames Kat2; P1 reads the detail and the history | listed; 200; the detail shows the new name; the `reclassified` row keeps the old name | as expected | PASS | response excerpt |
| BB6 | category | AC11, AC12, AC15, AC16, AC21, BR6, BR7 | main | A1 deactivates Kat2 twice; options; ticket detail; its Requester edits it keeping Kat2; P1 creates with Kat2; A1 changes the type of another ticket to Kat2; A1 activates Kat2 twice; options | 200, 200; not an option; the ticket shows Kat2 with `is_active` false; edit 200; 422 on `category_id` ×2; 200, 200; an option again right after Kat1 (order 501 after 500) | as expected | PASS | response excerpt |
| BB7 | category | AC20, BR11 | main | A1 adds "Log", renames it, changes its number, deactivates it, reactivates it; row check of `logging_activities` | five rows by A1, each naming the category and the value | `CREATE, UPDATE ×4`, email of A1; "Tambah kategori Log … (urutan 999)", "Ubah kategori … menjadi …" | PASS | row check |
| BB8 | category | AC13, AC14, BR6, AB4 | abuse | Every active category but two is deactivated; A1 and A2 deactivate one each at the same moment; A1 deactivates the last active one; the first active set is restored | 2 active; one 200 and one 409; 1 active; 409 and it stays active; restored | 200 / 409 `CATEGORY_LAST_ACTIVE`; 1; 409 `CATEGORY_LAST_ACTIVE`; restored | PASS | status lines |
| BB9 | category | AC17, BR8, AB3 | boundary | Categories are added up to 99; the 100th add; the 101st add; the filler rows are deleted by SQL | 99; 201; 409; 100 rows; `limit` 100 | 99; 201; 409 `CATEGORY_LIMIT_REACHED`; 100; 100 | PASS | status lines, row counts |
| BB10 | holiday | AC1, AC2, BR1, AB1 | permission | A1 and Z read `GET /api/app/holidays`. S1, P1, Eka, and no token: list, add, rename, delete | 200, 200; 403 ×4 each; 401 ×4; no row | as expected | PASS | status lines, row count |
| BB11 | holiday | AC3, AC4, AC20, AC21, BR2, BR3, BR12, BR13 | main | Today 18 Dec 2026, empty list. A1 adds 24–25 Dec 2026 "Cuti Bersama Natal"; list; adds 1 Jan 2027 with no end date; lists with no year, 2027, 2028; year 2030, 2024, `abc`, 2026.5 | before: `missing_years` [2026, 2027]; 201 with 2 items; 2026 shows both dates in order, `years` 2025–2028, `missing_years` [2027]; 201; then `missing_years` []; 2027 shows 1 Jan only; 2028 empty; bad years 422 | as expected; 422 ×4 | PASS | response excerpt |
| BB12 | holiday | AC5, AC6, AC9, AC10, BR3, BR5, BR6, BR7, AB2, AB3, AB5, AB6, L201, L202 | negative | Add with: end before start; 15 dates; a whole year; name of spaces, 101 chars, none; 2024-12-31; 2029-01-01; 2027-02-30; a timestamp; no start; extra `id`, `created_at`; name NUL, tab, LF, U+202E, U+0085. Then: 14 dates; a name of 100 chars; "  Nyepi  "; 2025-01-01; 2028-12-31; a script name; a Sunday | 422 ×18 (the range ones on `end_date`); nothing saved; 201 ×7, 14 items, "Nyepi" trimmed, the script name as typed | as expected | PASS | status per case, row count |
| BB13 | holiday | AC7, AC8, BR2, BR4, AB4 | negative | 24 and 25 Dec are holidays; A1 adds 24–26 Dec; two IT Admins add 5 May 2027 at the same moment | 409 naming the taken dates; 26 Dec not saved; one 201 and one 409; one row | 409 `HOLIDAY_DATE_TAKEN` with both dates; 0 rows; 201/409; 1 | PASS | status lines, row counts |
| BB14 | holiday | AC12, AC13, BR8, BR9, AB3 | main | Rename 25 Dec; rename with a `date` in the body; rename 27 Dec (no holiday); blank name; NUL; U+202E; date `2026-13-01`; date `abc`; empty body. Delete 24 Dec; again; delete 1 Jan 2025; delete `2026-02-30` | 200 with the new name; 422; 404; 422 ×6; 200; 404; 200; 422 | as expected | PASS | status lines |
| BB15 | holiday | AC11, AC14, AC19, BR7, BR10, BR11 | main | Real clock. The `medium` proposal falls on Mon 21 Dec 2026. A ticket is assigned with that target. A1 adds 21 Dec as a holiday; proposal; adds Saturday 19 Dec as a holiday; proposal; deletes 21 Dec; proposal | the proposal moves to Tue 22 Dec at the same time; the stored target stays; the Saturday changes nothing; after the delete the proposal is on 21 Dec again | as expected | PASS | response excerpt. The dated examples are BB17 |
| BB16 | holiday | AC23, BR14 | main | A1 adds 1–2 Jun 2027, renames 2 Jun, deletes 1 Jun; row check of `logging_activities` | three rows by A1: `CREATE` with both dates and the name, `UPDATE` with the date and the new name, `DELETE` with the date | `CREATE, UPDATE, DELETE`; "Tambah hari libur 2027-06-01 sampai 2027-06-02: …" | PASS | row check |
| BB17 | holiday | AC15, AC16, AC17, AC18, AC22; the fixed dates of AC10, AC11, AC14, AC19, AC21 | main | Test clock. Wed 23 Dec 2026 10:00 with holidays 24 and 25 Dec: low. Fri 15 Jan 2027 20:00 with the holiday Mon 18 Jan: high. Thu 24 Dec 2026 10:00: high. Thu 31 Dec 2026 10:00 with the holiday 1 Jan 2027: medium. Wed 30 Sep 2026 and Mon 15 Mar 2027: the list | AC15: Mon 28 Dec 2026 10:00. AC16: Tue 19 Jan 2027 04:00. AC17: Mon 28 Dec 2026 18:00. AC18: Mon 4 Jan 2027 10:00. AC22: on 30 Sep `missing_years` is empty; on 15 Mar 2027 with no holiday in 2027 it names 2027 | as expected for each | PASS | Fixed-clock run of 2026-12-18 on `ff0cbf5` (`TEST_CLOCK_AT`, API and worker restarted per instant, empty database). Row updated in batch 5. AC10, AC11, AC14, AC19, AC21 were not run with their dates; they ran at the real time in BB11, BB12, BB15 |
| BB18 | category | the screen parts of AC18, AC21, AB5 | – | Settings list screen, inactive mark, a script name shown as text | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB19 | holiday | the screen parts of AC20, AC21, AB5 | – | Year filter, warning text, a script name shown as text | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `1d08ace`. Each named test file was opened before the row was written (L184). Code paths are under `apps/api/src/modules/application/`; test paths under `apps/api/src/test/`.

| ID | Module | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|---|
| WB1 | category | BR1 | `category/category.route.ts:26-50` (`requirePerm(categoryManage)` on the five routes) | 403 before the lookup; `is_system` passes | `category/category.route.test.ts` → "AC2: 401 without a session on the five routes", "AC1: the IT Admin (A1), Z (is_system, no key), and a person with exactly category:manage get 200", "AB1: the key gate runs before the lookup: a Requester gets 403, not 404, for an unknown id" | PASS | L203: QA did not check each 403 fixture for a person row; BB1 uses real logins |
| WB2 | category | BR2, BR4 | `category/category.service.ts:48-64` (`addCategory`) | new row active; no number → highest + 1, capped at 999 | `category/category.route.test.ts` → "AC3: 201 with the item; the order number is the highest plus 1"; `category/category.service.test.ts` → "AC4: with the number 5 the new category sits before Lainnya (equal numbers, name order)", "AC10: Lainnya at 99 is last, and an add without a number goes to 100" | PASS | |
| WB3 | category | BR3 | `packages/shared/src/category/category.schema.ts` (`NameSchema`: trim, 1–100, `noControlCharacters`); `category/category.service.ts:25`, `:64` (P2002 → 409) | unique without regard to case, active or not | `category/category.route.test.ts` → "AC6: a name equal to another without regard to case gives 409 with details.field name"; `category/category.service.test.ts` → "AC9 of the name: the name is trimmed" | PASS | |
| WB4 | category | BR5 | `category/category.service.ts:80-…` (`updateCategory`) | rename and reorder, active or inactive; same values write nothing | `category/category.route.test.ts` → "AC9 and AC10: a rename and a new order number give 200 with the item", "AC16 and A2 of the update: the same values give 200 and write no log row" | PASS | |
| WB5 | category | BR6, BR7 | `category/category.service.ts:17-31` (advisory lock over the category set) | last active → 409; parallel deactivations serialized | `category/category.route.test.ts` → "AC13: the last active category gives 409 CATEGORY_LAST_ACTIVE", "AC11 and AC15: deactivate gives 200 and drops the category from the form options; activate brings it back", "AC12: with a category inactive, a Requester create and an IT Admin change-type give 422 on category_id"; `category/category.service.test.ts` → "AC14: two parallel deactivations of the last two active give one success, one 409, and one active row (N8…" | PASS | |
| WB6 | category | BR8 | `category/category.service.ts:53-54` | count ≥ 100 → 409 inside the locked transaction | `category/category.route.test.ts` → "AC17: with 100 rows the add gives 409 CATEGORY_LIMIT_REACHED" | PASS | |
| WB7 | category | BR9 | `category/category.service.ts:34-40` (`listCategories`, `take: CATEGORY_LIMIT`) | every row, fixed order, no pages | `category/category.route.test.ts` → "AC18: all five rows in order 1 to 5 with Jaringan inactive, in the shared schema" | PASS | |
| WB8 | category | BR10 | `category/category.route.ts` (no DELETE registration) | router 404 | `category/category.route.test.ts` → "AC19: DELETE /api/app/categories/:id gives 404 and the row stays" | PASS | |
| WB9 | category | BR11 | `category/category.controller.ts:14`, `:25`, `:34`, `:41` | one log row per change; none when nothing changed | `category/category.route.test.ts` → "AC20: five activity log rows: add, update, deactivate, activate, and the second update" | PASS | |
| WB10 | holiday | BR1 | `holiday/holiday.route.ts:30-53` (`holidayRead` on the list, `holidayManage` on the writes) | 403 before the lookup | `holiday/holiday.route.test.ts` → "AC2: 401 without a session on the four routes", "AC1: the IT Admin (A1) and Z (is_system, no key) get 200 on the list", "AB1: the key gate runs before the lookup: a Requester gets 403 for an unknown date, not 404" | PASS | |
| WB11 | holiday | BR2, BR3, BR4 | `holiday/holiday.service.ts:53-79` (`addHolidays`; P2002 → 409 at `:79`), `:34` (`HOLIDAY_DATE_TAKEN` with the dates) | one row per date; the whole add is refused on one taken date | `holiday/holiday.route.test.ts` → "AC3: a range gives 201 with two items in the shared schema", "AC7: a taken date gives 409 HOLIDAY_DATE_TAKEN with details.dates, and nothing is saved"; `holiday/holiday.service.test.ts` → "AC4: one date without an end date gives one row", "AC8: two parallel adds of 1 Jan 2027 give one success, one 409, and one row (N8)" | PASS | |
| WB12 | holiday | BR5, BR6 | `packages/shared/src/holiday/holiday.schema.ts` (`NameSchema`, the range check in `superRefine`); `holiday/holiday.service.ts:53-…` (year window) | 1–100 after trim; year − 1 to year + 2 | `holiday/holiday.route.test.ts` → "AC9: a blank name gives 422", "AC10: a date outside the year window (year of today minus 2) gives 422 on start_date", "AB3: an unknown key gives 422", "AB6: the malformed date %s in the path gives 422" | PASS | |
| WB13 | holiday | BR7, BR10, BR11 | `apps/api/src/lib/working-time.ts:70` (`workingDayPredicate`), `:79` (`proposeTarget`) | a holiday is not a working day; a weekend holiday changes nothing | `ticket/ticket.suggestion.service.test.ts` → "AC11: a holiday on a Saturday changes nothing: …", "AC14: a ticket assigned before the holidays keeps its target (Fri 25 Dec 10.00) after 24 and 25 Dec are added", "AC15: …", "AC16: …", "AC17: …", "AC18: Thursday 31 Dec 2026 10.00 with medium and the holiday 1 Jan 2027 gives Monday 4 Jan 10.00" | PASS | QA found no test title that names AC19; BB15 shows the delete case at the real time |
| WB14 | holiday | BR8, BR9 | `holiday/holiday.service.ts:95` (`renameHoliday`), `:111` (`deleteHoliday`) | the date never changes; delete removes the row; P2025 → 404 | `holiday/holiday.route.test.ts` → "AC12: the rename gives 200 with the date and the new name; the date stays", "AC13: the first delete gives 200, the second gives 404" | PASS | |
| WB15 | holiday | BR12, BR13 | `holiday/holiday.service.ts:122` (`listHolidays`) | one year, date order, `years`, `missing_years` (next year from 1 October) | `holiday/holiday.route.test.ts` → "AC20: the answer holds year, years, missing_years, and the items in date order, in the shared schema"; `holiday/holiday.service.test.ts` → "AC21: today 16 Dec 2026 with 2027 empty gives missing_years [2027]; …", "AC22: today 30 Sep 2026 gives [] when 2026 has a holiday; the next year warns from 1 Oct only" | PASS | |
| WB16 | holiday | BR14 | `holiday/holiday.controller.ts:23`, `:33`, `:41` | one log row per add, rename, delete | `holiday/holiday.route.test.ts` → "the activity log (AC23)" → "one CREATE with both dates and the name, one UPDATE, one DELETE; the no-op rename writes none"; BB16 | PASS | QA final review r1 (2026-12-18): the test was found and cited |

L185: neither module has a ticket history or an answer field derived from history rows. Not applicable.

## Self-review ledger

Every AC, BR, and AB of the two READMEs, with the row that holds it. A machine check of this file against each README found no missing id.

| Module | Item | Where | State |
|---|---|---|---|
| category | AC1–AC21 | BB1 to BB9 | PASS |
| category | BR1–BR11 | WB1 to WB9, and the AC column of BB1 to BB9 | PASS |
| category | AB1–AB6 | BB1, BB3, BB4, BB8, BB9 | PASS |
| holiday | AC1–AC14, AC19–AC21, AC23 | BB10 to BB16 | PASS (AC10, AC11, AC14, AC19, AC21 at the real time) |
| holiday | AC15, AC16, AC17, AC18, AC22 | BB17 | PASS (fixed-clock run with `TEST_CLOCK_AT`; also WB13, WB15) |
| holiday | BR1–BR14 | WB10 to WB16, and the AC column of BB10 to BB16 | PASS |
| holiday | AB1–AB6 | BB10, BB12, BB13, BB14 | PASS |
| both | screen parts | BB18, BB19 | N/A — BE-only scope |
| – | self-review QA | the QA holder with an agent, `1d08ace`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file or says that none was found; no token in the evidence; machine check on `b533e56`: category 38 ids and holiday 43 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-holiday-category-be-security.md` | 0 (one medium finding fixed: control characters in a name) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): last verdict APPROVED, record `docs/reviews/2026-12-17-ticket-holiday-category-be-code-r2.md`.

QA security checks on `1d08ace`: missing key on every route (BB1, BB10); tampered fields (BB3, BB12, BB14); table flood and mass insert (BB9, BB12); last-active and same-date races (BB8, BB13); control characters in both names (BB3, BB12, BB14); script names returned as data (BB4, BB12). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or N/A with a reason. (BB17 is PASS in the fixed-clock run. N/A: BB18, BB19. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of both module READMEs maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
