# Review: target-default-order, CODE round 2 and QA final review

Date: 2026-12-17 · Branch: `feature/target-default-order` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: 7629eec
Binding rows (L199): assignment README BR10, BR24, A12, A14, AC27 to AC29, AC72 to AC76.

Verdict: CHANGES REQUESTED (4 findings: 3 accepted, 1 rejected with evidence)

| # | Severity | Finding | Decision |
|---|---|---|---|
| 1 | Low | The QA report names `1bdb462` as the head, not the review fix `5561fcd`. | Accepted. The head line names both commits. |
| 2 | Low | BB5 cites "AC76" only, not the exact test title. | Accepted. Every BB row now gives the exact title. |
| 3 | Low | WB1 to WB3 cite schema test titles without the file, which sits in `packages/shared`. | Accepted. The rows name the file and the exact titles. |
| 4 | Medium | `target-default.service.test.ts:80, 87-88` store `1, 2, 3` and `10, 20, 30`, which "violate BR24". | Rejected. 1 ≤ 2 ≤ 3 and 10 ≤ 20 ≤ 30 keep `high ≤ medium ≤ low`. Both orders are valid. |
