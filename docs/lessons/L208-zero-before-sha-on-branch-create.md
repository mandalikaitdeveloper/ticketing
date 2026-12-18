# L208 — A CI step that reads the push `before` SHA handles the all-zero value

Date: 2026-12-18 · Area: tooling · Source: CI failure · Status: active
Keywords: github.event.before, zero SHA, branch create, push, verify-greps, merge base, staging, sop-gate

## Symptom

The first SOP Gate run on the new branch `staging` (run 50228763150, commit `9018b7c`) failed in `frontend-gate`. `verify-greps` said: "cannot find a merge base with 0000000000000000000000000000000000000000". The run on `main` for the same commit passed.

## Cause

A push that creates a branch sends `github.event.before` as 40 zeros. `sop-gate.yml` passes that value as `--base`. `check:security` maps it to `HEAD^`, but `verify-greps.ts` did not.

## Rule

Map an all-zero `--base` to `HEAD^` in every CI step that reads the push `before` SHA.

## Guard

`.agents/skills/frontend-verify/scripts/verify-greps.test.ts` → "an all-zero --base (the push that creates a branch) compares with HEAD^, as check:security does".

## Evidence

Run 50228763150 (`frontend-gate` log); `scripts/check-security-quality.ts:302` (the same mapping).
