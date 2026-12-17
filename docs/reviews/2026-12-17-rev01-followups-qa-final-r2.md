# QA final review: rev01-followups and the frm-audit-gaps re-test, commit 56301c9, round 2

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Started by the QA holder (Mikael) through the QA session. Stage: CODE (QA final review, team mode), delta round `188e8b0..56301c9` plus a new task (check every WB row).
Reviewed commit: `56301c9`. The reviewer was read-only and ran no test.

## Disposition (QA)

| ID | Severity | Disposition |
|---|---|---|
| F1 | low | The verdict is BLOCKED, so the round counts as unread for the WB check (`.agents/prompt-review.md` rule 8). The reviewer found no leaking Q1 key form and no counterexample for BB30. It accepted F2, F4, F5, F6 as fixed and accepted the rejection of F3. It did not finish the row-by-row WB1 to WB15 check. QA ran that check itself with `grep` and `sed` (all cited tests exist at the cited lines; two cited source lines of WB6 and WB7 were wrong and are fixed in `16578fa`). Round 3 sends the WB check alone, with a list of the files to open. |

Candidate lesson: a review spec that asks for a row-by-row check of 15 rows with 20 files needs a short file list and a narrow task, or the reviewer ends BLOCKED. Not written as a lesson yet (one occurrence).

## Reply of the reviewer (as received)

Verdict: BLOCKED

Summary: F2, F4, F5, and F6 are addressed in the delta, and the rejection of F3 is accepted: the instruction says to update the Result line and finding statuses while preserving Ragel's BB and WB rows. The cited evidence of several rows and of the re-test citations is confirmed, but not every WB1–WB15 source line and test title was verified, so the required row-by-row check cannot be certified.

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/qa/2026-12-17-frm-audit-gaps.md:213
  evidence: The Q1 key-form examples and BB30 filename cases are consistent with the inspected redaction and filename code. No leaking listed form or counterexample found. The reviewer did not inspect every cited WB source and test pair in the followups report.
  fix: Complete the row-by-row WB1–WB15 source and test citation check before treating this review as complete.

Coverage: round 1 review record; round 2 delta; followups report WB1–WB15 table; frm-audit-gaps re-test section including WB13, WB15, Q4, Q5, Q6, the Q1 key-form table, and BB30; plan; diffs for PR #133 and later fixes; `request.logger.ts`, `document-file.ts`; selected cited tests.
Limitations: did not verify every WB1–WB15 cited source line and test title against its file, or inspect all module README content. No tests, gates, or repository writes were run.
