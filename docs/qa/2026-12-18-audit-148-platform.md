# QA: audit-148-platform

Date: 2026-12-18 · Branch: `bugfix/audit-148-platform` · Plan: [2026-12-18-audit-148-platform](../plans/2026-12-18-audit-148-platform.md)
Modules: [auth](../modules/auth/README.md)
Head commit: `c325fa5` (last code commit; only docs commits follow it) · Team mode: team · QA holder: Mikael Aditya N (delegated to the orchestrator)
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-18 (delegated: the user authorized the orchestrator on 2026-12-18 to finish and merge all Ticketing work without confirmation; QA final review APPROVED on `17b4536`)

## Environment

- API: not started; tests call `app.request()` · Web: not used · Database: `ticketing_a148p_be_test` (Redis DB 8)
- Accounts per role: session tokens from `createSessionToken` (system, read, manage, none)
- Tools: `bun test --serial`, `codex exec` for the CODE review

## Black box

The change has no new behavior for a user. The wire shape of every endpoint is unchanged. The cases below prove the status codes the issue names.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | A04 | permission | Call each of the six integration-client routes without a token | 401, rows unchanged | 401 | PASS | `integration-client.routes.test.ts` (6 table rows) |
| BB2 | A04 | permission | Call the same routes with a token without the key, and with read only on manage routes | 403, rows unchanged | 403 | PASS | same file |
| BB3 | A04 | permission | `GET /api/app/activity-logs/clean/:jobId` without a token, and with a token without the clean key | 401 / 403, the queue is not read | 401 / 403 | PASS | `activity-log/route.test.ts` |
| BB4 | A05 | main | `POST /clean` twice while the lock holds | 202, then 409 | 202, 409 | PASS | `activity-log/route.test.ts` (existing cases, unchanged) |

## White box

Findings of issue #148 for this track. Item ids are the audit ids.

| ID | Item | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | A04 | `integration-client.route.ts:19-24` | 401 and 403 per route | `integration-client.routes.test.ts` → `$name: 401 without a token, 403 without permission, rows unchanged` | PASS | |
| WB2 | A04 | `activity-log.route.ts:33` | 401 and 403 on clean status | `activity-log/route.test.ts` → `401 without token, and the queue is not read` | PASS | |
| WB3 | A05 | `activity-log.service.ts:19` (`enqueueClean`) | lock taken, job added, lock released when `add` fails | `activity-log/service.test.ts` → `when the queue refuses the job, the lock is released` | PASS | |
| WB4 | A05 | `activity-log.service.ts:19` | second request while locked is 409 and adds no job | `activity-log/service.test.ts` → `a second enqueue while the lock is held is 409` | PASS | |
| WB5 | A05 | `activity-log.service.ts:45` (`getCleanStatus`) | 404 unknown job, state of a known job | `activity-log/service.test.ts` → `getCleanStatus is 404 ...` | PASS | |
| WB6 | A06 | `activity-log.service.ts` (`clean` options) | 3 attempts, exponential backoff | `activity-log/service.test.ts` → `enqueues a clean job with 3 attempts` | PASS | |
| WB7 | A06 | `activity-log.processor.ts:74` | `wipe` scheduler options | `activity-log/schedule.test.ts` → `the wipe scheduler retries 3 times` | PASS | |
| WB8 | A06 | `attachment-cleanup.queue.ts:40` | `retry` scheduler options | `queues/ticket-attachment-cleanup.schedule.test.ts` → `both schedulers retry 3 times` | PASS | |
| WB9 | A06 | `activity-log.processor.ts` (`finally`) | a failed attempt keeps the lock, success releases it | `activity-log/processor.test.ts` → `clean lock across retries (A06)` | PASS | review round 1 finding S1-F1 |
| WB10 | A07 | `activity-log.processor.ts:83` | `concurrency 1`, `lockDuration 600000` | `activity-log/schedule.test.ts` → `the worker runs one job at a time` | PASS | |
| WB11 | A08 | `worker.ts:44`, `activity-log.processor.ts` (renewal), `server.ts:78`, `integration-auth.ts` | release and renewal errors are logged; `void` has a reason | no test: the listener and the interval run in the worker process | n/a | Reviewed by reading the diff (code r1, r2) |
| WB12 | A10 | `activity-log.service.ts:96` | `select`, `mapResponse`, order `created_at desc, id desc` | `activity-log/service.test.ts` → `rows with the same created_at come back by id descending` | PASS | |
| WB13 | A10 | `integration-client.service.ts:78` | order `name asc, code asc` | `integration-client.service.test.ts` → `clients with the same name are listed by code` | PASS | |
| WB14 | A11 | `integration-client.service.ts` (`setStatus`) | 404, no auth generation bump | `integration-client.service.test.ts` → `setStatus on an unknown client is 404` | PASS | |
| WB15 | A11 | `auth.service.ts:152` | `Refresh token expired` with a live session | `auth/refresh.service.test.ts` → `a refresh token past its own expiry is 401` | PASS | |
| WB16 | A11 | `me.service.ts:17,21` | `Session required`, `Session ended` (unknown, ended, expired, other sub) | `me/me.service.test.ts` → `a caller without a session id (fid) is 401 Session required`; `an unknown session id`, `an ended session`, `an expired session`, `a session id that belongs to another sub` (each 401 Session ended) | PASS | |
| WB17 | G14 | `integration-client.service.ts`, `auth.service.ts:131`, lib files | JSDoc `@throws`; English comments | no test: comments only | n/a | Gate `check:conventions` is green |
| WB18 | T06 | `test/helpers/scope.ts` and 25 test files | no unscoped `deleteMany` on the three tables outside `setup.ts` | `grep` over `src/test` returns only `setup.ts`; full suite green | PASS | `setup.ts` stays global by design |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-18-audit-148-platform-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna`, round 2, verdict APPROVED, records
`docs/reviews/2026-12-18-audit-148-platform-code-r1.md` and `...-r2.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | code review r1 (S1-F1) | A retried `clean` job released the lock after a failed attempt | BE | fixed in `c325fa5` |
| Q2 | medium | first full run | T06 scoping exposed 30 SSO tests that count all session rows | BE | fixed in `d466989` |

Not in this track (recorded for the issue): A15 is an OIDC protocol exception recorded by T4, no code change.
A11 parts for `notification.service` and `holiday.service`, G07, G11, T05, T07, and the `holiday` part of T06 belong to other tracks.

## Verification run (this session)

- `bun run check:bun`: exit 0. `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`: exit 0.
- `bun run --cwd apps/api test`: 2845 pass, 51 skip, 0 fail (the skips are the existing conditional `describe.skip`, T05).
- `bun scripts/check-parity.ts --strict`: exit 0. `bun run check:security`: PASS.

## Sign-off

- [x] Every BB and WB row is PASS or n/a with a reason.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-18 (delegated: the user authorized the orchestrator on 2026-12-18 to finish and merge all Ticketing work without confirmation; QA final review APPROVED on `17b4536`)
