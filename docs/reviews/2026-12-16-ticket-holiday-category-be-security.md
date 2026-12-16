# Security review: ticket-holiday-category, BE track (S8)

Scope: apps/api (modules `holiday/` and `category/`, `ticket/ticket.service.ts` suggestion only, `lib/working-time.ts`, `lib/calendar-date.ts`, `app.routes.ts` mounts)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: a55e732 (S5 + S3 merge at launch). Tasks: T7 to T13 (commits 83d445b, 479198f, b6f8878, ed6bac5, 6baa9a3, f8d6b9b, 51ec6a4) and the fix commit of finding F1 (669f1f2).
Findings: no high. One medium finding fixed (F1: a control character or NUL byte in a holiday or category name: a log line could be forged, and a NUL byte gave a 500). Four low or note findings accepted (F2 to F5).
Remediation: F1 fixed test-first (8 RED cases, then green): the services refuse a control character in a name with 422 on `name`. F2 to F5 need no code, with the reasons below.
Re-review: nine routes re-listed after the fix (4 in `holiday.route.ts`, 5 in `category.route.ts`; every registration names `requirePerm(` and `requireRole("it_admin")`). Affected tests after the fix are in the final report of the track (`src/test/holiday`, `category`, `ticket`, `lib`, `middleware`, `department`, `setup.reset`). The scan `bun run check:security` is recorded in the same report after the last commit.
Status: PASS

## Routes reviewed: 9

Every registration names its guards itself: the BSEC001 scan reads each registration for the text `requirePerm(` (lesson of S2 F6). All nine run the IT Admin gate of S5: `authenticate` (mount), `requirePerm(ticketing:role:it-admin)`, `requireRole("it_admin")`, then `bodyLimit` (routes with a body), `validate(...)`, the handler.

| Route | Gate | Tests |
|---|---|---|
| `GET /api/app/holidays` | IT Admin gate, `validate("query")` | 401, 403 ×3 roles, 200 for the IT Admin and Z, 422 ×4 (`year`) |
| `POST /api/app/holidays` | IT Admin gate, `bodyLimit`, `validate("json")` | 401, 403, 201, 409, 413, 422 ×13 (range, name, date, window, unknown key, control characters) |
| `PATCH /api/app/holidays/:date` | IT Admin gate, `bodyLimit`, `validate("param")`, `validate("json")` | 401, 403 (before the lookup), 200, 404, 413, 422 ×8 |
| `DELETE /api/app/holidays/:date` | IT Admin gate, `validate("param")` | 401, 403, 200, 404, 422 ×3 |
| `GET /api/app/categories` | IT Admin gate | 401, 403 ×3, 200 for the IT Admin and Z |
| `POST /api/app/categories` | IT Admin gate, `bodyLimit`, `validate("json")` | 401, 403, 201, 409 ×2, 413, 422 ×11 |
| `PATCH /api/app/categories/:id` | IT Admin gate, `bodyLimit`, `validate("param")`, `validate("json")` | 401, 403, 200, 404, 409, 413, 422 ×11 |
| `POST /api/app/categories/:id/deactivate` | IT Admin gate, `validate("param")` | 401, 403, 200, 404, 409, 422 |
| `POST /api/app/categories/:id/activate` | IT Admin gate, `validate("param")` | 401, 403, 200, 404, 422 |

Also read: `GET /api/app/tickets/:number/target-suggestion` (S5 route, unchanged gate; only the service calculation changed). `GET /api/app/tickets/categories` (S2 route) is unchanged and a test proves that a Requester still gets 200 on it. No route deletes a holiday in bulk or a category (BR10, AC19: `DELETE /categories/:id` gives 404). The two modules have no self-service exception and no SSO protocol route.

## Business rules without a test (step 0)

None open for the BE track. Map: holiday BR1/AB1 (`holiday.route.test.ts` gate cases), BR2 and BR4 (`holiday.service.test.ts` AC7, AC8 with a parallel add), BR3 (AC3, AC4, AC5, AC6 service and route), BR5 (AC9, AB5), BR6 (AC10 with a fixed `now`, the window follows Asia/Jakarta), BR7 (a Saturday is saved, AC11), BR8 (AC12, AB3), BR9 (AC13), BR10 and BR11 (`ticket.suggestion.service.test.ts` AC14 to AC19, the 400-day guard), BR13 (AC21, AC22), BR14 (AC23); the zone shift AB6 (`calendar-date.test.ts` under `TZ=America/Los_Angeles`, route 422 for a timestamp). Category BR1/AB1, BR2 to BR4 (AC3, AC4, the 999 case, AC10), BR5 (AC8, AC9), BR6 (AC13, AC14 with a held-lock race), BR7 (AC11, AC12, AC15), BR8 (AC17 at 99 and 100 rows, a held-lock race), BR10 (AC19), AB2 (unknown keys and `is_active`), AB3, AB6. Web parts (the warning display, tabs, dialogs) are FE scope.

