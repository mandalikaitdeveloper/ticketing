# QA: rev01-followups

Date: 2026-12-17 · Branch: `bugfix/rev01-followups` (merged, PR #133, merge commit `eae88bf`) · Plan: [2026-12-17-rev01-followups](../plans/2026-12-17-rev01-followups.md)
Modules: [auth](../modules/auth/README.md), [ticket/automation](../modules/ticket/automation/README.md), [ticket/reply](../modules/ticket/reply/README.md)
Head commit: `2988db2` (`main` after PR #146; first run on `15f8245`; PR #133 changed `eae88bf^1..eae88bf`: 41 files, 23 under `apps/` and `packages/`) · Team mode: team · QA holder: Mikael Aditya N (tested with claude:claude-sonnet-5-5)
Result: PASS (Q1 to Q3 fixed in PR #146 and re-tested on `2988db2`; no finding open) · Sign-off: Mikael Aditya N, 2026-12-17

> DRAFT. The user signs this report. Ragel Listiyono, the QA holder named in the plan, did not run it; Mikael holds `QA` now (`docs/team.md`).
> Mikael built the code under test. The QA final review round therefore went to an agent of another model family (`docs/team.md` → Review rules item 4; see Security review).
> PR #133 merged before this report existed. The user decided that merge as a POLICY override (PR #133 comment, lesson L182).

## Environment

- Test clock server A: `127.0.0.1:4110`, `NODE_ENV=test`, `DEPLOYMENT_STAGE=test`, `TEST_CLOCK_AT=2028-01-21T05:00:00Z` (400 days ahead), `LOG_LEVEL=http`. Real time of the run: `2026-12-17T07:50Z` to `08:02Z`.
- Server on `127.0.0.1:4111`. Each start ran alone and was stopped before the next: real clock `NODE_ENV=test` (old rows); `NODE_ENV=development` (rate limiter on, the log prints metadata); `NODE_ENV=production` with dummy https values; `.env` only.
- `NODE_ENV=test` skips the rate limiter (`rate.limit.ts:119`) and the origin guard (`origin.ts:7`). It also prints the log message only. The cases that need them ran in the other modes.
- Database: dev database `ticketing_qa_followups` for every live server (own slot), `REDIS_DB` 8, Redis port 6390. Test database `ticketing_qa_followups_test`, `REDIS_DB` 9, for the suites. Never a production database.
- Object storage: an in-memory stand-in on `127.0.0.1:9110` (scratch script, outside the repo). The scratch scripts and their output live in `/tmp/frm-wave1/qa-a/`; the repo holds none of them. Every server ran from `apps/api` with its values passed inline.
- Accounts per role: Rina, Dani → Requester; S1, S2 → IT Staff; A1 → IT Admin; NoKey → no role key. The rows and the sessions come from the test fixtures (`createPerson`, `createSessionToken`). ERP SSO was not available, so no real login ran.
- Tools: `curl` 8, Bun 1.4.5, scratch Bun scripts. No token, cookie, or code value appears below; the log cases used markers.
- Limits: no successful SSO exchange. No web screen ran; the web test and the redirect target prove the LG-07 text. The worker process did not run; the waiting job ran in a scratch process. In the first run, `closed`, `closed_no_response`, and `reopened` rows were not made live; since the re-test a named test covers each (Q2, WB5). The backfill ran in `test:migration` only (no `psql`, no `migrate dev`).

### Local verification (run on `15f8245`, 2026-12-17)

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | Bun 1.4.5 matches `packageManager` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions `0 error, 0 warn`; arch `15 pass, 0 fail` (5 files); `tsc --noEmit` clean |
| `bun run --cwd apps/api test` | 0 | `2568 pass, 31 skip, 0 fail`, 6606 `expect()` calls, 2599 tests, 152 files. All 31 skips are `clock-default.offset.test.ts` in the direct run (`31 skip` alone); its parent test `clock-default.test.ts` runs the same file in a child process and asserts no skip |
| `bun run --cwd apps/api test:migration` | 0 | `165 pass, 0 fail`, 13 files |
| `bun run --cwd apps/web test:ui src/test/auth/sso-result-pages.test.tsx` | 0 | `9 passed` (1 file) |
| `bun scripts/check-parity.ts --strict` | 0 | `enum-parity: 0 error`, `module-parity: 0 error` |
| `bun run check:security` | see the PR | run on this branch after the report commit; the scan reads the docs diff only |

The counts are higher than the `verify` row of the plan ledger (API 2517 pass, 2543 tests; migration 162 pass). Later merges on `main` (PR #135, #136, #137, #140, #141, #143) added tests.

## Black box

Cases from the AC rows of auth AC7 (BR11), automation AC37 (BR25), reply AC68 (BR31), the `(status, updated_at)` index (plan item 3), and LG-07. "A" is the test clock server. Names of persons stand for their sessions.

### C1: auth AC7 (BR11)

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC7 | main | `bun --no-env-file src/server.ts` in a clean environment with every other value set and no `NODE_ENV` | The start fails and names `NODE_ENV` | Exit code 1: `Missing environment variables: NODE_ENV: undefined`. No listener | PASS | output excerpt |
| BB2 | AC7 | main | The same for `src/worker.ts` | The start fails and names `NODE_ENV` | Exit code 1, the same text | PASS | output excerpt |
| BB3 | AC7 | negative | `NODE_ENV=` (empty); `NODE_ENV=staging` | Both fail | Exit code 1 for both: `Missing ... NODE_ENV` and `Value "staging" not in choices [development,test,production]` | PASS | output excerpt |
| BB4 | AC7 | main | `NODE_ENV=production`, `CORS_ORIGINS=https://app.example`; `POST /api/auth/refresh` with `Origin: https://evil.example`, with no `Origin`, and with `Origin: https://app.example` | 403 for the first two; the third passes the guard | 403 `Origin not allowed`; 403; 401 (the guard passed; no cookie). The answer for the evil origin has no `Access-Control-Allow-Origin`. Re-run on `2988db2` (https values, dummy secret): the same 403 `Origin not allowed`; 403 `Origin header required`; 401 with `Access-Control-Allow-Origin: https://app.example` | PASS (re-tested) | status and header excerpt |
| BB5 | AC7 | boundary | `NODE_ENV=development` (a choice now): the same request with the evil origin | The guard does not run. This is what BR11 keeps out of production | 401 (guard skipped) and `Access-Control-Allow-Origin: https://evil.example` with `Access-Control-Allow-Credentials: true`. Re-run on `2988db2`: the same. The template now warns about this (`.env.example:11-12`; Q3 fixed) | PASS (re-tested) | header excerpt; Q3 |
| BB6 | AC7 | boundary | `bun src/server.ts` with the repo `.env` only (it sets `NODE_ENV=development`), `PORT` and the storage values inline | The server starts | `Server running`, `Database connected`, `Redis connected (PONG)` | PASS | log excerpt |

### C2: automation AC37 (BR25)

All cases on A unless stated. Test time at the start: `2028-01-21T05:01:42Z`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB7 | AC37 | main | One run of six tickets through create, assign, start, request-info, answer, resolve, edit, cancel, reject, reassign, change-priority, change-type (`reclassified`), file delete, and reply delete; read `GET .../changes` of each as A1 | Every history row holds the test time | 21 rows of 15 types, all inside `[05:01:42.019, 05:01:42.168]` of `2028-01-21`. None holds the real time. Types: `created assigned started info_requested answered resolved edited cancelled rejected reassigned reprioritized replied attachment_deleted reply_deleted reclassified` | PASS | response excerpt |
| BB8 | AC37 | main | Assign T21, wait 130 s, start it, request-info; read `assigned` and `first_responded_at` from the database | The two times agree on one clock | `assigned` `05:04:31.419Z`, `first_responded_at` `05:06:41.474Z`: 130.055 s. Two clocks would give about 34 552 800 s | PASS | database read excerpt |
| BB9 | AC37 | main | `GET /api/app/tickets/dashboard/first-response` as A1 after BB7 | `generated_at` is the test time; the average is small | `generated_at` `2028-01-21T05:01:48Z`; `average_minutes` 0 over 4 tickets (a 576 000-minute mix would show two clocks) | PASS | response excerpt |
| BB10 | AC37 | main | `GET /api/app/it-calendar/entries?from=2028-01-15&to=2028-01-31` as A1 | A bar starts on the day of the assignment (test time) | Every bar of the run has `start_date` `2028-01-21`; `is_overdue` false | PASS | response excerpt |
| BB11 | AC37 (N4) | boundary | On the real clock server: create and assign T22 (rows `2026-12-17T07:57Z`). On A: start and request-info T22 (rows `2028-01-21`). Read the card, the calendar, and the detail | An old row stays valid: no error, no negative time | Card: `average_minutes` 63 981 over 9 tickets (finite, not negative). Calendar of 2028: one bar, `start` ≤ `end`. Calendar of 2026-12: none. Detail 200 | PASS | response excerpt |
| BB12 | AC37 | boundary | Run `runTicketWaiting()` in a scratch process with `TEST_CLOCK_AT=2028-01-21T06:00:00Z` on a waiting ticket whose drop moment has passed | The `priority_dropped` row (the one `createMany`) holds the test time | `dropped` 1; row `created_at` `2028-01-21T06:00:00.048Z`, 11 ms after the business time | PASS | output excerpt |
| BB13 | AC37 | boundary | After BB7: read `deleted_at` of the deleted reply and the `reply_deleted` history row | `deleted_at` keeps the real clock on purpose (ADR 0021, Exceptions) | `deleted_at` `2026-12-17T07:52:10Z`; history row `2028-01-21T05:01:42Z` | PASS (note) | response excerpt |
| BB14 | AC37 | permission | `GET /api/app/tickets/<n>/changes` with: no token; NoKey; Rina (own); Dani; S1 (assigned); S2 (not assigned); A1 | 401; 403; 200; 404; 200; 404; 200 | 401; 403; 200 (2 rows); 404; 200; 404; 200 | PASS | status |

### C3: reply AC68 (BR31)

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB15 | AC68 | main | Rina creates a ticket with `create.png`; S1 posts `it.pdf` (request-info) and `fix.png` (resolve); Rina posts `rina.txt` (answer). Read `uploader_id` | Each row names the sender of its post | `create.png` → Rina; `it.pdf` → S1; `rina.txt` → Rina; `fix.png` → S1 | PASS | database read excerpt |
| BB16 | AC68 | main | Rina deletes her create file, then her reply file, then the create file again | 200; 200; 200 with no change | 200 (file marked deleted); 200 (marked); 200 | PASS | status |
| BB17 | AC68 | negative | Dani deletes the create file of Rina's ticket | 404, the answer of a missing file | 404 `ATTACHMENT_NOT_FOUND`; file stays live | PASS | status |
| BB18 | AC68 | negative | Rina deletes the file that S1 posted on her own ticket | 404 | 404 `ATTACHMENT_NOT_FOUND`; file stays live | PASS | status |
| BB19 | AC68 | boundary | Set `uploader_id` of the create file to A1's person (scratch database write). Rina deletes it. Restore the value and delete again | The stored uploader decides: 404, then 200 | 404, file live; after the restore 200, file marked deleted. Before this change a create file passed on `reply_id IS NULL` alone | PASS | status |
| BB20 | AC68 | permission | The delete with: no token; NoKey; S1; A1 | 401; 403; 403; 403 | 401; 403; 403 `FORBIDDEN`; 403 `FORBIDDEN`. The file stays live in each case | PASS | status |
| BB21 | AC68 | boundary | Read the database after the run | No row without an uploader; FK `RESTRICT` to `persons`; index on `uploader_id` | `null_uploader_rows` 0; `is_nullable` NO; `ticket_attachments_uploader_id_fkey` `confdeltype` `r` → `persons`; index `ticket_attachments_uploader_id_idx` | PASS | catalog read excerpt |

### C4: index, label, and later fixes

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB22 | Plan item 3 | main | Read `pg_indexes`; `EXPLAIN` of `status = 'in_progress' ORDER BY updated_at DESC LIMIT 20` with `enable_seqscan` off (small data) | The index exists and serves the query | `tickets_status_updated_at_idx` on `(status, updated_at)`; `Index Scan Backward using tickets_status_updated_at_idx` | PASS | plan excerpt. The 5.689 → 0.076 ms measure at 50 000 rows is the BE record; QA did not repeat it |
| BB23 | LG-07 | main | `GET /api/auth/sso/login` with ERP not reachable (no ERP here) | 302 to `/auth/sso-error?reason=provider_error`; the page shows "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi." | 302 to `/auth/sso-error?reason=provider_error`. The text is proven by WB14 (the web screen did not run) | PASS | `Location` |
| BB24 | auth AC8, AC9 (later fix, PR #135) | boundary | On the `development` server, a clean window: 40 callbacks in a row, each with markers, nothing sent before | The first 30 are answered normally; the rest redirect to the error page with no JSON | Requests 1 to 30: 302 `/auth/sso-error?reason=invalid_request`. Requests 31 to 40: 302 `/auth/sso-error` with no `reason` and `Retry-After: 60`. No 429 body. 0 marker lines in the log | PASS | status and `Location` |
| BB25 | auth AC6 (later fix, PR #136) | main | Callback with markers in `code`, `state`, `session_state` on `NODE_ENV=test` and `NODE_ENV=development` servers at `LOG_LEVEL=http`; search the whole log | No marker in any line | 0 lines hold a marker for an SSO key. The detail is in the re-test section of `docs/qa/2026-12-17-frm-audit-gaps.md` | PASS | log search |

### C5: delete of a file of an explanation (PR #146, work BR17, AC41)

Run on `2988db2` only (the rule did not exist on `15f8245`). One ticket on A. Rina creates it with `create.png`. S1 assigns it, starts it, and sends a question with `it.pdf`. Rina answers with a plain reply and `plain.txt`. S1 resolves it. Rina reopens it with the explanation "Masih bermasalah" and `explain.png`. The reply kinds were read from the database: `plain.txt` on a `reply`, `explain.png` on an `explanation`, both with the sender role `requester`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB26 | AC41 (BR17) | negative | Rina deletes `explain.png` with the current version | 409 `INVALID_STATUS_TRANSITION`. The file stays live. The version does not change. No `attachment_deleted` row | 409 `INVALID_STATUS_TRANSITION`; `deleted_at` null; version equal before and after; 0 new `attachment_deleted` rows | PASS | status and database read |
| BB27 | AC41 (BR17) | boundary | Rina sends the same delete again | The same 409 | 409 `INVALID_STATUS_TRANSITION`; file live | PASS | status |
| BB28 | AC41 (BR17) | main | On the same ticket, Rina deletes `plain.txt` (own plain reply) and then `create.png` (create request) | 200 for both; both files marked deleted | 200 and 200; both `deleted_at` set | PASS | status |
| BB29 | AC50, BR17 | boundary | Rina repeats the delete of `plain.txt` | 200, no new row (the answer of a repeat) | 200; file stays marked deleted | PASS | status |
| BB30 | AC41 (BR17) | boundary | After BB26 to BB29: read the files and the history | `explain.png` live; exactly two `attachment_deleted` rows | `explain.png` live; 2 `attachment_deleted` rows | PASS | database read |

The permission cases of the same route (BB20: 401, 403 for NoKey, S1, A1) and the ownership cases (BB17, BB18, BB19) ran again on `2988db2` and match the first run. BB16 matches too: 200, 200, then 200 on a repeat.

## White box

Diff read: `git diff eae88bf^1 eae88bf` (41 files; 9 production files under `src/`, 11 test files, 18 docs, 2 migrations) and `git diff 2d68715 15f8245` for the later changes on the same rules. Test paths are under `apps/api/src/test/` unless stated.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR11, AC7 | `apps/api/src/config/env.ts:50` | `NODE_ENV` has no `default` and no `devDefault`. Missing or other value → `cleanEnv` exits | `lib/env.defaults.test.ts:64` → "AC7: the start fails without NODE_ENV and names it"; `:77` → "AC7: the start works with NODE_ENV=development" | PASS | Both sides covered. Server and worker import the same `env` (`worker.ts:2` loads `logger`, which loads `env`); BB1 and BB2 prove both |
| WB2 | BR11, AC7 (second sentence) | `apps/api/src/middleware/origin.ts:6-15` | `development` or `NODE_ENV=test` → `next()`. Otherwise no `Origin` → 403; `Origin` not in `corsConfig.origins` → 403 | First run: none (`grep` found no test that names `originGuard`, `Origin`, `Access-Control`, or `corsConfig`). On `2988db2`: `middleware/origin.production.test.ts` runs the real `app.ts` in a child process with `NODE_ENV=production` and the https values. Four cases: no `Origin` → 403 "Origin header required"; unknown `Origin` → 403 "Origin not allowed" and no allow header; listed `Origin` → not 403, with the allow-origin and credentials headers; preflight of a listed and of an unknown `Origin` | PASS (re-tested) | Q1 fixed in `9e90a69`. Run: `4 pass, 0 fail`, 11 `expect()` calls. `origin.ts:6-15` is unchanged. The cases match BB4. Plan T5 now cites a test that exists |
| WB3 | BR25, AC37 | `ticket.service.ts:568`, `:590`, `:695`, `:753`, `:782`, `:840`, `:890`, `:941` (on `2988db2`) | Eight `ticketChange.create` calls set `created_at` from `now` or `businessNow()` | `ticket/clock-default.offset.test.ts`, suite "every history writer site stamps its row with the business clock": one case for each of `created`, `edited`, `cancelled`, `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized`. Each reads the row and asserts the `created_at` is within 120 s of the test time | PASS (re-tested) | Q2 fixed in `f240f58`. Two sites moved by one line (`:889` → `:890`, `:940` → `:941`) |
| WB4 | BR25, AC37 | `reply.service.ts:202` (`bumpVersionWithChange`: `reply_deleted`, `attachment_deleted`), `:325` (`answered`), `:330` (`replied`) | `created_at: businessNow()` and `created_at: now` | The same suite: `reply_deleted`, `attachment_deleted`, `answered`, `replied`, one case each | PASS (re-tested) | Q2 fixed. BB7 showed the three live types on the first run |
| WB5 | BR25, AC37 | `work.service.ts:179` (`started`), `:224` (`closed`), `:277` (`closed_no_response`), `:412` (`info_requested`, `resolved`, `reopened`) | `created_at: now`, the same `now` as the status check | The same suite: `started`, `closed`, `closed_no_response`, `info_requested`, `resolved`, `reopened`, one case each. `:131` and `:175` of the offset file still prove the grace and close checks use the same `now` | PASS (re-tested) | Q2 fixed. The three types that were code-read only in the first run now have a test. A mutation check (see Re-test) shows the `closed` case fails when the writer drops `created_at` |
| WB6 | BR25, AC37 | `work/jobs/ticket-waiting.service.ts:45`, `:66-68`, `:150` | `createMany` of `priority_dropped` takes `now`; `drop(rows, now, ...)` gets it from `runTicketWaiting` | The same suite: `priority_dropped` through `runTicketWaiting()`. The case "the table names 15 writer sites and 19 row types" counts the table | PASS (re-tested) | Q2 fixed. BB12 proves the row time live |
| WB7 | BR25, AC37 | `ticket/dashboard/dashboard.service.ts:49-57` (first-response), `it-calendar/it-calendar.service.ts:109-117` (bar start); unchanged readers | The readers take the `assigned` and `started` rows as they are. `GREATEST(0, ...)` at `dashboard.service.ts:49` keeps an old-row mix from giving a negative time | `ticket/clock-default.offset.test.ts:414` → "the first-response card measures the wait on one clock"; `:425` → "a calendar bar starts on the day of the test time"; `:437` → "N4: an old `assigned` row on the real clock gives a valid card result and a valid bar" | PASS | The comment at `:420` names the 576 000-minute symptom of two clocks |
| WB8 | BR25 | `grep` for `ticketChange.create` and `ticket_changes` in `apps/api/src` (non-test) | Writers exist only in the services above. No raw insert | – | PASS | The CODE review r2 made the same search |
| WB9 | BR31, AC68 | `ticket/internal/attachment.shared.ts:112-117`; callers `ticket.service.ts:947`, `reply/reply.service.ts:297`, `work/work.service.ts:392` (lines on `2988db2`) | `attachmentRows(..., uploaderId, ...)` sets `uploader_id` from the session person. No other writer of `ticket_attachments` exists | `ticket/ticket.create.files.service.test.ts:57`, `ticket/reply/reply.post.service.test.ts:98`, `ticket/work/work.text.service.test.ts:183` (each "AC68") | PASS | One test per caller |
| WB10 | BR31, AC68 | `reply/reply.service.ts:126-130` (on `2988db2`) | The delete finds the file by `uploader_id: person.id` on the locked own ticket. No match → `attachmentNotFound()` (404). PR #146 adds `:133-138`: a file whose reply is not a plain `reply` → 409 `INVALID_STATUS_TRANSITION`, read under the ticket lock, before any write | `ticket/reply/attachment.delete.service.test.ts:153` → "AC68: the stored uploader decides, a file of another uploader gives the 404 of a missing file"; `ticket/reply/reply.delete.route.test.ts` → "BR17: a file of an own explanation gives 409 ...", "BR17: an own plain reply file and a create-request file still give 200 ...", and "BR17: a file of an IT %s gives the 404 ..." (3 rows); the existing own-file delete cases | PASS | Both sides: own uploader (200) and another uploader (404). BB19 and BB26 to BB30 show it live. `reply.delete.route.test.ts` + `clock-default.test.ts`: 28 pass, 0 fail |
| WB11 | BR31, AC68 | `apps/api/prisma/migrations/20261217055316_ticket_attachment_uploader/migration.sql` | Add nullable; backfill reply sender, then ticket requester; `RAISE EXCEPTION` with the count when a row stays null; `SET NOT NULL`; index; FK `RESTRICT` | `migration/ticket-attachment-uploader.migration.test.ts:90` (NOT NULL, FK RESTRICT, index), `:109` (backfill: create file → requester, reply file → sender), `:135` (stops with the count) | PASS | `test:migration` 165 pass. The SQL has no `DROP` |
| WB12 | Plan item 3 | `apps/api/prisma/schema.prisma:330`; migration `20261217060149_ticket_status_updated_index` | One index `(status, updated_at)` | `migration/ticket-attachment-uploader.migration.test.ts:80` → "has the index (status, updated_at) on tickets" | PASS | The measure and the 30 % rule are in `docs/modules/ticket/data.md` (note, line 96) |
| WB13 | LG-07 | `apps/web/src/features/auth/auth.labels.ts:7` | `provider_error` → "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi." | `apps/web/src/test/auth/sso-result-pages.test.tsx:18`; run: 9 passed | PASS | No other copy of the old text |
| WB14 | Error paths | – | The diff adds no `AppError`. The new writes run inside the existing transactions. The migration guard is the one new error path and has a test (WB11). P2002 and P2025 paths are unchanged | – | PASS | |
| WB15 | Later fixes on `main`, same rules | `reply.service.ts:97`, `:142`, `:180` (on `2988db2`); ADR 0021 → Exceptions; `ticket-waiting.service.ts` (priority level); `sso.route.ts:20-35` (`navigationLimit`) | PR #140 adds comments and the exception list; PR #135 redirects a 429 of login and callback | `ticket/clock-default.offset.test.ts:330-345`; `auth/sso/sso.rate-limit.route.test.ts:38`, `:49`, `:61` | PASS | BB13 and BB24 show both live. None of these changes touches BR11, BR25 `created_at`, or BR31 |

### Backend skill rules (`.agents/skills/backend-*`, `backend-dev-flow/references/rules.md`)

| Rule | Check on the diff | Result |
|---|---|---|
| A04 | The new `created_at` values come from `now` or `businessNow()` in the services; controllers pass no time | PASS |
| S03, S26 | `env.ts` stops the start; no log line changed in PR #133 (the log rules are in the re-test of the earlier report) | PASS |
| S01, S05 | The delete route keeps `requirePerm` and `requireRole("requester")`; the extra check runs in the service (BB17 to BB20) | PASS |
| D01, D11 | Migration: add column, backfill, `SET NOT NULL`, FK `RESTRICT`, index; no `DROP` | PASS |
| D09, D12 | No `await` in a loop was added; the delete keeps the row lock of `lockOwnTicket` | PASS |
| T03 | The plan ledger records a failing run first for T4, T5, T6, T7, T8, T10 (by record; QA did not replay them) | PASS (by record) |
| T04, T05 | Real Postgres and Redis; no new `.skip` or `.only`; the `describe.skip` of the offset suite is the child-process pattern | PASS |
| T02 | AC7 clause 2 has a route-level test since `9e90a69` (WB2); it had none in the first run | PASS (re-tested; Q1) |
| R001–R011, arch | `bun run --cwd apps/api gate` exit 0 | PASS |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-17-rev01-followups-be-security.md` (`Status: PASS`, 0 high, 0 medium, 3 low accepted) | 0 (Q1, found by QA: a security control with no test; fixed in `9e90a69`, re-tested) | PASS |
| fe | `docs/reviews/2026-12-17-rev01-followups-fe-security.md` (`Status: PASS`, no finding) | 0 | PASS |

DESIGN+PLAN review: `codex:gpt-6-luna`, round 3, verdict APPROVED (`docs/reviews/2026-12-17-rev01-followups-design-r1.md`, `-r2.md`, `-r3.md`).
CODE review (another model family): `codex:gpt-6-luna`, round 2, `CHANGES_REQUESTED` with two low findings, both fixed on `bugfix/ticket-history-clock-uploader` (`docs/reviews/2026-12-17-rev01-followups-code-branch-r1.md` and `-r2.md`). Round 1 was APPROVED with 0 findings. Neither reviewer ran a test. Neither saw that AC7 clause 2 has no test.
QA final review (another model family): `codex:gpt-6-luna`, effort medium, round 3, verdict APPROVED, 0 findings. Records: `docs/reviews/2026-12-17-rev01-followups-qa-final-r1.md` (REVISE: confirmed Q1; fixed the Q2 count, BB24, the Q3 claim, and long sentences), `-r2.md` (BLOCKED: the row-by-row WB check was not finished), `-r3.md` (APPROVED: WB1 to WB15 checked one by one). The same reviewer checked the re-test section of `docs/qa/2026-12-17-frm-audit-gaps.md` in rounds 1 and 2 and found no defect.
QA final review of the re-test on `2988db2` (same reviewer, effort medium): round 4 `REVISE` with one medium finding (the Findings table kept the first-run text beside "fixed"; accepted and fixed), round 5 `APPROVED`, 0 findings. Records: `docs/reviews/2026-12-17-rev01-followups-qa-final-r4.md` and `-r5.md`. Rounds 1 to 5 used the whole cap.

## Findings

The descriptions are the first-run text on `15f8245`. They stay as history. The Status column holds the state after the re-test on `2988db2`: no finding is open.

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | WB2, T02 | AC7 requires a route test for the origin guard in production. No test in the repo covers `originGuard` or CORS. The suite runs with `NODE_ENV=test`, where `origin.ts:7` returns at once, so the guard has never run in a test. A change to `origin.ts` (for example a dropped `Origin` check, or `includes` on a wrong list) passes all 2568 tests. The plan T5 Verification names "the origin-guard route test for production", which does not exist. The behavior is right today (BB4). Fix: a child-process test with `NODE_ENV=production` and the https values, in the pattern of `lib/env.defaults.test.ts`. It asserts 403 without `Origin`, 403 for a foreign `Origin`, and a pass for a listed `Origin` | BE | fixed in `9e90a69` (re-tested on `2988db2`, WB2) |
| Q2 | low | WB3 to WB6 | Of 15 history writer sites (14 `create` calls and one `createMany`), the suite asserts the `created_at` of two: `assigned` (`ticket.service.ts:695`) and `started` (`work.service.ts:179`), both in `clock-default.offset.test.ts:407`. A return to the database default in the other 13 sites passes the suite. BB7 and BB12 show those sites are right today for 16 of the 19 types they write; `closed`, `closed_no_response`, and `reopened` were read in the code only. Fix: one table-driven case that makes each writer run under the test time and reads its row | BE | fixed in `f240f58` (re-tested on `2988db2`, WB3 to WB6) |
| Q3 | low | BB4, BB5 | `apps/api/.env.example:11` sets `NODE_ENV=development`. A production host that copies the template unchanged starts without error, with the origin guard off and CORS open to any origin with credentials (BB5). BR11 removes the silent default, not this path. No file under `docs/` names `NODE_ENV=production` as a required deploy value (`grep` finds none). QA did not check deploy notes outside the repository. Fix: a comment on that line in the template, and one line in the deploy notes | ARC | fixed in `4846344` (re-tested on `2988db2`, BB4, BB5) |

The first run went back to the owner position as a FAIL (`docs/team.md` → Hand-offs). QA changes no code. The fixes came on `bugfix/rev01-qa-fixes` (PR #146, merged as `2988db2`).

## Re-test on `2988db2` (2026-12-17, after PR #146)

Setup: a detached worktree of `origin/main` (`2988db2`) in the scratch folder, not merged into this branch. `prisma migrate deploy` on the dev and test databases (`No pending migrations`; PR #146 adds none), `prisma generate`, and `bun run --cwd apps/api build` (exit 0). Live servers ran from that worktree on the same slot as the first run (ports 4110 and 4111, object store stand-in 9110). Code was read with `git show origin/main:<path>` and in the worktree.

PR #146 changes (`15f8245..2988db2`): `9e90a69` (Q1), `f240f58` (Q2), `4846344` (Q3), `b4a97ae` and `07f9cf8` (the explanation-file rule, work BR17). It adds one production rule: a Requester cannot delete a file of an own explanation (C5, BB26 to BB30).

| Command (run in the worktree) | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | Bun 1.4.5 matches `packageManager` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions `0 error, 0 warn`; arch `15 pass, 0 fail`; `tsc --noEmit` clean |
| `bun run --cwd apps/api test` | 0 | `2582 pass, 51 skip, 0 fail`, 6649 `expect()` calls, 2633 tests, 153 files. The 51 skips are `clock-default.offset.test.ts` in the direct run (31 before, 20 new: 19 writer cases and the count case) |
| `bun run --cwd apps/api test:migration` | 0 | `165 pass, 0 fail`, 13 files (the same as before) |
| `bun test --serial src/test/middleware/origin.production.test.ts` | 0 | `4 pass, 0 fail`, 11 `expect()` calls, 1 file (`lib/env.defaults.test.ts` ran in the full run) |
| `TEST_CLOCK_AT=<real + 400 days> bun test --serial src/test/ticket/clock-default.offset.test.ts` | 0 | `51 pass, 0 fail`, 95 `expect()` calls: the 31 old cases and the 20 new ones |
| `bun test --serial src/test/ticket/clock-default.test.ts src/test/ticket/reply/reply.delete.route.test.ts` | 0 | `28 pass, 0 fail`, 125 `expect()` calls |
| `bun scripts/check-parity.ts --strict` | 0 | `enum-parity: 0 error`, `module-parity: 0 error` |
| `bun run check:workflow` | 0 | `workflow-check: 0 error` |
| `bun run check:security` | see the PR | run on this branch after the report commit; the scan reads the docs diff only |

The web test run was not repeated: PR #146 changes no file under `apps/web`.

| Finding | Re-test | Result |
|---|---|---|
| Q1 | WB2: `origin.production.test.ts` has the four cases of the fix. BB4 live on `2988db2` gives 403, 403, 401 with the allow header only for the listed origin. | fixed |
| Q2 | WB3 to WB6: 19 cases, one for each row type of the 15 sites, and one count case (15 sites, 19 types). Mutation check: in the scratch worktree, the `created_at: now,` of the `closed` writer (`work.service.ts:224`) was removed. The suite then gave `50 pass, 1 fail`, and the one failure was "work.service.ts closeTicket writes `closed` with the test time". The file was restored; the worktree was clean. | fixed |
| Q3 | `apps/api/.env.example:11-12` warns that a production host must set `NODE_ENV=production`. `docs/modules/auth/README.md:63` (BR11 deploy note) says the same and adds `DEPLOYMENT_STAGE=production` and https URLs. A test (`lib/env.defaults.test.ts`, ".env.example warns ...") holds the comment. BB5 live still shows the open guard in `development`, which is the template value and is now warned about. | fixed |

Limits of this re-test: QA did not check deploy notes outside the repository (as in the first run). The Q3 fix is a warning, not a guard: a host that sets `NODE_ENV=development` on purpose still starts with the guard off (BR11 allows `development`).

## Self-review (QA)

| Check | Result |
|---|---|
| Every changed AC (AC7, AC37, AC68) has a main case, a negative or boundary case, and a permission case where a route exists | yes (BB1–BB21). AC7 has no route; BB4 and BB5 cover the guard. The explanation-file rule of PR #146 has BB26 to BB30 |
| Every changed BR (BR11, BR25, BR31, work BR17) has a white box row with `path:line` and a named test | yes (WB1–WB12; WB10 holds the BR17 rule); every row is PASS after the re-test |
| The index (item 3) and LG-07 (item 8) have a case and a row | yes (BB22, BB23, WB12, WB13) |
| The later fixes on the same rules were tested on the head | yes (BB13, BB24, BB25, WB15) |
| Every command of both verification tables was run in this session (first run on `15f8245`, re-test on `2988db2`) | yes; `check:security` runs on the branch of this report |
| The evidence holds no password, token, cookie, or link | yes; sessions and the log markers were made for this test |
| Not covered | A successful SSO exchange; the web screens; the worker process; live `closed` and `closed_no_response` rows (a test covers them; `reopened` ran live in C5); the backfill on a database with old rows (only `test:migration`); the 50 000-row measure of the index |

Plan ledger rows (added to the plan): the first run `T15` on `15f8245` (FAIL, Q1 open) and the re-test row `T15` on `2988db2` (gate; test; test:migration; parity; black box BB1–BB30; PASS, no finding open).

## Sign-off

- [x] Every BB and WB row is PASS. (The re-test shows every row PASS.)
- [x] No high or medium finding is open. (Q1 to Q3 are fixed in PR #146.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-17 (user instruction in the orchestrator session: sign off when the reports pass).
