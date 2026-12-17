# Review: target-default-order, CODE, round 1

Date: 2026-12-17 · Branch: `feature/target-default-order` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: 1bdb462
Binding rows (L199): assignment README BR10, BR24, A12, A14, AC27 to AC29, AC72 to AC76; api.md Default hours; ui.md settings.

Verdict: CHANGES REQUESTED (1 finding)

| # | Severity | Finding | Decision |
|---|---|---|---|
| 1 | Medium | `target-default.service.test.ts:64-68` stores `1, 720, 48`, an order that BR24 now calls invalid. | Accepted. The service has no order check by design (the schema holds it), so the test still passed, but it asserted an invalid state. Changed `low_hours` to 720. |

Reviewer notes: the schema skips a pair with a value outside 1 to 720 or not an integer, accepts equal values, and reports on the field that is too big. The route is the only production caller of `saveTargetDefaults`, and it validates first. The proposal reads one priority. Docs and messages match the code.
