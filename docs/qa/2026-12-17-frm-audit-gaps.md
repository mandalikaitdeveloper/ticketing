# QA: frm-audit-gaps

Date: 2026-12-17 · Branch: `bugfix/frm-audit-gaps` (merged, PR #130) · Plan: [2026-12-17-frm-audit-gaps](../plans/2026-12-17-frm-audit-gaps.md)
Modules: [ticket/automation](../modules/ticket/automation/README.md), [ticket/reply](../modules/ticket/reply/README.md), [auth](../modules/auth/README.md), [it-calendar](../modules/it-calendar/README.md)
Head commit: `5798b1f` (merge of PR #130 into `main`; PR head `71c8369`) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS after the re-test of 2026-12-17 (QA holder Mikael; see "Re-test"). The first run (Ragel Listiyono) was FAIL with one medium finding, Q1, now fixed. · Sign-off: pending (Mikael Aditya N)

> DRAFT. The QA holder has not signed this report. PR #130 was merged before this report existed (Q6).

## Environment

- API: `127.0.0.1:4100` with `TEST_CLOCK_AT=2028-01-21T05:18:05Z` (400 days ahead), `DEPLOYMENT_STAGE=test`, `LOG_LEVEL=http`. Control API: `127.0.0.1:4101` on the real clock. Control API: `127.0.0.1:4102` with `LOG_LEVEL=info`. Web: not used (`FE=n/a`).
- Database: `ticketing_test` in the container `ticketing-audit-pg` (`127.0.0.1:55440`). Redis: container `ticketing-audit-redis`, `REDIS_DB` 1. Never a development or production database. The test data was reset after the run.
- Object storage: an in-memory stand-in on `127.0.0.1:9000` (scratch script, outside the repo). It records each PUT.
- Accounts per role: Rina → Requester; S1 → IT Staff; A1 → IT Admin; NoKey → no role key. The rows and the sessions come from the test fixtures (`createPerson`, `createSessionToken`). ERP SSO was not available, so no real login ran.
- Tools: `curl` 8, `jq`, Bun 1.4.5. Env values equal the CI job `backend-integration` (`.github/workflows/sop-gate.yml`), passed inline. No `.env.test` file was written.
- Limits: a successful SSO code exchange was not run (no ERP). The web screens were not run.

### Local verification (run on `5798b1f`, 2026-12-17)

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | `Bun 1.4.5: sesuai packageManager` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions `0 error, 0 warn`; arch `15 pass, 0 fail`; `tsc --noEmit` clean |
| `bun run --cwd apps/api test` | 0 | `2511 pass, 22 skip, 0 fail`, 2533 tests, 147 files. The 22 skips are `clock-default.offset.test.ts` in the direct run; its parent test runs them in a child process and asserts no skip |
| `bun scripts/check-parity.ts --strict` | 0 | `enum-parity: 0 error`, `module-parity: 0 error` |
| `bun run check:security -- --base 6fa3c79 --head 5798b1f` | 0 | `security-quality: PASS (22 changed files, 1 security scope(s))` |
| `bun run check:security` (no range, on `main`) | 0 | `PASS (0 changed files, 0 security scope(s))`. It scans nothing on `main`; the row above is the real check |

The numbers equal the `verify` row of the plan ledger.

## Black box

Cases from the AC rows. "A" is the API with the test clock. "B" is the control on the real clock. Real time of the run: `2026-12-17T05:18Z` to `05:21Z`.

### C1: automation AC36 (BR22)

Data: T1 `in_progress`, target 30 days after the real time. T2 `resolved`, `close_allowed_at` 30 days after the real time. T3 `resolved` 1 day before the test time, assigned 3 hours earlier. T4 calendar ticket, target as T1. T5 `in_progress`, target 5 days after the test time.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC36 | main | `GET /api/app/tickets/counters` as S1, on A and B | A counts T2 as closable; `generated_at` is the test time | A: `worklist` 4, `generated_at` `2028-01-21T05:18:42Z`. B: `worklist` 3, `2026-12-17T05:18:43Z` | PASS | response excerpt |
| BB2 | AC36 | main | `GET .../dashboard/status-counts`, `priority-counts`, `category-counts` as A1, on A and B | `generated_at` is the test time on A | A: `2028-01-21T05:18:42Z` on all three. B: real time | PASS | response excerpt |
| BB3 | AC36 | main | `GET .../dashboard/resolution-time` as A1 | A counts T3 inside the 30-day window of the test time | A: `overall {average_minutes:180, ticket_count:1}`, `period_start` `2027-12-22`. B: `{null, 0}`, `period_start` `2026-11-17` | PASS | response excerpt |
| BB4 | AC36 | main | `GET /api/app/tickets/dashboard/late` as A1 | A lists T1 and T4; B lists none | A: numbers `[1,4]`. B: `[]` | PASS | response excerpt |
| BB5 | AC36 | main | `GET .../dashboard/workload` as A1 | `late_count` follows the test time | A: `open_count` 3, `late_count` 2. B: `late_count` 0 | PASS | response excerpt |
| BB6 | AC36 | main | `GET .../dashboard/first-response` as A1 | Window and stamp follow the test time | A: `period_start` `2027-12-22`, `generated_at` `2028-01-21`. B: real time | PASS | response excerpt |
| BB7 | AC36 | main | `GET /api/app/it-calendar/entries?from=<today-5>&to=<today+5>` as Rina | T4 is overdue on A only | A: `is_overdue` true, `end_date` `2028-01-21`. B: `is_overdue` false, `end_date` `2027-01-16` | PASS | response excerpt |
| BB8 | AC36 | main | `GET /api/app/tickets/1` as Rina (the detail), compare with BB4 | The detail and the dashboard agree on one server | A: `target_mark` `overdue`, and T1 is in the late card. B: `target_mark` null, and the card is empty | PASS | response excerpt |
| BB9 | AC36 | boundary | T5 has a target after the test time | T5 is not late on A | A: T5 not in the late card; detail `target_mark` null | PASS | response excerpt |
| BB10 | AC36 | negative | `GET .../counters?now=2020-01-01T00:00:00Z` and `.../dashboard/late?now=...` | 422: a client cannot give a time | 422 on both | PASS | status |
| BB11 | AC36, ADR 0021 decision 4 | boundary | On A, post 15 replies to T5, then `GET /api/app/tickets/5/changes` and `/replies` | History times keep the real clock (by design) | `replied` rows and replies: `created_at` `2026-12-17T05:19Z`. Counters at the same moment: `2028-01-21T05:19:50Z` | PASS | response excerpt |
| BB12 | AC36 | permission | Each of the 8 summary and dashboard reads with: no token, NoKey, Rina, S1, A1 | 401 without a token; 403 without the key or the role; 200 for the role | `counters`: 401, 403, 200, 200, 200. The 7 dashboard reads: 401, 403, 403, 403, 200 | PASS | status |
| BB13 | AC36 | permission | Calendar entries with: no token, NoKey, Rina | 401, 403, 200 | 401, 403, 200 | PASS | status |

### C2: reply AC67, AC23, AC24 (BR13)

All cases: `POST /api/app/tickets/5/replies` (multipart) on A. "Stored" means: the reply count rose and the storage got a PUT. Every refused case below left the reply count and the PUT count unchanged.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB14 | AC23 | main | `scan.pdf` (PDF), `foto.jpg` (JPEG), `foto.jpeg` (JPEG), `foto.png` (PNG), `log.txt` (text), one post each | 201, kind from the content | 201 ×5; kinds `pdf`, `jpg`, `jpg`, `png`, `txt` | PASS | response excerpt |
| BB15 | AC67 | main | `scan.PDF` (PDF), `FOTO.JpEg` (JPEG) | 201: the extension matches in any case | 201 ×2; the name keeps its case | PASS | response excerpt |
| BB16 | AC67 | boundary | `a.pdf.txt` (text) | 201 as TXT: only the last extension counts | 201, kind `txt` | PASS | response excerpt |
| BB17 | AC67 | negative | `laporan.html` (text) | 422 with a reason, nothing stored | 422 `VALIDATION_ERROR`, `files.0`: "File ke-1 bukan PDF, JPG, PNG, atau TXT" | PASS | response excerpt |
| BB18 | AC67 | negative | `foto.pdf` (bytes of a PNG) | 422, nothing stored | 422, same reason | PASS | response excerpt |
| BB19 | AC24 | negative | `virus.pdf` (bytes of an `.exe`) | 422, nothing stored | 422, same reason | PASS | response excerpt |
| BB20 | AC67 | negative | `catatan` (no extension), `catatan.` (text) | 422 | 422 ×2 | PASS | response excerpt |
| BB21 | AC67 | negative | A name of only `../` (text) | 422 | 422 | PASS | response excerpt |
| BB22 | AC67 | negative | Extension of another kind: `a.txt` (PDF), `a.txt.pdf` (text), `a.jpg` (PNG), `a.png` (JPEG) | 422 | 422 ×4 | PASS | response excerpt |
| BB23 | AC24, AC67 | negative | `a.png` (GIF), `a.pdf` (DOCX), `evil.pdf.exe` (PDF), `run.sh` (text), `foto.svg` (markup) | 422 | 422 ×5 | PASS | response excerpt |
| BB24 | AC67 | negative | Two files: `ok.pdf` (PDF) and `foto.pdf` (PNG) | 422 names the second file; nothing stored | 422, `files.1`: "File ke-2 bukan ..."; 0 PUT | PASS | response excerpt |
| BB25 | AC27 | boundary | `empty.txt` (0 bytes) | 422 "kosong" | 422, "File ke-1 kosong" | PASS | response excerpt |
| BB26 | AC26 | boundary | `max.pdf` of 5 MiB; `big.pdf` of 5 MiB + 9 bytes | 201; 413 | 201; 413 `PAYLOAD_TOO_LARGE` | PASS | response excerpt |
| BB27 | AC25 | boundary | 3 files; 4 files | 201; 422 "Maksimal 3 file" | 201 (3 PUT); 422 | PASS | response excerpt |
| BB28 | AC67 | boundary | `.pdf` (PDF); `scan.pdf ` with a space at the end (PDF); `laporan-é.PDF` (PDF) | 201 | 201 ×3; the space is cut | PASS | response excerpt |
| BB29 | AC67, BR17 | boundary | A name of 255 characters that ends in `.pdf` (PDF) | 201 | 201 | PASS | response excerpt |
| BB30 | BR17 | boundary | A name of 256 characters that ends in `.pdf` (PDF) | BR17: the name is cut to 255 and the file is stored | 422 "File ke-1 bukan PDF, JPG, PNG, atau TXT" | PASS (note) | Q2: no AC states this case; the refusal is the safe side |
| BB31 | AC67 | permission | The post with no token; as NoKey | 401; 403 | 401 `UNAUTHORIZED`; 403 `FORBIDDEN` | PASS | response excerpt |

### C3: auth AC6 (BR10)

Each request carried marker values in `code`, `state`, and `session_state`. The server log was then searched for the markers.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB32 | AC6 | main | `GET /api/auth/sso/callback?code=…&state=…&session_state=…&iss=https://erp.example` on A; read the `requestLogger` line | `[REDACTED]` for the three values; path and status present | `"query": {"code":"[REDACTED]","state":"[REDACTED]","session_state":"[REDACTED]","iss":"https://erp.example"}`, path `/api/auth/sso/callback`, status 302 | PASS | log excerpt |
| BB33 | AC6 | negative | The same callback 40 times (rate limit) and with a 3,000-character `code` | The 429 and 400 lines are redacted too | 16 × 429 and 1 × 400 at level `warn`, each with `[REDACTED]` | PASS | log excerpt |
| BB34 | AC6 | boundary | `GET /api/app/it-calendar/entries?from=…&to=…` | Other query values stay readable | `from` and `to` are in the log | PASS | log excerpt |
| BB35 | AC6 | main | Server with `LOG_LEVEL=info` (the default): 40 callbacks plus the long `code` | No marker in the whole log | 0 marker lines; 41 redacted `warn` lines | PASS | log search |
| BB36 | AC6, BR10 | negative | Server with `LOG_LEVEL=http`: search the **whole** log after BB32 and BB33 | No marker in any line | **100 lines hold the values in clear text**: `<-- GET /api/auth/sso/callback?code=<marker>&state=<marker>&session_state=<marker>…` and the matching `-->` line, level `http` | **FAIL** | Q1; log excerpt |
| BB37 | AC6 | boundary | `?CODE=…&State=…&SESSION_STATE=…` (other case) | Not an SSO value (the parameter names are case-sensitive); record the behavior | The `requestLogger` line shows the three values in clear text | PASS (note) | Q3 |
| BB38 | AC6 | permission | The callback has no session and no permission (S01 exception). Run it with no login cookie and with an unknown login cookie | 302 to `/auth/sso-error?reason=invalid_request`; no session | 302 to that target ×2 | PASS | status and `Location` |

## White box

Diff read: `git diff 6fa3c79 5798b1f` (22 files; 7 production files, 5 test files, 10 docs). Test paths are under `apps/api/src/test/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR22, AC36 | `apps/api/src/modules/application/ticket/summary/summary.controller.ts:13` | `countersHandler` passes `businessNow()` | `ticket/clock-default.offset.test.ts:260` → "the menu counters count a closable resolved ticket whose grace period ends between the two times" | PASS | Runs in the child process of `ticket/clock-default.test.ts:11` |
| WB2 | BR22, AC36 | `summary.controller.ts:15`, `:21` | `statusCountsHandler`, `resolutionTimeHandler` | `clock-default.offset.test.ts:272` → "a summary card is stamped with the test time"; `:278` → "the resolution-time card counts a ticket resolved inside the window of the test time" | PASS | |
| WB3 | BR22, AC36 | `summary.controller.ts:17`, `:19` | `priorityCountsHandler`, `categoryCountsHandler` | No route case under the test clock | PASS (note) | Q4. Same one-line pattern as WB2; BB2 proves the behavior |
| WB4 | BR22, AC36 | `apps/api/src/modules/application/ticket/dashboard/dashboard.controller.ts:16` | `lateHandler` | `clock-default.offset.test.ts:296` → "the late card of the dashboard lists a ticket whose target lies between the two times" | PASS | |
| WB5 | BR22, AC36 | `dashboard.controller.ts:18`, `:20` | `workloadHandler`, `firstResponseHandler` | No route case under the test clock | PASS (note) | Q4. BB5 and BB6 prove the behavior |
| WB6 | BR22 | `summary.service.ts:35`, `:77`, `:134`, `:146`, `:159`; `dashboard.service.ts:43`, `:70`, `:98` | Default `now` is `businessNow()`. No query changed; `now` stays a bound parameter | The route cases above (the controllers pass the value); the existing suites `ticket/summary`, `ticket/dashboard` pass a fixed `now` | PASS | D04, D09 unchanged |
| WB7 | BR22, AC36 | `apps/api/src/modules/application/it-calendar/it-calendar.service.ts:155` | Default `now` of `listEntries`; the controller passes no time (`it-calendar.controller.ts:24`) | `clock-default.offset.test.ts:306` → "the calendar marks a ticket whose target lies between the two times as overdue" | PASS | |
| WB8 | BR13, AC67 | `apps/api/src/lib/document-file.ts:78-83` | `hasMatchingExtension`: no dot → false; extension in the list of the kind, lower case | `lib/document-file.test.ts:91`, `:103`, `:111`, `:117` | PASS | Both sides of each condition have a case |
| WB9 | BR13, AC67 | `document-file.ts:79` with `:57-63` | Reads `baseFileName` before the `lampiran.<ext>` fallback: empty, `.`, `..`, path-only name → refused | `lib/document-file.test.ts:97` → "refuses an empty, dot, or path-only name, even with valid content"; `:122` | PASS | Closes design review r1 finding 2 |
| WB10 | BR13, AC24 | `document-file.ts:86-92` | Order: empty, size, content, extension; `kind === null` or no match → reason `kind` | `lib/document-file.test.ts:52`, `:62`, `:66`, `:75`, `:79` | PASS | Only caller: `ticket/internal/attachment.shared.ts:43`; reason `kind` → 422 with the index (`:47`), `too_large` → 413 (`:45`) |
| WB11 | BR13, AC67 | `ticket/internal/attachment.shared.ts:41-49` (unchanged) | The refusal stops the post before any PUT | `ticket/reply/reply.post.service.test.ts:213` → "AC67: %s is refused with 422 and nothing is stored"; `:223` → "AC67: scan.PDF with a PDF and a.pdf.txt with text are accepted" | PASS | |
| WB12 | BR13, AB3 | `ticket.create.files.service.test.ts:85` | The test changed from a PNG named `virus.pdf` (accepted) to `foto.png` | The spoof case moved to `lib/document-file.test.ts:52` and `reply.post.service.test.ts:213` | PASS | Follows the rule change; not a weaker test (T05) |
| WB13 | BR13, BR17 | `document-file.ts:62`, `:79-82` | The name is cut to 255 code points before the extension is read | No test for a longer name with a valid extension | PASS (note) | Q2 |
| WB14 | BR10, AC6 | `apps/api/src/middleware/request.logger.ts:16-19`, `:49` | `redactQuery` on the validated and on the raw query; key in the set → `[REDACTED]`, else the value | `middleware/request.logger.test.ts:67` → "%s logs no code, state, or session_state value" (3 paths); `:77` → "keeps the other query values" | PASS | The message string holds only method, path, status, duration (`:43`) |
| WB15 | BR10, AC6 | `apps/api/src/app.ts:74` (not in the diff) | `honoLogger((str) => logger.http(str))` writes the path **with the full query** for every request | No test reads the log of the whole app | **FAIL** | Q1. `SENSITIVE_KEY` (`lib/logger.ts:5`) redacts metadata keys, not the message string |
| WB16 | BR10 | `modules/auth/sso/sso.service.ts:139-147`, `sso.controller.ts:40-60`, `middleware/error.handler.ts:53-57` (unchanged) | Other log lines of the callback path hold a reason and a fixed detail only | Read by hand; BB32 shows `detail: "login record missing, used, or expired"` | PASS | |
| WB17 | Error paths | – | The diff adds no `AppError`, no write, no transaction, no lock, no P2002/P2025 path | – | PASS | n/a for this change |

### Backend skill rules (`.agents/skills/backend-*`, `backend-dev-flow/references/rules.md`)

| Rule | Check on the diff | Result |
|---|---|---|
| A04 | Controllers import `lib/clock` only; no controller imports Prisma; services keep `now` as an argument | PASS |
| A08 | `lib/document-file.ts` imports `@ticketing/shared` only; `lib/clock.ts` imports `config/env` and `lib/logger` | PASS |
| S01, S05 | No route, gate, or scope changed (BB12, BB13, BB31) | PASS |
| S02 | No mutating handler changed | PASS |
| S03, S26 | Query values redacted in `requestLogger`; the `honoLogger` line still holds them | FAIL (Q1) |
| S19 | Size limit, magic bytes, extension allowlist, random key | PASS |
| D04, D09 | No query changed; no `await` in a new loop | PASS |
| T02 | 5 of the 9 changed reads have a route case under the test clock | PASS (note, Q4) |
| T03 | The ledger records a failing run first for T6, T7, T8, and fix r1. QA did not replay the red runs | PASS (by record) |
| T04, T05 | Real Postgres and Redis; no new `.skip` or `.only`; the `describe.skip` of the offset suite is the existing child-process pattern | PASS |
| R001–R011, arch | `bun run --cwd apps/api gate` exit 0 | PASS |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-17-frm-audit-gaps-be-security.md` (`Status: PASS`, one low note F1 accepted) | 1 (Q1, found by QA; the file says "the callback query no longer reaches a log line in clear text") | FAIL |
| fe | n/a (`FE=n/a`) | – | – |

DESIGN+PLAN review: `codex:gpt-6-luna`, round 2, verdict APPROVED, records `docs/reviews/2026-12-17-frm-audit-gaps-design-r1.md` and `-design-r2.md`.
CODE review (another model family): `codex:gpt-6-luna`, round 2, verdict APPROVED, records `docs/reviews/2026-12-17-frm-audit-gaps-code-branch-r1.md` and `-code-branch-r2.md`. Round 1 finding (medium) fixed in `c4bbb28`. Neither reviewer ran a test or read `app.ts:74`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB36, WB15 | With `LOG_LEVEL` `http` or more verbose, the request log still holds `code`, `state`, and `session_state` of the SSO callback in clear text. `apps/api/src/app.ts:74` (`honoLogger`) writes `<-- GET /api/auth/sso/callback?code=…` and the `-->` line. `requestLogger` redacts only its own line. With the default `LOG_LEVEL=info` no line holds the values (BB35). BR10 says "never"; the Rev.01 record says C3 is fixed. | BE | fixed in `65470c4` and `7ffa002` (PR #136); re-tested 2026-12-17: BB36, WB15 PASS |
| Q2 | low | BB30, WB13 | A valid file whose name is longer than 255 characters is refused with "bukan PDF, JPG, PNG, atau TXT". BR17 says the name is cut to 255. The cut removes the extension before the check (`document-file.ts:62`, `:79`). Only a crafted request can send such a name. `docs/modules/ticket/reply/data.md:123` ("An empty result becomes `lampiran` …") also no longer matches the upload path. | BE (code), SA (BR17 or AC67 text) | fixed in `ed2b961` and `bb5784e` (PR #136); re-tested 2026-12-17: BB30, WB13 PASS |
| Q3 | low | BB37 | `REDACTED_QUERY_KEYS` matches the exact lower-case key (`request.logger.ts:16`, `:19`). `CODE`, `State`, and `SESSION_STATE` stay in clear text. A conforming provider never sends these names. | BE | fixed in `65470c4` (PR #136); re-tested 2026-12-17: BB37 PASS |
| Q4 | low | WB3, WB5 | AC36 has no route case under the test clock for `priority-counts`, `category-counts`, `workload`, and `first-response`. A return to `new Date()` in those four handlers passes the suite. | BE | fixed in `deb306a` (PR #140); checked 2026-12-17 (see "Re-test") |
| Q5 | low | White box read | Ticket services outside the diff still read the real clock: `ticket/reply/reply.service.ts:97`, `:135` (`deleted_at`); `ticket/notification/notification.service.ts:143`, `:155` (`seen_at`, `read_at`); `ticket/notification/jobs/notification-retention.service.ts:16`; `ticket/attachment-cleanup/attachment-cleanup.service.ts:89`. BR22 says "every now that a ticket service or a ticket job writes or compares". Not in the scope of C1. The module docs or ADR 0021 must name them as exceptions, or a later branch must change them. | ARC | fixed in `64089fb` (PR #140: ADR 0021 → Exceptions); checked 2026-12-17 (see "Re-test") |
| Q6 | low (process) | Plan ledger, PR #130 | PR #130 was merged on 2026-12-17 11:48 WIB with no QA report and no T13 ledger row. `branch-finish` §1 and `docs/qa/README.md` require a PASS report before the end stop in team mode on Standard. Needs a lesson (`lessons-learned`). | ARC | fixed in `912d40f` (lesson L182); checked 2026-12-17 (see "Re-test") |

A FAIL goes back to the owner position (`docs/team.md` → Hand-offs). QA changes no code. The fix of Q1 needs a new `bugfix/` branch, because `bugfix/frm-audit-gaps` is merged.

## Self-review (QA)

| Check | Result |
|---|---|
| Every changed AC (AC36, AC67, AC6) has a main case, a negative case, a boundary case, and a permission case | yes (BB1–BB38) |
| Every changed BR (BR22, BR13, BR10) has a white box row with `path:line` and a named test | yes (WB1–WB16); BR10 has one FAIL row |
| Every command of the verification table was run in this session on `5798b1f` | yes |
| The evidence holds no password, token, cookie, or link | yes; the callback values were markers made for this test |
| Not covered | A successful SSO code exchange; the web screens; the worker process; `test:migration` (no migration changed) |

Proposed plan ledger row (not added; the plan is merged):

`| qa | T13 | Ragel Listiyono + claude:claude-fable-5-2 | 5798b1f | gate; test; parity; check:security; black box BB1–BB38 | 0 (all) | docs/qa/2026-12-17-frm-audit-gaps.md: FAIL, Q1 medium open |`

## Sign-off

- [ ] Every BB and WB row is PASS. (BB36 and WB15 are FAIL.)
- [ ] No high or medium finding is open. (Q1 is open.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: pending (Ragel Listiyono). Not signed while Q1 is open.

## Re-test 2026-12-17 (QA holder Mikael)

Mikael Aditya N holds `QA` now (`docs/team.md`). The BB and WB rows above are the first run of Ragel Listiyono and stay as they were. The Result line and the Status column of the Findings table follow this re-test. This section re-runs the failed and noted rows on the head of `main` and gives the status of the other findings.

Head commit: `15f8245` (`main` after PR #143). Fix branches: `bugfix/sso-callback-log-redaction` (PR #136, Q1, Q2, Q3), `bugfix/ticket-history-clock-uploader` (PR #140, Q4, Q5), lesson L182 (Q6).

### Re-test environment

- Server A: `127.0.0.1:4110`, `NODE_ENV=test`, `DEPLOYMENT_STAGE=test`, `TEST_CLOCK_AT=2028-01-21T05:00:00Z`, `LOG_LEVEL=http`. Server D: `127.0.0.1:4111`, `NODE_ENV=development`, `LOG_LEVEL=http`. One start at a time on 4111. Both stopped after the run.
- `NODE_ENV` has no default since PR #133 (auth BR11). The first run started a server without it, so a re-run needs an explicit value. The `test` format prints the log message only. The `development` format also prints the metadata of `requestLogger`, so D covers the metadata line and A covers the `honoLogger` lines.
- Database `ticketing_qa_followups`, `REDIS_DB` 8, Redis port 6390; storage stand-in on `127.0.0.1:9110`. The rate limiter is off in `NODE_ENV=test` (`rate.limit.ts:119`).
- Every request carried markers (`QMK…`) in place of real values. The search counted the marker text in the whole server log, both lines of Hono and the metadata of `requestLogger`.

### Re-run cases

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB30 | BR17 | boundary | A reply with a PDF named by 255, 256, and 300 characters ending in `.pdf` (and `.PDF`); 300 characters of `é`; 200 emoji plus `.png`; 300 characters plus `.jpeg` (JPEG bytes). Read the stored name | The name is cut to 255 code points and keeps its extension; the file is stored | 201 for all. Stored length 255 for the 256-, 300-, and `é` names; each ends in its extension (`.pdf`, `.PDF`, `é.pdf`, `.jpeg`); the emoji name (204 points) is whole, no broken character | PASS | database read (lengths only) |
| BB30b | BR17, AC67 | negative | 300 characters with no dot; with the tail `.verylongext1` (more than 10); with `.txt` on PDF bytes | 422, nothing stored | 422 `File ke-1 bukan PDF, JPG, PNG, atau TXT` ×3; 0 rows stored | PASS | response excerpt |
| BB36 | AC6, BR10 | negative | Callback with markers in `code`, `state`, `session_state` plus the burst of 40 and the 3,000-character `code`; search the **whole** log at `LOG_LEVEL=http` on A and on D | No marker in any line | A: 4 lines hold a marker, all from a key outside BR10 (see BB37 and the note below). D: 6 lines, the same two keys. **0 lines hold the value of `code`, `state`, or `session_state`**. The `<--` and `-->` lines show `code=[REDACTED]&state=[REDACTED]&session_state=[REDACTED]` | PASS | log search |
| BB37 | AC6 | boundary | `?CODE=…&State=…&SESSION_STATE=…` | Redacted, whatever the case | `<-- GET …/callback?CODE=[REDACTED]&State=[REDACTED]&SESSION_STATE=[REDACTED]`; metadata `"CODE": "[REDACTED]"`, `"State": "[REDACTED]"` | PASS | log excerpt |
| BB37b | AC6 | boundary | The Q1 key forms below | No marker | 0 marker lines (table below) | PASS | log search |
| WB13 | BR13, BR17 | – | `apps/api/src/lib/document-file.ts:61`, `:71-78` (`cutKeepingExtension`): cuts the text before the last dot by code point and keeps a tail of up to 10 characters | The name is cut to 255 and keeps the extension | `lib/document-file.test.ts:128-160` → `describe("checkDocumentFile: a name longer than 255 characters (BR17, Q2)")`: `test.each([255, 256, 300, 5000])` accepts and keeps `.pdf`; "keeps the extension in its own case, and .jpeg for JPEG"; "cuts by code point: an emoji at the cut is never split"; "still refuses a long name with a wrong extension or none" | PASS | `reply.post.service.test.ts` has the route-level case |
| WB15 | BR10, AC6 | – | `apps/api/src/app.ts:74` → `honoLogger((str) => logger.http(redactQueryInLine(str)))`; `request.logger.ts:53-59` | Every Hono line goes through the redaction | `app/log-redaction.test.ts:23` (both lines; the spies read the message and the metadata of every level), `:34` (other values stay readable), `:42` (the 400 case), `:49-92` (case, percent-encoded key, semicolon, brackets, repeated key) | PASS | The test reads the whole app, not `requestLogger` alone |

Q1 key forms (BB36, BB37b). Each form went to `GET /api/auth/sso/callback`. A value is a marker. "Lines" are the lines of the whole log of server D that hold the marker, `<--` and `-->` lines and metadata. The first forms also ran on A with the same result.

| Form | Example shape | Lines |
|---|---|---|
| Plain | `?code=M&state=M&session_state=M&iss=https://erp.example` | 0; `iss` stays readable |
| Upper and mixed case | `?CODE=M&State=M&SESSION_STATE=M` | 0 |
| Semicolon after another key | `?x=1;code=M` and `?x=1;state=M;session_state=M` | 0; the metadata shows `"x": "1;code=[REDACTED]"` |
| Semicolon first | `?code=M;state=M` | 0 |
| Bracket key | `?code[]=M&state[0]=M&session_state[a]=M`, `?code[a][b]=M` | 0; the metadata keeps the key `code[]` with `[REDACTED]` |
| Encoded bracket | `?code%5B%5D=M&state%5b0%5d=M&session_state%5B%5D=M` | 0 |
| Percent-encoded key | `?%63ode=M&st%61te=M`, `?session%5Fstate=M`, `?%43ODE=M` | 0 |
| Repeated key | `?code=M&code=M` | 0 |
| Mixed separators | `?x=1;code=M&y=2;state=M;z=3&session_state=M` | 0 |
| After another value | `?iss=https://erp.example;code=M` | 0 |
| Empty value, no `=`, space in a bracket | `?code&state=&session_state=M`, `?code[a b]=M` | 0 |
| Long value | `code` of 3,000 characters (400) | 0 |
| Other path | `/api/app/tickets/counters?code=M&state=M` (401) | 0 |

Note (BB36, BB37): two keys outside BR10 stay readable by design. `?code+x=M` is the key `code x`, not `code`. `?error_description=M` is provider text, and BR10 names three keys only. The `state` value in the same request is redacted. QA records both and opens no finding.

### Status of the other findings

| Finding | Check on `15f8245` | Result |
|---|---|---|
| Q4 (AC36, four handlers) | `ticket/clock-default.offset.test.ts:326-370` names the four handlers (`priority-counts`, `category-counts`, `workload`, `first-response`); a return to `new Date()` fails on `generated_at`. Live on A: all five cards (and `status-counts`) answered `generated_at` `2028-01-21T05:08:55Z`, the test time | PASS |
| Q5 (real-clock sites) | `docs/architecture/0021-ticket-waiting-automation.md` → "Exceptions: the ticket sites that keep the real clock" lists six sites with a reason each. The code comments point there (`reply.service.ts:97`, `:136`, `:174`; `notification.service.ts:143`, `:156`; `attachment-cleanup.service.ts:89`). Live on A: `deleted_at` of a deleted reply holds the real time while its history row holds the test time, as the ADR says | PASS |
| Q6 (process) | `docs/lessons/L182-standard-merge-needs-qa-pass.md` (active) and `POLICY.md` → Manual merge rule item 4. The guard is text only ("No script check yet", L182). PR #133 was merged with a user override noted in its PR comment; its QA report is `docs/qa/2026-12-17-rev01-followups.md` | PASS (process) |

### Re-test result

Result: PASS. BB30, BB36, BB37, WB13, and WB15 pass. Q1 to Q3 are fixed. Q4 and Q5 are fixed. Q6 has its lesson. No high or medium finding is open in this report. The new report `2026-12-17-rev01-followups.md` has its own finding (Q1 there, medium).

Counts on `15f8245`: `bun run --cwd apps/api test` `2568 pass, 31 skip, 0 fail` (2599 tests, 152 files); `bun run --cwd apps/api gate` exit 0 (conventions `0 error, 0 warn`, arch 15 pass, `tsc` clean); `test:migration` `165 pass, 0 fail`.

Sign-off after the re-test: pending (Mikael Aditya N). The user signs. The boxes above stay unticked.
