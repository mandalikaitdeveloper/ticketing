# Security review: target-missed-recipients (BE, task T1)

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `6bf9409`, commit `0fcba87`. T2 is tests only. T3 is docs only.

Scope: apps/api (`ticket/notification/jobs/target-missed.service.ts`; tests `target-missed.service.test.ts`, `dashboard.first-response.service.test.ts`)
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted, see Findings)
Remediation: none needed for the note
Re-review: the checklist and the walk below were run on `git diff 6bf9409..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. The target job runs in the worker process. It has no request, no actor, and no input. The payload stays `z.strictObject({})`.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| notification BR5, BR8, AC43 (IT Admins fixed at the first run) | `target-missed.service.test.ts`: "AC43: a person who becomes an IT Admin after the first run gets no row ..." and "AC43: the new assignee still gets a row ..." |
| notification BR5, BR8, AC42 (reassign) | `target-missed.service.test.ts`: "AC42: a reassign with the same target ..." |
| dashboard AC27 (rejected with a first response) | `dashboard.first-response.service.test.ts`: "AC27: the read has no status filter ..." |
| notification BR7, AC16, AC26 (no second row, parallel runs) | existing cases of `target-missed.service.test.ts`, unchanged and green |

RED evidence: before the fix, AC43 failed on `expect(await notifyTargetMissed(NOW)).toBe(0)` with received 1. Mutation check for AC42 (L009): the assignee branch was set to `WHERE false` in the working tree; AC42 failed (and 10 other cases); the file was restored with `git checkout --`, and `git status` was clean afterwards.

## Findings

- **F1 (low, accepted):** the IT Admin branch has a check-then-act shape (`NOT EXISTS`, then insert). Two parallel runs can both see no row and both insert the same set. The unique key `(recipient_id, dedupe_key)` with `ON CONFLICT DO NOTHING` makes the second insert a no-op, and the Redis lock already serializes the runs. A run in the middle of a person change could write that person in one run and not in another only if the first run fails halfway; the statement is one atomic `INSERT`, so it does not. Disposition: accepted; the existing parallel test (AC26) stays green.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route or gate changed. The set of recipients is stricter than before: fewer rows, never more.
- SQL (D04, D09): the statement stays one tagged template. The new `NOT EXISTS` uses column references only; no value is built from input. No loop, no N+1.
- Input (S06): no input path. The job carries no data.
- Data exposure and logs (S03, S26): no new field, no new log line.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Fraud and integrity: the dedupe key and the unique index are unchanged. A person cannot gain a notification for an old target by receiving the IT Admin key (the goal of D1).
- Resource limits: one correlated `NOT EXISTS` on `notifications (ticket_number, ...)` per late ticket and IT Admin pair. The late set is small and the statement ran in milliseconds in the tests.
- Test hygiene: the new test persons are deleted in `finally`, with their notification rows first (L081, L144).

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| target job | n/a: no input | ok: the unique key and the guard add nothing | n/a: system job | ok: recipients come from stored keys | ok: fewer rows than before | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. A repeat run writes nothing (AC16, AC26).
- Race conditions: found, low (F1): accepted.
- N+1: not found. One statement.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed.
- A02 Misconfiguration / API8: not found.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a.
- A05 Injection: not found. No value from input enters the SQL.
- A06 Insecure design / API6: not found. D1 is a user decision (2026-12-17).
- A07 Authentication / API2: n/a.
- A08 Data integrity: not found.
- A09 Logging and alerting: not found. The worker log line is unchanged.
- A10 Exceptional conditions: not found. No error path changed.
- API3 Object properties: n/a.
- API4 Resource consumption: not found.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `6bf9409`, run on `ba4480c`, the commit that added this file):

```
security-quality: PASS (8 changed files, 1 security scope(s))
```

After CODE review round 1, the service gained a doc comment only (`f5f12f3`). No behavior changed; the checklist above still holds. The scan is run again on the final commit before the PR.
