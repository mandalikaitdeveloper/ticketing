# CODE review r2: ticket-waiting-automation, BE track (S10)

Reviewed commit: e3d72ae. Delta: `55893fa..e3d72ae` (the fixes of round 1). Diff base of the slice: c8b7fc6.
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, a new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 2 of 5. Earlier findings: `docs/reviews/2026-12-17-ticket-waiting-automation-be-code-r1.md` (F1 to F3)

Verdict: APPROVED. No finding.

Summary (reviewer): F1 (strict `TEST_CLOCK_AT`), F2 (ERD actor), and F3 (`FOR UPDATE OF t` on the reminder select) are fixed. `FOR UPDATE OF t` is valid before `ON CONFLICT`. Under READ COMMITTED PostgreSQL rechecks the `WHERE` of a row that changed during the lock wait. No deadlock with the drop step (it runs before, in the same job, under the Redis lock) or with an answer (it locks only its own ticket). The validator accepts `Z`, `+07:00`, and a millisecond fraction; every value that `env.test.ts` calls valid matches the regex.

Coverage: idempotency not found; race conditions not found; N+1 not found.

## Candidate lessons

None new. The lessons of round 1 stand.
