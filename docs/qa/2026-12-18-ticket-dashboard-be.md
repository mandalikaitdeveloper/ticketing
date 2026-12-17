# QA: ticket-dashboard (S7), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #113; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-dashboard](../plans/2026-12-16-ticket-dashboard.md)
Modules: [ticket/summary](../modules/ticket/summary/README.md)
Head commit: `32427c8` (`origin/main`, merge PR #163, docs only) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, and the regression on `b533e56` passed. One BB row stays UNVERIFIED with a reason and a covering proof (BB12 → WB5 to WB7, plus `ticket.rate-limit.route.test.ts` for AB4). N/A rows: BB13, WB3. No finding.

> Scope: backend only. The production code of `apps/api` and `packages/shared` is the same at `52b6c74`, `6bf9409`, and `32427c8` (`git diff --stat`: no file). The running API was started from `52b6c74`. The module docs were read at `32427c8`.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- Same environment as `docs/qa/2026-12-18-ticket-work-close-be.md` → Environment (API `127.0.0.1:4110`, worker, the disposable containers `ticketing-qa-pg` and `ticketing-qa-redis`, the OpenID Connect stub; real clock).
- Accounts (stub claims, no password exists): Rina, Dani (Requester preset), A1 (IT Admin preset), A2 (IT Admin + IT Staff presets), S1, S2 (IT Staff preset), Z (`is_system`, no key), Eka (Requester + IT Staff presets), N (no key).
- Data: the database holds the tickets of the earlier QA runs (446 tickets at the read). README fixture C and fixture R (exact numbers) were not loaded. The counters of one person use fresh accounts with a ticket set of the same shape as fixture C. The global numbers are compared with SQL counts on the same database and with deltas.
- Fixtures: `resolved_at` and `close_allowed_at` moved into the past for three tickets (inside the CHECK); two categories with no ticket (one active, one inactive).
- Run: `x1` (11 checks, all PASS at the first run).

### Gate and automated tests

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/summary`, `src/test/ticket/work`, and the files named in the S6 report | 0 | 1,173 pass, 0 fail (47 files) |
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
| black box driver of this report, run `g2` on `b533e56` | 0 | 11 checks, 11 PASS |

- Production code changed since `32427c8` that this slice uses: none in `ticket/summary`. PR #171 added tests that prove the members of each counter (`summary.counters.service.test.ts`); they pass in the full suite.
- Issue #148: no item names this slice.
- Limits: BB12 (fixture C and R, fixed clock, production limits) stays UNVERIFIED. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/ticket/summary/README.md` (AC1 to AC32, AB1 to AB9). Real HTTP. The counter answer is written `my_tickets/worklist/assignment_queue`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC2, BR2, BR7, BR8 | main | Rina has tickets: `new` unassigned, `new` assigned, `in_progress`, `waiting_requester`, `resolved`, `closed`, `cancelled`. Dani has: `new` unassigned, `resolved`, `in_progress`, `rejected`, `new` assigned. Each reads `GET /api/app/tickets/counters` | Rina `2/null/null` (waiting + resolved); Dani `1/null/null` | as expected | PASS | response excerpt |
| BB2 | AC3, AC5, BR3, BR7, BR8 | main | S1 is the assignee of: `new`, `in_progress`, `waiting_requester`, `resolved` with the close allowed, `resolved` with the grace period running, `closed`. S2 is the assignee of one `in_progress` ticket | S1 `null/3/null`; S2 `null/1/null` | as expected | PASS | response excerpt |
| BB3 | AC6, AC7, AC8, AC9, BR1, BR4, BR8, AB3 | main | A1, A2 (assignee of one `new` ticket), Z, and Eka (no ticket) read the counters; SQL count of `new` tickets with no assignee | A1 `null/null/<SQL>`; A2 `null/1/<SQL>`; Z `null/null/<SQL>`; Eka `0/0/null`; the count grew by 2 in the run | `null/null/274`; `null/1/274`; `null/null/274`; `0/0/null`; SQL 274 (272 at the start) | PASS | response excerpt, SQL count |
| BB4 | AC4, AC11, BR2, BR3, BR4, BR7 | main | S1 requests info on Rina's `in_progress` ticket; the close gate of Dani's resolved ticket passes (fixture); Rina creates a ticket; A1 assigns it to S1. Counters after each step | Rina 2 → 3; S1 3 → 2 → 3; queue + 1 then − 1; S1 4 | as expected (queue 275 → 274) | PASS | response excerpt. AC4 at its fixed time (Mon 25 Jan 2027 09:59 / 10:00) is BB12. The 60-second reload of AC11: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB5 | AC13, BR7, BR8, AB2, AB9 | negative | Counters with `person_id`, `scope`, `assignee_id`, `requester_id`, `page`; no token; a person with no key; POST. S1 logs in with Requester keys only; S1 logs in with no key | 422 ×5; 401; 403; 404; `0/null/null`; 403 | as expected | PASS | status lines |
| BB6 | AC14, BR11 | main | A1 reads `dashboard/status-counts`; SQL count per status | 7 rows; each count = SQL; rows add up to `total` = all tickets | 7 rows; equal (new 333, in_progress 26, waiting_requester 17, resolved 17, closed 15, rejected 17, cancelled 21); 446 = 446 | PASS | response excerpt, SQL. The exact numbers of fixture C are BB12 |
| BB7 | AC16, BR12 | main | A1 reads `dashboard/priority-counts`; SQL count per priority | 4 rows (high, medium, low, null); equal to SQL; sum = total of BB6 | high 36, medium 105, low 5, null 300; 446 | PASS | response excerpt, SQL |
| BB8 | AC17, BR13, AB8 | main | A1 reads `dashboard/category-counts`. An active category with no ticket; an inactive one with no ticket; inactive categories with tickets | the active empty one shows 0; the inactive empty one is absent; an inactive one with tickets shows `is_active: false`; sum = total | as expected; 10 rows; 4 inactive rows, each ≥ 1; 446 | PASS | response excerpt. A script in a category name shown as text: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB9 | AC18, AC19, BR9, AB1 | permission | The four card APIs as Rina, S2, Eka, N, no token, Z, A1, A2 | 403 ×4 with no data for the first four; 401 ×4; 200 ×4 for Z, A1, A2 | as expected | PASS | status lines. The "Akses Ditolak" screen: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB10 | AC21, AC23, BR17, BR19, AB5 | main | A1 reads the four cards; row counts of `ticket_changes` and `logging_activities` and the version sum before and after; POST to each card path; each card with `?days=365` | only counts, averages, category names, times; no new history or activity row, no ticket change; POST 404 ×4; 422 ×4 | keys `generated_at, items, total` ×3 and `by_priority, generated_at, overall, period_start`; no person, title, requester, email; `927\|1119\|927` before and after; 404 ×4; 422 ×4 | PASS | key lists, row counts |
| BB11 | AC24, AC28, AC29, AC31, BR14, BR16 | main | A1 reads `dashboard/resolution-time`; SQL count of `resolved` or `closed` tickets with `resolved_at` in the last 30 days, overall and per priority | `overall.ticket_count` = SQL; per-priority counts = SQL; whole minutes ≥ 0; a priority with no ticket has `average_minutes` null; the period is 30 days; an `in_progress` and a `rejected` ticket hold no `resolved_at` | overall 32 = 32; high 6, medium 25, low 1 = SQL; 30 days; 0 such rows | PASS | response excerpt, SQL. The averages read 0 minutes: the tickets of the runs were resolved seconds after the assignment, or hold a fixture `resolved_at`. No row had a zero count, so the null case is in WB7 only |
| BB12 | AC15, AC25, AC26, AC27, AC30, AC32; the exact numbers of AC4, AC14, AC16, AC17, AC24, AC28; AB4, AB6 | – | Fixture C and fixture R on an empty database with a fixed clock; minute math; the limiter under production limits | – | not run: the black box database is shared, and the clock is real | UNVERIFIED | WB3, WB5 to WB7 |
| BB13 | AC10, AC12, AC20, AC22; the screen parts of AC11, AC18, AC31; AB7 | – | Badge text ("99+"), polling of a hidden tab, card order, "Muat Ulang", "Belum ada data" | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `32427c8` (same as `52b6c74`). Each named test file was opened before the row was written (L184). Test paths are under `apps/api/src/test/ticket/summary/`; code paths under `apps/api/src/modules/application/ticket/summary/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR7, BR8 | `summary.route.ts:21-23`; `summary.service.ts:36-64` (`getTicketCounters`) | a counter is read only when the session holds its read key; else null; no request parameter | `summary.counters.service.test.ts` → "AC7: A2 has Penugasan Tiket 2 and Antrean Saya 1 (TKT-12), and no Tiket Saya counter", "AC8: Z (is_system, no key) has only Penugasan Tiket; the bypass is not an IT Staff key"; `summary.route.test.ts` → "AB9: a Staff session that lost the read-assigned key gets worklist null at the next request", "403 for a session without a person row (no count runs)" | PASS | L203: the route test names the person-row reason of its 403 |
| WB2 | BR2, BR3, BR4 | `summary.service.ts:42`, `:47`, `:51` (one `count(*) FILTER` per counter) | own waiting + resolved; assigned `new` + `in_progress` + closable `resolved`; unassigned `new` | `summary.counters.service.test.ts` → "AC1: Rina has 2 in Tiket Saya (TKT-5 waiting, TKT-6 resolved)", "AC2: Dani has 1 in Tiket Saya (TKT-7)", "AC3: Staf S1 has 3 in Antrean Saya …", "AC4: Staf S1 has 4 at 25 Jan 10:00 (TKT-7 close allowed) and 3 at 09:59", "AC5: …", "AC6: A1 has 2 in Penugasan Tiket (TKT-1, TKT-2)" | PASS | |
| WB3 | BR5, BR6, BR10, BR18 | – | web (badge, polling, card order, reload) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| WB4 | BR9 | `summary.route.ts:27-47` (`requirePerm(dashboard:read)` on each card) | 403 before any read; `is_system` passes | `summary.route.test.ts` → "403 for %s and no read runs (AC18, AB1)", "200 for %s (AC19)" | PASS | |
| WB5 | BR11, BR12, BR13 | `summary.service.ts:136` (`getStatusCounts`), `:148` (`getPriorityCounts`), `:161` (`getCategoryCounts`) | zero rows included; inactive category only with tickets | `summary.counts.service.test.ts` → "AC14: fixture C gives the 7 rows in TICKET_STATUS order: 3, 3, 1, 2, 1, 1, 1 and the total 12", "AC15: no ticket gives 7 rows of 0 and the total 0", "AC16: fixture C gives high 3, medium 3, low 2, null 4 in that order, and they add up to 12", "AC17: rows in sort_order, name order; Printer lama is inactive with 1; Email has 0; Faks is absent; the sum is 12", "one statement reads the tickets (D09)" | PASS | |
| WB6 | BR14, BR15 | `summary.service.ts:79-…` (`getResolutionTime`) | last 30 days, start included; first assignment; waiting periods subtracted; latest `resolved_at` | `summary.resolution.service.test.ts` → "AC25: two waiting periods (60 and 120 minutes) are subtracted: 360 - 180 = 180", "AC26: a reassign does not move the start: the first assignment counts (120)", "AC27: a reopened and resolved-again ticket uses the latest resolved_at: 300", "AC28: a resolved_at exactly 30 days before now counts; one minute earlier does not", "AC29: a reopened in_progress ticket, a closed ticket with no resolved_at, and a rejected ticket are absent" | PASS | |
| WB7 | BR16 | `summary.service.ts:79-…`; `packages/shared/src/ticket/summary/summary.schema.ts:62-63` (`average_minutes` nullable) | average per priority at the read; null without tickets; half up | `summary.resolution.service.test.ts` → "AC24: fixture R gives overall 260 from 3, high 240 from 1, medium 270 from 2, low null from 0", "AC30: 61 and 62 minutes give 62 (61.5 rounded half up)", "AC32: the priority at the read decides the row: a ticket changed to low counts under low" | PASS | |
| WB8 | BR17, BR19 | `packages/shared/src/ticket/summary/summary.schema.ts:21-72` (strict answer objects); `summary.route.ts` (GET only) | no person, title, or requester; no write | `summary.route.test.ts` → "AC21, AB5: the data keys equal the keys of the shared answer schema" | PASS | QA found no test title that names AC13 or AC23; BB5 and BB10 prove both over HTTP |

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC1–AC9, AC11, AC13, AC14, AC16–AC19, AC21, AC23, AC24, AC28, AC29, AC31 | BB1 to BB11 | PASS (AC4, AC14, AC16, AC17, AC24, AC28 without their exact fixture numbers) |
| AC15, AC25, AC26, AC27, AC30, AC32 | BB12 | UNVERIFIED as black box (covered by WB5 to WB7) |
| AC10, AC12, AC20, AC22 | BB13 | N/A — BE-only scope |
| BR1–BR4, BR7–BR9, BR11–BR17, BR19 | WB1, WB2, WB4 to WB8, and the BR column of BB1 to BB11 | PASS |
| BR5, BR6, BR10, BR18 | WB3 | N/A — BE-only scope |
| AB1, AB2, AB3, AB5, AB8, AB9 | BB3, BB5, BB8, BB9, BB10 | PASS |
| AB4, AB6 | BB12 | UNVERIFIED |
| AB7 | BB13 | N/A — BE-only scope |
| self-review QA | the QA holder with an agent, `32427c8`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file; no token in the evidence; machine check on `b533e56`: 60 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-dashboard-be-security.md` | 0 (four low or note findings accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): round 1, verdict APPROVED, record `docs/reviews/2026-12-17-ticket-dashboard-be-code-r1.md`.

QA security checks on the tested code: wrong keys on the cards (BB9); scope tampering on the counters (BB5); queue size leak to a Requester (BB1, BB3); excess data in the answers (BB10); lost key (BB5); read-only routes (BB10). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (UNVERIFIED: BB12 → WB5 to WB7. N/A: BB13, WB3. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
