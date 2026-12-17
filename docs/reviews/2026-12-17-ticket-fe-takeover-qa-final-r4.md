# QA final review r4 and r5 — FE takeover QA report, BE proof added (dispatch 1)

Reviewed commits: r4 on `adfecb5`, r5 on `50fc899` (`docs/qa/2026-12-17-ticket-fe-takeover.md`; code under test `fa3124f`). Previous rounds: [r1](2026-12-17-ticket-fe-takeover-qa-final-r1.md), [r2](2026-12-17-ticket-fe-takeover-qa-final-r2.md), [r3](2026-12-17-ticket-fe-takeover-qa-final-r3.md).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only. Author: Claude Sonnet 5.5, position QA.
Delta of this dispatch: a column "BE test that proves it" in the Black box and White box tables; 140 BB rows moved from PARTIAL to PASS with a BE test; the section "Backend ACs" with one BE citation for each of 317 ACs; BE gaps as findings BE-1 to BE-6.
Slices (at most 150 rows each, L199): S1 BB1–BB128, S2 BB129–BB256, S3 and S4 the two halves of "Backend ACs", S5 White box plus Result, BE gaps, and findings. For each slice the author gave the reviewer an evidence extract: the AC text and the FE and BE test bodies of a random sample (36 to 45 rows).
Binding rows (L199): the test, browser, and Result cells; the Result, Gaps, BE gaps, and Findings sections. Not binding: cut AC text, note wording.

## Round r4 (`adfecb5`): REVISE in all five slices

About 70 findings. Two kinds:
- **Artifact (about 25):** "BE citation not found". The extract looked BE tests up under `apps/web/src/test/` first. The files exist under `apps/api/src/test/`. Rejected as findings; the extract was fixed.
- **Real (about 45):** a row marked PASS where a screen clause (a visible value, a row in a view, a link click) has no FE test, or where the BE test uses other values than the AC, or creates instead of edits.

Disposition: **accepted** for every real finding. Because the sample showed about 20 percent false PASS, the author did not fix only the named rows. Eight agents re-checked all 140 upgraded BB rows, the 13 upgraded WB rows, and all 295 PASS BE rows with a stricter rule: an API clause needs a BE test body that asserts it; a screen clause needs an FE test or a browser case; a BE test cannot prove a screen clause. Result: 32 BB rows back to PARTIAL, 4 WB rows to PARTIAL, 17 BE ACs to GAP, and 16 rows kept PASS with a corrected or added citation. Commit `docs(qa): apply the strict BE and FE re-check to the upgraded rows` (`50fc899`).

## Round r5 (`50fc899`): REVISE in all five slices, no high finding open after the fix

| Slice | Findings (accepted, fixed) |
|---|---|
| S1 | 3 medium: BB11, BB21, BB52 → PARTIAL |
| S2 | 12 medium: BB137, BB138, BB151, BB155, BB156, BB159, BB162, BB179, BB182, BB197, BB251, BB252 → PARTIAL (screen clauses: create-form options after a category change, a link click, a renamed name on the panel) |
| S3 | 3 medium: ticket/assignment AC8, ticket/work AC38, ticket/reply AC32 → GAP (low) |
| S4 | 1 high: rbac AC10 (no BE test for the 403 of Z on the start endpoint) → GAP, risk **medium**, finding BE-5; department AC31 and notification AC30 → GAP (low); 1 low: the count of medium BE gaps was not reconciled with the findings, now BE-1 to BE-5 name every medium BE gap |
| S5 | WB47, WB63, WB68 → PARTIAL; BE-1 to BE-5 described real gaps (the reviewer checked BE-1: `PRESET_IT_STAFF` holds `ticketing:category:read`, so the 403 test for IT Staff contradicts rbac AC18) |

The reviewer's rbac AC10 "high" is recorded as a medium BE gap: it is a missing test, and the guard itself is covered by the generic permission tests. The fixes of r5 are in the commit after this record.

## Loop closure and limits

- Rounds in this dispatch: 2 (r4, r5). The earlier cap of 3 rounds (r1–r3) was spent; the orchestrator asked for one round on the delta, and r5 was the check of the r4 fixes.
- **The r5 fixes were not reviewed by codex.** Each round still found 15 to 25 new false PASS rows in a sample of about 220 rows. The author expects more false PASS rows in the rows that no sample reached. The Result stays FAIL, so no verdict depends on them, but a user who reads a PASS row should treat it as "a test body was read by the author", not as "twice verified".
- QA did not run the BE or FE tests (`apps/api/.env.test` is missing in this worktree). Citations say what a test asserts.
