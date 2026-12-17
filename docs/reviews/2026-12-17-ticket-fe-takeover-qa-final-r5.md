# QA final review r6 — FE takeover QA report after the FE gap tests

Reviewed commit: `64ea7eb` (`docs/qa/2026-12-17-ticket-fe-takeover.md`; code under test `b8cd650`). Previous record: [r4 and r5](2026-12-17-ticket-fe-takeover-qa-final-r4.md).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only. Author: Claude Sonnet 5.5, position QA. This is the delta round of the dispatch "cite the FE gap tests".
Slices: S1 = the 24 rows that were GAP, with the FE and BE test bodies in an evidence extract; S2 = Result, Run r5, Security review, Findings, Not covered, Sign-off. Binding rows as in r1 (L199).
QA ran the 10 new FE test files before the round: 33 tests pass.

## Verdicts

| Slice | Verdict | Findings |
|---|---|---|
| S1 | REVISE | 2 medium: BB103 (work AC29), BB199 (department AC18) |
| S2 | REVISE | 1 medium (Result wording), 1 low (stale sentence) |

## Dispositions

| Finding | Disposition |
|---|---|
| S1 BB103: the AC says 200, the BE route test asserts 201, the FE test does not assert a status | **Accepted.** PARTIAL. AC text and code differ; named in BE-6 (owner SA/BE) |
| S1 BB199: "no endpoint sets head or backup" is not asserted for every endpoint | **Accepted.** PARTIAL with the missing clause named |
| S2 FE-1: "the 24 gap rows are closed" overstates, because AC25 is N/A | **Accepted.** The Result bullet now says "except dashboard AC25 (N/A, only the nearest case is tested)" |
| S2 FE-2: a stale sentence about a missing `report-r5.md` | **Accepted.** Removed |
| S1 and S2 on the N/A mark of dashboard AC25 | No finding. The reviewer accepted the N/A (S7 is merged) |

All accepted findings are fixed in the commit that follows `64ea7eb`. The reviewer confirmed: the Result FAIL follows the rule, five medium BE findings cover ten medium-gap ACs, and the FE security record has no open high or medium finding.
The fixes of this round were not reviewed again (medium effort; the fixes are two notes and two text changes).
