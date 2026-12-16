# L170 — Mark a PR ready before you wait for ci-ok

Date: 2026-12-17 · Area: tooling · Source: execution · Status: active
Keywords: draft, ci-ok, pr, ready, gh, sop-gate

## Symptom

PR #105 and PR #106 showed every check `completed / skipped`, also `ci-ok`, so a wait for `ci-ok` ended with no result.

## Cause

`sop-gate.yml` runs no job for a draft PR (`changes` and `ci-ok` have `github.event.pull_request.draft == false`). `gh.ts pr create --draft` opens a draft, and `gh.ts` has no `ready` command.

## Rule

Mark the PR ready with gh pr ready before you wait for ci-ok; drafts run no job.

## Guard

none yet: worker specs of 2026-12-17 say "mark it ready with `gh pr ready <n>`"; a `gh.ts pr ready` command or a branch-finish line would close it.

## Evidence

`.github/workflows/sop-gate.yml:5` and `:41`; PR #105 (orchestrator) and the S1 report `/tmp/ticketing-waves/s1-be/REPORT.md` section 10.
