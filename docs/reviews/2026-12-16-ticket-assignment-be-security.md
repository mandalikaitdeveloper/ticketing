# Security review: ticket-assignment, BE track (S5)

Scope: apps/api (module `ticket/` with the sub-folder `target-default/`, `lib/working-time.ts`, `middleware/permission.ts` `requireRole`, `app.routes.ts` mount, `department/person/person.service.ts` read only)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 4171fa4 (S2 BE head). Tasks: T7 to T19 (commits a62ac50, 86225e3, c4f5933, 2221123, 11bdc45, 8f0b36d, cf28ab6, a90e2cf, 659c342, 52e4e5e, c3d7134, c276673, 451664d) and the fix commit of finding F1.
Findings: none high or medium. One low finding fixed (F1: a hand-thrown 500 for a missing default row). Five low or note findings accepted (F2 assignee key is the key held at the last login, F3 the queue search has no trigram index, F4 an IT Admin may act on a ticket that the same person requested, F5 reject reason and history keep typed text, F6 the target has no upper bound). AB9 is the accepted limit A8.
Remediation: F1 fixed test-first (3 RED cases, then green). F2 to F6 need no code, with the reasons below.
Re-review: routes re-listed after the F1 fix (16 routes in two route files, every registration names `requirePerm(` or `requireAnyPerm(`). Affected tests after the fix: 593 pass, 0 fail, in 23 files (`src/test/ticket`, `src/test/department/person`, `src/test/middleware`, `working-time`, `setup.reset`). `check:conventions` 0 error, `check:arch` pass, `typecheck:heap` clean, `apps/api build` exit 0. After commit 687bc54 the scan `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed `security-quality: PASS (59 changed files, 1 security scope(s))`. The scan base is 69203aa, so its diff includes the S1 and S2 commits until PRs #106 and #108 merge.
Status: PASS

## Routes reviewed: 16

Gates (api.md → Gates). Every registration names its guards itself: the BSEC001 scan reads each registration for the text `requirePerm(` or `requireAnyPerm(` (lesson of S2 F6).

| Route | Gate | Tests |
|---|---|---|
| `GET /api/app/tickets` | Requester gate (S2, unchanged) | 401, 403 for 6 roles |
| `POST /api/app/tickets` | Requester gate (S2) | 401, 403 for 6 roles |
| `PATCH /api/app/tickets/:number` | Requester gate (S2) + validator guard "no assignee" | 401, 403, 409 after an assignment (AC54), stale version wins (AC56) |
| `POST /api/app/tickets/:number/cancel` | Requester gate (S2) + validator guard | 401, 403, 409 after an assignment (AC55) |
| `GET /api/app/tickets/assignments` | IT Admin gate: `requirePerm(it-admin)`, `requireRole("it_admin")`, `validate("query")` | 401, 403 for 5 roles, 200 for the IT Admin and Z, 422 ×8 |
| `GET /api/app/tickets/categories` | Reader gate: `requireAnyPerm(requester, it-admin)`, `requireRole("requester", "it_admin")` | 401, 403 IT Staff, Eka, no role, lost key, 403 no person row, 200 IT Admin and Z |
| `GET /api/app/tickets/:number` | Reader gate, `validate("param")`; the service scopes by role | same as above, 404 for another person's ticket (Requester), 200 for the IT Admin, 404 for a missing number |
| `GET /api/app/tickets/:number/changes` | Reader gate, `validate("param")`, `validate("query")` | same as the detail |
| `GET /api/app/tickets/:number/target-suggestion` | IT Admin gate, `validate("param")`, `validate("query")` | 401, 403 ×5, 404, 422 ×3, 200 |
| `POST /api/app/tickets/:number/assign` | IT Admin gate, `bodyLimit`, `validate("param")`, `validate("json")` | 401, 403 ×5, 200, 409 ×2, 413, 422 ×8 |
| `POST /api/app/tickets/:number/reassign` | IT Admin gate, `bodyLimit`, `validate(...)` | 401, 403, 200, 409 ×2, 413, 422 |
| `POST /api/app/tickets/:number/reject` | IT Admin gate, `bodyLimit`, `validate(...)` | 401, 403, 200, 409, 413, 422 ×5 |
| `POST /api/app/tickets/:number/change-type` | IT Admin gate, `bodyLimit`, `validate(...)` | 401, 403, 200, no-op 200, 409, 413, 422 |
| `POST /api/app/tickets/:number/change-priority` | IT Admin gate, `bodyLimit`, `validate(...)` | 401, 403, 200, 409, 413, 422 |
| `GET /api/app/target-defaults` | IT Admin gate | 401, 403 ×3, 200 |
| `PUT /api/app/target-defaults` | IT Admin gate, `bodyLimit`, `validate("json")` | 401, 403 ×3 (no change), 200, 413, 422 ×7 (no change) |

Not in S5 and tested as 404 (AC62): `DELETE /:number`, `DELETE`, `PATCH`, or `POST` on an assignee path. No route removes an assignee or deletes a ticket (BR19). The module has no self-service exception and no SSO protocol route. `GET /api/app/persons` is the S1 route: S5 changed no line of its gate and no line of its mapper (the `open_tickets` count of S1 meets BR5 and the A7 rule as it is).

## Business rules without a test (step 0)

None open for the BE track. Map: BR1 (`permission.test.ts` several roles; `ticket.route.test.ts` gate cases for 6 roles and Z), BR2 (`ticket.queue.service.test.ts` scope, `ticket.read.service.test.ts` AC64), BR3 (queue views, AC5, AC6, A6, AC9), BR4 (`ticket.assign.service.test.ts` AC10, AC12, AC13; migration CHECK), BR5 (AC15, AC16, AC70, the agreement test with the S1 list), BR6 (shared schema; route AC17), BR7 (AC18, AB10; reassign and change-priority skip the check for an equal target), BR8 and BR9 (`working-time.test.ts` AC20 to AC26; `ticket.suggestion.service.test.ts`; the stored target is the one sent, AC22), BR10 (`target-default.service.test.ts` AC27 to AC29, `setup.reset.test.ts`, `ticket-assignment.migration.test.ts`), BR11 (`ticket.reject.service.test.ts` AC30 to AC34, AC63, AC67), BR12 (`ticket.reassign.service.test.ts` AC35 to AC39, AC71), BR13 (`ticket.reprioritize.service.test.ts` AC40 to AC43), BR14 (`ticket.reclassify.service.test.ts` AC44 to AC46), BR15 (held-lock races in all five write test files; stale version wins), BR16 (history row of each action; the current-name test AC53; `withFailingChangeInsert` AC52), BR17 (`ticket.change.service.test.ts` AC54, AC55, AC56, AC58; route AC54 to AC58), BR18 (`ticket.read.service.test.ts` AC61, detail answer), BR19 (migration CHECK and RESTRICT; AC62 404 tests), BR20 (as typed: AC63 in the reject service, read service, and route tests; the web shows it as text, FE scope), BR21 (`ticket.utils.test.ts`, all 9 rows × 7 statuses × 2 assignment values), BR22 (AC64, AB18), BR23 (AC4, AC69, AC70; `ticket.assign.service.test.ts`, `ticket.reject.service.test.ts`). The target mark, the open flags, and the web parts (BR20 display, BR24 later slices) are not S5 BE work.

## Findings

### 🔴 Must fix
None.

### 🟡 Should fix
**F1 (low, E04, S03). FIXED.** A missing row of `ticket_target_defaults` threw `AppError(…, 500, "TARGET_DEFAULT_MISSING")` in two services. The rule E04 says no hand-thrown 500. Worse, the `AppError` path of `errorHandler` renders the answer and logs nothing, so a data fault that needs an alert stayed silent. Risk: low (the table is never deleted, BR10, and the message holds no internal text), but the fault would not show in the logs. Fix: both services throw a plain `Error` with the priority named. `errorHandler` then logs it (`Unhandled Exception`) and answers its generic 500. Proof: three RED cases (`ticket.suggestion.service.test.ts`, `target-default.service.test.ts` read and save), green after the fix. The plan asked for "a server error and no invented value": both hold.

### Accepted
**F2 (low, S14, S1 A1). The assignee is a person who held the IT Staff key at the last login.** An ERP admin who removes the key does not stop an assignment until that person logs in again. This is the rule BR5 and the S1 picker list (S1 BR7). The agreement test proves that the list and the check give the same answer. Accepted: no live ERP lookup exists and the session ends at 12 h.

**F3 (low, S22). The queue search has no trigram index (N9).** `EXPLAIN (ANALYZE)` on 10,000 seeded tickets in the `_test` database (rolled back): the unassigned page 0.02 ms (primary key scan), the assigned page 0.19 ms (bitmap scan on `tickets_assignee_id_status_idx`), the title search with the status filter 1.3 ms (sequential scan), a search that matches nothing 1.3 ms. All are far below the 100 ms threshold of N9. The search is at most 100 characters and `take` at most 100. Accepted; no `pg_trgm` migration. The decision is valid for a service desk table; it must be re-measured if the table grows by two orders of magnitude.

**F4 (note, S14, A13). An IT Admin may act on a ticket that the same person requested.** A person with the Requester and IT Admin keys gets the role IT Admin (the highest key wins), so that person cannot create a ticket. A ticket created earlier, or by a person whose key changed, can be assigned or rejected by its own requester. The README assumption A13 accepts this. The history row names the actor, so the act is visible (S17). Accepted.

**F5 (note, S03, S17). The reject reason and a history row keep the text as typed.** The reason is stored as plain text and returned as typed (BR20). A script or a tag is data and is never executed on the server. The web shows it as text (FE scope, AB13). A password typed into a reason stays in the history, as in S2 F4. Accepted.

**F6 (note, A8, AB9). The target has no upper bound and a change has no cap.** The IT Admin can move a target again and again, or far into the future. Each change writes a history row with the actor, the old value, and the new value, so the act is visible (BR16). The README assumption A8 accepts it. The year of a request is four digits (the schema regex), so the value always fits `timestamp(3)`. Accepted.

### Found during the build, not by this review
- The S2 route test expected 403 for the IT Admin and Z on three reads. They are 200 under the reader gate (N6, plan T18). The test now splits the endpoints by gate. IT Staff and Eka keep 403 on every read.
- The detail answer of a reject must be read after the history row exists, because `reject_reason` comes from that row. The first draft returned null. The T15 test AC30 found it.

## Coverage (owasp.md)
- Idempotency: n/a. S5 adds no `idempotency_key` (flow.md → Idempotency, rule S11 covers a document, stock, or money post). An S5 action changes a ticket that carries a version. A replay of a success carries the old version and gets 409 `STALE_VERSION` with no second effect (AC50, AB6, tested in `ticket.assign.service.test.ts`).
- Race conditions: found and covered. Every S5 write takes `SELECT number FROM tickets WHERE number = $1 FOR UPDATE` in one transaction, then checks the version (409 `STALE_VERSION`), the validator (409), the staff (422), the target (422), then writes `version + 1` and one history row. `UNIQUE (ticket_number, version)` is the second guard. Tests: held-lock races in the assign, reassign, reject, change-type, and change-priority test files (two callers wait at the lock, one wins, one gets `STALE_VERSION`); a Requester edit against an assign (AC57); two parallel default saves leave one request's values (D14). Mutation proof: with `FOR UPDATE` removed from `lockTicketForAdmin`, 4 race tests failed; the guard is restored.
- N+1: not found. The queue runs one `findMany` and one `count` with the requester, department, and assignee in the same query (statement-count test, at most 6 statements for 12 rows). The history reads the assignee names of a page with one batched person read (test: the number of person reads is equal for 2 rows and 12 rows). The default save is three fixed writes in a fixed order, not a loop over rows. The proposal reads the ticket and one default row.
- A01 Access control / API1 / API5 / API7: not found. 16 routes, three gates (Requester, IT Admin, reader). `requireRole` closes the `is_system` and two-key bypass of `requirePerm` (Z, Eka): Z passes the IT Admin and reader gates only through its derived role, and gets 403 on the Requester gates (AC68). The reader scope is by role in the service: the Requester gets `requester_id = person` and 404 for another number with the same body as a missing number; the IT Admin reads any ticket (AB18). The actor is the session `sub`, never a body field; no person row gives 403 and writes no history row (AB15). The role check runs before the ticket lookup (AB1, tested with a missing number). Tenant: n/a (S09).
- A02 Misconfiguration / API8: not found. `bodyLimit` 32 KiB on the 6 POST routes and on `PUT /target-defaults`; no new CORS, header, or debug route.
- A03 Supply chain: n/a. No dependency changed (`bun audit` not run).
- A04 Cryptography: n/a. No secret, token, or hash is added.
- A05 Injection: not found. The raw queries are tagged templates with bound parameters (`FOR UPDATE`, the migration tests). The queue search is bound through Prisma with `\`, `%`, and `_` escaped (tests with `%`, `_`, quotes, and `'; --`). No dynamic sort column: the order is fixed per view. Activity descriptions hold the ticket number and the three default hours (integers) only, so no user text reaches a log line (L139 does not apply).
- A06 Insecure design / API6: not found. Abuse-case walk below. The server sets the status, the version, the actor, and the times; the target is a business input that the server checks (later than now) and stores unchanged (BR8). The validator table and the CHECK `tickets_assignment_complete` guard the three assignment values together.
- A07 Authentication / API2: not found. One credential type (PASETO access token) on `/api/app`; no change to login, refresh, or the session check.
- A08 Data integrity: not found. One `UPDATE` activity row after each successful change (none after a 409, a 422, or a no-op change of type or priority); the history table gets no update or delete path (S17); a rejected, cancelled, or closed ticket accepts no S5 write (validator, tested for all 7 statuses). `ticket_target_defaults` has a range CHECK and a primary key on the priority, so the data side also refuses 0 and 721.
- A09 Logging and alerting: found, fixed (F1). A missing default row now reaches the unhandled path and is logged. No secret reaches a log.
- A10 Exceptional conditions: not found. `AppError` subclasses with stable codes for client errors; a P2002 cannot occur (no unique business key is written by S5); the forced-failure tests (a trigger that fails the history insert) show that the ticket and the version roll back (AC52).
- API3 Object properties: not found. Every S5 request schema is strict (`status`, `requester_id`, `number`, an assignee name give 422, AB2). Answers map field by field: the queue row names no description, no requester id, no idempotency key, and no hash (test).
- API4 Resource consumption: found, accepted (F3). `take` at most 100 (`take=10000` gives 422), search at most 100, reason at most 1000, body at most 32 KiB, queue read measured on 10,000 tickets. The database `statement_timeout` gap is the known repo gap (S22).
- API9 Inventory: not found. Nine new routes and three changed gates, all in `docs/modules/ticket/assignment/api.md`. The Postman collection belongs to ARC (T36).
- API10 Third-party APIs: n/a. No third-party call.

## Abuse-case walk

| Case | Result | Proof |
|---|---|---|
| AB1 wrong role | 403 for a Requester, IT Staff, Eka, no role key, and a lost key on every IT Admin endpoint; the role check runs before the lookup | `ticket.route.test.ts` gate tests, missing-number 403 |
| AB2 tampered authority fields | 422 for `status`, `requester_id`, `number`, and an assignee name | `ticket.route.test.ts` assign 422 cases, reject extra field, change-type extra field, defaults extra key |
| AB3 ineligible assignee | 422 on `assignee_id`, no change, no history row | `ticket.assign.service.test.ts` (never logged in, no key, Requester only, another table's id, Z), route test |
| AB4 stale version | 409 `STALE_VERSION`, no change; it wins over the status | all five write service test files, route test |
| AB5 parallel assignment | one 200, one 409, one assigned row | `ticket.assign.service.test.ts` held-lock race |
| AB6 double submit | one effect, the second gets `STALE_VERSION` | `ticket.assign.service.test.ts` |
| AB7 wrong state | 409 for each status the validator does not list | all five write service test files (7 statuses each) |
| AB8 Requester races the assignment | one wins; after the assignment the Requester gets 409 | `ticket.assign.service.test.ts` held-lock race, `ticket.change.service.test.ts`, route AC54 to AC56 |
| AB9 hidden lateness | each change writes a row; no cap (accepted, F6) | `ticket.route.test.ts` three changes give three rows, `ticket.reprioritize.service.test.ts` |
| AB10 past target | 422 on `target_at` for a past value, a date only, and a time without an offset | `ticket.assign.service.test.ts` (AC18), `ticket.route.test.ts` |
| AB11 silent rejection | 422 for an empty reason and a reason of spaces; nothing is written | `ticket.route.test.ts` reject 422 cases |
| AB12 reassign loop | each move writes a row; the same staff gives 422 | `ticket.reassign.service.test.ts` |
| AB13 stored script | stored and returned as typed; the web shows text | `ticket.reject.service.test.ts`, `ticket.read.service.test.ts`, `ticket.route.test.ts` (FE test belongs to FE) |
| AB14 oversized input | 413 above 32 KiB on every POST and the PUT; `take=10000` and a reason of 1001 characters give 422 | `ticket.route.test.ts`, `target-default.route.test.ts` |
| AB15 actor without a person row | 403 and no history row | each of the five write service test files, `ticket.read.service.test.ts` |
| AB16 defaults by a non-admin | 403 and no change for a Requester, IT Staff, and Eka | `target-default.route.test.ts` |
| AB17 time zone slip | 422 for a time without an offset; the weekday follows Asia/Jakarta | `ticket.route.test.ts`, `working-time.test.ts` AC25, `ticket.suggestion.service.test.ts` |
| AB18 reader gate widening | 404 for the Requester on another person's ticket and history; 200 for the IT Admin; 403 for IT Staff and Eka | `ticket.read.service.test.ts`, `ticket.route.test.ts` |

Per mutating endpoint (assign, reassign, reject, change-type, change-priority, save defaults): 1 tamper ok (S10), 2 repeat ok (D12, D14, version), 3 low-privilege ok (S01, N6), 4 other scope: the IT Admin reads any ticket by design (BR2), the Requester is refused at the gate, 5 amount n/a (hours are range-checked 1 to 720 in the schema and the CHECK), 6 posted record n/a (a rejected or closed ticket refuses every S5 write), 7 file or CSV n/a (no file in S5).

## Re-review after the S3 merge (Dispatch 1, 2026-12-17)

Scope: the merge commit 22e9cd0 of `feature/ticket-reply-attachment-be` (4796a15) into this branch, and the follow-up test commit d19caad. The S3 code has its own evidence: `docs/reviews/2026-12-16-ticket-reply-attachment-be-security.md`. This section covers only what the two slices change together.

**M1 (note, S05, S19, H04). The IT Admin detail lists the create files.** The reader gate lets the IT Admin read any ticket, so the detail now holds the live create files of the Requester: kind, cleaned name, size, and time. Checks: `toTicketDetail` maps field by field and never names `object_key` (tested: `ticket.assigned.reply.service.test.ts`, the IT Admin detail holds neither the key nor the text `object_key`); `removable` is true only when the viewer actions hold `remove`, and `remove` is a Requester action in the validator table, so it is false for the IT Admin (tested). The link, delete, and thread routes of S3 keep the Requester gate (`requirePerm(roleRequester)` and `requireRole("requester")` on all 5 registrations of `reply.route.ts`), so the IT Admin has file metadata and no way to download or delete a file. Accepted. A download path for IT belongs to S6 (S3 README → Forward notes). The file name is personal data of the Requester; the IT Admin already reads the ticket text, so the exposure is of the same class.

**M2 (note, D12 to D14, T07). Two lock paths on one row.** A Requester write (`lockOwnTicket`, `FOR UPDATE` with `requester_id`) and an IT Admin write (`lockTicketForAdmin`, `FOR UPDATE` by number) each lock one row of one table, so no lock order can invert and no deadlock is possible. Both then check the version (409 `STALE_VERSION`) before the validator. Proved by a held-lock race test between a Requester reply and an IT Admin assign (one wins, one gets `STALE_VERSION`, the ticket ends at version 2).

**M3 (fixed in the merge, S01, A01). The S3 service read only the status for the validator.** After the S5 key `(status, assigned)`, `reply.service.ts` had to pass the assignment too. It now builds the state from `assignee_id` (under the row lock for the writes). A Requester keeps `reply` and `remove` after an assignment because the S3 rows ignore the assignment (S5 BR17 locks edit and cancel only). Proof: the new cross-slice test file (12 tests); with the `reply` and `remove` rows set to `assignment: "none"` as a mutation, 14 tests failed, and the rows are restored.

**Gates unchanged by the merge.** The three S5 gates and the S3 Requester gate are all explicit on each registration. `check:security` scans the merge range.

Re-review result: after the merge, `bun run --cwd apps/api test` 1472 pass, 0 fail (102 files); `test:migration` 84 pass; `check:conventions` 0 error; `check:arch` pass; `typecheck:heap` clean. The CODE review round 2 (`docs/reviews/2026-12-17-ticket-assignment-be-code-r2.md`) is APPROVED with no finding. Status stays PASS.
