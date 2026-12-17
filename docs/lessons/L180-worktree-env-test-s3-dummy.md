# L180 — A new be worktree needs the CI dummy S3 values in .env.test

Date: 2026-12-17 · Area: tooling · Source: verify · Status: active
Keywords: worktree, env.test, S3, envalid, setup, dummy, orchestrator

## Symptom

`bun run --cwd apps/api test src/test/auth` in a new worktree stopped at start: envalid reported `S3_ACCESS_KEY_ID`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, and `S3_SECRET_ACCESS_KEY` as missing.

## Cause

The orchestrator copied `apps/api/.env.test` from the main checkout, which has no `S3_*` values. The CI jobs set dummy values in `.github/workflows/sop-gate.yml`, so CI passed while the local run failed.

## Rule

When you set up a be worktree, add the CI dummy S3_* values to its .env.test.

## Guard

Skill line in `.agents/skills/orchestrator/SKILL.md` → O5 "Worktree environment" step 3: copy the `S3_*` values of the `backend-integration` job into `.env.test`.

## Evidence

Run on `bugfix/sso-error-429-erp-label` at a4ff0ab: exit 1 before the fix, `169 pass, 0 fail` after.
