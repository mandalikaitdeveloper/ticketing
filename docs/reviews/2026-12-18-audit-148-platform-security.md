# Security review: audit-148-platform (BE, track T2)

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `0b1dc0e`, head: the branch `bugfix/audit-148-platform`.

Scope: apps/api (activity-log service, controller, and processor; integration-client service; worker, server, and integration-auth middleware; attachment-cleanup queue; lib comments; tests)
Skill: backend-security-review
Findings: one medium finding F1 (fixed, see Findings); none open
Remediation: F1 fixed in the lock release of `clean` retries
Re-review: the checklist and the walk below were run on `git diff 0b1dc0e..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. The guards of the six integration-client routes and of `GET /clean/:jobId`
are unchanged; the new table-driven tests prove 401, 403, and unchanged rows (A04). The activity-log controller
now calls the service for the clean job. `requirePerm(activityLogClean)` still runs before the handler.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| A04: 401 and 403 on every integration-client route and on `GET /clean/:jobId` | `integration-client.routes.test.ts` (`$name: 401 without a token ...`), `activity-log/route.test.ts` |
| A05: the clean lock and the enqueue move to the service | `activity-log/service.test.ts` (`enqueueClean and getCleanStatus`) |
| A06, A07: retries and worker limits | `activity-log/schedule.test.ts`, `queues/ticket-attachment-cleanup.schedule.test.ts` |
| A10: stable order, mapped fields | `activity-log/service.test.ts`, `integration-client.service.test.ts` |
| A11: service errors | `auth/refresh.service.test.ts`, `me/me.service.test.ts`, `integration-client.service.test.ts` |

## Findings

- **F1 (medium, fixed in code review round 1):** `clean` now has 3 attempts. The first design released the clean lock after each attempt, so a retry could run beside a new clean request. Fix: the processor releases the lock only on success, and the worker releases it only after the last failed attempt (`isFinalAttempt`). Tests: `processor.test.ts` (`clean lock across retries`).

No finding of severity high or medium is open.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route or gate changed. The actor email still comes from the session (`c.get("user")`).
- Audit (S02): `logActivity` stays in the controller after the service returns. A failure of the log call no longer releases the lock of a queued job, so the lock cannot be released while the job still runs.
- SQL (D04, D09): no new raw SQL. The list adds a `select` and a unique tie-break; no loop, no N+1.
- Input (S06): no new input path. The job payload keeps its zod check in the worker.
- Data exposure and logs (S03, S26): the activity-log list returns the same five fields as before. New log lines carry the job id and the error message only.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Resource limits: the worker sets `concurrency: 1` and `lockDuration: 600000`. Retries are bounded to 3 attempts.
- Test hygiene: shared-table deletes in tests are scoped to the rows of each test file (T06). `setup.ts` keeps its global reset by design.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| clean enqueue | ok: body is validated by `RequestActivityLogSchema` | ok: the lock returns 409 | ok: 403 without the clean key | n/a | n/a | n/a | n/a |
| clean status | ok: `jobId` is validated | ok: read only | ok: 403 without the clean key (new test) | n/a | n/a | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: found. A repeat clean request is 409 while the lock holds.
- Race conditions: found (F1): fixed.
