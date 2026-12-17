# Security review: audit-148-ticket (BE, track T1)

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `0b1dc0e`, head: the branch `bugfix/audit-148-ticket`.

Scope: apps/api (`ticket/ticket.service.ts`, `ticket/ticket.utils.ts`, `ticket/internal/holiday-window.shared.ts`, `ticket/work/jobs/ticket-waiting.service.ts`, `ticket/reply/reply.service.ts`, `ticket/attachment-cleanup/attachment-cleanup.service.ts` (batch), `it-calendar/it-calendar.service.ts`; tests only elsewhere)
Skill: backend-security-review
Findings: none of severity high or medium
Remediation: none needed
Re-review: the checklist and the walk below were run on `git diff 0b1dc0e..HEAD -- apps/api`

Status: PASS

## Routes reviewed

No route is new, removed, or regated. No `requirePerm`, `validate(...)`, or wire schema changed. Answers keep their status codes and bodies.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| ticket S10 BR11 (a rise from `low` inside a wait sets the drop moments; the holiday read stays in the lock) | `holiday-window.shared.test.ts`: the read goes through the client that the caller passes; the existing reprioritize and reassign tests keep the behavior |
| ticket S22 (the waiting job drops in a bounded transaction) | `ticket-transaction-options.test.ts` (source guard); `ticket-waiting.job.test.ts` keeps the behavior |
| notification BR13 (own rows only; a session with no person gets 403) | `notification.bell.service.test.ts` → "A11: a session with no person row gives 403" |
| holiday AC5, AC6 (the service guards keep a direct caller honest) | `holiday.service.test.ts` → the two `guard:` cases |
| it-calendar AC28 and the window rules | `it-calendar.service.test.ts` and the route test (71 pass) |
| ticket BR21 and the cleanup job (J03: a second run is a no-op; a failed delete counts one attempt) | `attachment-cleanup.service.test.ts` (25 pass, with two statement-count cases) |
| ticket BR22 (business clock) | `clock-default.test.ts` runs the child suite; no skip |

RED evidence: the `markNotificationsSeen` and holiday guard tests pass on the first run because the service code already held the guards; they close a coverage gap (A11), not a behavior defect. The A02 and A03 edits were made before their tests; the ledger of the plan says so.

## Findings

No finding of severity high or medium. No low finding.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no gate changed. The scope checks and the row locks are unchanged.
- SQL (D02, D04, D09): `attachment-cleanup.service.ts` adds one tagged-template `UPDATE ... FROM unnest` with bound arrays; the error text is cut to 500 characters before the write, as before. `it-calendar.service.ts` still uses tagged templates only. Statuses and the type are bound parameters with an enum cast. The status list comes from the fixed `OPEN_STATUSES` and `DONE_STATUSES` lists; the type comes from `TicketTypeEnumSchema`. A value outside the enum cannot reach the cast, so no new 500 path exists. `loadHolidayDates` keeps its bounded read (400 days, `take` 400).
- Input (S06): no schema changed. `transition` throws the same 409 for a state that cannot be read.
- Data exposure and logs (S03, S26): no new field and no new log line.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Fraud and integrity: no write path changed in meaning. The waiting-job transaction now has a bound (`maxWait` 10 s, `timeout` 30 s), so a stuck batch cannot hold row locks without a limit.
- Resource limits: no loop and no extra query. The holiday fallback read moves into the lock transaction (one bounded read, only in the race case).
- Test hygiene: the suggestion test deletes only rows named with its prefix `tsg-`. The holiday route and service tests keep an unfiltered delete with a reason comment (private `_test` database, serial run). The child suite no longer runs in a plain run.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| reassign and reprioritize (holiday read in the lock) | ok: no new input | ok: version guard unchanged | ok: gate unchanged | ok: scope unchanged | ok: one bounded read | n/a | n/a |
| waiting job | ok: no input | ok: guarded `UPDATE` and `skipDuplicates` unchanged | n/a | n/a | ok: batch 500, transaction bound added | n/a | n/a |
| it-calendar candidates | ok: enum-cast parameters | ok: read only | ok: gate unchanged | ok: scope unchanged | ok: cap plus one unchanged | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. No write path changed.
- Race conditions: not found. The change moves a read inside the lock; the locks and guarded updates are unchanged.
- N+1: found and fixed. `runCleanupRetry` wrote one row statement for each object. It now writes two statements for the whole batch. The raw SQL is a tagged template with array parameters (`unnest(...::text[])`), no interpolation.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed.
- A02 Misconfiguration / API8: not found.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a.
- A05 Injection: not found. No value is built into SQL text.
- A06 Insecure design / API6: not found.
- A07 Authentication / API2: n/a.
- A08 Data integrity: not found.
- A09 Logging and alerting: not found.
- A10 Exceptional conditions: found and fixed. A03 gives the batch transaction a time bound.
- API3 Object properties: n/a.
- API4 Resource consumption: not found. A03 bounds the transaction time.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` is run on the final commit; its output is in the PR report.
