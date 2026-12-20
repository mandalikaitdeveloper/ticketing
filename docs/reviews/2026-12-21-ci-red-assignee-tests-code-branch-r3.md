# CODE review r3: CI red after the assignee picker fix

- Stage: CODE, round 3 (delta only: lessons L217 and L218, the plan Record, three ledger rows; no code)
- Reviewed commit: `dc1ab270` (delta `2ed8fe4b..dc1ab270`)
- Reviewer: `codex:gpt-6-luna`, effort medium, read-only, `CODEX_HOME=~/.codex`

## Verdict

```
Verdict: REVISE
Summary: L217’s rule exceeds 20 words: 15? Count is 15, within limit. L218’s rule is 14 words. Found one record mismatch: lesson L217 says “helper” but plan lists no helper among created rows; supplied diff cannot verify whether this contradicts earlier records.
Findings:
- id: F1
  severity: low
  path: docs/lessons/L217-test-file-cleans-own-rows.md:11
  evidence: Lesson says `beforeAll` created “a helper”; plan’s root-cause record lists 7 tickets, 5 persons, and 2 departments, with no helper. Diff does not establish whether “helper” means a created row.
  fix: Clarify what “helper” refers to, or remove it if it is not a created row.
Coverage: Compared lesson claims, index rows, plan record, QA/Lessons fields, ledger entries against supplied r2 and delta. Checked lesson rule sentence lengths and cause/guard statements.
Limitations: Read only supplied delta and r2. Could not verify earlier records or referenced files beyond these inputs.```

## Dispositions

- F1 (low): accepted. The plan Record named 7 tickets, 5 persons, and 2 departments, and left out the ticket helper that the Design section and L217 name. Fixed in `6bd68610`: the Record now lists 2 departments, 5 persons, 7 tickets, and 1 ticket helper. No lesson: a one-step wording slip.
