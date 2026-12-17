# CODE and DESIGN review r2 — delta and disputed findings (dispatch 5)

Reviewed commit: 821d4b8 (delta base c650d08). Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only.
Round 1 and its dispositions: `docs/reviews/2026-12-17-ticket-fe-align-r1.md`.
Which rows bind (L199): the assign, reassign, and priority dialog wireframes of `docs/modules/ticket/assignment/ui.md`, and the decisions record. The spec quoted the code lines that dispute D1-F1 and D2-F1.

Verdict: **APPROVED**. Findings: none.

The reviewer confirmed three points. The two focus tests read `document.activeElement` directly and cannot move focus. The dialog title renders the ticket number (D1-F1 is refuted by `assignment-dialog.tsx:135`). Decision 5a names the right files, and its reason holds against DS-W02. The reviewer also checked the sentences that the doc diff adds against `docs/conventions/writing-standard.md`.
