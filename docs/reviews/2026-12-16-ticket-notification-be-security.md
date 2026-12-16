# Security review: ticket-notification, BE track (S9)

Scope: apps/api (module `ticket/notification/` with `jobs/`, the call sites in `ticket.service.ts`, `reply/reply.service.ts`, and `work/work.service.ts`, `app.routes.ts`, `config/queue.ts`, `worker.ts`, `scripts/conventions/r002-log-activity.ts`, `docs/ERROR_HANDLING.md`, `docs/DATABASE.md`)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 9649e0e (orchestrator merge at launch). Tasks: T7 to T15 (commits c0ee8cc, 60864ce, 96aaf5d, 2bf9f00, 7da421c, 810599c, bff35a7, 2dae035, fcc0e95).
Findings: none high or medium. Three low or note findings accepted (F1 the target job re-checks every overdue active ticket at each run, F2 the bell shows the ticket title to a recipient who may no longer open the ticket, F3 the read route runs two guarded writes in one transaction and not one statement).
Remediation: none needed. F1 to F3 need no code, with the reasons below. During the review one test gap was found and closed test-first: BR5 and AC23 (the old notifications of an IT Admin stay after the key is removed) had no test; the case is now in `notification.writer.service.test.ts`.
Re-review: routes re-listed after T15 (the three registrations of `notification.route.ts` name `requireAnyPerm(`). Affected tests after the CODE review fixes (r1, commit f962708): `test src/test/ticket/notification/` 150 pass, 0 fail. Final verify on commit 55c6743: the full `bun run --cwd apps/api test` 2039 pass, 0 fail; `test:migration` 135 pass; `apps/api gate` exit 0; `check:security` PASS (176 changed files, 1 security scope). The CODE review added tests only (processor tests of the two jobs, forced-failure error text) and changed no production source, so no finding needs a second walk.
Status: PASS

## Routes reviewed: 3 (the 3 rows of api.md → Endpoints) and the write paths of 12 call sites

| Route | Gate | Tests (`notification.route.test.ts`) |
|---|---|---|
| `GET /notifications` | `requireAnyPerm(requester, it-staff, it-admin)`, `validate("query")` with a strict empty schema; the service scopes by the person of the session | 401; 200 for Rina, S1, A1, Z (empty list); 403 for Oki; 403 for a session with no person row; 422 for a query key |
| `POST /notifications/seen` | same key check, `bodyLimit` 1 KiB, `validate("json")` strict | 401; 403 Oki; 200 and the count; 422 for `recipient_id`, `ids`, `seen_at`, `0`, `1.5`, `"1"`, `{}`; 413 above 1 KiB |
| `POST /notifications/:id/read` | same key check, `validate("param")`; reads no body | 401; 403 Oki; 200 and the item; a second read 200 with the same marks; 404 `NOTIFICATION_NOT_FOUND` for another person's id and for a missing id with the same body; 422 for `abc` and `0`; a body is ignored |

No route is public. No route writes a notification: every write comes from a ticket service or a job.

## Business rules without a test (step 0)

None open for the BE track. Map: BR1 to BR3 (`notification.resolver.test.ts`, `notification.writer.service.test.ts`), BR4 (writer, target job), BR5 (writer, assignment), BR6 (AC24 forced failures in the request, assignment, and work service tests), BR7 (writer replay, AC25, AC16, AC26), BR8 and BR9 (`target-missed.service.test.ts`), BR10 (route test), BR11 to BR15 (`notification.bell.service.test.ts`), BR18 (AC37 service and route), BR20 (`notification-retention.service.test.ts`), BR21 (QA, AC40), BR22 (resolver, request tests). BR16, BR17, and BR19 are web behavior (FE and QA).

## Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | low | The target job (S22) runs one `INSERT ... SELECT ... ON CONFLICT DO NOTHING` every 5 minutes. A ticket that stays late is read again at each run, and its rows hit the unique index each time. The cost grows with the number of overdue active tickets and IT Admins | Accepted. The scan uses the index `tickets (status, target_at)`, the statement is one round trip (D09), and the work is bounded by the active tickets of one IT team. Revisit when the overdue set reaches thousands (flow.md → Target job names the same trade-off) |
| F2 | low | The bell shows the current ticket title to a recipient who may no longer open the ticket (for example an IT Admin who lost the key, AC40) | Accepted by ADR 0018 (Consequences): FRM-IT-03 §X already shows every title to every employee in the calendar. The ticket route stays the authority |
| F3 | note | flow.md says the read is one `UPDATE` with `COALESCE`. `markNotificationRead` uses two guarded `updateMany` calls in one `$transaction` (the Prisma `updateMany` cannot write `COALESCE`, and a raw write needs a time zone cast for `timestamp(3)`). Each write has a null guard, so a second read changes nothing, and the CHECK `notifications_read_after_seen` holds at commit | Accepted. The result is the same as the one statement. Parallel reads of one row end in the same state |

## Checklist walk

