# Review: be-qa-gaps-2, CODE review, round 1

Date: 2026-12-18 · Branch: `bugfix/be-qa-gaps-2` · Reviewer: codex:gpt-6-luna, effort medium, read-only (the CLI, model, and effort come from the orchestrator spec of this job) · Commit reviewed: `8e875c0` (4 slices: 5 + 5 + 5 + 3 files)
Binding rows (L199): the AC rows named in each slice spec: automation AC17, AC37; assignment AC5; work AC44, AC60, AC38; department AC20, AC31; reply AC32, AC55, AC59, AC64; summary AC1 to AC6; rbac AC14, AC23; it-calendar AC13, AC44; notification AC23, AC30; auth AC5.

Verdict: CHANGES REQUESTED (9 findings, all accepted)

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| S1-1 | medium | AC17 test checks the drop moment but not the reminder moment | accepted; the test asserts the reminder too |
| S1-2 | medium | AC37 test checks no `replied` row time and no calendar bar start | accepted; the test asserts the `replied` row and the bar start (`listEntries`) |
| S1-3 | medium | AC60 test checks the mark only, not the stored new target | accepted; the test asserts `target_at` |
| S1-4 | low | the SSO session of the AC20 test is deleted only after a success | accepted; `afterEach` deletes by prefix (also in the calendar test) |
| S2-01 | medium | the scope test skips the list routes (`GET /tickets`, `GET /tickets/worklist`) | accepted; a second test checks both list routes (mutation: own-list filter) |
| S2-02 | low | the AC64 title says "key only" but the test checks three fields | accepted; the test checks the exact field set of the row |
| S3-1 | low | AC13 calendar title is longer than 25 words | accepted; title shortened (also AC37, AC60, AC64, AC20) |
| S4-1 | medium | the FE AC38 test cannot prove a rename after a login | accepted; the title says "(screen)" and names the BE tests that prove the current name |
| S4-2 | medium | the FE AC32 test cannot prove the random key | accepted; the title says "(screen)"; a BE test (AC32, `../../etc/passwd.png`) proves the key and name |

Reviewer notes: no finding on cleanup order, hooks, `.skip`, or `.only`. All findings are tests that prove less than the AC row that the title names. No finding is a production defect.

Candidate lessons: a test titled with an AC id must assert every clause of the row, or the title names the part it proves (findings S1-1, S1-2, S1-3, S2-01, S4-1, S4-2). Guard: none yet. A line in `backend-testing/SKILL.md` is a follow-up.
