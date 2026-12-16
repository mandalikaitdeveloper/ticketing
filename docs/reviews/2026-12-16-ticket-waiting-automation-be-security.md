# Security review: ticket-waiting-automation (BE, slice S10)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `c8b7fc6`, tasks T7 to T16.

Scope: apps/api (`ticket/work` close without response and the waiting job, `ticket/reply` answer branch, `ticket` change priority and reassign, `ticket/notification` resolver, `lib/clock.ts`, `config/env.ts`, `config/queue.ts`, `worker.ts`)
Skill: backend-security-review
Findings: none of severity high or medium; four low notes F1 to F4, all accepted limits (see Findings below)
Remediation: none needed for the notes; two test fixtures now clear the schedule columns (see Remediation below)
Re-review: the checklist and the abuse-case walk were run on the final diff; `bun run check:security` output is in the Scan section

## Routes reviewed

One new route: `POST /api/app/tickets/:number/close-without-response` (gate `requireAnyPerm(IT Staff, IT Admin)`, `requireRole("it_staff", "it_admin")`, `limitDeleteBody`, `validate("param")`, `validate("json")`). No other route changed its gate. The changed reads (`GET /:number`, `/changes`, `/worklist`, `/assignments`) keep their gates. The waiting job has no HTTP surface.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| BR1, BR13 (who and when) | `work.close-no-response.service.test.ts`, `work.route.test.ts` (S10 T16), `ticket.utils.test.ts` |
| BR2, BR3, BR13 (schedule at request info) | `automation/schedule.service.test.ts` AC1 to AC6 |
| BR4 to BR8, BR19 (reminder, drop) | `work/ticket-waiting.job.test.ts` AC7 to AC10, A1 |
| BR9, BR12 (answer) | `schedule.service.test.ts` AC11, `automation-events.service.test.ts` AC13 to AC15, job test AC12 |
| BR10, BR11 | `schedule.service.test.ts` AC16 to AC18 |
| BR14 to BR16 (reason, history, notices) | close service and route tests, `automation-events.service.test.ts` AC25 |
| BR20 | `notification-schedulers.test.ts` |
| BR21 | job test AC28, AC29 |
| BR22 | `lib/clock.test.ts`, `config/env.test.ts`, `ticket/clock-default.test.ts` |
| BR23, BR24 | `ticket.read.service.test.ts`, queue and worklist tests, route test AC32 |

## Findings

No finding of severity high or medium. Four notes, each with a disposition.

- **F1 (low, accepted limit, AB5):** an IT Admin can set `low` and then `high` to restart the drop count. Each change writes a history row with the actor and the time. Disposition: accepted by the user (Q2).
- **F2 (low, accepted limit, AB8):** any answer of the Requester ends the wait, including a meaningless one. Disposition: accepted (FRM-IT-03 §VIII point 6).
- **F3 (low, accepted residual risk, AB6):** a production server that DevOps sets to the stage `test` and gives a test time starts with a shifted clock. Two wrong values are needed, and the start logs a warning with the offset. The stage `production` with a test time, and the production mode without a stage, both stop the start (`config/env.test.ts`). Disposition: accepted (ADR 0021 → Consequences).
- **F4 (low, accepted, no change):** the request has no `idempotency_key`. The version is the guard (S6 close rule, S11 exception): a replay carries the old version and gets 409 `STALE_VERSION`. Disposition: accepted, as for the S6 close.

## Remediation

None needed for the notes above. During the build, two test fixtures that wrote a ticket back to `in_progress` by a direct write were changed to clear the new schedule columns, because the CHECK `tickets_wait_schedule_status` refuses a leftover moment. This is a test change, not a product change.

## Re-review

The checklist of the skill was walked on the final diff of T7 to T16. The walk of the mutating endpoint:

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| POST /:number/close-without-response | ok: the schema is strict, so `status`, `priority`, a moment, or an actor gives 422 (route test AC32); status, moments, and the actor come from the server (S10) | ok: the version is the guard; two parallel closes give one success and one 409 (held-lock race test) | ok: the Requester role gets 403, an IT Staff who is not the assignee gets 404 (AB3) | ok: the lock query scopes the IT Staff role by `assignee_id` | n/a: no amount; the reason is 1 to 1000 characters after trim | ok: a `closed` ticket gives 409 `INVALID_STATUS_TRANSITION`; the history row is append only (S17) | ok: the reason is plain text stored as typed; the web renders it as text (FE track); no file |

Job (no HTTP): the payload is parsed with a strict empty schema (J06); the Redis lock uses `SET NX EX` and is released in `finally` with a token compare (J03); the drop is a guarded set-based `UPDATE` in one transaction, with tagged templates only (D04, BSEC003); each step reads at most 500 rows (S22); a notice has a unique `(recipient_id, dedupe_key)` (BR8).

### Coverage (owasp.md)

- Idempotency: not found. The close has no key by design (F4). The job is idempotent: a second run drops nothing (guard) and writes no second notice (`dedupe_key`); tests AC10 (sequential and held-lock parallel).
- Race conditions: not found. Held-lock tests: close against a due drop, two closes, two job runs, the answer against the job (AC12). Writes use `SELECT ... FOR UPDATE` or a guarded `UPDATE` (D12, D14).
- N+1: not found. The job runs three statements per step plus one IT Admin read; the mappers use the one query of S6 and S2. The 500-row test passes.
- A01 Access control / API1 / API5 / API7: not found. The new route has the S6 close gate and 401, 403, 404 tests. Reads keep their scope. `wait_priority_dropped` and `priority_reminder_at` are never in an answer (H04).
- A02 Misconfiguration / API8: not found. `DEPLOYMENT_STAGE` and `TEST_CLOCK_AT` are validated in `env.ts` and documented in `.env.example`. See F3.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a. No token, hash, or key code changed.
- A05 Injection: not found. All raw SQL is a tagged template. The arrays go as bound parameters with a cast.
- A06 Insecure design / API6: not found. The close needs the close moment from the server clock. The abuse cases AB1 to AB8 are tested or accepted (F1, F2, F3).
- A07 Authentication / API2: n/a. No authentication code changed.
- A08 Data integrity: not found. Five CHECKs bind the schedule (migration test). The history row has a CHECK on the system actor.
- A09 Logging and alerting: not found. The activity log names the ticket, never the reason (S02). The job logs the counts and the step errors with winston metadata. The start logs the clock offset.
- A10 Exceptional conditions: not found. A failed step rolls back its transaction, logs, lets the other steps run, and throws the first error so BullMQ retries.
- API3 Object properties: not found. The answers are mapped field by field; the new fields are listed in the shared schema.
- API4 Resource consumption: not found. The batch is 500 per step; the body limit is 32 KiB; the holiday read is bounded to 400 rows. `EXPLAIN (ANALYZE)` on 10,000 tickets: both selects use their index, under 1 ms (`/tmp/ticketing-waves/s10-be/explain-plans.txt`).
- API9 Inventory: n/a. The route is in api.md; Postman belongs to ARC (T26).
- API10 Third-party APIs: n/a. No outbound call.

## Scan

After the CODE review fixes (r1 F1 strict `TEST_CLOCK_AT`, F3 row lock on the reminder select; r2 APPROVED), on the final code:

`bun run check:security -- --base c8b7fc6 --head HEAD` printed `security-quality: PASS (41 changed files, 1 security scope(s))`.

The two CODE r1 fixes touch this review: F1 closes a way to set a wrong clock by a typo (AB6, A02), and F3 closes a reminder after the wait (BR9). Both have tests. No new finding.

Status: PASS
