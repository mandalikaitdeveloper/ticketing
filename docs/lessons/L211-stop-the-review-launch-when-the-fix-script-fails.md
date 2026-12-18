# L211 — Stop the review launch when the fix script fails

Date: 2026-12-18 · Area: workflow · Source: incident · Status: active
Keywords: review loop, delta, empty diff, python heredoc, set -e, void round, codex exec

## Symptom

PLAN review r3 of `ticket-target-start` reviewed an empty delta. The reviewer repeated the five r2 findings, and one review round was lost.

## Cause

One shell call ran the fix script, the commit, and the reviewer launch on separate lines. The fix script failed on an assertion. The shell ran the next lines anyway, so the commit held only the review record.

## Rule

Run the fix and the review launch in separate calls. Check that `git diff --stat` shows the intended files before you commit and launch.

## Guard

None. `review-loop.md` step 1 binds a round to a complete target, but no script checks an empty delta.

## Evidence

`docs/reviews/2026-12-18-ticket-target-start-plan-r3.md` (void round, delta of 0 bytes); `plan-r4.md` closed the same findings.
