# CODE review, round 1: ticket-solution-clock-exceptions

- Reviewer: `codex:gpt-6-luna`, effort medium, read-only.
- Reviewed commit: `a4a2e48`.
- Plan: `docs/plans/2026-12-17-ticket-solution-clock-exceptions.md`.

## Attempt 0: whole diff

The reviewer read the whole diff of 17 files in one session. It read about 150 of 613 diff lines.
The verdict was BLOCKED with zero findings. This is not an approval.
The cause is on the author side: the target was too big. Round 1 split the diff into three slices.

## Slices

| Slice | Scope | Verdict |
|---|---|---|
| A | C4 fix and Q4 tests | REVISE (1 medium, 2 low) |
| B | Q5 comments and ADR 0021 | REVISE (1 low) |
| C | F2 docs and status rows | APPROVED, no findings |

## Findings and dispositions

| Id | Severity | Finding | Disposition |
|---|---|---|---|
| A-F1 | medium | The `workload` case asserts exact counts of 1. Other open tickets of S1 can make it flaky. | Accepted. The case now reads the S1 counts before and after the insert and asserts a growth of 1 for both. |
| A-F2 | low | The close-without-response path of an IT Admin has no direct test. | Rejected with evidence. `solutionOf` reads no actor. IT Staff and IT Admin call the same `closeWithoutResponse`. The guard is the same for both. |
| A-F3 | low | `priority-counts` and `category-counts` check only `generated_at`. | Accepted. The titles and a comment now say that these cases check the handler stamp, not a count. |
| B-F1 | low | The doc comment in `apps/api/src/lib/clock.ts` says "never `new Date()`". It contradicts the six exceptions. | Accepted. The comment now names the six exceptions and points to ADR 0021. |

## Fix commit and checks

The fix commit follows `a4a2e48`. Checks run after the fixes:

- `clock-default.test.ts` and `work.solution.service.test.ts`: 5 pass, 0 fail.
- `clock-default.offset.test.ts` with `TEST_CLOCK_AT` 400 days ahead: 31 pass, 0 fail.
- API typecheck: exit 0.

## Result

Round 1 verdict: REVISE, all accepted findings fixed. Round 2 reviews the delta since `a4a2e48`.
