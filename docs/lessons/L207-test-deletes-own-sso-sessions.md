# L207 — A test that creates SSO sessions deletes them in its own hook

Date: 2026-12-18 · Area: backend · Source: review · Status: active
Keywords: SSO session, ssoSession, cleanup, hook, prefix, deleteMany, test isolation, cleanupTickets

## Symptom

In PR #171 and PR #170, review found route tests that left their SSO sessions in the test database. After `deleteMany` was scoped per file, 30 SSO tests that counted every row failed.

## Cause

`cleanupTickets` deletes tickets and persons, not sessions. A test that counts all sessions then sees rows of other files.

## Rule

Delete the SSO sessions a test creates in its own hook, and scope each count to them.

## Guard

None yet. `apps/api/src/test/helpers/scope.ts` (`fileStart()`) gives the per-file time bound.

## Evidence

`docs/reviews/2026-12-18-be-qa-gaps-2-code-r2.md` (R2-1); PR #170 commit `d466989`.
