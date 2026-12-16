# CODE review, round 2: ticket-notification, BE track (S9)

Stage: CODE. Track: `be` (tasks T7 to T16).
Reviewed commit: f962708. Earlier round: [r1](2026-12-17-ticket-notification-be-code-r1.md) (commit 446ea7c). Diff base: 9649e0e.
Reviewer: Codex CLI, `gpt-6-luna`, effort `medium`, read-only, a new session for each slice. Cap: 5 rounds.
Scope: only the two slices that were not `APPROVED` in round 1. Slices 1, 3, and 5 were `APPROVED` with no finding in round 1, and no file of them changed.

## Verdicts

| Slice | Question | Verdict | Findings |
|---|---|---|---|
| 2 jobs and worker registration | Does the rejection of round 1 F1 hold? (no code change) | APPROVED | none. The reviewer confirms that one statement judges status and target on one snapshot, that a later commit does not undo a miss that already happened, and that a row lock would delay ticket actions without preventing a wrong row |
| 4 other tests | Delta `446ea7c..f962708` (F1 processor tests, F2 fixture filter, F3 error text) | APPROVED | none |

The loop ends: every slice has `APPROVED` at its last reviewed commit. Slices 1, 3, and 5 were approved at 446ea7c; their files are the same at f962708 (the delta of round 2 holds only test files of slice 4 and the round 1 record).

## Candidate lessons

None new. The two of round 1 stand.
