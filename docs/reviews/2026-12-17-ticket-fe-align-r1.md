# CODE and DESIGN review r1 — code fixes and doc alignment (dispatch 5)

Reviewed commit: c650d08 plus `db1e108` (the evidence update). Delta base `ee0fca1`. Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5). FE position, and SA and ARC for the docs of this task (orchestrator assignment).
Which rows bind (L199): each spec named the doc rows that bind. For the code slices: `docs/modules/it-calendar/ui.md` (Buka Tiket by router navigation), `docs/modules/category/ui.md` (empty states), `docs/modules/ticket/ui.md` (one h1), `docs/DESIGN.md` DS-F06, DS-G06, DS-W02 to DS-W05. For the doc slices: only the changed lines, and the decisions record `docs/reviews/2026-12-17-ticket-fe-docs-r1-decisions.md`.

## Slices (code at most 5 files with their tests)

| Slice | Files | Verdict |
|---|---|---|
| C1 | `calendar-summary-dialog.tsx`, `calendar-dialogs.test.tsx`, `it-calendar-page.test.tsx` | APPROVED |
| C2 | `category.labels.ts`, `category/components/index.tsx`, `category-page.test.tsx`, `holiday-page.test.tsx`, `department-rename-dialog.test.tsx` | REVISE (2 medium) |
| C3 | `ticket-detail-page.tsx`, `assignment-dialog.tsx`, `ticket-detail.test.tsx`, `work-detail.test.tsx`, `assignment-dialog.test.tsx` | APPROVED |
| D1 | `docs/modules/ticket/` (ui, assignment, dashboard, reply, work, automation) | REVISE (1 medium; 1 non-finding) |
| D2 | `category`, `it-calendar`, `holiday` ui.md, `department/README.md`, the decisions record | REVISE (1 medium) |

## Dispositions

- **C2-F1 and F2 (medium): the focus tests look the element up inside the assertion, and the lookup may move focus. Accepted in practice, rejected in theory.** A testing-library query only reads the DOM and never calls `focus()`. The tests were still easy to doubt, so they now read `document.activeElement` directly and check its tag and value (commit `821d4b8`). Nothing is looked up that the test could focus.
- **D1-F1 (medium): the code title lacks the ticket number. Rejected with evidence.** `assignment-dialog.tsx:135` renders `<DialogTitle>{title} {ticketNumber(ticket.number)}</DialogTitle>`, with `title` from `copy` (lines 27 to 29: "Tugaskan Tiket", "Alihkan Tiket", "Ubah Prioritas dan Target"). The rendered title is "Tugaskan Tiket TKT-n". The reviewer wrote that it had not read every code file.
- **D1-F2: no finding.** The reviewer wrote that the row matches.
- **D2-F1 (medium): the code location of decision 5a is not provable. Rejected.** The file was outside the reviewer's read scope. Decision 5a names `assignment-dialog.tsx` (labels at lines 156 and 158) and `assignment-dialog.test.tsx`, which is where commit `72394b0` changed them.

## Round 2

Record: `docs/reviews/2026-12-17-ticket-fe-align-r2.md` (verdict APPROVED).

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 113 files, 711 logic tests pass), `bun run --cwd apps/web test:ui` (69 files, 515 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (PASS, 337 changed files, 1 scope), `bun run check:workflow` (0 error). The final commit changed two tests only, so the gate and the UI suite ran again on it (see the dispatch report).

## Candidate lessons

- A "RED first" test for a behavior that the code already has (initial focus) cannot go red. Write it as a guard, and read the state directly instead of by a lookup.
- A reviewer that cannot read the file a decision names will call the decision unprovable. Put every file that a record cites in the file list of its spec.
