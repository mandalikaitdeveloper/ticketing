# L213 — Read every SHA you write from git

Date: 2026-12-19 · Area: process · Source: incident · Status: active
Keywords: SHA, commit id, ledger, plan, placeholder, memory, git rev-parse, review record

## Symptom

In `feature/ticket-multi-assignee` the orchestrator wrote two commit ids that git never produced. The plan cited a discovery commit `db6a8b6` (the real one was `5950a67`). A records ledger row cited a placeholder `f1c0a8b`.

## Cause

The orchestrator typed the ids from memory while it wrote a long document, before it read them from git.

## Rule

Copy each commit id from git output in the same call, never from memory.

## Guard

None. `review-loop.md` binds a review to a SHA, but no script checks that a cited SHA exists.

## Evidence

`docs/plans/2026-12-18-ticket-multi-assignee.md` (both fixed before commit); the session transcript of 2026-12-18.
