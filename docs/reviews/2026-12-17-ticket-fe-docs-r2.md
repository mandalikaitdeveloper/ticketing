# DESIGN review r2 — navigation.md and ui.md corrections (delta only)

Reviewed commit: cfa7635 (delta base 944439c). Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only.
Round 1 and its dispositions: `docs/reviews/2026-12-17-ticket-fe-docs-r1.md`.
Delta: 4 files (`navigation.md`, `auth/ui.md`, `department/ui.md`, `ticket/assignment/ui.md`).
Which rows bind (L199): only the changed lines of the delta; the role-preset columns of the S1 matrices stay and were excluded in the spec.

Verdict: **APPROVED**. Findings: none. The reviewer checked that each accepted finding of round 1 is fixed (the `is_system` claim now covers the sidebar only, the long sentences are split, the flow statements follow the keys) and that the delta adds no defect.

Gate: `bun run check:workflow` prints `workflow-check: 0 error`.
