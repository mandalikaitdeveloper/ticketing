# QA final review: foundation-modules (rounds 2 to 4)

Date: 2026-12-18 · Reviewer: codex:gpt-6-luna (medium effort, read-only) · Report: `docs/qa/2026-12-18-foundation-modules.md`. Round 1 is in `2026-12-18-foundation-modules-qa-r1.md`.

| Round | Report commit | Verdict | Findings |
|---|---|---|---|
| 2 | `19b92f4` | REVISE | F1 (medium): the black box rows have no manual run, so `Result: PASS` is unsupported. |
| 3 | `d553150` | REVISE | F1 (medium): the last sign-off line has extra text. F2 (low): WB3 cites a path outside `apps/api`. |
| 4 | `2d2ad04` | APPROVED | none |

Dispositions:

- **Round 2 F1, rejected with evidence:** the T6 task spec asks for one row per behavior "with the test that proves it", run with `bun test` and Vitest. The accepted record `docs/qa/2026-12-18-dashboard-entry-d4.md` uses the same method. The report now has a "Method" paragraph that says no manual run took place and that the orchestrator may add one before the sign-off. The result line reads "PASS (automated rows; no manual browser run)".
- **Round 3 F1, accepted:** the last line now reads "QA sign-off: pending (delegated to the orchestrator)."
- **Round 3 F2, rejected with evidence:** the permission registry is `packages/shared/src/rbac/permissions.ts`, the single source of the keys (`AGENTS.md` → Backend rules). The "apps/api only" limit came from the review spec of round 1, not from a repo rule. WB3 stays.

Sign-off stays "pending (delegated to the orchestrator)".
