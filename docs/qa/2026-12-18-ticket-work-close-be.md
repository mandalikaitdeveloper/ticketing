# QA: ticket-work-close (S6), backend only

Date: 2026-12-18 · Branch: none (BE track merged in PR #112; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-work-close](../plans/2026-12-16-ticket-work-close.md)
Modules: [ticket/work](../modules/ticket/work/README.md)
Head commit: `32427c8` (`origin/main`, merge PR #163, docs only) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS, BB26 is PASS in the fixed-clock run (`TEST_CLOCK_AT`), and the regression on `b533e56` passed. One BB row stays UNVERIFIED with a reason and a covering proof (BB27 → WB16). N/A rows: BB28, WB17. No high or medium finding.

> Scope: backend only. The production code of `apps/api` and `packages/shared` is the same at `52b6c74`, `6bf9409`, and `32427c8` (`git diff --stat`: no file). The running API was started from `52b6c74`. The module docs were read at `32427c8`.
> CI: "SOP Gate" was success on `6bf9409` and in progress on `32427c8` when the run started. Last state: success on `32427c8` and on the regression head `b533e56`.
> UI-only rows say "N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md)". The name suffix `-be` is the user's choice, not a rule of `docs/qa/README.md`.

## Environment

- API `127.0.0.1:4110` (`NODE_ENV=development`), worker running, database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`), reused. No new container. No container of another project was used.
- Provider: scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Storage: scratch S3-type fake on `127.0.0.1:3920` (does not verify signatures).
- Accounts (stub claims, no password exists): Rina, Dani, Lia (Requester preset), A1 (IT Admin preset), A2 (IT Admin + IT Staff presets), S1, S2, S3, S4 (IT Staff preset), Z (`is_system`, no key), Eka (Requester + IT Staff presets).
- Clock: the real time (Friday 18 Dec 2026, about 01:30 Asia/Jakarta) for run `w1`; the holiday list is empty. The fixed dates ran later with `TEST_CLOCK_AT` (BB26, PASS).
- Fixtures in the disposable database: a cancelled ticket given an assignee (AC1 names it a fixture); `resolved_at` and `close_allowed_at` moved into the past, inside the CHECK `tickets_close_after_resolve`, to end a grace period; `target_at` moved for the mark cases. Every status change comes from the real endpoints.
- Run: `w1` (25 checks, all PASS at the first run) and one probe of the resolve answer (WB14).

### Gate and automated tests

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/ticket/work`, `src/test/ticket/summary`, `src/test/ticket/reply`, `ticket.list.service`, `ticket.read.service`, `ticket.utils`, `late-predicate`, `route-keys.route`, `ticket.text-control.route`, `ticket.text-nul.route`, `src/test/lib` | 0 | 1,173 pass, 0 fail (47 files) |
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
| black box driver of this report, run `g2` on `b533e56` | 0 | 25 checks, 25 PASS |
| fixed-clock driver (BB26), run `g2` on `b533e56` | 0 | 19 checks on an empty database: 18 PASS; the rows of this slice (FC3, FC6, FC7, FC8, FC11, FC12, FC14, FC15, FC16) PASS. FC17 (S6 AC51): 409 `GRACE_PERIOD_ACTIVE` with the time Mon 18 Jan 10:00 at 09:59; the step at "10:00" ran a few seconds after the minute but before the resolve second, so it was 409 again (the same timing as the first fixed-clock run). The retry at 10:01 (`fc17`) gave 200 `closed`: PASS |

- Production code changed since `32427c8` that this slice uses: `reply.service.ts` (the answer path, Issue #148 G07); `ticket.utils.ts` (G07); `work.service.ts`; `ticket-waiting.service.ts` (A03).
- Issue #148 items for this slice: G07 and T07 (race tests of `requestInfo`, `work.text.service.test.ts:432`) are verified and pass in the full suite.
- Limits: BB27 (forced failure) stays UNVERIFIED. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/ticket/work/README.md` (AC1 to AC70, AB1 to AB18). Real HTTP. No token, cookie, or signed link appears in the evidence.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC2, BR1 | main | S1 holds one ticket in each of the 7 statuses; S2 holds one; one `new` ticket has no assignee. S1 opens the tabs `active`, `to_close`, `history` | active: `new`, `in_progress`, `waiting_requester`; to_close: `resolved`; history: `closed`, `rejected`, `cancelled`; no foreign or unassigned ticket | as expected | PASS | number lists. "No Ambil tiket action" on the screen: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB2 | AC3, AC5, BR1, BR2, AB16 | permission | Worklist as Rina, A1, no token, Z; `take=101`, `page=0`, `foo=1`, `tab=all`, `take=10000`, a status outside the tab, `priority=urgent`; filters `status=in_progress`, `priority=medium`, `priority=high` | 403, 403, 401; 422 ×7; totals 1, 3, 0 | 403, 403, 401; Z 403 (`ticket:read-assigned` is an actor key); 422 ×7; 1, 3, 0 | PASS | status lines |
| BB3 | AC4, AC5, AC6, BR2 | main | S3: targets Tue 12 Jan 10:00, Mon 11 Jan 18:00, Wed 13 Jan 10:00; then 25 active tickets; then two tickets move to the history tab one after the other | nearest target first; 20 + 5, total 25; history: the later change first | as expected | PASS | number lists. The two history rows came from a reject, not a close (the close needs the grace fixture) |
| BB4 | AC7, AC9, BR3, AB1, AB2 | permission | A ticket of S2: S1 opens the detail, history, thread, a file link; S1 starts, requests info, resolves, replies, closes; A1 opens it | 404 ×4 with the body of a missing ticket; 404 ×5; unchanged; 200 | as expected | PASS | status lines, body compare |
| BB5 | AC8, BR3, AB3 | permission | S1's `in_progress` ticket is reassigned to S2; S1 opens, resolves, replies with the current version; tabs of S1 and S2; S2 opens | 404 ×3; out of S1's tab; in S2's tab; 200; no change | as expected | PASS | status lines |
| BB6 | AC10, AC11, BR4, BR5, BR26, BR28, AB4, AB8, AB9, AB11 | main | `new` ticket of S1 (v2): S2 starts; A1 starts; Rina starts; no token; no version; extra `status`; version 1; then S1 with v2; history; the same start again | 404; 403; 403; 401; 422; 422; 409 `STALE_VERSION`; unchanged; 200 `in_progress` v3 and a `started` row by S1; 409 `STALE_VERSION` | as expected | PASS | status lines, response excerpt |
| BB7 | AC12, AC13, AC15, BR4 | permission | A2 starts her assigned ticket and reads her worklist; Eka starts her assigned ticket; Eka and S1 call `GET /tickets`; A1 and S1 start an unassigned `new` ticket | 200, listed; 200; 200, 403; 403, 404 | as expected | PASS | status lines |
| BB8 | AC14, BR4, AB17 | permission | S4 is the assignee; ERP removes the IT Staff keys; S4 logs in again, starts, reads the worklist | 403; 403; status stays `new` | as expected | PASS | status lines |
| BB9 | AC15, AC18, AC20, AC23, AC28, AC50, BR5, BR6, BR7, BR8, BR10, BR20, BR21, BR26, AB6 | negative | One assigned ticket in each of the 7 statuses (`resolved` with the grace period ended). The assignee starts, requests info, resolves, replies; Rina reopens; A1 closes; each with the current version | start 200 only from `new`; request-info and resolve 200 only from `in_progress`; reopen and close 200 only from `resolved`; reply 201 in `new`, `in_progress`, `waiting_requester`; every other pair 409 `INVALID_STATUS_TRANSITION`, no change; A1 reply on `resolved` 409 | as expected (42 pairs) | PASS | status per pair |
| BB10 | AC16, AC17, AC19, AC24, BR6, BR7, BR9, BR13, BR18, BR26, BR30, AB8, AB16, L201, L202 | negative | request-info and resolve with: empty; spaces; 2001 chars; NUL; BEL; U+202E; U+0085; extra `status`, `target_at`, `resolved_at`, `first_responded_at`, `assignee_id`, `sender_role`, `target_mark`; 4 files; EXE as PDF; a file without text; no version; no key; a file of 5,242,881 bytes | 422 ×19 and 413 for each action; status and version unchanged | as expected | PASS | status per case |
| BB11 | AC16, AC17, AC19, AC24, BR6, BR7, BR9, BR15, BR16 | main | request-info with 2000 chars; request-info "Mohon kirim foto layar error", Rina reads the thread; resolve with a solution and 2 PNG files, Rina reads the detail, the thread, downloads a file | 200 `waiting_requester`; a `question` entry by S1; 200 `resolved`; `solution` in the detail; 2 files; the same bytes | as expected | PASS | response excerpt, byte compare |
| BB12 | AC21, AC22, AC25, AC39, BR8, BR9, BR16, BR26, AB4, AB5, L201, L202 | main | Resolved ticket: Rina reopens with empty, spaces, 2001 chars, NUL, U+202E, a file without text, extra `status`; Dani; S1; A1; a stale version; then an explanation with a JPG; S1 asks a link | 422 ×7; 404; 403; 403; 409 `STALE_VERSION`; unchanged; 200 `in_progress`, assignee S1, `resolved_at` and `close_allowed_at` null, `solution` null; an `explanation` entry; link 201 | as expected | PASS | status lines, row check |
| BB13 | AC27, BR10 | permission | `new` ticket with no assignee: A1 replies; S1 replies | 201 `it_admin`; 404 | as expected | PASS | status lines. Label "Admin IT": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB14 | AC26, AC42, AC45, AC46, BR10, BR18, BR19 | main | Rina replies; assign; S1 starts; S1 replies "Sedang dicek" with a PDF; Rina asks a link; A1 replies 1 s later; Rina reads the detail | `first_responded_at` null after Rina's reply and after the start; set at S1's reply (`it_staff`, file, link 201); unchanged after A1's reply; in the detail | as expected | PASS | row checks. The texts "Respons pertama: …" and "Belum ada": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB15 | AC30, AC31, AC32, AC69, BR12, BR13, BR14, BR27, BR30, AB12, AB15 | main | S1 requests info with a script text; S1 and A1 reply while waiting; 3 s later Rina answers `<b>x</b>`; detail and history | 200 `waiting_requester`; 201 ×2 with status and `waiting_since` unchanged; 201 → `in_progress`, `waiting_since` null; target later by the wait; an `answered` row with the old and new target; texts as typed | as expected; shift 3.518 s | PASS | response excerpt. AC32 with its dates (48 h) is BB26. "No script runs": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB16 | AC19, AC29, AC39, AC49, AC51, AC52, AC55, AC67, BR7, BR11, BR16, BR20, BR21, BR22, BR28, AB7 | main | Rina replies on `in_progress` with key K and replays K; S1 resolves; Rina reads the detail; Rina replies on `resolved`; close during the grace period by S1, A1, S2, Rina; close with no version; close with an extra `reason` | 201 then 200; 200; solution shown; `close_allowed_at` = resolve + 5 working days at the same time (Fri 01:28:29 → Fri 01:28:29, + 7 days); 409; 409 `GRACE_PERIOD_ACTIVE` ×2 with the time; 404; 403; 422; 422 | as expected | PASS | response excerpt. The fixed dates of AC51 and AC52 are BB26 |
| BB17 | AC40, AC41, BR17, AB14 | permission | Rina deletes S1's reply, question, solution; S1 deletes his reply; A1 deletes the solution; Rina deletes her explanation and its file; Rina deletes her own plain reply | 404 ×3; 403 ×2; 409 ×2; nothing changes; 200 | as expected | PASS | status lines |
| BB18 | AC37, AC39, AC47, AC54, AC65, BR15, BR16, BR20, BR21, BR27 | main | S1 resolves again; the close gate is moved into the past; S1 closes with the version only; detail; history; thread as Rina, S1, A1 | a new future close gate; 200 `closed`; solution still shown; history `started, info_requested, answered, resolved, reopened, resolved, closed`, each with actor and time; one thread for the three readers with kind and sender role | as expected; kinds `reply, question, solution, explanation` | PASS | response excerpt. AC54 with its dates is BB26 |
| BB19 | AC38, BR15 | main | ERP renames S1 and S1 logs in; Rina opens the thread | every entry of S1 shows the new name | "S1 Baru w1" on each | PASS | response excerpt |
| BB20 | AC43, AC44, AC48, BR18, BR20 | main | No IT entry: S1 requests info. Another: S1 starts and resolves. A1 closes a resolved ticket (grace ended); Z closes another | first response set at the question; first response = `resolved_at`; 200 `closed` ×2, Z as actor | as expected | PASS | row checks |
| BB21 | AC56, AC57, AC58, AC59, BR23, BR24, AB13 | main | Targets set by a fixture: `in_progress` future; `in_progress`, `new` (assigned), `waiting_requester` 1 minute late; resolved before the target; resolved after it; `rejected`; `cancelled`. Then both resolved tickets are closed | null; `overdue`; `overdue`; null; `on_time`; `overdue`; null; null; worklist row and "Tiket Saya" row `overdue`; after the close `on_time`, `overdue` | as expected | PASS | response excerpt. The exact 18:00 / 18:01 pair is BB26 |
| BB22 | AC60, BR25, AB13 | main | Resolved 1 s before the target; the target passes; Rina reopens; A1 moves the target 2 days ahead | `on_time`; then `in_progress`, the same target, `overdue` at once; then no mark | as expected | PASS | response excerpt |
| BB23 | AC61, BR26, AB9 | negative | Resolve, close (on a closed ticket), request-info, reopen, each with an old version | 409 `STALE_VERSION` ×4 | as expected | PASS | status lines |
| BB24 | AC62, AC63, AC66, BR26, BR28, AB10, AB11 | abuse | Reopen and close at the same moment; answer and reassign at the same moment; the same resolve twice with one key; twice with two keys | one success and one 409 per pair, one new history row; one solution entry per double resolve | reopen 409 / close 200, + 1 row; answer 409 / reassign 200; one key 200/200 (replay), 1 solution; two keys 200 / 409 `STALE_VERSION`, 1 solution | PASS | status lines, row counts. See Q1 |
| BB25 | AC68, BR29 | main | Lia: a `waiting_requester` ticket (oldest change), an `in_progress` ticket, a `new` ticket (latest change); `GET /tickets` | waiting first, then `new`, then `in_progress` | as expected | PASS | number list. Mark "Perlu tanggapan Anda": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB26 | AC33, AC34, AC35, AC36, AC53; the fixed dates of AC32, AC51, AC52, AC54, AC56, AC57, AC58; AB18 | main | Test clock, the dates of each AC. Waits and answers (AC32 to AC36, AB18); resolves on Wed 23 Dec 2026 with holidays (AC53), Mon 11 Jan, Fri 15 Jan, Sat 16 Jan, and a second resolve on Wed 13 Jan (AC51, AC52, AC54); targets Mon 11 Jan 18:00 read at 17:59 and 18:01 (AC56 to AC58) | AC32, AC36: target Thu 14 Jan 18:00. AC33: Mon 18 Jan 16:00, and Tue 19 Jan 16:00 with the holiday Mon 18 Jan. AC34: Thu 21 Jan 10:00, then Mon 25 Jan 10:00. AC35, AB18: Mon 18 Jan 00:30. AC53: close from Fri 1 Jan 2027 10:00; with the holiday 1 Jan: Mon 4 Jan 10:00; a later holiday changes no stored value. AC51: 409 `GRACE_PERIOD_ACTIVE` at 09:59, 200 after the gate. AC52: Fri 22 Jan 10:00 for both. AC54: Wed 20 Jan 10:00. AC56 to AC58: no mark before the target; `overdue` after it for `in_progress` and assigned `new`; none for `waiting_requester`; `on_time` and `overdue` for the two resolves, kept after the close | as expected for each. The moved targets are within one minute of the named time (17:59, 15:59, 09:59), because a step runs seconds after the clock start | PASS | Fixed-clock run of 2026-12-18 on `ff0cbf5` (`TEST_CLOCK_AT`, API and worker restarted per instant, empty database). Row updated in batch 5. AC51: the close ran at 09:59 and 10:01, not at 10:00:00. AC56 and AC58: read and resolved at 17:59 and 18:01; the exact equality case stays in WB13 |
| BB27 | AC64 | – | A failed history write on start, request-info, resolve, close, answer, reopen | – | not run: needs a forced database failure | UNVERIFIED | WB16 |
| BB28 | AC70; the screen parts of AC2, AC23, AC46, AC69 | – | Home page and menu per key set; buttons; labels | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `32427c8` (same as `52b6c74`). Each named test file was opened before the row was written (L184). Test paths are under `apps/api/src/test/ticket/`; code paths under `apps/api/src/modules/application/ticket/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR2 | `work/work.service.ts:70-…` (`listWorklist`); `work/work.route.ts:23-24` | assignee = caller; tab statuses; order per tab | `work/work.list.service.test.ts` → "AC4: Aktif orders by the nearest target first, then by number", "AC6: Riwayat orders by the latest change first, then by number descending" | PASS | |
| WB2 | BR3 | `ticket.service.ts:368-388` (`canRead`); `work/work.service.ts:156` (locked read in scope) | not the assignee → 404 | `ticket.read.service.test.ts` → "the IT Staff gets 404 on a ticket that is unassigned or assigned to another person"; `work/work.start.service.test.ts` → "AC11: the 404 for S2 has the body of a missing number" | PASS | |
| WB3 | BR4, BR5 | `work/work.route.ts:29-30`; `work/work.service.ts:182-…` (`startTicket`); `ticket.utils.ts:69` (`start` from `new`, assigned) | key 403 before the read; scope 404; validator 409 | `work/work.start.service.test.ts` → "AC10: S1 starts an assigned `new` ticket of version 2: …", "AC11, AB2: S2 gets 404, A1 (not the assignee) gets 403, Rina gets 403; …", "AC14, AB17: …", "AC15: an unassigned `new` ticket gives 403 to A1 (no worker kind) and 404 to S1 (out of scope)"; `work/work.route.test.ts` → "rbac AC10, BR8: Z (is_system, no key) gets 403 on start, …" | PASS | L203: QA did not check each 403 fixture for a person row; BB6 to BB8 use real logins |
| WB4 | BR6, BR7, BR8 | `work/work.service.ts:409-420` (`request_info`, `resolve`, `reopen` at `:414-416`), `:452-462`; `ticket.utils.ts:70-72` | one writer for the three text actions | `work/work.text.service.test.ts` → "AC18: only the `in_progress` ticket changes; …", "AC20: only the `in_progress` ticket resolves; `waiting_requester` gives 409", "AC23: only the `resolved` ticket reopens", "AC21: Rina reopens: …", "AC22: Dani gets 404, and S1 and A1 get 403; …" | PASS | |
| WB5 | BR9, BR30 | `packages/shared/src/ticket/reply/reply.schema.ts:12-20` (`ticketTextRequest`); `internal/attachment.shared.ts:27-55` | 1–2000, multi-line control check, strict; S3 file rules | `ticket.text-control.route.test.ts`; `ticket.text-nul.route.test.ts`; `work/work.text.service.test.ts` → "AC68: an IT reply file stores the staff sender as uploader" | PASS | |
| WB6 | BR10, BR11 | `ticket.utils.ts:60` (`reply` from the live statuses); `reply/reply.route.ts:29-31` | IT reply and Requester reply in the three live statuses | `ticket.utils.test.ts` → "AC28: reply is refused in resolved, closed, rejected, and cancelled for every kind", "AC49, AC29: a Requester gets reply and remove for %s"; `reply/reply.post.service.test.ts` → "AC28: S1 and A1 get 409 on a %s ticket and no reply exists" | PASS | |
| WB7 | BR12, BR13, BR14 | `reply/reply.service.ts:235-365` (the answer branch); `apps/api/src/lib/working-time.ts:124` (`shiftTarget`) | Requester reply on `waiting_requester` → `in_progress`, target + wait, next working day | `reply/reply.post.service.test.ts` → "AC31: S1 and A1 reply on waiting_requester: …", "AC33: a wait of 24 h from Fri 15 Jan 16.00 moves to Mon 18 Jan 16.00, and to Tue 19 Jan 16.00 with the holiday Mon 18 Ja…", "AC42: …"; the titles "AC30, AC32: …", "AC34: …", "AC35, AB18: …", "AC36: …" of the same file | PASS | |
| WB8 | BR15, BR16 | `ticket.service.ts:69-71`, `:96-98` (solution block); `reply/reply.service.ts:212-…` (`listReplies`) | latest solution while `resolved` or `closed` with `resolved_at` | `ticket.read.service.test.ts` → "AC39: `solution` is the latest solution entry while resolved, …", "AC39: `solution` stays while closed and is null for in_progress after a reopen, …" | PASS | |
| WB9 | BR17 | `reply/reply.service.ts:94`, `:138` (kind guard); `reply/reply.route.ts:36-46` (`ticket:reply-own`) | an explanation and its file: 409; an IT item: 404 for the Requester; IT: 403 | `reply/reply.delete.service.test.ts` → "AC41: Rina deletes her plain reply (200) and her explanation gives 409 INVALID_STATUS_TRANSITION with nothing changed" | PASS | |
| WB10 | BR18, BR19 | `work/work.service.ts:414-415` (`first_responded_at`) | set once; start never sets it | `work/work.text.service.test.ts` → "AC43: `first_responded_at` is set to now when null, and an earlier value stays", "AC44: with no earlier IT entry `first_responded_at` is the resolve time; AC45: an earlier value stays"; `reply/reply.post.service.test.ts` → "AC42: the first IT reply sets `first_responded_at`; a Requester reply never does" | PASS | |
| WB11 | BR20 | `work/work.route.ts:58-59`; `work/work.service.ts:222-…` (`closeTicket`) | assignee or `close-all`; other staff 404; Requester 403 | `work/work.close.service.test.ts` → "AC47: …", "AC48: A1 (IT Admin, not the assignee) and Z (is_system, no key) close a resolved ticket", "AC49, AB2: S2 (not the assignee) gets 404 with the body of a missing number, Rina gets 403; the status stays" | PASS | |
| WB12 | BR21, BR22 | `work/work.service.ts:214` (`GRACE_PERIOD_ACTIVE`), `:415` (`close_allowed_at`); `apps/api/src/lib/working-time.ts:106` (`addWorkingDays`) | before the gate 409 with the time; 5 working days, holidays of the resolve time | `work/work.close.service.test.ts` → "AC51: at 09.59 the close gives 409 GRACE_PERIOD_ACTIVE with the time from which it is allowed; at 10.00 it gives 200", "AC55, AB7: …"; `work/work.text.service.test.ts` → "AC53: the holidays 24 and 25 Dec 2026 move a resolve of Wed 23 Dec 10.00 to Fri 1 Jan 2027 10.00; …", "AC54: a second resolve after a reopen starts a new grace period (Wed 13 Jan 10.00 gives Wed 20 Jan 10.00)" | PASS | QA found no test title that names AC52; `src/test/lib` (working time) passed in the run |
| WB13 | BR23, BR24, BR25 | `ticket.utils.ts:167-171` (`targetMark`) | `in_progress` or assigned `new` past the target; `resolved`/`closed` by `resolved_at`; else null | `ticket.utils.test.ts` → "AC56: in_progress at the target gives no mark, one minute later gives overdue", "AC57: …", "AC58: …", "AC59: rejected and cancelled have no mark, also when past the target", "AC60: after a reopen the old target applies: …" | PASS | |
| WB14 | BR26, BR27, L185 | `work/work.service.ts:198-199`, `:242-243`, `:409-431` | version first, then the validator; history in the same transaction | `work/work.close.service.test.ts` → "AC61: on a `closed` ticket of version 9 the stale version 8 gives STALE_VERSION, not INVALID_STATUS_TRANSITION"; `work/work.text.service.test.ts` → "AC62, AB10: reopen and close on one version at the same moment give one 200, one 409, and one new history row" | PASS | L185: the answer is read before the history row, and no detail field derives from `started`, `closed`, `resolved`, or `reopened` rows. Probe: the resolve answer equals the detail read after it (`solution`, `resolved_at`, `close_allowed_at`, `target_mark`, version) |
| WB15 | BR28, BR29 | `work/work.service.ts:409-431` (replay by key); `ticket.service.ts:218-…` (`listTickets` order) | double submit: one effect; waiting first | `work/work.text.service.test.ts` → "AC66: two identical resolves on one version give one 200, one STALE_VERSION, and one solution entry"; `reply/reply.post.service.test.ts` → "AC67: the S3 replay holds for an IT sender: …"; `ticket.list.service.test.ts` → "AC68: waiting_requester first, then the S2 order …" | PASS | Q1: with one key the HTTP answer is a 200 replay |
| WB16 | BR27 (rollback), AC64 | the transactions of `work/work.service.ts` and `reply/reply.service.ts` | a failed history insert rolls all back | "AC64: a forced failure …" in `work/work.start.service.test.ts`, `work/work.text.service.test.ts`, `work/work.close.service.test.ts`, `reply/reply.post.service.test.ts` | PASS | |
| WB17 | BR31 | – | web (home page, menu) | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## Self-review ledger

Every AC, BR, and AB of the module README, with the row that holds it. A machine check of this file against the README found no missing id.

| Item | Where | State |
|---|---|---|
| AC1–AC32, AC37–AC52, AC54–AC63, AC65–AC69 | BB1 to BB25 (the AC column of each row) | PASS |
| AC33, AC34, AC35, AC36, AC53 | BB26 | PASS (fixed-clock run with `TEST_CLOCK_AT` and the holiday list) |
| AC64 | BB27 | UNVERIFIED as black box (forced failure); covered by WB16 |
| AC70 | BB28 | N/A — BE-only scope |
| BR1–BR30 | WB1 to WB16, and the BR column of BB1 to BB25 | PASS |
| BR31 | WB17 | N/A — BE-only scope |
| AB1–AB17 | BB2, BB4 to BB6, BB8 to BB10, BB12, BB15 to BB17, BB21 to BB24 | PASS |
| AB18 | BB26 | PASS (fixed-clock run) |
| self-review QA | the QA holder with an agent, `32427c8`; re-checked on `b533e56` | every BB row names its AC; every WB row names its test file; no token in the evidence; machine check on `b533e56`: 119 ids, 0 missing |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-work-close-be-security.md` | 0 (five low or note findings accepted) | PASS |
| fe | `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): rounds 1 and 2, last verdict APPROVED, record `docs/reviews/2026-12-17-ticket-work-close-be-code-r2.md`.

QA security checks on the tested code: cross-staff read and work (BB4, BB5); wrong key and lost key (BB6 to BB8, BB12); authority fields in the body (BB6, BB10); early close (BB16); delete of IT evidence (BB17); races and double submit (BB24); stale version (BB23); control characters (BB10, BB12); oversized input (BB2, BB10). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB24 | README AC66 says a double click on "Tandai Selesai" gives one 200 and one 409 `STALE_VERSION`. Two HTTP requests with the same `idempotency_key` give 200 and 200 (the second is a replay, one solution entry), as BR28 allows. Two keys give 200 and 409. The AC text should name the replay case. Re-check on `b533e56`: AC66 (`docs/modules/ticket/work/README.md:264`) is unchanged. Retest on `6898cee` (PR #175): AC66 names both cases: two keys give 200 and 409 `STALE_VERSION`, one key gives 200 and 200 (the replay), one solution each time; this matches BR28. | SA | fixed in `6898cee` |

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (BB26 is PASS in the fixed-clock run. UNVERIFIED: BB27 → WB16. N/A: BB28, WB17. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (Self-review ledger).
- [x] No high or medium finding is open. (Q1 is fixed in `6898cee`.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
