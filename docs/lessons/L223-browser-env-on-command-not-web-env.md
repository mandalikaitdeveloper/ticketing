# L223 — Pass VITE_API_URL on the vite command, not in apps/web/.env

Date: 2026-12-22 · Area: tooling · Source: verify · Status: active
Keywords: VITE_API_URL, .env, vitest, browser, worktree, auth.sso, baseline

## Symptom

The web baseline of `feature/it-dashboard-layout` failed 7 tests in `auth.sso.test.ts` and `auth.bridge.test.ts` with `AssertionError: expected [ Array(1) ] to deeply equal [ Array(1) ]`. The same commit is green on `dev` CI.

## Cause

For the browser check, the session wrote `VITE_API_URL=http://localhost:4100` into `apps/web/.env` of the worktree (L053). Vitest runs Vite in mode `test`, which also loads `.env`. The SSO URL tests then build their URLs on that origin.

## Rule

For a browser check, pass VITE_API_URL on the vite dev command; never write apps/web/.env in a worktree that runs tests.

## Guard

None yet. Fold candidate: step 4 of the browser gate in `frontend-testing/SKILL.md`, next to L053. With the file moved out, the same gate passed: 115 files, 849 tests.

## Evidence

`/tmp/itdash/baseline.log` (scratch). Ledger row `baseline` of `docs/plans/2026-12-22-it-dashboard-layout.md`.