## Findings

### 🔴 Must fix
None.

### 🟡 Should fix
**F1 (medium, S26, L139, E04). A name accepts control characters. FIXED.** The shared schema trims a name and checks its length only. Two effects followed. (a) A newline inside a name went into the description of the activity log row (`Tambah hari libur …: <name>`), so one request could forge a second log line. (b) A NUL byte (`\u0000`) in a name made Postgres refuse the insert, and the route answered an unhandled 500 (a data-dependent server error on user input, E04). Risk: forged audit text by an IT Admin, and a request that logs a 500 error with a stack. Fix: `holiday.service.ts` and `category.service.ts` refuse any character of `[\u0000-\u001f\u007f]` in a name with 422 on `name` (add, rename, update). I cannot change the shared schema (the contract belongs to `ARC`), so the guard stays in the service and the recommendation for the shared schema is in the final report. Proof: eight RED cases in `holiday.route.test.ts` and `category.route.test.ts` (newline, NUL, tab, DEL; for the add and for the rename or update; nothing saved and no log row), green after the fix. The first fix I tried (replace the characters in the log text only) was dropped: it did not close the NUL 500.

### Accepted
**F2 (low, S13). The CHECK `holidays_name_not_blank` trims spaces only.** `btrim` does not trim a tab, so the CHECK alone would accept a name of one tab. The shared schema trims tabs and, after F1, the service refuses them, so no write path reaches the case. Proof: the migration test names the limit. Accepted: the CHECK is the contract of ARC.

**F3 (low, S26). A name of invisible characters (for example one zero-width space) passes the trim.** It looks blank on the screen. It carries no control character, so it cannot forge a log line or crash a write. The IT Admin can rename or delete it. Accepted.

**F4 (note, S14, S17). A rename and a delete have no version or reason.** The last write wins for a rename (flow.md → Rename). A delete of a holiday does not move a stored target (BR10) and the activity log keeps the actor, the date, and the name. The README accepts this. Accepted.

**F5 (note, S09). One holiday list and one category list for the deployment.** The change adds no organization boundary and claims no isolation. The open decision S09 stays open. Accepted.

