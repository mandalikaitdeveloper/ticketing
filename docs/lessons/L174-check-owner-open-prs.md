# L174 — Check the open PRs of the owning position before a fix

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: ownership, position, open pr, fixture, duplicate fix, gh pr list, FE, contract lock

## Symptom

PR #123 fixed `apps/web/src/test/auth/session.fixture.ts` with `role: null`. Kujangga's open FE PRs #89, #103, #104, and #107 already changed the same function. They derive the role with `deriveRole` from the permission keys, which is the better fixture.

## Cause

The fix started from the CI error and the contract. The agent did not list the open PRs of the position that owns `apps/web/**` before it wrote the fix. The merge from `main` into those branches is clean, so nothing broke, but the work was done twice.

## Rule

Before you fix a file that another position owns, list that position's open PRs that change the same file.

## Guard

none yet: a step in `bug-fix` §4 ("Trace the cause") would close it. Command: `gh pr list --state open --json number,headRefName,author`, then `git diff origin/main...origin/<branch> -- <file>` per branch.

## Evidence

PR #123 (`975367f`); `git merge-tree --write-tree origin/main origin/feature/ticket-roles-department-fe` keeps `deriveRole` and adds an unused `role: null` line.
