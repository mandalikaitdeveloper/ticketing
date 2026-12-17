# QA: ticket-dashboard-cards (S12), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #114; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-dashboard-cards](../plans/2026-12-16-ticket-dashboard-cards.md)
Modules: [ticket/dashboard](../modules/ticket/dashboard/README.md)
Head commit: `1d08ace` (`origin/main`, merge PR #165; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, BB7 is PASS in the fixed-clock run (`TEST_CLOCK_AT`), and the regression on `b533e56` passed. AB4 (the limiter under production limits) stays UNVERIFIED as black box, covered by `ticket.rate-limit.route.test.ts`. N/A rows: BB8, WB6. No finding.

> Scope: backend only. The API and the worker under test were restarted from `1d08ace`, so the code and the module docs are of one commit.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- Same environment as `docs/qa/2026-12-18-ticket-holiday-category-be.md` → Environment (API `127.0.0.1:4110` from `1d08ace`, worker, the disposable containers, the OpenID Connect stub; real clock).
- Accounts (stub claims, no password exists): Rina (Requester preset), A1 (IT Admin preset), S1, S2, S3 (IT Staff preset), Budi and Citra (IT Staff preset, then Requester keys only at the last login), Z (`is_system`, no key), Eka (Requester + IT Staff presets), Noa (no key).
- Data: the database holds the tickets of the earlier QA runs. README fixtures (TKT-101 to TKT-108, TKT-201 to TKT-207, tickets A to F) were not loaded with their numbers and dates. The run builds tickets of the same shape, compares the global numbers with SQL counts on the same database, and checks deltas.
- Fixtures: `target_at` moved into the past for the late cases; the close gate of one resolved ticket moved into the past (inside the CHECK).
- Run: `m1` (6 checks, all PASS at the first run).

### Gate and automated tests (`1d08ace`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/dashboard` and the files named in the S8 report | 0 | 1,070 pass, 0 fail (56 files) |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database |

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
| black box driver of this report, run `g2` on `b533e56` | 0 | 6 checks, 6 PASS |
| fixed-clock driver (BB7), run `g2` on `b533e56` (empty database) | 0 | FC20 (AC14, AC15, AC26, AB7): PASS; FC18 (AC23) in the fixed-clock driver of S5, S6, S8, S11: PASS |

- Production code changed since `1d08ace` that this slice uses: none in `ticket/dashboard`. PR #171 extended `dashboard.first-response.service.test.ts`; it passes in the full suite.
- Issue #148: no item names this slice.
- Limits: AB4 (production limits) stays UNVERIFIED as black box. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/ticket/dashboard/README.md` (AC1 to AC27, AB1 to AB8). Real HTTP on `GET /api/app/tickets/dashboard/late`, `/workload`, `/first-response`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC2, AC3, AC24, BR1, AB1 | permission | The three card APIs as Rina, S1, Eka, Noa, no token, Z, A1; the dashboard root path as A1 and Rina | 403 ×3 with no data for the first four; 401 ×3; 200 ×3 for Z and A1; root 404 for A1 and 403 for Rina | as expected | PASS | status lines. "Akses Ditolak" and the menu: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB2 | AC5, AC6, AC7, AC9, BR3, BR4, BR5, BR10 | main | A1 reads the late card before and after the fixtures. New late tickets: `in_progress` 3 days late (S2), `new` assigned 1 hour late (S1). Not late by rule: `waiting_requester` with a past target, `resolved` with a past target, `new` with a future target. SQL: count and the first five by target then number | count = SQL and + 2; at most 5 rows in the SQL order; `late_minutes` = now − target; the three others do not count | 6 → 8 (SQL 6 → 8); 5 rows, the same numbers and order as SQL; the 3-day ticket shows 4320 minutes; late by SQL 1, 1, 0, 0, 0 | PASS | response excerpt, SQL. The text "3 hari" / "1 jam": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md). Seven rows with a shared target (AC7) are BB7 |
| BB3 | AC18, AC22, BR10, BR14, BR15, AB6 | main | A1 moves the target of the 3-day-late ticket to tomorrow; reads; the `in_progress` ticket of Budi (who lost the IT Staff keys) gets a target 100 days ago; reads | count − 1 with a `reprioritized` history row; then + 1, Budi's ticket first with Budi as assignee | 8 → 7 (1 history row) → 8; first row = Budi's ticket | PASS | response excerpt, row count |
| BB4 | AC10, AC11, BR6, BR7, BR14 | main | A1 reads the workload card. S2: 3 open (one `waiting_requester`, none late now); S1: 2 open, 1 late; Budi: 1 open and late, no IT Staff key; S3: none; Citra: no key and only a closed ticket | rows S2 3/0, S1 2/1, Budi 1/1 with `is_it_staff` false, S3 0/0; no row for Citra; order by the open count; row count = holders of `ticket:work` plus other assignees of open tickets | as expected; 55 rows = SQL 55 | PASS | response excerpt, SQL. "Bukan Staf IT lagi": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB5 | AC13, AC17, AC27, BR8, BR9, BR10 | main | A1 reads the first-response card; SQL count of tickets with a first response in the last 30 days and an assignment. Then a ticket is assigned (no response); S1 replies; A1 rejects it; the card is read after each step | `ticket_count` = SQL; `average_minutes` a whole number ≥ 0; a 30-day period; unchanged; + 1; still counted after the reject | 65 = 65; 0 minutes; 30 days; 65 → 65 → 66 → 66 | PASS | response excerpt, SQL. The average reads 0: the tickets of the runs got their first response seconds after the assignment. The minute math is BB7 |
| BB6 | AC20, AC21, BR12, BR13, AB2, AB3 | main | A1 reads the three cards; row counts of `ticket_changes` and `logging_activities` and the version sum before and after; each card with `scope`, `take`, `assignee_id`, `x`, `days`; POST and DELETE on each card path | keys of the contract only; no email, `sub`, key flag, requester, or description; no new row and no ticket change; 422 ×15; 404 ×6 | keys `count, generated_at, items` / `assignee, late_minutes, number, target_at, title`; `generated_at, items` / `is_it_staff, late_count, open_count, person`; `average_minutes, generated_at, period_start, ticket_count`; no leak; `1023\|1433\|1023` before and after; 422 ×15; 404 ×6 | PASS | key lists, row counts |
| BB7 | AC14, AC15, AC23, AC26; the exact numbers of AC5, AC7, AC9, AC10, AC13, AC18, AC27; AB4, AB7 | main | Test clock. First responses on Mon 11 Jan 2027 09:58 and 10:02; on Mon 1 Feb: an IT Admin reply at 09:00 before the first assignment at 09:30, a ticket assigned at 10:00, reassigned at 11:00, answered at 12:00, and a ticket assigned at 10:00 and answered at 11:00 with a two-letter reply. A1 reads the first-response card on Wed 10 Feb 2027 10:00. A ticket whose target moved from Fri 15 Jan to Tue 19 Jan 10:00 by an answer; A1 reads the late card on Mon 18 Jan | AC15: the period starts Mon 11 Jan 10:00; 09:58 is out, 10:02 is in. AC14: 120 minutes from the first assignment. AC26: a response before the first assignment counts 0. The card: 4 tickets (0, 0, 120, 60), average 45. AC23: the moved ticket is not in the late card. AB7: the short reply counts and shows in the thread; the card has no per-staff value | as expected for each | PASS | Fixed-clock run of 2026-12-18 on `ff0cbf5` (`TEST_CLOCK_AT`, API and worker restarted per instant, empty database). Row updated in batch 5. AC15 ran 2 minutes each side of the boundary, not at the exact minute. AB4 (the limiter under production limits) stays UNVERIFIED as black box: `apps/api/src/test/ticket/ticket.rate-limit.route.test.ts`. The README numbers of AC5, AC7, AC9, AC10, AC13, AC18, AC27 were not rebuilt (WB2 to WB4) |
| BB8 | AC1, AC4, AC8, AC12, AC16, AC19, AC25; AB5, AB8 | – | Page and card order; home page; empty texts; click to the queue; "Muat Ulang"; a script title shown as text | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `1d08ace`. Each named test file was opened before the row was written (L184). Code paths are under `apps/api/src/modules/application/ticket/dashboard/`; test paths under `apps/api/src/test/ticket/dashboard/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `dashboard.route.ts:18-33` (`requirePerm(dashboardRead)` on each registration) | 403 before any read; `is_system` passes | `dashboard.route.test.ts` → "AC1: 200 for an IT Admin, in the shared schema", "AC3: 200 for Z (is_system, no key)", "AB2: 422 for %s" | PASS | QA found no test title that names AC2 or AC24; BB1 proves the 403 with real logins (L203: each has a person row) |
| WB2 | BR3, BR4, BR14, BR15 | `dashboard.service.ts:100-110` (`readLate`: the window count before `LIMIT 5`) | `new` or `in_progress` and target earlier than now; earliest target, then the lower number; any assignee | `dashboard.late.service.test.ts` → "AC5: the count is 2: TKT-101 and TKT-102", "AC6: waiting, resolved, closed, a target equal to now, and a target one minute later are not late", "AC7: seven late tickets give count 7 and five rows; the equal target is broken by the lower number", "AC9: TKT-101 comes first with Staf S1 and 4320 minutes, TKT-102 second with Staf S2 and 60 minutes", "AC18: two minutes later, at 10:02, TKT-105 and TKT-106 are late too and the count is 4", "AC22: TKT-107 of Budi, who holds no IT Staff key, is late at 20 Jan 10:01 and shows Budi as assignee …", "AC23: a target moved from 15 Jan to 19 Jan by the S6 answer is not late on 18 Jan 10:00", "AC8: with no late ticket the count is 0 and the list is empty" | PASS | |
| WB3 | BR6, BR7 | `dashboard.service.ts:72-…` (`readWorkload`) | one row per holder of `ticket:work`; one row per other assignee of an open ticket | `dashboard.workload.service.test.ts` → "AC10: rows are Staf S2 3/1, Staf S1 2/1, Budi 1/0 not IT Staff, Staf S3 0/0", "AC11: Citra has no row: no IT Staff key and her only ticket is closed" | PASS | |
| WB4 | BR8, BR9 | `dashboard.service.ts:45-…` (`readFirstResponse`) | first response in the last 30 days, start included; from the first assignment; no status filter | `dashboard.first-response.service.test.ts` → "AC13: two tickets of 150 and 240 minutes give 195 from 2 tickets", "AC14: a reassigned ticket counts from the first …", "AC15: a first response exactly 30 days back counts; one minute earlier does not", "AC16: with no ticket the average is null and the count is 0, not zero minutes", "AC17: a ticket assigned with no response, and a ticket rejected after the assignment, are absent", "AC26: a response before the first assignment counts 0 minutes: 30 from 2 tickets", "AC27: the read has no status filter …" | PASS | |
| WB5 | BR10, BR12, BR13 | `packages/shared/src/ticket/dashboard/dashboard.schema.ts` (strict answer objects; the query schema is an empty strict object); `dashboard.route.ts` (GET only) | computed at the read; no write; no person data beyond id and name | `dashboard.route.test.ts` → "AB3, AC21: the data keys equal the keys of the shared schema"; `dashboard.late.service.test.ts` → "AB3: the answer keys equal the keys of the shared schema, and the answer passes that schema" | PASS | QA found no test title that names AC20; BB6 proves it over HTTP |
| WB6 | BR2, BR5, BR11 | – | web (page, card order, late time text, reload) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

L185: the module only reads. Not applicable.

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC2, AC3, AC5, AC6, AC7, AC9, AC10, AC11, AC13, AC17, AC18, AC20, AC21, AC22, AC24, AC27 | BB1 to BB6 | PASS (AC5, AC7, AC9, AC10, AC13, AC18, AC27 by rule and SQL, not with the README numbers) |
| AC14, AC15, AC23, AC26 | BB7 | PASS (fixed-clock run with `TEST_CLOCK_AT`; also WB2, WB4) |
| AC1, AC4, AC8, AC12, AC16, AC19, AC25 | BB8 | N/A — BE-only scope |
| BR1, BR3, BR4, BR6–BR10, BR12–BR15 | WB1 to WB5, and the AC column of BB1 to BB6 | PASS |
| BR2, BR5, BR11 | WB6 | N/A — BE-only scope |
| AB1, AB2, AB3, AB6 | BB1, BB3, BB6 | PASS |
| AB4, AB7 | BB7 | AB7 PASS (fixed-clock run); AB4 UNVERIFIED as black box (`apps/api/src/test/ticket/ticket.rate-limit.route.test.ts`) |
| AB5, AB8 | BB8 | N/A — BE-only scope |
| self-review QA | the QA holder with an agent, `1d08ace`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file or says that none was found; no token in the evidence; machine check on `b533e56`: 50 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-dashboard-cards-be-security.md` | 0 (two low observations accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): last verdict APPROVED, record `docs/reviews/2026-12-17-ticket-dashboard-cards-be-code-r3.md`.

QA security checks on `1d08ace`: missing key for a Requester, an IT Staff, both presets, and no key (BB1); query tampering (BB6); excess data in the answers (BB6); read-only routes (BB6); hidden lateness leaves a history row (BB3). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (BB7 is PASS in the fixed-clock run; inside it AB4 stays UNVERIFIED as black box → `ticket.rate-limit.route.test.ts`. N/A: BB8, WB6. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
