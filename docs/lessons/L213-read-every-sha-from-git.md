# L213 — Copy commit IDs from git

Date: 2026-12-19 · Area: process · Source: execution · Status: active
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

Both ids were caught before their commit, so git holds no trace of them. Session tool output, 2026-12-18 and 2026-12-19: `git log --oneline origin/dev..HEAD` listed `5950a67 docs(ticket): discovery of multiple IT staff per ticket`, and the replace step then printed `replaced 3` for `db6a8b6`. Before the records commit, the fix step printed `fixed with 04f671c8`, and `grep -c f1c0a8b` printed `0`. The corrected rows are in `docs/plans/2026-12-18-ticket-multi-assignee.md` (ledger rows `self-review SA` and `records`).
