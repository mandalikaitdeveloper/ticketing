# Security review: rev01-qa-fixes

Scope: apps/api (`ticket.service.ts` `changeTicketType`, `ticket/notification/notification.service.ts` `notifyTicketEvent`, tests of `me`, ticket, notification)
Skill: backend-security-review
Findings: none
Remediation: none needed
Re-review: none
Status: PASS

Date: 2026-12-17 · Branch: `bugfix/rev01-qa-fixes` · Reviewer: claude:claude-sonnet-5-5 (the builder). The CODE review by another model family follows.

## Security Review — Q1, Q2, WB8

Routes reviewed: 0 new, 0 changed gates. `POST /api/app/tickets/:number/change-type` keeps `validate(...)` and `requirePerm(...)`, the row lock, the version check, and its `UPDATE` activity log. The answer shape and the status codes do not change.

### 🔴 Must fix
None.

### 🟡 Should fix
None.

### Notes
1. `changeTicketType` adds one read of the same ticket inside the locked transaction, after the history write. It uses the same `DETAIL_SELECT` as before, so no new field reaches the client (H04). The update now selects only `version`. One extra indexed read per reclassify, no loop (no N+1).
2. `notifyTicketEvent` now throws for `priority_dropped`. No route or caller sends that type through it today (WB8), so no request path changes. A future caller fails in its own transaction and rolls back, so no notice with a NULL priority is written (A08, A10). The error text names no data.
3. `src/modules/application/me/me.service.ts` has no change. The `/me` work is two tests. Each test was shown to fail under a mutation of the service.

### Continuation: followups Q1, Q2, Q3

Scope added: `src/test/middleware/origin.production.test.ts`, `src/test/ticket/clock-default.offset.test.ts`, `src/test/lib/env.defaults.test.ts`, `apps/api/.env.example`, `docs/modules/auth/README.md`. No change to `origin.ts`, `app.ts`, or any service in `src/` (the mutation runs changed them and `git checkout` restored them; the diff shows none).

4. The new origin test is a security regression guard for auth BR11 and AC7: it proves 403 without `Origin`, 403 for an unlisted `Origin`, a pass for a listed one, and that CORS gives no allow header to an unknown origin. It failed under three mutations (the missing-`Origin` check dropped, a guard list that accepts any origin, CORS that accepts any origin). The first run of the first mutation survived, so the test now also reads the error message.
5. The child process of that test gets a clean `env` with dummy secrets (`PASETO_LOCAL_KEY` zeros, a dummy ERP secret, dummy S3 keys) and the `DATABASE_URL` and Redis values that the test run already holds, so it touches only the test database and the isolated test Redis. The child prints no env value. A child failure prints its `stderr`, which holds no secret (the env module names a variable, not its value).
6. `.env.example` gets a comment only: no value changes, no secret. The deploy line names `NODE_ENV=production`, `DEPLOYMENT_STAGE=production`, and https. It adds no credential.
7. The history-clock table calls the real services with the fake storage double. It adds no route and no gate. Rows it creates sit under the `tcd-` prefix and are cleaned in `afterEach`.

### Continuation 3: explanation files (work BR17)

8. `DELETE /api/app/tickets/:number/attachments/:attachment_id` keeps its gate, row lock, version check, activity log, and answer shape. The fix adds one read of `ticket_replies.kind` by the primary key of the file's own `reply_id`, inside the locked transaction, and one refusal (409 `INVALID_STATUS_TRANSITION`, the text of `deleteReply`). It closes an integrity gap (A06, A08): a Requester could delete the evidence file of an own explanation, which is the reason for a status change. No new field, no new input, no raw SQL. The 404 for a missing or foreign file still comes first, so the answer does not reveal whether a foreign file exists (IDOR check kept; the existing AB20 and AB26 tests pass). IT-kind files stay 404 for the Requester (route tests added). One extra read by primary key, no loop.

### Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed: `security-quality: PASS (8 changed files, 1 security scope(s))` (base 15f8245, head `93a572c`, source and evidence committed before the scan, L158). The scan reads the whole diff `base..head`. Its 8 files are 5 under `apps/api/src/` (`ticket.service.ts`, `notification.service.ts`, three test files) plus 3 docs files (the plan mini, the edited plan of `rev01-gaps-c5-c10`, this record). The docs files hold no code, so the security scope is the 5 API files.

Continuation scan: head `44e651b`, same command, printed `security-quality: PASS (15 changed files, 1 security scope(s))`. The 15 files are the 8 above plus the code review records, the tests of the continuation, `.env.example`, and the auth README.

Continuation 3 scan: head `ada0237`, same command, printed `security-quality: PASS (20 changed files, 1 security scope(s))`. The count grew because the merge base moved with `origin/main`, not because of extra source files.

### Coverage (owasp.md)
- Idempotency: n/a: no create or post endpoint changed.
- Race conditions: found none. The read after the write in `changeTicketType` runs in the transaction that holds the ticket row lock (`lockTicketForAdmin`). The kind check of `deleteAttachment` runs under `lockOwnTicket`, the lock of that action.
- N+1: not found: one added read, not in a loop.
- A01 Access control / API1 / API5 / API7: n/a: no route, gate, or scope changed.
- A02 Misconfiguration / API8: n/a.
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a.
- A05 Injection: n/a: Prisma calls only, no raw SQL.
- A06 Insecure design / API6: found one and fixed it. `deleteAttachment` let a Requester delete the files of an own explanation, against work BR17 (item 8). The `priority_dropped` guard also closes a path that could write a notice that breaks BR23.
- A07 Authentication / API2: n/a.
- A08 Data integrity: found none in the new code. The reported gap of item 8 is fixed (the explanation evidence file now stays). The answer of the action now agrees with the stored history (BR33). The guard keeps `notifications_priority_by_type` data valid.
- A09 Logging and alerting: n/a: the activity log of the endpoint is unchanged.
- A10 Exceptional conditions: found none. The guard throws a plain `Error` that `errorHandler` maps to 500 without detail. It is unreachable from a request today.
