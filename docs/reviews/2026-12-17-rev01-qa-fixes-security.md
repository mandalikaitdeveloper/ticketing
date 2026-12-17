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

### Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed: `security-quality: PASS (8 changed files, 1 security scope(s))` (base 15f8245, head `93a572c`, source and evidence committed before the scan, L158). The scan reads the whole diff `base..head`. Its 8 files are 5 under `apps/api/src/` (`ticket.service.ts`, `notification.service.ts`, three test files) plus 3 docs files (the plan mini, the edited plan of `rev01-gaps-c5-c10`, this record). The docs files hold no code, so the security scope is the 5 API files.

### Coverage (owasp.md)
- Idempotency: n/a: no create or post endpoint changed.
- Race conditions: found none. The read after the write runs in the same transaction that holds the ticket row lock (`lockTicketForAdmin`).
- N+1: not found: one added read, not in a loop.
- A01 Access control / API1 / API5 / API7: n/a: no route, gate, or scope changed.
- A02 Misconfiguration / API8: n/a.
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a.
- A05 Injection: n/a: Prisma calls only, no raw SQL.
- A06 Insecure design / API6: not found. The guard closes a path that could write a notice that breaks BR23.
- A07 Authentication / API2: n/a.
- A08 Data integrity: found none. The answer of the action now agrees with the stored history (BR33). The guard keeps `notifications_priority_by_type` data valid.
- A09 Logging and alerting: n/a: the activity log of the endpoint is unchanged.
- A10 Exceptional conditions: found none. The guard throws a plain `Error` that `errorHandler` maps to 500 without detail. It is unreachable from a request today.
