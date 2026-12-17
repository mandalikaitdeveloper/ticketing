# L181 — Check open branches and worktrees before a fan-out

Date: 2026-12-17 · Area: process · Source: user · Status: active
Keywords: fan-out, orchestrator, duplicate, open pr, worktree, branch, no-merged, scope

## Symptom

The orchestrator launched four wave 1 tracks for FRM Rev.01. Two tracks (NODE_ENV; history clock and `uploader_id`) and the LG-07 label repeated work of `bugfix/rev01-followups` (PR #133). That branch had started 25 minutes earlier in another worktree. One PR (#134) was closed as a duplicate, and one track was paused and rescoped.

## Cause

The orchestrator read the decisions plan and the PRD, but did not list the other worktrees and unmerged branches before the fan-out. L174 covers a single fix; the fan-out step of the orchestrator had no such check.

## Rule

Before a fan-out, list the open PRs, unmerged branches, and worktrees that change the same scope.

## Guard

Skill line in `.agents/skills/orchestrator/SKILL.md` → O5: run `git worktree list`, `git fetch origin --prune`, and `git branch -r --no-merged origin/main`, and read each match before you create a track.

## Evidence

PR #133 (first commit 89bb1ef at 12:48 +0700) and PR #134 (first commit 241e63e at 13:13 +0700); PR #134 closed 2026-12-17.
