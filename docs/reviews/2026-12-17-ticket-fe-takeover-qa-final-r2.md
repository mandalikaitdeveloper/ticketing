# QA final review r2 — FE takeover QA report

Reviewed commit: `62e20ad` (`docs/qa/2026-12-17-ticket-fe-takeover.md`; the code under test is `061e64a`). Previous round: [r1](2026-12-17-ticket-fe-takeover-qa-final-r1.md).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only. Author: Claude Sonnet 5.5, position QA. Round 2 of 3.
Scope: the r1 fixes, plus a repeated sample. The r1 reviewers had not opened the test files. For r2 the author extracted the AC text, the report Result, and the test body of 30 rows per BB slice (half PARTIAL) and of 22 WB rows into evidence files under `/tmp/qa-final/rev/`. Binding rows as in r1 (L199).

## Verdicts

| Slice | Verdict | Findings |
|---|---|---|
| S1 (BB1–BB128) | REVISE | 6 medium (BB2, BB33, BB45, BB46, BB51, BB67) |
| S2 (BB129–BB256) | REVISE | 6 medium (BB129, BB131, BB191, BB208, BB213, BB219) |
| S3 (WB, Findings, Security, Result) | REVISE | 4 high (WB6, WB28, WB32, WB35 marked PASS), 4 medium (WB4, WB8, WB24, Result), 4 low |

## Dispositions

| Finding | Disposition |
|---|---|
| S1 BB2, BB33, BB45, BB46, BB51, BB67; S2 BB129, BB131, BB191, BB208, BB213, BB219 | **Accepted.** Each cited test proves the FE side (the request, the render) and not the API outcome that the AC states (201, 409, stored rows, a boundary). All twelve are PARTIAL now with the missing clause named |
| S3 WB6 (high), WB4, WB8, WB24, WB28, WB32, WB35 | **Accepted.** All seven are PARTIAL with the missing clause named. WB6 (ticket BR32) is part of Q1 |
| S3-8 Result vs rule (medium): "Q1 and Q2 are marked low in the Gaps table" | **Rejected.** The Gaps table marks BB24, BB25, and BB76 as `medium` (the Risk column of `docs/qa/2026-12-17-ticket-fe-takeover.md`, section Gaps). The Result bullet now names the three medium gaps. FAIL follows the rule: a medium Gap is not low-risk |
| S3-9, S3-10 (low): Findings mix tested-head and `main` states; N2 reads as fully fixed | **Accepted.** N4, N7, N9 read "open in this branch head; fixed on `main`". N2 reads "partly fixed" with R3-1 open |
| S3-11, S3-12 | No defect. They confirm the counts and the verdicts of the security and CODE records |

## Systematic fix after the sample

The sample showed 12 false PASS rows in 60 BB rows and 7 in 22 WB rows. The author did not fix only the named rows. Four agents re-checked every row that was still PASS (151 BB and 64 WB rows) with a strict rule: PASS only if every clause of the AC or BR is asserted by a cited test or case. Result: 100 BB rows and 51 WB rows moved to PARTIAL, and 1 BB row (ticket/work AC29) moved to GAP. The report now holds 50 PASS, 182 PARTIAL, 24 GAP in 256 BB rows, and 13 PASS, 51 PARTIAL, 4 GAP in 68 WB rows.
The strict rule counts an API outcome (a status code, a stored row, an order) as "not shown" when the FE test does not assert it. That outcome belongs to the BE tests. This is why PARTIAL is the most common result.

## Fix commit

`docs(qa): apply the strict row check after review r2`, the commit after `62e20ad`.
