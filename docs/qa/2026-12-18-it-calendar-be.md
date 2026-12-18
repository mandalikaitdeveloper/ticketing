# QA: it-calendar (S11), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #117; QA runs on `origin/main`) · Plan: [2026-12-16-it-calendar](../plans/2026-12-16-it-calendar.md)
Modules: [it-calendar](../modules/it-calendar/README.md)
Head commit: `1d08ace` (`origin/main`, merge PR #165; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, BB12 is PASS in the fixed-clock run (`TEST_CLOCK_AT`), and the regression on `b533e56` passed. No row is UNVERIFIED; the January fixture dates named in BB12 ran at the real time (BB2, BB8) and in WB3. N/A rows: BB13, WB10. No finding.

> Scope: backend only. The API and the worker under test were restarted from `1d08ace`, so the code and the module docs are of one commit.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- Same environment as `docs/qa/2026-12-18-ticket-holiday-category-be.md` → Environment (API `127.0.0.1:4110` from `1d08ace`, worker, the disposable containers, the OpenID Connect stub; real clock, Friday 18 Dec 2026 Asia/Jakarta).
- Accounts (stub claims, no password exists): Rina, Dani (Requester preset, department "Gudang"), Gita (Requester, no division), A1 (IT Admin preset), S1 "Rani Pratama" and S2 (IT Staff preset), Z (`is_system`, no key), Noa (no key). Rina also logged in with reduced key sets for AC47.
- Data of the run: a scheduled ticket of Rina (S1); an `in_progress` ticket of Dani with a target 2 hours ago (fixture on `target_at`); a `waiting_requester` ticket of Rina (S2); a resolved `access` ticket of Dani "Akses folder"; a ticket of Gita closed after a resolve (fixture on the close gate); a `new` ticket with no assignee; a rejected ticket; a cancelled ticket. Each description holds a secret marker text.
- The window `today − 7` to `today + 14` also holds about 120 entries of earlier QA runs. The run finds its own entries by their title and checks every entry for the field rules.
- Limit case: 2,000 and then 2,001 scheduled tickets with a bar on 1–2 Jun 2027 were inserted by SQL (with an `assigned` history row each) and deleted after the check (0 rows left). The ticket number sequence has a gap from it.
- Run: `k2` (BB1 to BB10) and a second script for BB11. An earlier run `k1` had two false FAIL rows from the driver: a text search that matched the word "requester" in old ticket titles, and a wrong expectation for a viewer with `calendar:read` only (see BB9). `k1` is not used.

### Gate and automated tests (`1d08ace`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/it-calendar` and the files named in the S8 report | 0 | 1,070 pass, 0 fail (56 files) |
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
| black box driver of this report, run `g3` on `b533e56` (empty database) | 0 | BB1 to BB10: 10 checks, 10 PASS. BB11 (2,000 and 2,001 bars, second script): 1 check, PASS. A first run `g2` shared its run tag with the other drivers on one database, so its title filter also took their tickets (98 entries in place of 5): a driver fault, not a product result, and not used |
| fixed-clock driver (BB12), run `g2` on `b533e56` | 0 | 19 checks on an empty database: 18 PASS; the row of this slice (FC9) PASS. FC17 (S6 AC51): 409 `GRACE_PERIOD_ACTIVE` with the time Mon 18 Jan 10:00 at 09:59; the step at "10:00" ran a few seconds after the minute but before the resolve second, so it was 409 again (the same timing as the first fixed-clock run). The retry at 10:01 (`fc17`) gave 200 `closed`: PASS |

- Production code changed since `1d08ace` that this slice uses: `it-calendar.service.ts` (Issue #148 A18 D02: the casts move from the columns to the parameters).
- Issue #148 items for this slice: D02 is verified by a code read (`it-calendar.service.ts:102-120`) and by BB2, BB5, BB6, and BB12 on that code. A17 is closed: the delta round r7 is APPROVED (`docs/reviews/2026-12-18-it-calendar-be-code-r7.md`).
- Limits: the UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/it-calendar/README.md` (AC1 to AC47, AB1 to AB8). Real HTTP on `GET /api/app/it-calendar/entries` and `GET /api/app/it-calendar/it-staff`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC2, BR1 | permission | Rina, S1, A1, Z read the entries; Noa and no token read the entries and the IT Staff list | 200 ×4; 403 with no entry; 401; 403; 401 | as expected | PASS | status lines |
| BB2 | AC4, AC5, AC6, AC9, AC10, AC12, BR2, BR3, BR4, BR5, BR6, BR7 | main | A1 reads the window with the tickets of the run | labels `scheduled`, `in_progress`, `waiting_requester`, `done`, `done`; no entry for the unassigned, rejected, and cancelled tickets; bars in Asia/Jakarta days: scheduled today..target day; overdue `in_progress` today..today; waiting today..target day; done today..today | `2026-12-18..2026-12-21`; `2026-12-18..2026-12-18`; `2026-12-18..2026-12-23`; `2026-12-18..2026-12-18`; labels and absences as expected | PASS | response excerpt. The January 2027 bars of the README fixture are BB12. TKT-9 (closed without a resolve) was not built: WB3 |
| BB3 | AC18, AC19, AC21, AC22, BR9, AB1 | permission | Dani reads the raw answer: Rina's ticket; his own overdue ticket; his own `access` ticket; Gita's ticket. Rina reads Dani's `access` ticket | Rina's ticket for Dani: keys `assignee, can_open, department, detail, end_date, label, start_date, title`; `assignee` has `id` and `name`; department "Gudang"; `detail` null; `can_open` false. Every entry without detail has only these keys. No description text, no email. Own ticket: `detail` with `number`, `priority`, `is_overdue` true; `can_open` true. The access title as typed and no type key. Gita's ticket: department null | as expected; 126 entries without detail, 2 key sets (department object or null), none outside the contract; the secret description text of the run is absent; no number of Rina's tickets in the answer | PASS | raw JSON key check. "Tanpa departemen" text: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB4 | AC23, AB4, BR10 | permission | Dani opens Rina's ticket by its number (detail and history) | 404 ×2 | 404, 404 | PASS | status lines. The "Buka tiket" control: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB5 | AC20, AC23, AC24, AC46, BR9, BR10 | permission | S1, A1, Z, and Rina read the window | S1: detail on every entry, `can_open` true only for his assigned tickets; A1 and Z: detail and `can_open` true on every entry; Rina: detail and `can_open` only on her own two tickets | as expected | PASS | response excerpt |
| BB6 | AC25, AC26, AC27, AC28, AC29, BR11, AB2, AB7 | permission | `type=access` as S1, Rina, A1; `mine=true` as Rina and S1; `mine=false`; `staff_id=S1`; `label=done`; an unknown `staff_id`; the IT Staff list as Rina | S1 and A1: only the access ticket; Rina: 403 `CALENDAR_FILTER_FORBIDDEN`, no entry; her two tickets; S1 `mine`: 403; all five; only bars of S1; only done bars; none; the list has `id` and `name` only | as expected; the list holds 49 persons, no email | PASS | status lines, response excerpt |
| BB7 | AC3, AC15, AC16, AC17, BR2, BR8, AB3, AB6, L201, L202 | boundary | 62 days; 63 days; `to` before `from`; `2027-02-30`; 2000 to 2099; no `from`; no `to`; a timestamp; `role=it_admin`; `viewer`; `fields`; `staff_id=abc`; `label=bogus`; `type=other`; `mine=yes`; `take=10000`; `from` with U+202E; `label` with LF; a NUL in `label` and in `from`; a window in Jan 2025; POST and DELETE on the path | 200; 422 ×17 with no entry; NUL 400 `INVALID_INPUT` (`apps/api/docs/CONVENTIONS.md:97`); no entry of the run; 404, 404 | as expected | PASS | status per case. The calendar has no free-text field; every query value is a date, an enum, a boolean, or a UUID. "No action on a bar": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB8 | AC7, AC44, BR4, BR23 | main | A1 reassigns the scheduled ticket to S2; reads; reassigns back; ERP renames S1 to "Rani P." and S1 logs in; Rina reads the entry and the IT Staff list | the bar names S2 and starts on the day of the latest assignment; then the bar and the list show "Rani P." | as expected (start today) | PASS | response excerpt. AC7 with two days between the assignments is BB12 |
| BB9 | AC47, BR1, BR9, BR11 | permission | Rina logs in with `calendar:read` + `ticket:read-assigned` only; with `calendar:read` only; with no key | first: detail on every entry, type filter 200, `mine` 403; second: 200, detail only on her own two tickets and `can_open` false on every entry; third: 403 | as expected | PASS | response excerpt. The second case is not in the README: the Requester of a ticket gets its extended fields by relation (`it-calendar.service.ts:142`), and `can_open` needs a read key. Mikael confirmed that this `calendar:read`-only behavior (the detail of her own tickets with `can_open: false`) is as expected |
| BB10 | AC32, BR13 | main | A1 adds a holiday 2 days ahead; Dani reads the window and a window in 2025; the holiday is deleted | the answer lists the holiday with `date` and `name` only; the other window lists none | as expected | PASS | response excerpt. Grey background: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB11 | AC41, AC42, BR21, AB8 | boundary | 2,000 bars in June 2027; A1 and Dani read; one more ticket; both read again; A1 reads with a staff filter that matches none; A1 reads a later week | 2,000: 200 with 2,000 entries (none with detail for Dani); 2,001: refused with `CALENDAR_TOO_MANY_ENTRIES` and no entry for both; under the limit: 200 | 200, 2,000 entries (517 KiB); Dani 2,000, 0 with detail; 422 `CALENDAR_TOO_MANY_ENTRIES` ×2; 200 with 0; 200 with 0 | PASS | status lines, counts |
| BB12 | AC8, AC11, AC13, AC14; the fixed dates of AC4, AC5 (TKT-9), AC6, AC7, AC9, AC10, AC12, AC17 | main | Test clock, today Wed 13 Jan 2027. A `new` ticket assigned Mon 4 Jan with the target Thu 7 Jan 17:00. A waiting ticket started Mon 4 Jan with the target Fri 8 Jan 17:00. A ticket started Mon 4 Jan, resolved Tue 5, reopened Thu 7, resolved again Fri 8 Jan 16:00. Tickets started Tue 5 Jan 23:30 and Wed 6 Jan 00:30. A1 reads January | AC8: `scheduled` 2027-01-04..2027-01-13, overdue. AC11: `waiting_requester` 2027-01-04..2027-01-08. AC13: `done` 2027-01-04..2027-01-08. AC14: bars that start on 2027-01-05 and on 2027-01-06 | as expected for each | PASS | Fixed-clock run of 2026-12-18 on `ff0cbf5` (`TEST_CLOCK_AT`, API and worker restarted per instant, empty database). Row updated in batch 5. The January fixture rows of AC4, AC5 (TKT-9), AC6, AC7, AC9, AC10, AC12, AC17 were not built with their dates: UNVERIFIED as black box (WB3); the same rules ran at the real time in BB2 and BB8 |
| BB13 | AC30, AC31, AC33, AC34, AC35, AC36, AC37, AC38, AC39, AC40, AC43, AC45; AB5 | – | Month, week, and phone views; bar text; "+N lainnya"; keyboard; URL state; empty and error states; the hint under "Judul"; the menu entry; a script title shown as text; colors | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `1d08ace`. Each named test file was opened before the row was written (L184). Code paths are under `apps/api/src/modules/application/it-calendar/`; test paths under `apps/api/src/test/it-calendar/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `it-calendar.route.ts:14-21` (`requirePerm(calendarRead)` on both routes); `it-calendar.service.ts:41` (person row) | 403 before the query is read | `it-calendar.route.test.ts` → "AC2: no session is 401, and a session without calendar:read is 403, before the query is read", "AC1: Rina, IT Staff S1, the IT Admin A1, and Z read the calendar (200)", "AC47: Rina with only the IT Staff keys reads the staff view; with no calendar key she gets 403" | PASS | L203: QA did not check each 403 fixture for a person row; BB1 uses real logins |
| WB2 | BR2 | `it-calendar.route.ts` (two GET registrations only) | no write route | BB7 (POST 404, DELETE 404) | PASS | |
| WB3 | BR3, BR4, BR5, BR6, BR7 | `it-calendar.utils.ts:33` (`calendarBar`), `:66` (`barTouchesWindow`) | label by status; start by the latest assignment or the first start; end by target, today when overdue, or the last resolve; Asia/Jakarta days | `it-calendar.utils.test.ts` → "AC4: TKT-1 to TKT-5 show with the label of the fixture table", "AC5: TKT-6 (new, no assignee), TKT-7 (rejected), TKT-8 (cancelled), TKT-9 (closed without a resolve) are …", "AC6: TKT-1 is 11 to 15 Jan", "AC8: an overdue new ticket ends today: 4 to 13 Jan", "AC9: …", "AC10: TKT-3 is 7 to 19 Jan", "AC11: a waiting ticket is never overdue: 4 to 8 Jan, although the stored target is past", "AC12: TKT-4 is 4 to 6 Jan", "AC13: a reopened and resolved-again ticket keeps the first start and the last resolve: 4 to 8 Jan"; `it-calendar.service.test.ts` → "AC7: a reassign moves the start of a scheduled bar to the latest assignment and shows the new name", "AC14: a start at 23:30 Jakarta time (16:30 UTC) stays on its own day, one at 00:30 Jakarta time moves to …" | PASS | |
| WB4 | BR8 | `packages/shared/src/it-calendar/it-calendar.schema.ts:16`, `:37` (window check in `superRefine`); `it-calendar.service.ts:97-136` (`candidateQuery`) | 62 days at most; `to` not before `from`; a bar with one day in the window | `it-calendar.route.test.ts` → "AC15: a window of 62 days is 200", "AC16, AB3: 63 days, …"; `it-calendar.service.test.ts` → "AC17: the window 11 to 17 Jan keeps TKT-1 to TKT-3 and drops TKT-4 and TKT-5" | PASS | |
| WB5 | BR9, BR10 | `it-calendar.service.ts:139-151` (`toEntry`: `extended` at `:142`, `can_open` at `:150`, `detail` at `:151`) | extended fields for a viewer with `read-assigned` or `read-all`, or for the Requester of the ticket; null for every other viewer | `it-calendar.route.test.ts` → "AC18 and AB1: Dani gets, for the ticket of Rina, the five fields and can_open only (raw JSON)", "AC19: Dani gets the number, the priority, and the late mark on his own overdue ticket", "AC20: IT Staff S1 gets a filled detail on every entry", "AC21: the title is byte-equal in the answers of Dani and Rina, and no entry of any viewer has a …", "AC23 and AC24: can_open is false for Dani and true for Rina on TKT-1, and true for the IT Admin on every …", "AC46: Z gets detail and can_open on every entry" | PASS | The strict answer schema (`it-calendar.schema.ts`) refuses any other key |
| WB6 | BR11 | `it-calendar.service.ts:45` (`CALENDAR_FILTER_FORBIDDEN`), `:205-211` (`listItStaff`) | type filter needs `read-assigned` or `read-all`; `mine` needs `read-own`; the list has id and name | `it-calendar.route.test.ts` → "AC26 and AB2: Rina with the type filter is 403 CALENDAR_FILTER_FORBIDDEN, also when the window holds too …", "AC28 and AB7: the it-staff list has id and name only, for a Requester too", "AB6: a key that the schema does not know (role, viewer, fields) is 422, …"; `it-calendar.service.test.ts` → "AC25: …", "AC28: …", "AC29: …" | PASS | |
| WB7 | BR13 | `it-calendar.service.ts:190-201` | the holidays of the window, by date | `it-calendar.service.test.ts` → "AC32 data side: the holidays of the window are in the answer, ordered by date, with their names" | PASS | |
| WB8 | BR21 | `it-calendar.service.ts:136` (`LIMIT 2000 + 1`), `:186` | one row over the limit refuses the read | `it-calendar.service.test.ts` → "AC41: 2 001 candidates give 422 CALENDAR_TOO_MANY_ENTRIES", "AC42: 2 000 entries give 200 with 2 000 entries" | PASS | |
| WB9 | BR23 | `it-calendar.service.ts:139-151` (the assignee name is read with the row) | current name of the assignee | `it-calendar.service.test.ts` → "an entry reads the current name of the assignee and the department 'Tanpa departemen' as null (AC22, AC44…" | PASS | |
| WB10 | BR12, BR14, BR15, BR16, BR17, BR18, BR19, BR20, BR22, BR24 | – | web (views, bar text, cell limit, summary, URL, empty and error states, the create-form hint, the menu, text rendering, colors) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

L185: the module only reads. Not applicable.

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC1–AC7, AC9, AC10, AC12, AC15–AC29, AC32, AC41, AC42, AC44, AC46, AC47 | BB1 to BB11 | PASS (AC4 to AC7, AC9, AC10, AC12, AC17 at the real time, not with the January fixture) |
| AC8, AC11, AC13, AC14 | BB12 | PASS (fixed-clock run with `TEST_CLOCK_AT`; also WB3) |
| AC30, AC31, AC33–AC40, AC43, AC45 | BB13 | N/A — BE-only scope |
| BR1–BR11, BR13, BR21, BR23 | WB1 to WB9, and the AC column of BB1 to BB11 | PASS |
| BR12, BR14–BR20, BR22, BR24 | WB10 | N/A — BE-only scope |
| AB1–AB4, AB6–AB8 | BB3, BB4, BB6, BB7, BB11 | PASS |
| AB5 | BB13 | N/A — BE-only scope |
| self-review QA | the QA holder with an agent, `1d08ace`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file; no token in the evidence; machine check on `b533e56`: 79 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-it-calendar-be-security.md` | 0 (four low or note findings accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): six rounds, records `docs/reviews/2026-12-17-it-calendar-be-code-r1.md` to `-r6.md`. The source and tests were APPROVED in round 4. Round 6 (fix-only, test files) ended REVISE with one medium finding on test hygiene: "the helper test leaves its holiday row behind". The author rejected it with evidence (the file-level `afterEach` deletes the row), and the ARC disposition `docs/reviews/2026-12-17-it-calendar-be-code-r6-disposition.md` confirms the rejection. It names no production code.

QA security checks on `1d08ace`: field leak across viewers on about 130 entries and on 2,000 bulk entries (BB3, BB5, BB9, BB11); inference by a filter (BB6); directory dump through the IT Staff list (BB6); tampered key hints (BB7); huge and dense windows (BB7, BB11); number enumeration after the calendar (BB4). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or N/A with a reason. (BB12 is PASS in the fixed-clock run. N/A: BB13, WB10. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding of QA is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
