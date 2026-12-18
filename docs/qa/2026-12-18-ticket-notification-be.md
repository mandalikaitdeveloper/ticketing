# QA: ticket-notification (S9), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #116; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-notification](../plans/2026-12-16-ticket-notification.md)
Modules: [notification](../modules/notification/README.md)
Head commit: `ff0cbf5` (`origin/main`, merge PR #167; CI "SOP Gate" success) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, and the regression on `b533e56` passed. One BB row stays UNVERIFIED with a reason and a covering proof (BB21 → WB4 and `ticket.rate-limit.route.test.ts`). N/A rows: BB22, WB13. No finding.

> Scope: backend only. The API and the worker under test were restarted from `ff0cbf5`, so the code and the module docs are of one commit.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- API `127.0.0.1:4110` (`NODE_ENV=development`, worktree of `ff0cbf5`) and the worker `src/worker.ts`, the same env. Database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`). Both were reset to an empty state before the run (drop and create of the database, `FLUSHDB` on db 4), then migrated. No new container. No container of another project was used.
- Provider: scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Every login runs the real API flow.
- Jobs: a scratch script adds one job to the BullMQ queue of the repo (`notification-target-missed`, `notification-retention`); the running worker process takes it. The 5-minute and daily schedulers were not waited for.
- Clock: the real time. The test clock runs are in `docs/qa/2026-12-18-ticket-waiting-automation-be.md`.
- Accounts (stub claims, no password exists): Rina (Requester preset), S1 and S2 (IT Staff preset), A1 and A2 (IT Admin preset), A3 (IT Admin + IT Staff presets, logs in later), A4 (IT Admin, first login during the run), Z (`is_system`, no key), Oki (no key), "Ghost" (Requester keys; the person row deleted by a fixture). Nia never logs in.
- Fixtures: `target_at` moved 5 minutes into the past for the target job; the close gate of two resolved tickets moved into the past (inside the CHECK); `created_at` of two notifications set to 91 and 89 days ago; one person row deleted.
- Run: `n2` (19 checks). Run `n1` had three false FAIL rows from the driver (a wrong count of `ticket_resolved`, a bell with exactly 20 rows, an item outside the 20 newest). `n1` is not used.

### Gate and automated tests (`ff0cbf5`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/notification`, `src/test/ticket/automation`, `src/test/ticket/work`, `clock-default`, `late-predicate`, `ticket.int-range.route`, `src/test/lib`, `src/test/config`, `ticket.suggestion.service`, `src/test/it-calendar`, `src/test/ticket/dashboard`, `src/test/holiday` | 0 | 1,024 pass, 0 fail (60 files) |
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
| black box driver of this report, run `g1` on `b533e56` (empty database, worker jobs) | 0 | 19 checks, 19 PASS |

- Production code changed since `ff0cbf5` that this slice uses: none in the notification module. `worker.ts` changed (Issue #148 A08: the clean lock release logs a failure); the worker ran the jobs of BB7, BB8, and BB19 again.
- Issue #148 items for this slice: A11 (`markNotificationsSeen` 403 test, `notification.bell.service.test.ts`) is verified and passes in the full suite.
- Limits: BB21 (forced failure, production limits) stays UNVERIFIED. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/notification/README.md` (AC1 to AC43, AB1 to AB8). Real HTTP; the rows of `notifications` are read by SQL per ticket. No token or cookie appears in the evidence.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC22, AC25, BR1, BR2, BR4, BR7 | main | Persons with a row: Rina, S1, S2, A1, A2, Z, and Oki (no row). Rina creates a ticket with key K1; then replays K1 | `ticket_created` for A1 and A2 only; the replay (200) adds nothing | as expected | PASS | row check |
| BB2 | AC2, AC3, AC4, BR1, BR2, AB6 | main | Rina cancels the unassigned ticket; A1 rejects a ticket assigned to S1; A1 rejects an unassigned ticket | `ticket_cancelled`: A1, A2; `ticket_rejected`: Rina, S1 (not A1, A2); Rina only | as expected | PASS | row check |
| BB3 | AC5, AC6, AC7, AC8, AC23, BR1, BR2, BR5 | main | A1 assigns S1; reassigns to S2; S2 starts; S2 replies; A1 replies; S2 requests information | `ticket_assigned`: Rina, S1; `ticket_reassigned`: Rina (`requester`), S1 (`previous_assignee`), S2 (`assignee`); the first notice of S1 stays; `work_started`: Rina; `it_replied`: Rina, then Rina and S2; `info_requested`: Rina only, with no extra `it_replied` | as expected | PASS | row check |
| BB4 | AC9, AC11, AC12, AC13, AC14, BR1, BR2, BR22 | main | Rina answers on the waiting ticket (S2, no drop); S2 resolves; Rina reopens; S2 resolves again and closes; on another ticket A1 closes | `requester_replied`: S2 only; `ticket_resolved`: Rina; `ticket_reopened`: A1, A2, S2; closed by S2: Rina; closed by A1: Rina and S2 | as expected | PASS | row check |
| BB5 | AC10, BR22 | main | Rina replies on a `new` ticket with no assignee | `requester_replied`: A1 and A2 | as expected | PASS | row check |
| BB6 | AC20, AC21, BR2, BR3, BR4, AB6 | main | A3 logs in. Rina creates a ticket; A3 assigns it to A3; A3 starts and resolves; Rina reopens | `ticket_created`: A1, A2, A3; `ticket_assigned`: Rina only; `ticket_reopened`: A1, A2, A3 one each | as expected | PASS | row check |
| BB7 | AC15, AC16, AC17, AC18, AC26, BR7, BR8, AB5 | main | The worker runs the target job with no late ticket. Then the targets are 5 minutes ago for: `in_progress` S1; `waiting_requester`; `resolved`; `new` assigned S1. A `new` unassigned ticket and a ticket with a future target exist. Two job runs at the same moment; then one more | first run writes 0; then S1, A1, A2, A3 one each for the `in_progress` and for the `new` assigned ticket; nothing for the other four; the third run adds nothing | as expected | PASS | row check, job results. The dated run times (10:05, 09:55) are replaced by a past and a future target |
| BB8 | AC19, AC42, AC43, BR5, BR8, BR9 | main | After the first target notice: reassign to S2 with the same target, job; reassign back, job; a new IT Admin A4 logs in, job; A1 moves the target 2.5 s ahead, it passes, job | S2 gets one, nobody else; back adds nothing; A4 gets none for the old target; for the new target S1, A1, A2, A3, A4 one each | totals A1 2, A2 2, A3 2, A4 1, S1 2, S2 1 | PASS | row check. This is the behavior that PR #164 fixed |
| BB9 | AC27, BR10, AB2 | permission | Rina, S1, A1, Z, Oki, and no token read `GET /api/app/notifications`; Oki and no token call seen and read | 200 ×4, Z with an empty list; Oki 403 ×3; 401 ×3 | as expected | PASS | status lines |
| BB10 | AC28, AC32, BR11, BR14 | main | A1 reads the bell with more than 20 notifications | 20 items, newest first, the same ids as the 20 newest by SQL; `unseen_count` = SQL count of every unseen row | as expected | PASS | response excerpt, SQL. The texts "99+" and no number at 0: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB11 | AC29, AC30, BR12 | main | A1 sends `POST /seen` with the newest id; reads; Rina creates a ticket; A1 reads | 200, `unseen_count` 0; every item has `seen_at`, `read_at` stays null; then `unseen_count` 1 | as expected | PASS | response excerpt |
| BB12 | AC31, AC33, BR13, BR15, AB4 | main | A1 assigns a new ticket to S1; Rina's `ticket_assigned` item; she marks it read; again with a body that names `read_at` and `recipient_id` | the item names the ticket number, the current title, staff S1, audience `requester`, `priority` null; read 200 and `read_at` set; second read 200, `read_at` unchanged | as expected | PASS | response excerpt. "Opens /ticket/<n>": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB13 | AC33, AC34, AC35, AC38, BR15, BR16, BR19, AB3 | main | ERP renames S1 to "Budi S"; Rina edits the title of an unassigned ticket; Rina creates a ticket with a script title; Rina and A1 read the bell | staff name "Budi S"; the new title; the script title as typed; the reassign item of the old staff has the audience `previous_assignee` | as expected | PASS | response excerpt. The link target per audience and the text rendering: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB14 | AC37, BR18, AB1 | permission | Rina marks a notification of A1 read by its id; an id that does not exist; Rina marks all seen with the largest id | 404 ×2 with the same body; A1's item stays unread; Rina's count goes to 0, A1's count does not change | as expected | PASS | body compare, counts |
| BB15 | AB4, BR12, BR13, BR20 | negative | `POST /seen` with `recipient_id`, `seen_at`, `ids`, an empty body, `up_to_id` 0, "5", 1.5; the list with `person_id` and `take`; read with id `abc` and 0; DELETE a notification | 422 ×7; 422 ×2; 422 ×2; 404 (no delete route) | as expected | PASS | status lines |
| BB16 | L205 (integer range, PR #166) | boundary | Read with id 2147483648 and 99999999999; seen with `up_to_id` 99999999999; ticket detail, history, cancel, thread, assign with a number above the integer maximum; list search 99999999999 | 404, 404; 200; 404 ×5; 200; never 500 | as expected | PASS | status lines |
| BB17 | BR10, BR18 (a session with no person row), L203 | permission | A person logs in with the Requester keys; the person row is deleted; the old session calls list, seen, read | 403 ×3 with the profile message, no data | 403 ×3 "Profil pengguna belum tersedia" | PASS | status lines |
| BB18 | AC23, AC40, BR4, BR5, BR21 | main | ERP removes the IT Admin keys of A2 and gives the Requester keys; A2 logs in; reads the bell; opens the ticket of an old item; Rina creates a ticket | the old notifications of A2 stay and list; the ticket answers 404 for A2; the new ticket does not notify A2 | as expected | PASS | row counts, status lines. The 404 page: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB19 | AC39, BR20, BR7 | main | Two notifications get the ages 91 and 89 days; the worker runs the retention job; then again | the 91-day row is gone, the 89-day row stays, no other row deleted; the second run deletes nothing | as expected | PASS | row check, job results |
| BB20 | AC41, BR23 | main | A ticket drops twice in the waiting job; Rina reads the bell | the first drop item has `priority` `medium`, the second `low`; no other type has a priority | `medium, low` in the rows and in the bell; 0 other rows with a priority | PASS | run in the test clock timeline: `docs/qa/2026-12-18-ticket-waiting-automation-be.md` BB14 |
| BB21 | AC24; AB7, AB8 | – | A forced failure of the notification write; the limiter under production limits | – | not run: needs a forced database failure, and production limits | UNVERIFIED | WB4; `apps/api/src/test/ticket/ticket.rate-limit.route.test.ts` |
| BB22 | AC36; the screen parts of AC28, AC31, AC35, AC38, AC40 | – | 60-second check of a visible tab; badge text; link per menu; text rendering | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `ff0cbf5`. Each named test file was opened before the row was written (L184). Code paths are under `apps/api/src/modules/application/ticket/notification/`; test paths under `apps/api/src/test/ticket/notification/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR2, BR3 | `notification.service.ts:41` (`needsItAdminSet`), `:53` (`resolveRecipients`) | one row per recipient; the actor is removed; one row per person | `notification.resolver.test.ts`; `notification.assignment.service.test.ts` → "AC20: A3 assigns A3 and only Rina gets a row"; `notification.work.service.test.ts` → "AC21: A3 as the assignee and an IT Admin gets one …" | PASS | |
| WB2 | BR4 | `jobs/target-missed.service.ts` (the `holdsKeySql(ticketAssign)` set); `notification.service.ts:81` | holders of `ticket:assign` at the last login; `is_system` without the key is out | `notification.writer.service.test.ts` → "writes one row for each IT Admin on ticket_created and none for persons without the key (BR4, AC22)" | PASS | |
| WB3 | BR5, BR8, BR9 | `jobs/target-missed.service.ts:22` (`notifyTargetMissed`; the `NOT EXISTS` guard for the IT Admin set) | once per target value; the IT Admins fixed at the first run of a target | `target-missed.service.test.ts` → "AC16: a second run adds nothing", "AC19: a new target value that passes gives a second row for each person", "AC26 and AB5: two runs through …", "AC42: a reassign with the same target gives the new assignee one row; nobody else gets a new one; …", "AC43: a person who becomes an IT Admin after the first run gets no row for that target, but gets one…" | PASS | The guard relies on the Redis lock of the worker (code comment); BB7 ran two jobs at once with no duplicate |
| WB4 | BR6 | `notification.service.ts:81` (`notifyTicketEvent(tx, …)` inside the transaction of the event) | a failed write fails the action | `notification.assignment.service.test.ts` → "AC24: a forced failure of the notification insert on assign leaves the ticket unassigned at its vers…" | PASS | |
| WB5 | BR7 | the `dedupe_key` unique index of `notifications` (`apps/api/prisma/schema.prisma`, model `Notification`) | a replay or a second job run adds nothing | `target-missed.service.test.ts` → "AC16: …"; BB1 (replay of a create) | PASS | QA found no test title that names notification AC25 |
| WB6 | BR10 | `notification.route.ts:25-40` (`requirePerm(notificationRead)` on the three routes) | 403 without the key; `is_system` passes | `notification.route.test.ts` → "AC27: Z gets an empty list", "AB2: Oki (no role key) gets 403 on %s %s" | PASS | L203: BB17 shows the second 403 reason (no person row) with its message |
| WB7 | BR11, BR12, BR13, BR14 | `notification.service.ts:134` (`listNotifications`), `:144` (`markNotificationsSeen`), `:160` (`markNotificationRead`) | 20 newest; unseen count over all rows; seen up to an id; read once | `notification.bell.service.test.ts` → "AC28: the unseen count is 3, then 0 after seen", "AC32: 25 rows give the 20 newest by id descending, and the answer fits the shared schema", "AC29: seen up to the largest id sets the count to 0 and leaves …", "AC30: a row inserted after the list read, with a larger id, stays unseen after seen with the older …", "AC31: read sets …" | PASS | |
| WB8 | BR15, BR16 | `notification.service.ts:134` (the item joins the current title and the current staff name); the `audience` column | no stored title or text; the audience tells the link | `notification.bell.service.test.ts` → "AC33: the item names the current title and the current staff name after a rename"; `notification.request.service.test.ts` → "AC34: an edit writes no notification, and the panel read shows the current title" | PASS | |
| WB9 | BR18, L205 | `notification.service.ts:144-160` (`recipient_id` in every where; `assertFitsPgInt` and `Math.min(up_to_id, MAX_PG_INT)`); `apps/api/src/lib/pg-int.ts` | another person's id is a missing id; an id above the integer maximum is 404, never 500 | `notification.bell.service.test.ts` → "AC37: Rina's seen changes only her rows"; `apps/api/src/test/ticket/ticket.int-range.route.test.ts`; `apps/api/src/test/lib/pg-int.test.ts` | PASS | |
| WB10 | BR20 | `jobs/notification-retention.service.ts:17` (`deleteExpiredNotifications`) | older than 90 days, in batches; the default clock is the real clock on purpose (ADR 0021, amendment of 2026-12-17) | `notification-retention.service.test.ts` → "AC39: a row 91 days old is deleted and a row 89 days old stays" | PASS | |
| WB11 | BR22 | `notification.service.ts:41-53` (the IT Admin set for a reply with no assignee or after a drop) | assignee; or every IT Admin | `notification.request.route.test.ts` → "AC9: a Requester reply on an assigned ticket gives the assignee one …", "AC10: a Requester reply with no assignee gives every IT Admin one …"; `automation-events.service.test.ts` → "AC13: event 8 after a drop in this wait adds every IT Admin to the assignee", "AC14: …", "AC15: …" | PASS | |
| WB12 | BR23 | the `priority` column of `notifications`; `apps/api/src/modules/application/ticket/work/jobs/ticket-waiting.service.ts:120` | only `priority_dropped` carries a level | `notification.bell.service.test.ts` → "AC41: a priority_dropped item names the new level; any other item has null" | PASS | |
| WB13 | BR17, BR19, BR21 | – | web (polling, text rendering, the 403 or 404 page after a click) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

L185: the seen and read answers hold no field derived from ticket history. Not applicable.

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC1–AC23, AC25–AC35, AC37–AC43 | BB1 to BB20 | PASS (AC15 to AC19 with a past target in place of the dated run times) |
| AC24 | BB21 | UNVERIFIED as black box (WB4) |
| AC36 | BB22 | N/A — BE-only scope |
| BR1–BR16, BR18, BR20, BR22, BR23 | WB1 to WB12, and the AC column of BB1 to BB20 | PASS |
| BR17, BR19, BR21 | WB13 | N/A — BE-only scope |
| AB1–AB6 | BB2, BB6, BB7, BB9, BB12, BB13, BB14, BB15 | PASS |
| AB7, AB8 | BB21 | UNVERIFIED |
| self-review QA | the QA holder with an agent, `ff0cbf5`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file or says that none was found; no token in the evidence; machine check on `b533e56`: 74 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-notification-be-security.md` | 0 (three low or note findings accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

QA security checks on `ff0cbf5`: cross-person read and seen (BB14); missing key and missing person row (BB9, BB17); tampered bodies and queries (BB12, BB15); integer overflow answers 404, not 500 (BB16); duplicate job runs (BB7); self-notify (BB2, BB6); a person who lost a key keeps old rows and gets no new one (BB18). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

None.

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (UNVERIFIED: BB21 → WB4. N/A: BB22, WB13. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding of QA is open. (None.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
