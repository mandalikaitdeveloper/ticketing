# QA: ticket-assignment (S5), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #109; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-assignment](../plans/2026-12-16-ticket-assignment.md)
Modules: [ticket/assignment](../modules/ticket/assignment/README.md)
Head commit: `52b6c74` (`origin/main`, merge PR #162; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS on `52b6c74`, BB24 is PASS in the fixed-clock run (`TEST_CLOCK_AT`), and the regression on `b533e56` passed. WB12 (migration) is PASS through the CI migration run on `b533e56`. One BB row stays UNVERIFIED with a reason and a covering proof (BB25 → WB9). N/A rows: BB26, WB13. No finding.

> Scope: backend only. The production code of `apps/api` and `packages/shared` is the same at `e05950a`, `8771c57`, and `52b6c74` (`git diff --stat`: test files only). No row of this report was taken at `8771c57`.
> The FE track is on `main` since PR #162. Its screens are covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` (QA holder Mikael). UI-only rows here say "N/A — BE-only scope".
> The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- Same environment as `docs/qa/2026-12-18-ticket-reply-attachment-be.md` → Environment: API `127.0.0.1:4110` (worktree of `52b6c74`), worker, the disposable containers `ticketing-qa-pg` and `ticketing-qa-redis`, the OpenID Connect stub on `:3910` (not ERP-FLAMBOYAN).
- Accounts (stub claims, no password exists): Rina, Dani (Requester preset), Gita (Requester, no division), A1 (IT Admin preset), A2 (IT Admin preset + `ticket:work`), S1 and S2 (IT Staff preset), Tono (IT Staff, then Requester keys at the last login), Z (`is_system`, no key), Eka (Requester + IT Staff).
- Fixtures: one inactive category; the close gate of a resolved ticket moved into the past (inside the CHECK), to reach `closed`; the default hours row set to 100/48/24 for AC76 ("a save before BR24"). Every other state comes from the real endpoints. The run restored the default hours to 8/24/48.
- Clock: the real time (Friday 18 Dec 2026, about 01:01 Asia/Jakarta) for run `v2`. The fixed-date examples of AC20, AC22, AC23 to AC26, and AC28 ran later in the fixed-clock run with `TEST_CLOCK_AT` (BB24, PASS).
- Run: `v2` (23 checks). Run `v1` had two false FAIL rows from a driver error: a default parameter gave the "no token" calls the token of A1. `v1` is not used.

### Gate and automated tests (`52b6c74`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `ticket.assign.service`, `ticket.reassign.service`, `ticket.reject.service`, `ticket.reprioritize.service`, `ticket.reclassify.service`, `ticket.queue.service`, `ticket.suggestion.service`, `src/test/ticket/target-default`, `ticket.route`, `route-keys.route`, and the S3 files | 0 | 884 pass, 0 fail (33 files) |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database; port 5432 belongs to another project |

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
| black box driver of this report, run `g2` on `b533e56` | 0 | 23 checks, 23 PASS |
| fixed-clock driver (BB24), run `g2` on `b533e56` | 0 | 19 checks on an empty database: 18 PASS; the rows of this slice (FC2, FC5, FC10, FC13, FC14) PASS. FC17 (S6 AC51): 409 `GRACE_PERIOD_ACTIVE` with the time Mon 18 Jan 10:00 at 09:59; the step at "10:00" ran a few seconds after the minute but before the resolve second, so it was 409 again (the same timing as the first fixed-clock run). The retry at 10:01 (`fc17`) gave 200 `closed`: PASS |

- Production code changed since `52b6c74` that this slice uses: `ticket.service.ts` (Issue #148 A02: reassign and change-priority read the holidays through `tx`, `:707`); `holiday-window.shared.ts` (`loadHolidayDates(from, db)`); `ticket.utils.ts` (G07).
- Issue #148 items for this slice: A02 is verified by a code read and by `holiday-window.shared.test.ts` in the full suite; BB13, BB18, and BB24 ran again on that code.
- Limits: `test:migration` ran in CI only. BB25 (forced failure) stays UNVERIFIED.

## Black box

Cases from the AC rows of `docs/modules/ticket/assignment/README.md`. Real HTTP. No token or cookie appears in the evidence.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC2, AC3, AC4 (queue), BR1, AB1, AB16 | permission | Rina, S1, Eka, and no token call: queue, assign, reassign, reject, change-type, change-priority, target-suggestion, defaults GET, defaults PUT. A1 and Z open the queue | 403 ×9 for each of the three; 401 ×9; ticket unchanged; 200; 200 | as expected; `new\|1`, no assignee | PASS | status lines, row check |
| BB2 | AB1 | permission | Rina assigns a missing number | 403, not 404 | 403 | PASS | status line |
| BB3 | AC5, AC66, BR2 | main | Rina 2, Dani 3, Gita 1 `new` tickets; A1 opens the unassigned view (search by the run tag) | 6 rows of three requesters; Gita's row has `department: null` | 6; null | PASS | response excerpt. "Tanpa departemen": N/A — BE-only scope |
| BB4 | AC6, AC7, BR3 | main | One ticket assigned to S1 (`high`), one cancelled: unassigned view; `view=assigned`; `status=cancelled`; `assignee_id=S1`; `priority=high`; `priority=low`; `assignee_id=S2` | 4; 1; 1; 1; 1; 0; 0 | as expected | PASS | response `total` |
| BB5 | AC8, BR3, AB14 | boundary | Queue with `foo=1`, `take=101`, `page=0`, `take=10000`, `view=all`, `assignee_id=abc`, `priority=urgent` | 422 ×7 | 422 ×7 | PASS | status lines |
| BB6 | AC9, BR3 | main | 25 unassigned `new` tickets: page 1 and page 2 | 20 + 5, total 25 | as expected | PASS | response excerpt |
| BB7 | AC11, AC15, AC17, AC18 (past), AC19, AC49, AC70, BR4–BR7, AB2, AB3, AB10, AB17 | negative | Assign with: no staff; no priority; no target; no version; `urgent`; target 1 minute ago; date only; no offset; extra `status`, `requester_id`, `number`; a name as staff; an unknown id; Tono; Dani; Z; a category id | 422 ×17; ticket unchanged | 422 ×17; `new\|1`, no assignee | PASS | status lines, row check |
| BB8 | AC10, AC12, AC14 (data), AC19, AC51, AC59 (data), AC61 (data), BR4, BR16, BR18 | main | Rina's detail before; A1 assigns S1, `high`, `2027-01-15T10:00:00+07:00`, version 1; assign again; Rina reads detail, list, history | before: priority and target null; 200; `new`; S1; `high`; `2027-01-15T03:00:00.000Z`; version 2; 409; Rina sees priority, target, staff; one `assigned` row by A1 with staff, priority, target | as expected; second assign 409 `INVALID_STATUS_TRANSITION` | PASS | response excerpt. The labels "Tinggi" and "Belum ditetapkan": N/A — BE-only scope |
| BB9 | AC16, AC18 (future), BR5, BR7 | boundary | Target 90 s after the request; assign A2 (IT Admin with `ticket:work`) | 200; 200 | 200; 200 | PASS | status lines. The exact 09:59 / 10:01 pair needs a fixed clock (WB4) |
| BB10 | AC54, AC55, AC56, AC58, BR17, AB8 | negative | Assigned `new` ticket (v2): Rina edits with v1, edits with v2, cancels with v2; detail; an unassigned ticket: edit, cancel | 409 `STALE_VERSION`; 409 `INVALID_STATUS_TRANSITION` ×2; no `edit`/`cancel` offered; 200, 200 | as expected; actions `["reply","remove"]` | PASS | status lines. Hidden buttons: N/A — BE-only scope |
| BB11 | AC57, BR15, BR17, AB8 | abuse | Rina edits and A1 assigns one ticket at the same moment (v1) | one 200, one 409 | edit 200; assign 409 `STALE_VERSION` | PASS | status lines |
| BB12 | AC47, AC50, BR15, AB5, AB6 | abuse | A1 assigns S1 and A2 assigns S2 at the same moment; the same assign twice at the same moment | one 200 and one 409 `STALE_VERSION` each; one `assigned` row each | as expected | PASS | status lines, row counts |
| BB13 | AC35, AC36, AC37, AC39, AC49, BR12, BR15, BR16, AB4, AB12, AB18 | main | Assigned to S1 (v2): reassign to S1; to an unknown id; with v1; without version; to S2 with v2; back to S1 with v3; a ticket with no assignee; S2 and S1 open the ticket | 422; 422; 409 `STALE_VERSION`; 422; unchanged; 200 v3 `new`; 200 v4; 2 `reassigned` rows naming both staff; 409; 404, 200 | as expected | PASS | response excerpt |
| BB14 | AC32, AC49, BR11, BR20, AB2, AB11, AB14, L201, L202 | negative | Reject with: empty reason; spaces; no reason; no version; 1001 chars; NUL; BEL; U+202E; U+0085; extra `status`; a 40 KB body | 422 ×10; 413; status stays `new` | as expected | PASS | status lines |
| BB15 | AC30, AC34, AC48, AC63, BR11, BR15, BR20, AB13 | main | A1 rejects with a two-line reason holding a script tag; Rina reads the detail; reject again; Rina edits and cancels; reassign with a stale version; Rina's list `status=rejected` | 200 `rejected` v2; `reject_reason` as typed; 409 ×3; 409 `STALE_VERSION`; still listed | as expected | PASS | response excerpt. "No script runs": N/A — BE-only scope |
| BB16 | AC4, AC31, AC67, AC69, AC70, BR11, BR23 | main | A `new` ticket assigned to S1; Z (`is_system`, no key) rejects it; history; Z in the IT Staff list | 200 `rejected`; the row has Z as actor; Z not listed | as expected | PASS | response excerpt |
| BB17 | AC12, AC13, AC31, AC33, AC37, AC38, AC46, BR4, BR11, BR12, BR14, BR21, AB7 | negative | One ticket in each of: `new` with assignee, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled`. A1 assigns, rejects, changes the type, reassigns, each with the current version | assign 409 everywhere; reject 200 only from `new`; change-type 409 everywhere; reassign 200 for `in_progress` and `waiting_requester`, 409 for the four final ones; a `new` assigned ticket reassigns with 200 | as expected | PASS | status per state |
| BB18 | AC40, AC41, AC42, AC43, AC71, BR13, BR7, AB7, AB9, AB10 | main | `in_progress`: no field; past target; `low` + target; history. `waiting_requester`: target; priority; reassign with `target_at`; reassign without. `new` with assignee: priority. Unassigned `new`: priority. `resolved`: priority | 422; 422; 200 with old and new values in the row; 409; 200; 409 `INVALID_STATUS_TRANSITION`; 200; 200 v3; 409; 409 | as expected; row `reprioritized` | PASS | response excerpt |
| BB19 | AC44, AC45, AC46, AC49, BR14, BR16, AB2 | main | A1 changes `incident` → `access` + "Akun dan akses"; back to `incident`; then: inactive category, type `other`, unknown category, no version, extra `priority` | 200 `new` v2 with a `reclassified` row; 200 v3; 422 ×5 | as expected | PASS | response excerpt |
| BB20 | AC21, AC23 (pattern), BR8, BR9 | main | Target suggestion for `high`, `medium`, `low` at the real time (Friday 01:01 WIB); for a project ticket; assign a project ticket without a target; bad queries | 200 ×3; Friday + 8 h; + 24 h is Saturday → Monday; + 48 h is Sunday → Monday, same time of day; project: `suggested_at: null`; 422; 422 ×3 | `2026-12-18T02:01Z` (Fri), `2026-12-20T18:01Z` (Mon 01:01 WIB) ×2; null; 422; 422 ×3 | PASS | response excerpt |
| BB21 | AC27, AC29, AC72, AC73, AC75, BR10, BR24, AB16 | negative | GET defaults; PUT `high` 0, `low` 721, `medium` 1.5, a string, a missing field, an extra field; PUT 100/48/24; 30/24/48; 8/60/48; S1, Rina, and no token PUT a broken order | 8/24/48; 422 ×6; 422 on `high_hours` + `medium_hours`; 422 on `high_hours`; 422 on `medium_hours`; unchanged; 403, 403, 401 | as expected | PASS | `details` paths, status lines |
| BB22 | AC28 (stored target), AC29, AC74, AC75, AC76, BR10, BR24 | main | PUT 1/24/720; 24/24/24; 6/24/720; a ticket assigned before; fixture 100/48/24; GET; PUT 8/24/48 | 200 ×3; target unchanged; GET 200 with 100/48/24; 200; final 8/24/48 | as expected | PASS | response excerpt |
| BB23 | AC53, AC62, AC64, BR16, BR19, BR22 | main | ERP renames A1 and A1 logs in; Rina reads the history; `DELETE /assignee`, `POST /unassign`, `DELETE` the ticket; reassign with `assignee_id: null`; A1 opens the ticket and a missing number | new name on the row; 404 ×3; 422; 200; 404 | as expected | PASS | response excerpt |
| BB24 | AC20, AC22, AC23 to AC26, AC28 (next proposal) | main | Test clock. Mon 11 Jan 2027 10:00: the three proposals; an assignment with Tue 12 Jan 12:00 and one with the proposal; the high default set to 6, then restored. Fri 15 Jan 10:00: the three proposals. Fri 15 Jan 20:00: high. 2027-01-15 17:30 UTC: high. Wed 23 Dec 2026 10:00 with no holiday on 24 and 25 Dec: low | AC20: Mon 11 Jan 18:00, Tue 12 Jan 10:00, Wed 13 Jan 10:00. AC22: stored Tue 12 Jan 12:00 and Tue 12 Jan 10:00. AC28: Mon 11 Jan 16:00. AC23: Fri 15 Jan 18:00, Mon 18 Jan 10:00, Mon 18 Jan 10:00. AC24: Mon 18 Jan 04:00. AC25: Mon 18 Jan 08:30. AC26: Fri 25 Dec 2026 10:00 | as expected for each | PASS | Fixed-clock run of 2026-12-18 on `ff0cbf5` (`TEST_CLOCK_AT`, API and worker restarted per instant, empty database). Row updated in batch 5 |
| BB25 | AC52 | – | A failed history write on assign, reject, reassign, or change | – | not run: needs a forced database failure | UNVERIFIED | WB9 |
| BB26 | AC60; the screen parts of AC14, AC54, AC59, AC61, AC63 | – | "Menunggu ditinjau tim IT.", labels, hidden buttons | – | – | N/A | N/A — BE-only scope (FE: `docs/qa/2026-12-17-ticket-fe-takeover.md`) |
| BB27 | AC65 | – | The S2 pairs (create, edit, cancel) keep their answers after S5 added T5, T6, T8 | – | not a separate HTTP case: the S2 pairs ran on the same code in `docs/qa/2026-12-17-ticket-request-be.md` BB26 to BB29b, and BB10 here | PASS (by reference) | WB8, `ticket.utils.test.ts`. Row added after the mapping audit of 2026-12-18 |
| BB28 | AC68 | permission | Z (`is_system`, no key) lists, creates, edits, cancels through the four Requester endpoints | 403 each, no change | not run again in this batch: `docs/qa/2026-12-17-ticket-request-be.md` BB5 (create 403) and BB25 (list, edit, cancel 403), on the same production code | PASS (by reference) | Row added after the mapping audit of 2026-12-18 |

AC68 (Z on the four Requester endpoints) is in `docs/qa/2026-12-17-ticket-request-be.md` BB5 and BB25, on the same production code. AC65 is WB8.

Abuse case without a row above (added after the mapping audit of 2026-12-18): AB15 (an `is_system` actor without a person row). BB16 shows that the login of Z writes the person row and that the history names Z. The 403 branch for a session with no person row was not run over HTTP: UNVERIFIED as black box.

## White box

Code at `52b6c74`. Each named test file was opened before the row was written (L184).

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR22, BR23 | `apps/api/src/modules/application/ticket/ticket.route.ts:45`, `:67-73`, `:90-…` (one key per action before `validate`); `target-default/target-default.route.ts:25-26` | missing key → 403 before the lookup; `is_system` passes the non-actor keys | `apps/api/src/test/ticket/route-keys.route.test.ts`; `ticket.route.test.ts`; `ticket.reject.service.test.ts` → "AC69: Z (an is_system account with a person row) rejects, and the history names Z as the actor" | PASS | L203: QA did not check each 403 fixture for a person row; BB1 proves the status with real logins |
| WB2 | BR2, BR3 | `ticket.service.ts:282-…` (`listAssignmentQueue`) | two views; filters; no department condition | `ticket.queue.service.test.ts` → "AC5: the default view lists 5 new unassigned tickets from two Requesters, oldest first", "AC6: each view shows only its own ticket, …", "AC7: filters by staff and by priority in the view assigned", "AC9: 25 tickets give 20 on page 1, 5 on page 2, total 25", "AC66: a Requester with no department gives department null; …" | PASS | |
| WB3 | BR4, BR5, BR21 | `ticket.service.ts:706-…` (`assignTicket`), `:668` (`holdersOf(ticketWork)`); `ticket.utils.ts:63` (`assign` from `new`, no assignee) | 404 → version 409 → validator 409 → staff 422 → target 422 → write | `ticket.assign.service.test.ts` → "AC10 and AC51: assigns a new ticket: …", "AC13 and AB7: an assign from %s", "AC15: Tono (the IT Staff key was removed before the last login) gives 422", "AC15, AB3: the id of another table (a ticket id) gives 422", "AC70: Z (is_system, no IT Staff key) gives 422" | PASS | |
| WB4 | BR6, BR7 | `packages/shared/src/ticket/ticket.schema.ts:73-84` (`zDateTime`, priority enum); `ticket.service.ts:638` (field 422) | no time or no offset → 422; target not later than now → 422 | `ticket.assign.service.test.ts` → "AC18: a target one minute before now gives 422 on target_at, and 10.01 gives 200"; `packages/shared/src/ticket/ticket.schema.test.ts` | PASS | |
| WB5 | BR15 | `ticket.service.ts:659` (`FOR UPDATE`), the version check of each action | stale version wins; parallel writers wait on the row lock | `ticket.assign.service.test.ts` → "AC47 and AB5: two assigns with version 1 at a held lock give one 200, one STALE_VERSION, one assigned row", "AC50 and AB6: the same assign sent twice gives one effect and one STALE_VERSION", "AC57 and AB8: a Requester edit and an assign with version 1 at a held lock give one winner and one 409"; `ticket.reassign.service.test.ts` → "AC48 and AB4: a stale version gives STALE_VERSION and wins over a wrong status" | PASS | |
| WB6 | BR8, BR9 | `ticket.service.ts:395-…` (`suggestTarget`) | calendar hours; next working day, Asia/Jakarta; project → null | `ticket.suggestion.service.test.ts` → "AC20: Monday 10.00 gives Monday 18.00, Tuesday 10.00, and Wednesday 10.00 …", "AC21: a project ticket gives suggested_at null and still names the hours (BR8)", "AC23: …", "AC24: Friday 20.00 with high gives Monday 04.00", "AC25: 15 Jan 2027 17.30 UTC is Saturday in Asia/Jakarta, so high gives Monday 08.30", "AC26: Wednesday 23 Dec 2026 with low gives Friday 25 Dec 2026 (no holiday list)", "AC28: a changed default changes the next proposal and leaves a stored target" | PASS | |
| WB7 | BR10, BR24 | `packages/shared/src/ticket/target-default/target-default.schema.ts:8-22`; `target-default.route.ts:25-26` | whole hours 1–720; order `high ≤ medium ≤ low`; a stored broken row is still read | `apps/api/src/test/ticket/target-default/target-default.route.test.ts` → "AC29: 1 and 720 hours are accepted", "AC72: 422 with a detail on high_hours and one on medium_hours for 100, 48, 24, and nothing changes", "AC74: equal values are accepted", "AC76: a stored broken order (a save before BR24) is read as stored, and one valid save repairs it" | PASS | Covered before by `docs/qa/2026-12-17-target-default-order.md` |
| WB8 | BR11, BR12, BR13, BR14, AC65 | `ticket.service.ts:747` (reassign), `:802` (reject), `:843` (change type), `:890` (change priority); `ticket.utils.ts:64-68` | reject from `new` with or without assignee; reassign from the live statuses with assignee; change type from unassigned `new`; target frozen in `waiting_requester` | `ticket.reassign.service.test.ts` → "AC35: …", "AC36: the same staff gives 422 on assignee_id and changes nothing", "AC38 and AB7: a reassign from %s", "AC71: waiting_requester with target_at gives 409, without it gives 200; …"; `ticket.reprioritize.service.test.ts` → "AC40: …", "AC41: waiting_requester accepts a priority and refuses a target with 409", "AC43: …"; `ticket.reclassify.service.test.ts` → "AC44: …", "A3 and AC46: an in_progress ticket gives 409 INVALID_STATUS_TRANSITION"; `ticket.utils.test.ts` | PASS | |
| WB9 | BR16 | the transaction of each action in `ticket.service.ts:715`, `:757`, `:805`, `:852`, `:900` | history row in the same transaction; rollback on failure | "AC52: a failed history insert leaves …" in `ticket.reassign.service.test.ts`, `ticket.reject.service.test.ts`, `ticket.reprioritize.service.test.ts`, `ticket.reclassify.service.test.ts` | PASS | |
| WB10 | L185 | `ticket.service.ts:826` (reject), `:834`, `:881` (change type) | the answer is read with `findUniqueOrThrow` after the history write, so `reject_reason` and `type_category_locked` are current | `ticket.reject.service.test.ts` → "AC30: rejects a new ticket: …, the Requester reads it"; BB15, BB19 | PASS | |
| WB11 | BR17, BR18, BR19 | `ticket.utils.ts:56-57` (`edit`, `cancel`: no assignee); no route removes an assignee (`ticket.route.ts`) | assigned `new` → 409 for the Requester | `ticket.change.service.test.ts` → "AC54: an edit of an assigned new ticket gives 409 …", "AC55: …", "BR17: the detail of an assigned new ticket lists no edit and no cancel for the Requester, …" | PASS | |
| WB12 | BR10 (seed), AC27 | migration `ticket_assignment` | first values 8/24/48 | `apps/api/src/test/migration/ticket-assignment.migration.test.ts` → "holds the three default rows 8, 24, and 48 (AC27)" | PASS (CI) | Not run locally (`test:migration` needs `:5432`). CI "SOP Gate" run `50147767269`, job `backend-migration`, on `b533e56`: 170 pass, 0 fail. BB21 reads 8/24/48 on the migrated database |
| WB13 | BR18 (labels), BR20 (rendering) | – | web | – | N/A | N/A — BE-only scope |

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README on `b533e56` found no missing id (118 ids). The ledger was added at the sign-off.

| Item | Where | State |
|---|---|---|
| AC1–AC51, AC53–AC59, AC61–AC76 | BB1 to BB24, BB27, BB28, and WB1 to WB12 | PASS (AC20, AC22 to AC26, AC28 with their dates in the fixed-clock run, BB24; AC65 and AC68 by reference; the AC27 seed through CI, WB12) |
| AC52 | BB25 | UNVERIFIED as black box (forced failure); covered by WB9 |
| AC60 | BB26 | N/A — BE-only scope |
| BR1–BR24 | WB1 to WB12, and the AC column of BB1 to BB24 | PASS (the web parts of BR18 and BR20 are N/A in WB13) |
| AB1–AB14, AB16–AB18 | the AC column of BB1 to BB23 | PASS |
| AB15 | the note under BB28 | the history names Z (BB16): PASS; the 403 branch without a person row: UNVERIFIED as black box |
| self-review QA | the QA holder with an agent, `52b6c74`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file; no token in the evidence |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-assignment-be-security.md` | 0 | PASS |
| fe | covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): rounds 1 and 2, last verdict APPROVED, record `docs/reviews/2026-12-17-ticket-assignment-be-code-r2.md`.

QA security checks on `52b6c74`: wrong role on every S5 action and on the settings (BB1, BB2, BB21); authority fields in the body (BB7, BB14, BB19); ineligible assignee (BB7); parallel assignment and double submit (BB11, BB12); stale version (BB13, BB15); reader scope after a reassign (BB13); control characters in the reason (BB14); oversized input (BB5, BB14). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (BB24 is PASS in the fixed-clock run. PASS through CI: WB12. UNVERIFIED: BB25 → WB9; the AB15 branch without a person row as black box (note under BB28). N/A: BB26, WB13. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
