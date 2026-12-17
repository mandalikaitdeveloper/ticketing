# QA final review r6 — FE takeover QA report, final round

Reviewed commit: `4ce844f` (`docs/qa/2026-12-17-ticket-fe-takeover.md`; code under test `8ed3be3`, which holds PR #161 `8771c57`). Previous records: [r1](2026-12-17-ticket-fe-takeover-qa-final-r1.md) to [r5](2026-12-17-ticket-fe-takeover-qa-final-r5.md).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only. Six slices ran in parallel as separate processes, one output file each. Author: Claude Sonnet 5.5, position QA.
Slices (L199): S1 BB1–BB128, S2 BB129–BB256, S3 and S4 the two halves of "Backend ACs" (each with every AC that PR #161 closed, plus a random sample), S5 White box and the 24 closed gap rows, S6 Result, Findings, Security, Environment. Binding rows as in r1.
QA re-ran the 10 FE gap test files on this head (33 tests pass) and re-checked every BE citation against the head (all titles found; the known backslash escape of `lib/document-file.test.ts` is the one false alarm).

## Verdicts and dispositions

| Slice | Verdict | Findings | Disposition |
|---|---|---|---|
| S1 | REVISE | 6 (labelled high): BB13, BB66, BB114, BB115, BB118, BB124 | **Accepted:** BB66 (assignment AC44: no screen proof of the history row), BB114, BB115 (work AC58, AC59: marks on the detail and in Tiket Saya) → PARTIAL. **Rejected:** BB13 (`ticket-detail.test.tsx:154` asserts "Menunggu ditinjau tim IT."), BB118 (the order of Tiket Saya is a server clause; the BE test proves it), BB124 (the AC states only the 409 and no reply; both are proven by the BE test). The "high" label has no security or data-loss basis; I count them as medium |
| S2 | REVISE | 2 medium: BB125, BB250 | **Rejected.** BB125 (reply AC12) is a pure screen AC with its FE test and has no API clause. BB250 (notification AC32): which 20 of 25 the API returns is a server clause (BE test); the panel renders the list it gets |
| S3 | REVISE | 1 medium: ticket/work AC64 | **Accepted.** GAP (low): "Masih bermasalah" has no failed-history-insert test |
| S4 | REVISE | 1 medium: rbac AC5 | **Rejected.** `work.route.test.ts:210` asserts 201 for the holder of both keys and 404 for Dani; it creates the stored reply count 1 |
| S5 | REVISE | 3 medium: WB30, WB37, WB38 | **Accepted.** PARTIAL with the unproven part named |
| S6 | REVISE | 2 medium: BB10, BB1 | **Rejected.** BB10 (ticket AC24) is proven on the screen by the browser cases r2-63 and r2-64 (97 tickets, "61-80 DARI 97", "81-97 DARI 97") and in the API by the BE test; the FE cell is "—" because no component test paginates. BB1 (ticket AC1): the FE tests show the key and the list and detail values, the BE test proves the 201, and r1-20 and r3-smoke create a ticket in the UI |

The reviewer confirmed: the Result PASS follows the rule, the BE gaps table has no medium row, and the Findings match the sources.

## Closure

- Accepted findings are fixed in the commit that follows `4ce844f`; the fixes only lower rows (3 BB to PARTIAL, 3 WB to PARTIAL, 1 BE AC to GAP low). After them: BB 151 PASS, 104 PARTIAL, 0 GAP, 1 N/A; WB 21 PASS, 47 PARTIAL; BE ACs 289 PASS, 28 GAP (all low). No fix raises a row, so no new review is needed for them.
- No review finding is open. The Result stays PASS: no high or medium finding is open and every Gap is low-risk.
- Limit: the review sampled; PARTIAL rows were not read in full.
