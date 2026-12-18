# QA: ticket-waiting-automation (S10), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #120; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-waiting-automation](../plans/2026-12-16-ticket-waiting-automation.md)
Modules: [ticket/automation](../modules/ticket/automation/README.md)
Head commit: `ff0cbf5` (`origin/main`, merge PR #167; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, and the regression on `b533e56` passed. One BB row stays UNVERIFIED with a reason and a covering proof (BB16 → WB3, WB8). N/A rows: BB17, WB9. No finding.

> Scope: backend only. The API and the worker under test ran from `ff0cbf5`, so the code and the module docs are of one commit.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- API `127.0.0.1:4110` and the worker `src/worker.ts` (`NODE_ENV=development`, `DEPLOYMENT_STAGE=local`, worktree of `ff0cbf5`). Database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`), reset to an empty state before the run and migrated. No new container. No container of another project was used.
- Test clock: `TEST_CLOCK_AT`. A scratch script stops the API and the worker and starts both with the next instant (BR22). The run used 13 instants from Mon 21 Dec 2026 10:00 to Mon 1 Feb 2027 10:05 (Asia/Jakarta). The clock runs on from each instant, so a step happens a few seconds after the named minute.
- Jobs: a scratch script adds one job to the BullMQ queue `ticket-waiting` (and `notification-target-missed`); the running worker takes it. The 5-minute scheduler (BR20) was not waited for.
- Provider: scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Sessions use the real clock, so they stay valid across the restarts.
- Accounts (stub claims, no password exists): Rina and Dani (Requester preset), S1 and S2 (IT Staff preset), A1 and A2 (IT Admin preset).
- Fixture: on Sat 16 Jan the three moments of two waiting tickets were emptied by SQL, as for a ticket that waited before the release (AC28, AC29).
- Run: `p1` (15 checks, all PASS at the first run).

### Gate and automated tests (`ff0cbf5`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/automation`, `src/test/ticket/work`, `src/test/ticket/notification`, `clock-default`, `late-predicate`, `src/test/lib`, `src/test/config`, and the files named in the S9 report | 0 | 1,024 pass, 0 fail (60 files) |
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
| fixed-clock driver of this report, run `g2` on `b533e56` (empty database, API and worker restarted per instant) | 0 | 15 checks, 15 PASS (13 instants from Mon 21 Dec 2026 to Mon 1 Feb 2027) |

- Production code changed since `ff0cbf5` that this slice uses: `ticket-waiting.service.ts` (Issue #148 A03: `TX_OPTIONS`); `holiday-window.shared.ts` (A02); `worker.ts` (A08).
- Issue #148 items for this slice: A03 and A02 are verified by a code read and pass in the full suite (`ticket-waiting.job.test.ts`, `src/test/conventions/ticket-transaction-options.test.ts`).
- Limits: BB16 (held lock, clock stop) stays UNVERIFIED. The 5-minute scheduler was not waited for. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/ticket/automation/README.md` (AC1 to AC38, AB1 to AB8). Real HTTP, the worker, and the test clock. Moments are written "reminder | drop | close" in Asia/Jakarta.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC4, BR2, BR3, BR9 | main | Clock Mon 21 Dec 2026 10:00. A1 adds the holidays 24 and 25 Dec. S2 requests information on a high ticket. The Requester answers | Tue 29 Dec 10:00 \| Wed 30 Dec 10:00 \| Wed 30 Dec 10:00; the answer empties the three moments | as expected | PASS | row check |
| BB2 | AC1, AC2, AC26, AC30, BR1, BR2, BR3, BR13, BR17, BR22 | main | Clock Mon 11 Jan 2027 10:00. S1 requests information on T-1 (high) and T-2 (low). Rina reads both details | T-1: Fri 15 Jan 10:00 \| Mon 18 Jan 10:00 \| Mon 18 Jan 10:00. T-2: none \| none \| Mon 18 Jan 10:00. Detail: `priority_drop_at` (null for low), `no_response_close_at`, `no_response_close_open` false | as expected | PASS | row check, response excerpt. The sentence "IT membutuhkan jawaban Anda …": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB3 | AC19, AC21, AC22, AC23, AC32, BR1, BR13, BR14, BR23, AB2, AB3, AB4, L201, L202 | negative | Same day, before the close moment: S1 and A1 close T-1 without a response; S1 closes T-4 (`in_progress`); S2, Rina, no token; reason empty, spaces, 1001 chars, missing; no version; extra `status`, `priority`, a moment, an actor; NUL, BEL, U+202E, U+0085; an old version | 409 ×2 with the close moment; 409 `INVALID_STATUS_TRANSITION`; 404, 403, 401; 422 ×13; 409 `STALE_VERSION`; T-1 unchanged | 409 `RESPONSE_WAIT_ACTIVE` ×2 with `no_response_close_at`; the rest as expected | PASS | status lines |
| BB4 | AC37, BR22, BR25 | main | Same test day. A1 assigns T-X and S1 replies; history, detail, first-response card, calendar | every history row and the first response carry Mon 11 Jan 2027; the card period ends at the test time and counts the ticket; the calendar bar starts on 2027-01-11 | `created`, `assigned`, `replied` at Mon 2027-01-11 10:00; period Sat 12 Dec 10:00 to Mon 11 Jan 10:00; bar from 2027-01-11 | PASS | response excerpt. The AC example "2 hours later" was run with a reply seconds after the assignment |
| BB5 | AC6, AC11, AC14, BR3, BR9, BR12, AB8 | main | Tue 12 Jan 10:00. Rina answers T-6 (no drop so far). A1 adds the holiday Thu 14 Jan (then deletes it) | T-6 `in_progress`, moments empty, priority high; `requester_replied` for S1 only. T-1 keeps its moments | as expected | PASS | row check |
| BB6 | AC17, AC18, BR11, AB5 | main | Tue 12 Jan: A1 sets T-7 (high) to low. Wed 13 Jan 09:00: A1 sets T-7 to high; A1 sets T-3 (medium) to high | low: none \| none \| Mon 18 Jan 10:00. High again: Tue 19 Jan 09:00 \| Wed 20 Jan 09:00 \| Mon 18 Jan 10:00, two history rows. T-3 keeps Fri 15 \| Mon 18 | as expected | PASS | row check |
| BB7 | AC16, BR10 | main | Wed 13 Jan: S1 replies on the waiting T-8; A1 reassigns T-8 to S2 | the three moments do not change | unchanged; assignee S2 | PASS | row check |
| BB8 | AC7, BR4, BR8, BR20 | main | Fri 15 Jan 09:55: the worker runs the waiting job. 10:05: again, and once more | 09:55: no reminder. 10:05: one reminder for Rina on T-1, priority stays high; none for T-2 (low), T-7 (reminder Tue 19), T-6 (answered); the next run adds nothing | as expected (job result `reminded: 0`, then 4 for the four due tickets) | PASS | row check, job results |
| BB9 | AC3, AC35, AC36, BR3, BR18, BR24, BR26 | main | Fri 15 Jan 10:05. S1 requests information on T-9. Worklist row and queue row of T-1. T-M is `in_progress` with the target Thu 14 Jan 10:00: detail, late card, calendar, target job | T-9: Thu 21 Jan 10:05 \| Fri 22 Jan 10:05. Rows of T-1: close moment Mon 18 Jan 10:00, `no_response_close_open` false. T-M: `overdue`, in the late card, calendar bar ends 2027-01-15 with `is_overdue`, `target_missed` for S1, A1, A2 | as expected; `late_minutes` 1445 | PASS | response excerpt, row check. The text "Dapat ditutup mulai …": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB10 | AC5, AC28, AC29, BR3, BR21 | main | Sat 16 Jan 10:00. S1 requests information on T-10 (high). Then the moments of T-10 and of T-2 (low) are emptied (fixture) and the worker runs the waiting job | from Saturday: Thu 21 Jan 10:00 \| Fri 22 Jan 10:00. After the adopt run: T-10 Thu 21 \| Fri 22 \| Fri 22 (run time + 4 and + 5 working days); T-2 none \| none \| Fri 22; no version change, no history row | as expected (job result `adopted: 2`) | PASS | row check. The release dates of the AC (3 Feb 2027) were not used |
| BB11 | AC8, AC10, AC11, AC17, AC30, AC33, BR5, BR7, BR8, BR19, AB1 | main | Mon 18 Jan 10:05. Two runs of the waiting job at the same moment; one more run. A1 saves a priority change of T-1 with the version from before the drop | T-1: medium, version + 1, one `priority_dropped` row with no actor, high → medium; one drop notice each for Rina, S1, A1, A2 with priority medium; next Fri 22 Jan 10:00 \| Mon 25 Jan 10:00. T-3 medium. T-7 high. T-6 untouched. Third run adds nothing. 409 `STALE_VERSION` | as expected (job results `dropped: 4`, then 0) | PASS | row check, response excerpt |
| BB12 | AC20, AC21, AC23, AC24, AC25, AC34, AC35, BR13, BR14, BR15, BR16, BR18, BR24 | main | Mon 18 Jan 10:05. Detail, worklist row, queue row of T-5. S1 (old assignee) and Rina on T-8. S2 closes T-8 with a script reason. A1 closes T-5. S1 closes T-7 with 1000 characters. S2 closes T-8 again; Rina replies on it | `no_response_close_open` true ×3; 404, 403; 200 `closed`, `waiting_since` and the moments empty, `close_reason` as typed, a `closed_no_response` row with the reason, `solution` null; notice: Rina only; A1's close: Rina and S1; 200; 409; 409 | as expected | PASS | response excerpt, row check. "No script runs" and the button state: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB13 | AC13, AC15, BR9, BR12 | main | Tue 19 Jan 10:00: Rina answers T-1 (one drop in this wait). Wed 20 Jan 10:00: S1 requests information again. Thu 21 Jan 10:00: Rina answers | first: priority stays medium, moments empty, `requester_replied` for S1, A1, A2; new wait Tue 26 Jan \| Wed 27 Jan; second: only S1 gets a new one (S1 2, A1 1, A2 1) | as expected | PASS | row check |
| BB14 | AC9, BR5, BR6, BR8 | main | T-3 dropped to medium on Mon 18 Jan. Fri 22 Jan 10:05: job. Mon 25 Jan 10:05: job. Mon 1 Feb 10:05: job. Rina reads the bell | a second reminder, priority medium; then low with no reminder and no drop moment; then nothing changes, still `waiting_requester`, and no row was closed by the system; the two drop items carry medium, then low | as expected | PASS | row check, response excerpt. Also notification AC41 |
| BB15 | AC31, BR22, AB6 | negative | The env module of the API loads in a child process with: production stage + a test time; production mode + no stage; stage `test` + a test time; production stage + no test time | stops; stops; starts; starts | as expected | PASS | exit code and error text of the child process. The QA API itself never ran in production mode |
| BB16 | AC12, AC38; AB7 | – | An answer that holds the row lock while the job runs; a target equal to `now` to the millisecond | – | not run: needs a held lock inside a request and a clock stop | UNVERIFIED | WB3, WB8. BB11 shows that an answered ticket (T-6) gets no drop |
| BB17 | AC27; the screen parts of AC24, AC26, AC34, AC35 | – | Button "Tutup Tanpa Tanggapan" on and off; the wait sentence; text rendering | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `ff0cbf5`. Each named test file was opened before the row was written (L184). Code paths are under `apps/api/src/`; test paths under `apps/api/src/test/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR13, BR23 | `modules/application/ticket/ticket.utils.ts:75` (`close_without_response` from `waiting_requester`, assigned); `modules/application/ticket/work/work.service.ts:259` (`RESPONSE_WAIT_ACTIVE`), `:277-279`; `modules/application/ticket/work/work.route.ts:66-67` | key → scope 404 → version 409 → status 409 → close moment 409 | `ticket/work/work.close-no-response.service.test.ts` → "AC19, AB2: at 09:59 the answer is 409 …", "AC19: at 10:00 the answer is 200", "AC21: the assignee, an IT Admin, and an …", "AC21, AB3: an IT Staff who is not the assignee gets 404, the same as a missing ticket, …", "AC22: of the 7 statuses only …", "AC32: a stale version gives …" | PASS | |
| WB2 | BR2, BR3, BR11 | `modules/application/ticket/ticket.utils.ts:182` (`dropPairFrom`), `:188` (`waitScheduleFrom`); `lib/working-time.ts:106` (`addWorkingDays`) | high or medium: + 4 and + 5 working days; low: no pair; holidays of the start moment | `ticket/automation/schedule.service.test.ts` → "AC1: Mon 11 Jan 2027 10:00 with priority …", "AC2: priority …", "AC3: Fri 15 Jan 10:00: reminder Thu 21 Jan, drop Fri 22 Jan", "AC4: 24 and 25 Dec 2026 are holidays: …", "AC5: a Saturday start counts from the next working day: the drop moment is Fri 22 Jan 10:00", "AC6: a holiday added after the request leaves the stored moments", "AC17: …", "AC18: to …" | PASS | |
| WB3 | BR4, BR5, BR6, BR7, BR8, BR19, BR20, BR21 | `modules/application/ticket/work/jobs/ticket-waiting.service.ts:120` (`runTicketWaiting`), `:52-88` (the batch transaction); `jobs/ticket-waiting.queue.ts:25` (`*/5 * * * *`) | adopt, remind, drop; one effect per moment; never a close | `ticket/work/ticket-waiting.job.test.ts` → "AC7: at Fri 15 Jan 10:05 Rina has one reminder and the priority is …", "AC9: a second reminder on Fri 22 Jan, the drop to …", "AC10: a second run at 10:10 adds no drop and no notice", "AC12: an answer that holds the row lock commits first: no drop follows it", "AC33: a drop makes an open version stale", "AC28, AC29: waiting tickets without a schedule get their moments from the run time; no version, no h…" | PASS | Issue #148 A03 (no `maxWait`/`timeout` on this batch transaction): verified fixed on `b533e56` (PR #169): the batch transaction passes `TX_OPTIONS` (`ticket-waiting.service.ts:90`), and `src/test/conventions/ticket-transaction-options.test.ts` guards the ticket module |
| WB4 | BR9, BR10, BR12 | `modules/application/ticket/reply/reply.service.ts:235-365` (the answer clears the moments and tells the notifier whether a drop happened in this wait) | answer ends the wait; IT reply and reassign keep it | `ticket/automation/schedule.service.test.ts` → "AC11: Rina answers on Tue 12 Jan 10:00: …", "AC16: an IT reply keeps the three moments and the flag"; `ticket/notification/automation-events.service.test.ts` → "AC13: event 8 after a drop in this wait adds every IT Admin to the assignee", "AC14: …", "AC15: a new wait starts without the flag, so the second answer goes to S1 only" | PASS | |
| WB5 | BR14, BR15, BR16, L185 | `modules/application/ticket/work/work.service.ts:286-305` (the update, then the `closed_no_response` row that the answer reads back) | reason 1–1000, stored as typed; moments cleared in the same write | `ticket/work/work.close-no-response.service.test.ts` → "AC20: …"; `ticket/notification/automation-events.service.test.ts` → "AC25: …" | PASS | L185: `close_reason` derives from the history row; the service builds the answer with the row it just wrote (code comment at `:294`). BB12 read the reason through the detail |
| WB6 | BR22, BR25 | `lib/clock.ts:13-34` (`createBusinessClock`, `businessNow`); `config/env.ts:134-135` | an offset from the real clock at the start; refused in production | `lib/clock.test.ts` → "AC30: a test time gives that instant at the start, plus the elapsed real time"; `config/env.test.ts` → "AC31: the stage …", "AB6: the stage …"; `ticket/clock-default.test.ts` | PASS | The retention job reads the real clock on purpose (`notification-retention.service.ts:17`, ADR 0021 amendment) |
| WB7 | BR24 | `modules/application/ticket/ticket.utils.ts:199` (`closeOpenFlags`) | the server compares the moments with the business clock | `ticket/ticket.read.service.test.ts` → "AC34: `no_response_close_open` is false at 09:59 and true at 10:00 WIB, from one `now`", "AC34: `close_open` is true from `close_allowed_at` on a resolved ticket" | PASS | |
| WB8 | BR26 | `packages/shared/src/ticket/ticket-late.ts:7` (`isTicketLate`); `modules/application/ticket/ticket.utils.ts:167-170` | one predicate; a target equal to `now` is not late | `ticket/late-predicate.test.ts` → "AC38: target equal to now is late at no site" | PASS | |
| WB9 | BR17, BR18 | – | web (the wait sentence, the button state) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC1–AC11, AC13–AC26, AC28–AC37 | BB1 to BB15 | PASS (AC28, AC29 with the adopt run on Sat 16 Jan in place of the release date) |
| AC12, AC38 | BB16 | UNVERIFIED as black box (WB3, WB8) |
| AC27 | BB17 | N/A — BE-only scope |
| BR1–BR16, BR19–BR26 | WB1 to WB8, and the AC column of BB1 to BB15 | PASS |
| BR17, BR18 | WB9 | N/A — BE-only scope (the data side is in BB2, BB9, BB12) |
| AB1–AB6, AB8 | BB3, BB5, BB6, BB11, BB15 | PASS |
| AB7 | BB16 | UNVERIFIED |
| self-review QA | the QA holder with an agent, `ff0cbf5`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file; no token in the evidence; machine check on `b533e56`: 72 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-waiting-automation-be-security.md` | 0 (four low notes accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): records `docs/reviews/2026-12-17-ticket-waiting-automation-be-code-r1.md` to `-r3.md` and `-delta-306bd2b.md`. Round 2 and the delta read APPROVED; round 3 reads "REVISE (two low findings, both outside the S10 plan)".

QA security checks on `ff0cbf5`: early close through the API (BB3); close of another staff's ticket (BB3, BB12); tampered fields (BB3); control characters in the reason (BB3); duplicate job runs (BB11); the test clock refused in production (BB15). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (UNVERIFIED: BB16 → WB3, WB8. N/A: BB17, WB9. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
