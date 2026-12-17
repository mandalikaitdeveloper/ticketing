# QA: foundation-modules

Date: 2026-12-18 · Branch: `docs/qa-foundation-modules` · Plan: [2026-12-18-foundation-modules-qa](../plans/2026-12-18-foundation-modules-qa.md)
Modules: `activity-log`, `integration-client` (with the integration API auth), `dashboard` (greeting page, home redirect). These modules have no folder in `docs/modules/`. The rules come from the code and from [rbac](../modules/rbac/README.md) BR12, AC16, AC24 and [navigation](../modules/navigation.md) → Home page.
Head commit: `d6a79c1` (last code commit; only docs commits follow it) · Team mode: team · QA holder: Mikael (holds SA, ARC, BE, FE, QA)
Result: PASS (automated rows; no manual browser run) · Sign-off: Mikael Aditya N, 2026-12-18 (delegated: the user authorized the orchestrator on 2026-12-18 to finish and merge all Ticketing work without confirmation; QA final review APPROVED on `1ec4468`)

## Environment

- API: none (tests call `app.request`) · Web: none (Vitest with jsdom) · Database: `ticketing_a148p_be_test`, `REDIS_DB` 8 (never the production database)
- Accounts per role: fixtures only (`createSessionToken`, `makeSession`); no password or token in this report
- Tools: `bun test --serial` (API), Vitest 5 (`test:logic`, `test:ui`). Output files: `/tmp/t6/*.txt`
- Env check: `env | grep -E '^(DATABASE_URL|REDIS_DB)='` printed nothing before the runs.

Test runs on base `8f36c97`, then on the final test files (exact results):

| Run | Command | Result |
|---|---|---|
| API, three modules | `bun run --cwd apps/api test src/test/activity-log src/test/integration-client src/test/integration` | 91 pass, 0 fail, 13 files |
| API, new tests | `bun run --cwd apps/api test src/test/integration-client/integration-client.audit.test.ts src/test/activity-log/list-filters.test.ts` | 6 pass, 0 fail |
| Web logic | `bun run --cwd apps/web test:logic src/test/activity-log src/test/integration-client src/test/dashboard src/test/auth/home-page.test.ts src/test/layout/sidebar.permissions.test.ts` | 14 files, 83 pass |
| Web logic, menu hook | `bun run --cwd apps/web test:logic src/test/layout/use.navigation.test.tsx` | 1 file, 16 pass |
| Web UI | `bun run --cwd apps/web test:ui src/test/activity-log src/test/integration-client src/test/dashboard src/test/layout/sidebar-nav.test.tsx` | 8 files, 32 pass |
| Web UI, new tests | `bun run --cwd apps/web test:ui src/test/activity-log/clean-dialog.test.tsx src/test/integration-client/integration-client-detail-manage.test.tsx` | 2 files, 11 pass |
| API gate | `bun run --cwd apps/api gate` | exit 0 (22 arch tests pass, `tsc` clean) |
| Web gate | `bun run --cwd apps/web gate` | exit 0 (118 files, 778 tests pass) |

## Black box

