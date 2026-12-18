# L214 — Accept both RESTRICT error codes

Date: 2026-12-19 · Area: backend · Source: execution · Status: active
Keywords: migration test, ON DELETE RESTRICT, 23001, 23503, Postgres 16, Postgres 18, CI, backend-migration

## Symptom

PR #193 failed the CI job `backend-migration`. `ticket-helpers.migration.test.ts:240` expected 23001 for a RESTRICT delete, and CI answered 23503. The local run passed.

## Cause

CI runs Postgres 16, which reports an ON DELETE RESTRICT refusal as 23503. The local Homebrew server is Postgres 18 and reports 23001. Three older migration tests already accept both codes.

## Rule

In a migration test of a RESTRICT foreign key, accept 23001 and 23503, and assert the constraint name.

## Guard

None. The comments in `directory-tables.migration.test.ts` and `ticket-assignment.migration.test.ts` show the pattern.

## Evidence

CI run 50348873525 (job `backend-migration`); fix commit `e2dc6df`.