## Coverage (owasp.md)
- Idempotency: not found: no request posts stock, money, or a document. An add of a holiday repeats as a 409 on the date (the primary key is the natural key, `api.md` → no `idempotency_key`); a repeat of a category add gives 409 on the name. Deactivate, activate, and a no-op rename answer 200 with no write (A2).
- Race conditions: found and tested. Holiday add: two parallel adds give one success and one 409 (the primary key plus the P2002 catch, D13, D14; two overlapping ranges save one request only). Category add and deactivate: `pg_advisory_xact_lock` with the named key `CATEGORY_SET_LOCK_KEY` inside one transaction. The race tests hold the lock in the test, start the calls, wait until they queue in `pg_locks`, and release it. A mutation that removes the lock fails both tests (checked). Rename and activate take no lock because they can break no set rule (the name index guards the name).
- N+1: not found: the holiday list is two bounded reads (rows of one year, one grouped count); an add is one read and one `createMany`; the proposal reads holidays once for 400 days (`findMany` inside `Promise.all`, no loop). The only loops are fixed counts (14 dates, a test seed).
- A01 Access control / API1 / API5 / API7: nine routes with `requirePerm` + `requireRole`; the role check runs before any lookup (AB1, tested with an unknown date and an unknown id). The actor comes from the session in `logActivity`. No object belongs to a person, so no IDOR exists (S05 n/a). `is_system` without a role key passes as IT Admin (BR1, tested).
- A02 Misconfiguration / API8: no new variable, no CORS or header change, no new dependency.
- A03 Supply chain: n/a, `package.json` and `bun.lock` unchanged (no `bun audit` run needed).
- A04 Cryptography: n/a, no secret, token, or hash is written by this change.
- A05 Injection: raw SQL appears in two places and both are tagged templates: the grouped holiday count (`Prisma.sql` with bound date strings) and the advisory lock (`${key}::bigint`). No `$queryRawUnsafe`. User text reaches the database as bound values only. F1 closes the control-character case.
- A06 Insecure design / API6: the set rules (at most 100 categories, one active) have a lock and a parallel test; the database holds the range CHECKs (`categories_sort_order_range`, `holidays_name_not_blank`). The range of an add is capped at 14 dates in the shared schema and again in the service (AB2). The year window is set by the server clock in Asia/Jakarta (ADR 0017).
- A07 Authentication / API2: n/a for this change, `authenticate` at the mount is unchanged. A credential of another kind is 401 as in the other `/api/app/*` routes.
- A08 Data integrity: a holiday date is a string on every layer; the Prisma `date` maps with UTC parts only, and `calendar-date.test.ts` runs under `TZ=America/Los_Angeles` (AB6). A change of the list moves no stored target (BR10, AC14 tested). The proposal answers `suggested_at: null` when the guard stops the search, with a warning in the log, instead of a 500 (ADR 0017 decision 4, tested with 400 days of holidays).
- A09 Logging and alerting: every write handler calls `logActivity` after the service succeeds (CREATE, UPDATE, DELETE; no row for a no-op or a refused request, tested). After F1 a description holds no control character. The warning of the guard exhaustion goes to winston with the values as metadata (S26).
- A10 Exceptional conditions: a P2002 maps to 409, a P2025 to 404 (`prisma-errors.ts`); the tests check that a NUL byte gives 422, not 500 (F1). No hand-thrown 500 (E04).
- API3 Object properties: every request schema is strict (unknown keys, `is_active` in a PATCH, `date` in a rename, give 422, tested). Answers are mapped DTOs without `created_at` and `updated_at`.
- API4 Resource consumption: `bodyLimit` 32 KiB on POST and PATCH (413 tested); a name has a maximum of 100 characters; a range has a maximum of 14 dates; the list reads at most 366 rows, the category list at most 100; the holiday read of the proposal is bounded to 401 rows; the global rate limiter and the 60 s timeout stay. No new unbounded query.
- API9 Inventory: nine routes in `api.md` of both modules; no debug or test route. The Postman collection belongs to `ARC` (T23).
- API10 Third-party APIs: n/a, no outbound call.

## ✅ Checked, no issue
- Authorization: 9 routes gated with 401 and 403 tests (the 403 tokens have `is_system: false`); the S2 options read keeps its gate and a Requester still reads it.
- SQL and N+1: tagged templates only; no `await` in a loop over rows in the services.
- Input: strict shared schemas; the service re-checks the year window, the range, and the name (F1).
- Fraud and integrity (S10 to S19, D12 to D14): the server sets the order number and the window; a stale check does not apply (no version on these tables); the invariants have a constraint or a lock (D13, D14); race tests exist (T07).
- Organization scope (S09): no boundary added, no isolation claimed.

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| `POST /holidays` | ok (unknown keys 422, AB3) | ok (409 on the date, parallel test AB4) | ok (403, AB1) | n/a (one list, S09) | ok (range over 14: 422, AB2; date outside the window: 422) | n/a | ok (markup stored as typed, AB5; control characters 422, F1) |
| `PATCH /holidays/:date` | ok (`date` in the body 422) | ok (same name: no write, no log) | ok (403 before 404) | n/a | n/a | n/a | ok (as above) |
| `DELETE /holidays/:date` | n/a | ok (second delete 404) | ok | n/a | n/a | ok (a past date may be deleted; no stored target moves, BR10) | n/a |
| `POST /categories` | ok (`is_active`, `id` 422, AB2) | ok (409 on the name) | ok | n/a | ok (order 0, 1000, 2.5: 422; 100 rows: 409, AB3) | n/a | ok (AB5, F1) |
| `PATCH /categories/:id` | ok (`is_active` 422) | ok (same values: no write) | ok | n/a | ok (order range) | n/a | ok (F1) |
| `POST /categories/:id/deactivate` | n/a | ok (no-op 200; parallel last-two test, AB4) | ok | n/a | n/a | n/a | n/a |
| `POST /categories/:id/activate` | n/a | ok (no-op 200) | ok | n/a | n/a | n/a | n/a |