Method (orchestrator decision under the user's AFK instruction, 2026-12-18, reversible): the user is away, so no manual run in the web app took place. Each case runs as an automated test through `app.request` (API) or Vitest with jsdom (web), the same method as [dashboard-entry-d4](2026-12-18-dashboard-entry-d4.md). A manual browser run stays open for the sign-off; the orchestrator may add one before the sign-off.

No `ACn` rows exist for these modules. The "AC" column says `n/a`, except for the dashboard. One row per endpoint or screen behavior. Test files are under `apps/api/src/test/` (API) or `apps/web/src/test/` (web).

### Activity log (`/api/app/activity-logs`, screen `/activity-log`)

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | n/a | main | `GET /` with `ticketing:activity-log:read` | 200, paginated `items`, `total`, `page`, `take` | as expected | PASS | `activity-log/route.test.ts` → "200 returns paginated shape"; `service.test.ts` → "paginates with page/take and reports total" |
| BB2 | n/a | main | Filter by `activity` | Only that activity, newest first | as expected | PASS | `service.test.ts` → "filters by activity and returns newest first" |
| BB3 | n/a | main | Filter by `search` (description), `email`, `date_from` | Case-insensitive contains; inclusive lower bound | as expected | PASS | `list-filters.test.ts` (new, GAP Q1) → 4 tests |
| BB4 | n/a | boundary | `date_to` equals the next day 00:00 | The next-day row is excluded | as expected | PASS | `service.test.ts` → "date_to is an exclusive next-day boundary" |
| BB5 | n/a | boundary | Rows with the same `created_at` | Order by `id` desc; pages do not overlap | as expected | PASS | `service.test.ts` → "rows with the same created_at come back by id descending, and pages do not overlap" |
| BB6 | n/a | negative | `take` over the maximum (500); unknown activity; `olderThan` with days below 1; unknown mode | 422 | as expected | PASS | `route.test.ts` → "422 on take over 500", "422 on invalid mode"; `schema.test.ts` (8 tests); web `activity-log.schema.test.ts` |
| BB7 | n/a | main | `POST /clean` with `ticketing:activity-log:clean` | 202 and a `jobId`; one job queued | as expected | PASS | `route.test.ts` → "202 enqueues and returns jobId" |
| BB8 | n/a | negative | `POST /clean` while the lock is held | 409; no second job | as expected | PASS | `route.test.ts` → "409 when a clean is already running (lock held)"; `service.test.ts` → "a second enqueue while the lock is held is 409 and adds no job" |
| BB9 | n/a | main | `GET /clean/:jobId` for a known job, then an unknown job | 200 with `status` and `deleted`; 404 | as expected | PASS | `route.test.ts` → "200 returns status and deleted count for known job", "404 for unknown job" |
| BB10 | n/a | permission | Each of the 3 routes without a token, then with the wrong key | 401, then 403; the queue is not read | as expected | PASS | `route.test.ts` (401 and 403 tests of each route); `permissions.test.ts`; `legacy-permission.test.ts` → a `drp:` key gets 403 |
| BB11 | n/a | main | The job deletes old rows, or wipes the table | `olderThan` keeps newer rows; `all` and `wipe` empty the table; one CLEAN row is written | as expected | PASS | `processor.test.ts` → "clean/olderThan deletes old rows and writes one CLEAN audit log", "wipe truncates everything and writes a system CLEAN log"; `service.test.ts` → `pruneActivityLogs`, `wipeAllActivityLogs` |
| BB12 | n/a | main | Open the screen with the read key; with the clean key; while loading | Title and rows, no clean action; clean action shows; skeleton | as expected | PASS | web `activity-log-page.test.tsx` (3 tests) |
| BB13 | n/a | main | Filter bar: activity and date range use combobox controls; search text debounces; an inverted date range sends no query | as expected | as expected | PASS | web `activity-log-filter-bar.test.tsx`; `use.activity-log.test.tsx` (2 tests); `activity-log-page.test.ts` |
| BB14 | n/a | main | Clean dialog: default `olderThan` 30 days; a day preset; `all` needs "HAPUS SEMUA" | Body `{olderThan,30}`, `{olderThan,90}`, `{all}`; mismatch shows "Konfirmasi tidak cocok" and sends nothing | as expected | PASS | web `clean-dialog.test.tsx` (new, GAP Q2) → tests 1 to 3 |
| BB15 | n/a | state | Clean dialog while the job runs, and after it completes | Progress text, Batal disabled; then the deleted count and Tutup closes | as expected | PASS | web `clean-dialog.test.tsx` → tests 4 and 5 |
| BB16 | n/a | main | Web service calls | `GET /activity-logs` with filters, `POST /activity-logs/clean`, `GET /activity-logs/clean/:jobId` | as expected | PASS | web `activity-log.service.test.ts` (5 tests) |

### Integration client (`/api/app/integration-clients`, screens `/integration-client`)

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB17 | n/a | main | Create a client | 201; blank domain becomes `null`; status `ACTIVE` | as expected | PASS | `integration-client.service.test.ts` → "create trims blank domain to null and duplicate code is 400"; `integration-client.routes.test.ts` → "full admin round trip" |
| BB18 | n/a | negative | Create with a used code; invalid body; unknown code on read or key create | 400; 422; 404 | as expected | PASS | `service.test.ts` (same test); `routes.test.ts` → "validation errors are 422 and unknown client is 404" |
| BB19 | n/a | main | List with `search` and `status`; clients with the same name | Search on code and name; order by name then code; pages do not overlap | as expected | PASS | `service.test.ts` → "clients with the same name are listed by code, so pages do not overlap (A10)"; `integration-client-list.test.tsx` |
| BB20 | n/a | main | Update with a body that holds `code` | 200; the code does not change | as expected | PASS | `routes.test.ts` → "full admin round trip" (PUT with `code: "hijack"`) |
| BB21 | n/a | main | Suspend, then activate | 200; status changes; the auth generation bumps; a failure does not bump it | as expected | PASS | `service.test.ts` → "update and status changes bump the auth generation; failures do not", "setStatus on an unknown client is 404 and does not bump the auth generation (A11)" |
| BB22 | n/a | main | Create a key | 201; the plaintext key shows once; `Cache-Control: no-store`; detail never shows it | as expected | PASS | `routes.test.ts` → "full admin round trip; plaintext key only in the create response"; `service.test.ts` → "createKey returns plaintext once, stores only the hash, and caps active keys at 2" |
| BB23 | n/a | boundary | Create a third active key; two parallel creates; an expired key | 409 `INTEGRATION_KEY_LIMIT`; the cap holds; an expired key does not count | as expected | PASS | `service.test.ts` → "concurrent key creation cannot exceed the cap", "expired keys do not count toward the cap" |
| BB24 | n/a | main | Revoke a key; revoke it again | 200 and status `REVOKED`; the second call is 409 `INTEGRATION_KEY_REVOKED` | as expected | PASS | `service.test.ts` → "revoke marks the key, bumps the auth generation, and a second revoke is 409" |
| BB25 | n/a | permission | Each of the 8 routes without a token; with no key; with the read key only; with another module's key | 401; 403 (writes need `manage`, reads need `read`) | as expected | PASS | `routes.test.ts` → table `$name: 401 without a token ...` (all 8 routes), "read needs ticketing:integration:read; writes need manage", "a token with only ticketing:activity-log:read gets 403 on create and writes no row (plan AC17)" |
| BB26 | n/a | main | Integration API: valid key | Client context set; one usage write per minute | as expected | PASS | `integration-auth.test.ts` → "valid key sets the client context ...", "usage is recorded at most once per minute", "usage throttle failing on Redis is swallowed and skips the update (review S2)" |
| BB27 | n/a | negative | Missing, malformed, unknown, revoked, expired key; wrong prefix; suspended client | One 401 body for all; the suspended client gets 403 | as expected | PASS | `integration-auth.test.ts` → "missing, malformed, unknown, revoked and expired keys share one 401 body", "a key whose prefix does not match its hash is rejected", "suspended client is 403", "expiry is checked at request time even while the registry is warm" |
| BB28 | n/a | main | Revoke, suspend, or scope removal on a cached key | The next request is refused | as expected | PASS | `routes.test.ts` → "revoke, suspend and scope removal cut off a cached key on the next request"; `integration-auth.test.ts` → "generation counter (F2)" (2 tests) |
| BB29 | n/a | permission | Integration scope check | 403 `INTEGRATION_FORBIDDEN_SCOPE` for a missing scope or an empty list | as expected | PASS | `integration-scope.test.ts` (`requireScope`, `requireAnyScope`, 5 tests); `integration-routes.test.ts` → 3 tests |
| BB30 | n/a | negative | Fake keys from one IP | The IP bucket fills; a valid key from the same IP is still served | as expected | PASS | `integration-auth.test.ts` → "global limiter skip (R2-F1/F3/F4)" (2 tests) |
| BB31 | n/a | main | List, detail, form dialog, key dialog (web) | Reader sees rows and no create action; manage sees create; skeleton while loading; the form keeps typed text on refetch; Simpan sends an empty scope list; a pending key request cannot be dismissed | as expected | PASS | web `integration-client-list.test.tsx` (3), `integration-client-form-dialog.test.tsx` (4), `api-key-create-dialog.test.tsx` (2), `integration-client-detail.test.tsx` (1), `integration-client.form.test.ts` (5) |
| BB32 | n/a | permission | Detail with the manage key (web) | Ubah, Tangguhkan, and Buat API Key show; a suspended client shows Aktifkan; Buat API Key is disabled at 2 active keys; Revoke asks for confirmation, then calls the action with code and prefix; a reader sees none of Ubah, Tangguhkan, Aktifkan, Buat API Key, and Revoke | as expected | PASS | web `integration-client-detail-manage.test.tsx` (new, GAP Q3) (5 tests) |
| BB32a | n/a | state | Detail while the client is not loaded (web) | A loading status "Memuat client…"; no action button | as expected | PASS | web `integration-client-detail-manage.test.tsx` → "while the client is not loaded, the page shows a loading status and no action" |
| BB33 | n/a | main | The secret never enters the web cache | The create key mutation does not write the secret into the query cache; reset clears it | as expected | PASS | web `use.integration-client.test.tsx` (3 tests) |
| BB34 | n/a | main | Web service and query keys | Calls `/integration-clients` and its sub-resources | as expected | PASS | web `integration-client.service.test.ts` (3), `integration-client.queries.test.ts` (1) |

### Dashboard

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB35 | rbac AC24 (BR12) | main | Open the greeting page | Label "Ringkasan", heading "Dashboard", "Selamat datang di Ticketing · per <date>"; no role line; no API call | as expected | PASS | web `dashboard.test.tsx` (3 tests) |
| BB36 | rbac AC16 (BR12) | main | `/` with `ticket:read-all`, `read-assigned`, `read-own` | Redirect to `/ticket/assignment`, `/ticket/worklist`, `/ticket`; the first matching row wins | as expected | PASS | web `home-redirect.test.ts` (3 tests); `home-page.test.ts` → 3 `homeFor` tests |
| BB37 | rbac AC24 | main | `/` with another `ticketing:` key, or `is_system` without a key | The greeting page | as expected | PASS | `home-redirect.test.ts` → "shows the dashboard for another Ticketing key", "shows the dashboard for is_system without a key"; `home-page.test.ts` (2 tests) |
| BB38 | rbac AC17 | negative | A person with no `ticketing:` key; a key outside the prefix | Akses Ditolak (kind `denied`) | as expected | PASS | `home-page.test.ts` → "denies a person without a Ticketing key (AC17)", "ignores a key outside the Ticketing prefix" |
| BB39 | navigation → Home page | state | `/` before `/me` loads | A loading state; no redirect | as expected | PASS | `home-redirect.test.ts` → "shows a loading state, without a redirect, while /me is not loaded" |
| BB40 | rbac AC24 (D4) | main | Sidebar entry "Dashboard" | Hidden when the home page is a ticket page or denied; shown for the greeting page and first in the menu | as expected | PASS | `sidebar.permissions.test.ts` → 6 tests of "home gate of the entry Dashboard"; `sidebar-nav.test.tsx` → 3 tests; `use.navigation.test.tsx` (16 tests). Full D4 record: [dashboard-entry-d4](2026-12-18-dashboard-entry-d4.md) |
| BB41 | n/a | main | Sidebar entries "Integrasi API" and "Log Aktivitas" | Show only with `integration:read` and `activity-log:read` | as expected | PASS | `sidebar.permissions.test.ts` → "shows Integrasi API only for ticketing:integration:read", "shows Log Aktivitas only for ticketing:activity-log:read"; `sidebar-nav.test.tsx` → "shows Dashboard, Integrasi API, and Log Aktivitas for a user with both keys (AC7)" |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | permission keys | `activity-log.route.ts:20,27,34` | `read` guards the list; `clean` guards the enqueue and the status read | `activity-log/route.test.ts` (403 per route, "403 for a token without ticketing:activity-log:clean, and the queue is not read") | PASS | The route table of the keys: `GET /` read; `POST /clean`, `GET /clean/:jobId` clean |
| WB2 | permission keys | `integration-client.route.ts:17-24` | `read` guards `GET /` and `GET /:code`; `manage` guards the 6 writes | `routes.test.ts` table of 401 and 403 per route (A04) | PASS | |
| WB3 | permission keys | `packages/shared/src/rbac/permissions.ts:40-43` | The four keys are registered; the legacy `drp:` and `activity_log:` forms are not valid | `activity-log/permissions.test.ts`; `legacy-permission.test.ts` | PASS | |
| WB4 | S02 audit | `activity-log.controller.ts:23` | `CLEAN` row on the enqueue, with the session email | `route.test.ts` → "202 enqueues and returns jobId" (reads the CLEAN row) | PASS | The worker writes the second CLEAN row with the deleted count (`processor.test.ts`) |
| WB5 | S02 audit | `integration-client.controller.ts:27,35,42,49,58,67` | One row per mutation: CREATE client, UPDATE client, suspend, activate, CREATE key, revoke; none on a failed call | `routes.test.ts` → "create ... writes one CREATE row with the session email (plan AC5)", "a token with only ticketing:activity-log:read gets 403 on create and writes no row (plan AC17)"; `integration-client.audit.test.ts` (new, GAP Q4) → both tests | PASS | The `update` row is read by `routes.test.ts` → "full admin round trip" (3 or more rows) |
| WB6 | job lock | `activity-log.service.ts:21,28,31`; `activity-log.queue.ts:41,52` | Lock taken; released only when `queue.add` fails; a stale owner cannot release or renew | `cleanup-lock.test.ts` (3 tests); `service.test.ts` → "enqueues a clean job with 3 attempts and exponential backoff, and keeps the lock", "when the queue refuses the job, the lock is released and the error is rethrown" | PASS | |
| WB7 | job retry (PR #170) | `activity-log.processor.ts:53-66`; `activity-log.queue.ts:37`; `worker.ts:57` | A successful run releases the lock; a failed attempt keeps it; `isFinalAttempt` decides the release in the worker | `processor.test.ts` → "a successful clean releases its lock", "a failed attempt keeps the lock, so a retry cannot overlap with a new clean request", "isFinalAttempt is true only when no attempt is left" | PASS | The `failed` event handler of `worker.ts:57` has no direct test (finding Q5, low) |
| WB8 | job retry | `activity-log.service.ts:28`; `activity-log.processor.ts:78` | `clean` and `wipe` use 3 attempts, exponential backoff of 60 000 ms | `service.test.ts` → "enqueues a clean job with 3 attempts and exponential backoff ..."; `schedule.test.ts` → "J05: the wipe scheduler retries 3 times with exponential backoff (A06)" | PASS | |
| WB9 | job limits | `activity-log.processor.ts:84-89` | One job at a time; a 10 minute lock | `schedule.test.ts` → "C05: the worker runs one job at a time and holds the lock for 10 minutes (A07)" | PASS | |
| WB10 | input | `activity-log.processor.ts:19-22,43` | The job payload is parsed before any delete | `processor.test.ts` → "rejects malformed clean payload before deleting" | PASS | |
| WB11 | key storage | `integration-key.ts:11,17-20`; `integration-client.service.ts:171` | The key is `erp_<prefix>_<secret>`; the table stores the SHA-256 hash and the prefix, never the plaintext | `service.test.ts` → "createKey returns plaintext once, stores only the hash ..." (`key_hash` does not contain the key) | PASS | The `key_hash` column is `Char(64)` and unique (`schema.prisma:62`) |
| WB12 | no secret in responses | `integration-client.service.ts:24-31`, `controller.ts:60` | `CLIENT_INCLUDE` does not select `key_hash`; the plaintext is only in the create response, with `no-store` | `routes.test.ts` → "full admin round trip ..." (detail text has no key and no hash; header `no-store`); `service.test.ts` (detail JSON has no hash) | PASS | |
| WB13 | no secret in logs | `integration-client.controller.ts:57`; `logger.ts:5` | The activity log keeps the prefix only; the winston redactor masks `key`, `api_key`, `authorization`, `hash` | `routes.test.ts` → "full admin round trip ..." (log rows have no key and no hash); `integration-client.audit.test.ts` → first test | PASS | The logger redactor has its own tests outside this report |
| WB14 | integrity | `integration-client.service.ts:159-168` | `SELECT ... FOR UPDATE` serializes key creation; the cap is 2 active keys | `service.test.ts` → "concurrent key creation cannot exceed the cap" | PASS | |
| WB15 | integrity | `integration-client.service.ts:195-217` | Revoke is atomic: `updateMany` with `revoked_at: null`; a lost race is 409 | `service.test.ts` → "revoke marks the key, bumps the auth generation, and a second revoke is 409" | PASS | |
| WB16 | cache | `integration-client.service.ts:132,147,177,217`; `integration-auth.service.ts:16-33` | Each write bumps the generation after the commit; a late registry write under the old generation is ignored | `integration-auth.test.ts` → "a registry written late under the old generation is ignored after revoke", "a key created after the registry was built works as soon as the generation is bumped" | PASS | |
| WB17 | error path | `integration-client.service.ts:100-103,113-116,129-135,142-150` | P2002 on `code` gives 400; P2025 gives 404 | `service.test.ts` → "create trims blank domain to null and duplicate code is 400", "setStatus on an unknown client is 404 ..." | PASS | |
| WB18 | home rule | `apps/web/src/features/auth/home-page.ts` (`homeFor`); `apps/web/src/app/(application)/index.tsx` | First matching row of the Home page table; `is_system` without a ticket key gets the greeting page | `home-page.test.ts` (7 tests); `home-redirect.test.ts` (6 tests) | PASS | |
| WB19 | rate limit | `integration.routes.ts:10-18` | The limit is per client, after auth | `integration-routes.test.ts` → "serves a request with a valid API key through the per-client rate limit" | PASS | The 429 path of this limiter is not tested here (finding Q6, low) |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be (activity-log, integration-client service, worker, integration-auth middleware) | `docs/reviews/2026-12-18-audit-148-platform-security.md` | 0 (F1 medium, fixed in code review round 1) | PASS |
| be and fe (rename of the foundation, covers the same code paths) | `docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md`, `docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md` | 0 | PASS |
| fe (greeting page and sidebar entry) | `docs/reviews/2026-12-18-dashboard-entry-d4-security.md` | 0 | PASS |

No `*-security.md` file is named for the FE screens of the activity log and of the integration client. The two rename records are the latest FE evidence that names these modules.

This branch adds four test files and no product code. A new security review file is not needed.

CODE review (another model family): the build of PR #170 has `docs/reviews/2026-12-18-audit-148-platform-code-r1.md` and `...-r2.md`. The review of the four new test files and of this report is in the QA final review record `docs/reviews/2026-12-18-foundation-modules-qa-r1.md` (round 1: REVISE, two medium findings fixed in `d6a79c1`); rounds 2 to 4 are recorded in `docs/reviews/2026-12-18-foundation-modules-qa-r2.md` (round 4: APPROVED).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB3 | GAP: no test for the `search`, `email`, and `date_from` filters of the list. The screen offers all three. | QA (test-only) | fixed in `4f1589f` (`list-filters.test.ts`) |
| Q2 | medium | BB14, BB15 | GAP: no test for the clean dialog. The dialog starts a permanent delete, and the "HAPUS SEMUA" check lives only in the form. | QA (test-only) | fixed in `4f1589f` (`clean-dialog.test.tsx`) |
| Q3 | medium | BB32 | GAP: no test for the manage actions of the client detail (suspend, activate, revoke, key cap). | QA (test-only) | fixed in `4f1589f`, `d6a79c1` (`integration-client-detail-manage.test.tsx`) |
| Q4 | medium | WB5 | GAP: only 3 of 6 mutations of the integration client had a test of their activity log row. Suspend, activate, and revoke had none. | QA (test-only) | fixed in `4f1589f` (`integration-client.audit.test.ts`) |
| Q5 | low | WB7 | The `failed` event handler in `worker.ts:57` has no direct test. Its decision (`isFinalAttempt`) has one. | BE | open, accepted as low |
| Q6 | low | WB19 | No test drives the per-client integration limiter to 429. | BE | open, accepted as low |
| Q7 | low | BB6 | The title of `schema.test.ts` → "Query rejects take over 100" does not match the limit of 500 in the schema. The assertion (999 fails) is correct. | BE | open, accepted as low |
| Q8 | low | BB1 to BB41 | The modules have no module docs and no AC rows. QA derived the rows from the code. A later SA task can write the AC rows. | SA | open, accepted as low |

Process note for Q1 to Q4: the new tests check behavior that already exists. They passed on the first run, so no RED on an assertion was possible (L194). Two assertions of the web tests failed first because of a test error (a duplicate "Tutup" button, and the key text with its `erp_` and `_…` frame). Both were fixed in the test.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-18 (delegated: the user authorized the orchestrator on 2026-12-18 to finish and merge all Ticketing work without confirmation; QA final review APPROVED on `1ec4468`)
