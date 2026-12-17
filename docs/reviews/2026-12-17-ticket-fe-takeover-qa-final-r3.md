# QA final review r3 — FE takeover QA report

Reviewed commit: `57a24cb` (report content last changed in `72265e0`; the code under test is `061e64a`). Previous rounds: [r1](2026-12-17-ticket-fe-takeover-qa-final-r1.md), [r2](2026-12-17-ticket-fe-takeover-qa-final-r2.md).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only. Author: Claude Sonnet 5.5, position QA. Round 3 of 3 (the cap).
Scope: the strict re-check of r2. The author gave each reviewer an evidence extract with **all** remaining PASS rows of its slice (the AC text, the Result, the body of every cited test) and a random sample of PARTIAL rows. Binding rows as in r1 (L199).

## Verdicts

| Slice | Verdict | Findings |
|---|---|---|
| S1 (BB1–BB128) | REVISE | 5 medium (BB43, BB58, BB68, BB69, BB119) |
| S2 (BB129–BB256) | REVISE | 3 medium (BB133, BB167, BB169) |
| S3 (WB, Findings, Security, Result) | REVISE | 1 medium (WB49) |

No high finding. The S3 reviewer found no defect in the counts, the Gaps table, the Result rule, the Findings statuses of N2, N4, N7, N9, or the security table.

## Dispositions

| Finding | Disposition |
|---|---|
| BB43 (200 on the queue), BB58 (422), BB68 (422, 409), BB69 (200 plus 409 for two requests), BB119 (a question with markup, both roles), BB133 (server refusal of an empty file), BB167 and BB169 (counts of fixture C) | **Accepted.** Each cited test or case proves the FE side, not the clause that the reviewer names. Each row is PARTIAL now, with the clause named in the note |
| WB49 (auth BR5: the ERP session ends) | **Accepted.** PARTIAL. The ERP end is an ERP fact, and every browser run used a mock |

## Loop closure

- Every accepted finding is fixed in the commit `docs(qa): fix the rows that review r3 found unsupported`. After the fix: BB 256 rows with 42 PASS, 190 PARTIAL, 24 GAP; WB 68 rows with 12 PASS, 52 PARTIAL, 4 GAP.
- The cap of 3 rounds is reached with the verdict REVISE. No finding is open: the reviewers read all 50 PASS rows of the BB table and all 13 PASS rows of the WB table in this round, and every finding names a row that the fix downgraded. The 42 BB and 12 WB PASS rows that remain were read in full and had no finding.
- No round 4 runs (the cap). The remaining risk: the PARTIAL rows were sampled, not read in full. A PARTIAL row can still hide a missing central clause that would make it a GAP. A wrong PARTIAL does not make the Result less strict, because the Result is FAIL for the three medium Gaps.
- The Result of the report stays **FAIL** (Q1 and Q2). This is not a reviewer finding; it follows from the rule.