1. Authorization (S01, S05, S10): the three registrations name `requireAnyPerm(` (BSEC001). The actor is the session `sub` (`sessionSub`), never the body or the path (S10). The service reads the person row by `sub` and gives 403 when none exists. Every read and write carries `recipient_id` (BR18). Another person's id and a missing id give the same 404 body. The seen and read handlers are in the R002 exempt list with their reason.
2. SQL (D04, D05, D09, BSEC003): two raw statements, both tagged templates with bound values (`target-missed.service.ts`, `notification-retention.service.ts`). The time value goes in as a bound ISO text cast to `timestamp`. No `Unsafe` call. No `await` in a loop over rows; the retention loop runs one statement per batch of at most 10 000 rows (S22). The writer runs at most two queries for each event, and the list runs one read with the joins and one count.
3. Input (H02, H03, S06): the seen body is strict with one whole number of 1 or more; the list query is strict and empty; the param is a whole number of 1 or more. The seen route has a 1 KiB body limit. No `c.req.json()` in a controller.
4. Data exposure (H04): the answer maps rows to `ResponseNotificationDTO`. It never names `recipient_id` or `dedupe_key` (route test asserts the text). The ticket title returns as typed; the web renders it as text (BR19).
5. Configuration (S04, S07, S08): no new variable, no new dependency, no secret. `bun audit` is not needed.
6. Jobs (J01, J03, J04, J06, J09, BSEC005): both workers parse `job.data` with a strict empty schema before work. Both take a Redis `SET NX EX` lock and release it in `finally` with a compare-and-delete. Scheduler ids are fixed and `tz` is `Asia/Jakarta`. The payloads carry no data. No queue call sits inside a transaction. The statements are idempotent (unique key, `ON CONFLICT DO NOTHING`; delete by age).
7. Organization scope (S09): the change adds no organization boundary and claims no isolation.
8. Fraud and integrity (S10 to S19, D12 to D14): the request schemas carry no notification field. The recipient, the audience, the staff, the key, and the times are server values. The writer runs inside the locked transaction of each action, after the history row (BR6); a forced failure of the insert rolls back the ticket and the history row (AC24, create, assign, and resolve). A second call, a replay, and a parallel run write nothing new (D13: unique `(recipient_id, dedupe_key)`; CHECKs `notifications_staff_by_type` and `notifications_read_after_seen`). A 409 or a 404 before the write writes no notification. The marks only move forward. No path deletes a row except the retention job (D11).
9. Identity and cost (S20 to S26): the bell group accepts only a PASETO access token (`authenticate` on `appRoutes`). No outbound call. The global limiter applies to every route (S15, AB7, AB8).

## Coverage (owasp.md)

- Idempotency: found, no gap. No bell POST creates an effect that needs a key: seen and read are idempotent by their null guards. The notification writes are idempotent by the unique key (AC25, AC16).
- Race conditions: not found. Checked: the writer runs under the row lock of the ticket; the target job and parallel seen calls end in one state (AC26, T07 tests); the read writes are null-guarded.
- N+1: not found. Checked by hand and by a statement count in the list test: the writer runs at most two queries for each event, the list two, the job one set-based statement.
- A01 Broken Access Control: not found. Checked: gate and scope above, AC37 and AB1 tests. No SSRF path.
- A02 Security Misconfiguration: not found. Checked: body limit, no debug route, CORS and headers unchanged.
- A03 Supply Chain: n/a, no dependency change.
- A04 Cryptographic Failures: n/a, no secret or token handling added.
- A05 Injection: not found. Checked: tagged SQL only; no user text reaches a log message string (the job logs counts).
- A06 Insecure Design: not found. Checked: the abuse-case walk below and AB1 to AB8.
- A07 Authentication Failures: n/a, no login code changed.
- A08 Data Integrity: found, F3 only (note). The history rows are untouched; the activity log of every ticket action stays.
- A09 Logging: not found. The seen and read handlers write no activity log by decision (R002 exempt, N9); the jobs log counts only.
- A10 Exceptional Conditions: not found. The writer throws on an unknown type and rolls the action back; `errorHandler` renders it.
- API1 BOLA: not found (AC37, AB1 tests). API2: n/a. API3: not found (strict bodies, mapped DTO, AB4 tests). API4: found, F1 (low). API5: not found (one key set for every role by design, BR10; Oki gets 403). API6: not found (the global limiter caps creates, AB7, AB8). API7: n/a. API8: not found. API9: not found (3 routes in api.md). API10: n/a.

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| `GET /notifications` | ok, no input | ok, read only | ok, Oki 403 | ok, own rows only | n/a | n/a | n/a |
| `POST /notifications/seen` | ok, strict body 422 (AB4) | ok, guarded write | ok, Oki 403 | ok, `recipient_id` in the where | ok, `up_to_id` 1 or more | n/a | n/a |
| `POST /notifications/:id/read` | ok, body ignored (AB4) | ok, second read changes nothing | ok, Oki 403 | ok, 404 (AB1) | n/a | n/a | n/a |
| ticket actions (12 call sites) | ok, actor and recipients are server values | ok, unique key | ok, gates unchanged | ok, scopes unchanged | n/a | ok, no notification on a refused action | n/a |
| target job, retention job | ok, no payload | ok, idempotent | n/a, no route | n/a | n/a | n/a | n/a |

AB1 to AB8: AB1, AB2, AB4 route tests; AB3 FE and QA; AB5 `target-missed.service.test.ts` (`Promise.all`); AB6 resolver and assignment tests (the actor is removed); AB7 and AB8 the global limiter (existing tests).

## Re-review

After the gap case of BR5 and AC23, the affected writer tests pass (7 pass). No code changed after the review, so no finding needs a second walk.
