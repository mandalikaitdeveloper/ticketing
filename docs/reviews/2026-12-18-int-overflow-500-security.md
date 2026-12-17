# Security review: int-overflow-500 (BE, task T1)

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `1d08ace`, commit `85fb45d`. T2 is a test and docs only.

Scope: apps/api (`lib/pg-int.ts`; `ticket/ticket.service.ts`, `work/work.service.ts`, `reply/reply.service.ts`, `notification/notification.service.ts`; tests `ticket.int-range.route.test.ts`, `it-calendar.service.test.ts`)
Skill: backend-security-review
Findings: none of severity high or medium
Remediation: none needed
Re-review: the checklist and the walk below were run on `git diff 1d08ace..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. 21 ticket routes and the notification read route now answer 404 for a number or id above 2147483647 instead of 500. `POST /notifications/seen` answers 200 for `up_to_id` above the maximum. The `requirePerm` guards and the `validate(...)` schemas are unchanged. The wire schemas in `@ticketing/shared` are unchanged.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| ticket BR12, AC22 (a number above the maximum is a missing ticket) | `ticket.int-range.route.test.ts`: one case per route (21), the maximum and the value above it give the same status and code |
| notification BR18, AC37 (a missing id is 404) | the same file: "read: the maximum and the value above it give the same 404 NOTIFICATION_NOT_FOUND" |
| notification `api.md` → Seen (`up_to_id` above the maximum marks every own row) | the same file: "seen: up_to_id ... gives 200 and marks every own unseen row", at the maximum and above it |
| it-calendar AC28 (`staff_id` filters by the assignee only) | `it-calendar.service.test.ts`: "a former IT Staff ... shows it" |

RED evidence: before the fix, 23 cases failed on the assertion; the value 2147483648 gave 500 `INTERNAL_SERVER_ERROR`, and 2147483647 gave the documented 404 (the first assertion passed for every case).

## Findings

No finding of severity high or medium. No low finding.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no gate changed. The new guard runs after `requirePerson` and the route guard, so a caller without the key still gets 403. A person gets the same 404 for an out-of-range number as for a ticket out of scope, so the answer does not tell which cause holds (BR12).
- SQL (D04, D09): no query changed. The guard stops the value before the query. `up_to_id` is clamped with `Math.min`; the value stays a bound parameter.
- Input (S06): the check is stricter than before. `Number.isInteger` and the range test run on a number that the schema already parsed.
- Data exposure and logs (S03, S26): no new field, no new log line. The 500 path (and its stack log) is gone for these inputs.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Fraud and integrity: no write path changed. The clamp of `up_to_id` marks only rows of the caller (`recipient_id` filter unchanged).
- Resource limits: no loop, no extra query. The guard is a constant-time check.
- Test hygiene: the test persons and tickets use the prefix `tint-` and are removed in `afterEach` and `afterAll`.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket routes | ok: a huge number gives 404, no 500 | ok: no write | ok: 403 before 404 | ok: same 404 as a missing row | ok: range bound | n/a | ok: multipart routes reach the guard with a valid body |
| notification read and seen | ok: 404, or 200 for `seen` | ok: guarded updates unchanged | ok: gate unchanged | ok: `recipient_id` filter unchanged | ok: clamp to the maximum | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. No write path changed.
- Race conditions: not found. The locks and guarded updates are unchanged.
- N+1: not found.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed.
- A02 Misconfiguration / API8: not found.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a.
- A05 Injection: not found. No value is built into SQL text.
- A06 Insecure design / API6: not found. The answer is a user decision (2026-12-18).
- A07 Authentication / API2: n/a.
- A08 Data integrity: not found.
- A09 Logging and alerting: not found. Fewer 500 log lines for client input.
- A10 Exceptional conditions: found and fixed. An out-of-range value no longer reaches the unhandled path.
- API3 Object properties: n/a.
- API4 Resource consumption: not found.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` is run again on the final commit before the PR; its output is in the PR report.
