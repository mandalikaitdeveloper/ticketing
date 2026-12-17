# Security review: ticket-solution-clock-exceptions (BE, tasks T1 and T2)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `eae88bf`, commits `c08b1fd` (T1) and `deb306a` (T2). T3 is docs only.

Scope: apps/api (`ticket/ticket.service.ts` `solutionOf`; comments only in `ticket/reply/reply.service.ts`, `ticket/notification/notification.service.ts`, `ticket/notification/jobs/notification-retention.service.ts`, `ticket/attachment-cleanup/attachment-cleanup.service.ts`; new and extended tests)
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted, see Findings)
Remediation: none needed for the note
Re-review: the checklist and the walk below were run on `git diff eae88bf..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. The change touches the answer of the detail read (`GET /api/app/tickets/:number` and the work action answers, which share `toTicketDetail`). Their gates (`requirePerm`, role checks, the reader scope of the ticket) are unchanged.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| work BR16, AC39 (solution block, C4) | `ticket/work/work.solution.service.test.ts`: four cases (the stale chain gives `solution: null`; a resolved ticket and a normal close show it; a second resolve shows the newest) |
| automation BR22, AC36 (route cases, Q4) | `ticket/clock-default.offset.test.ts` (priority-counts, category-counts, workload, first-response), run by `clock-default.test.ts` |
| automation BR22 exception (Q5, retention) | `clock-default.offset.test.ts`: "a notification created now survives the job when it runs with no `now`" |

## Findings

- **F1 (low, accepted, S03):** `solutionOf` returns less data than before: a ticket closed without a response no longer sends the text of a refused solution in `solution`. The text stays in the thread for the people who may read the thread. No reader gains access. Disposition: accepted; this is the goal of gap C4.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route or gate changed. The detail read keeps the reader scope of the ticket. A person who cannot read the ticket still gets 404.
- SQL (D04, D09): no raw SQL added or changed. No query was added to the detail read: `resolved_at` was already in `DETAIL_SELECT`.
- Input (S06): no input path changed.
- Data exposure and logs (S03, S26): the detail answer shows less (F1). No new field, no new log line. The comments add no user text.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Fraud and integrity: no write path changed. The real-clock sites keep their behavior; only comments were added. The notification retention and the storage sweep keep the real clock, which protects live data under a test clock (a business clock ahead of real time would purge the bell and mark live uploads as orphans). The tests pin the retention case.
- Resource limits: no new query, no new loop. The new tests run inside the existing child process of `clock-default.test.ts`.
- Test hygiene: the production mutations used to prove that each new case fails were made in the working tree and restored with `git checkout --`; `git status` showed only the test file afterwards, and the final diff holds none of them.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket detail (solution block) | ok: the block comes from the stored reply and the stored `resolved_at`, never from the request | n/a: a read | ok: unchanged gates | ok: unchanged reader scope (404) | n/a | ok: a closed ticket is only read | ok: the body is plain text, as before |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. No write path changed.
- N+1: not found. No query changed.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed; F1 is stricter output.
- A02 Misconfiguration / API8: not found. No configuration changed.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a. No token or key code changed. The link `expires_at` keeps the real clock, as the S3 signature does.
- A05 Injection: not found. No raw SQL built from input.
- A06 Insecure design / API6: not found. The exceptions of the real clock are named in ADR 0021 with their reasons.
- A07 Authentication / API2: n/a. No session code changed.
- A08 Data integrity: not found. No write changed; the retention test pins that a test clock cannot purge live rows.
- A09 Logging and alerting: not found. No log changed.
- A10 Exceptional conditions: not found. No error path changed.
- API3 Object properties: found, low (F1): one field of the detail answer is null in one more state.
- API4 Resource consumption: not found. No query added.
- API9 Inventory: n/a. No route added; the docs name the six real-clock sites.
- API10 Third-party APIs: n/a. No outbound call changed.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `3ff6b46`, run on `7223509`, after CODE review r1 and r2 and the merge of main; the file count grew by the review records, not by source):

```
security-quality: PASS (20 changed files, 1 security scope(s))
```

Round 1 of the CODE review changed one doc comment in `apps/api/src/lib/clock.ts` and one test. No behavior changed. The checklist above still holds.
