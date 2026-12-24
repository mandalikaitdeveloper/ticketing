# CODE branch review r1: fiori-data-table

Reviewed commit: 2dcd124c · Base: 4c3717e7 · Stage: CODE (whole branch; records, `ui.md`, lessons; the code at 2dcd124c equals 211f534a, APPROVED in CODE track r2)
Authors: records, `ui.md`, lessons by Claude Code (claude-opus-5-5); code by Codex CLI (gpt-6.2-sol)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background, two slices in parallel

| Slice | Files | Verdict |
|---|---|---|
| B1 | `docs/DESIGN.md`, `docs/design.rules.json`, six `frontend-ui` and `frontend-design` skill files | APPROVED: 3 low |
| B2 | five `ui.md`, lessons L241, L242, lessons index | APPROVED: 4 low |

## Dispositions

All seven low findings accepted and fixed in the next commit (documentation only):

- B1-F1: the DS-L08 Known Deviations sentence split; the phone-card gap scoped to the settings lists (Tiket Saya, Antrean Saya, and Penugasan already render cards below 768 px).
- B1-F2: `text-[11px]` kept in the small-text inventory of `DESIGN.md` and `visual-alignment.md` (17 uses remain outside tables in `apps/web/src`).
- B1-F3: the `Header tabel` row says "plain text, or a renderer with `meta.label`" (FU09).
- B2-F1: `ticket/work/ui.md` plan link uses `../../../plans/`.
- B2-F2: `ticket/ui.md` "before this change" instead of "today".
- B2-F3: `ticket/ui.md` wireframe uses "Error Sistem" (`ticket.labels.ts:20`).
- B2-F4: the Guard sentences of L241 and L242 split at the test name.

The fix delta goes to the QA final review round together with the QA report. No lesson: one-off wording slips.

## Reviewer reply B1

Verdict: APPROVED
Summary: Slice B1 accurately aligns `docs/DESIGN.md`, `docs/design.rules.json`, and the six targeted `frontend-ui` and `frontend-design` skill files with the final `DataTable` implementation (`text-xs` typography, `ColumnMeta.date`, and removed DS-G03 / pin `title` deviations), while respecting Q5, Q7, and DESIGN Change Process items 2 and 4. Three low-severity wording and precision nits remain, with no high or medium findings.

Findings:
- id: B1-F1
  severity: low
  rule: writing-standard §Sentences (rule 7)
  path: docs/DESIGN.md:981
  evidence: Adding the 22-word parenthetical turned the first sentence of the DS-L08 Known Deviations row into a 47-word sentence (max 25 words for descriptive text). The clause "below 768px no object-cell card exists" is also overbroad without scoping to the untouched settings lists, because Tiket Saya (`apps/web/src/features/ticket/components/index.tsx:93`), Antrean Saya (`apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx:112`), and Penugasan Tiket already render object-cell cards below 768px.
  fix: Split the parenthetical into its own concise sentence and scope the phone-card gap to the untouched settings lists, e.g., "From 768px, `DataTable` callers pop in or wrap columns with no sideways scroll. Below 768px, the settings lists still lack object-cell cards."

- id: B1-F2
  severity: low
  rule: -
  path: docs/DESIGN.md:885
  evidence: Both `docs/DESIGN.md:885` and `.agents/skills/frontend-design/references/visual-alignment.md:121` dropped `text-[11px]` from the "Today" / "Ticketing today" small-text inventory (and `visual-alignment.md:121` also dropped "other metadata"). Non-table UI still uses `text-[11px]`, for example `apps/web/src/components/layout/sidebar.tsx:56`, `apps/web/src/features/category/components/category-add-dialog.tsx:53,59`, and the canonical dialog header examples in `docs/DESIGN.md:569` and `.agents/skills/frontend-ui/references/components.md:130`.
  fix: Include `text-[11px]` alongside `text-[9px]` and `text-[10px]` (and mention dialog subtitles / other metadata in `visual-alignment.md:121`) so both tables match the codebase and the baseline paragraph below them.

- id: B1-F3
  severity: low
  rule: FU09
  path: docs/DESIGN.md:280
  evidence: The Typography row for `Header tabel` states "(`DataTable` sets it; columns pass plain text with `meta.label`)". Per `.agents/skills/frontend-ui/references/data-table.md:160-165` and `apps/web/src/components/ui/table/data-table-grid.tsx:86` / `column-settings.tsx:66`, a non-empty string `header` needs no `meta.label` (e.g. `apps/web/src/features/ticket/components/table/columns.tsx:32-33,38`), while sortable columns pass a `SortableHeader` renderer with `meta.label` (`docs/DESIGN.md:502`) rather than plain text.
  fix: Change the parenthetical to "(`DataTable` sets it; columns pass plain text, or a renderer with `meta.label`)" so it agrees with `data-table.md:160-165` and `DESIGN.md:502`.

Coverage: Checked `/tmp/fiori-data-table/review/plan-2dcd124c.md` (BR1-BR9, AC1-AC16, Q1-Q12, D1-D3, Design, T18, N4, Ledger), `/tmp/fiori-data-table/review/code-branch-b1-2dcd124c.diff`, `docs/conventions/writing-standard.md`, all eight slice files in full (`docs/DESIGN.md`, `docs/design.rules.json`, `.agents/skills/frontend-design/SKILL.md`, `references/list-and-table.md`, `references/visual-alignment.md`, `.agents/skills/frontend-ui/SKILL.md`, `references/data-table.md`, `references/design-tokens.md`), adjacent reference files (`frontend-design/references/responsive.md`, `frontend-ui/references/components.md`), `/tmp/fiori-data-table/review/code-branch-web-2dcd124c.diff`, and the `apps/web/src/components/ui/table/` implementation files plus `status-pill.tsx`, `badge.tsx`, `sidebar.tsx`, and `category-add-dialog.tsx`.
Limitations: Per Rule Zero (no shell/terminal tools), did not run repo-wide greps or validation commands (`check:workflow`, JSON parse, `rg`); relied on the orchestrator evidence for those checks and direct file reads for every file in scope.

## Reviewer reply B2

Verdict: APPROVED
Summary: All five `ui.md` `## Fiori DataTable (2026-12-24)` sections and the two new lessons (`L241`, `L242`) with their index rows match the implemented web code at `2dcd124c`, the plan (`BR1–BR9`, `D1–D3`, `T18`, Ledger), and the guard tests with no high or medium findings [Certain]. Four low documentation findings remain: one broken relative plan link in `ticket/work/ui.md`, pre-implementation wording and a retired ticket type label in `ticket/ui.md`, and two guard sentences over 25 words in `L241` and `L242`.

Findings:
- id: B2-F1
  severity: low
  rule: -
  path: docs/modules/ticket/work/ui.md:315
  evidence: Line 315 links `../../plans/2026-12-24-fiori-data-table.md`. Because `docs/modules/ticket/work/ui.md` is three levels under `docs/`, `../../plans/...` resolves to the nonexistent `docs/modules/plans/2026-12-24-fiori-data-table.md` (compare line 3 `../../../qa/2026-12-17-ticket-fe-takeover.md` and `docs/modules/ticket/assignment/ui.md:540` `../../../plans/2026-12-24-fiori-ticket-assignment.md`).
  fix: Change the relative target on line 315 to `../../../plans/2026-12-24-fiori-data-table.md`.
- id: B2-F2
  severity: low
  rule: -
  path: docs/modules/ticket/ui.md:322
  evidence: Under `Status: implemented` (line 317), line 322 still reads `No sideways scroll (today 842/718 px at 1024 px)`. That 842/718 px overflow was the pre-change baseline, not the current implemented behavior.
  fix: Replace `today` with `before this change` (e.g., `(842/718 px at 1024 px before this change)`).
- id: B2-F3
  severity: low
  rule: writing-standard#1,2
  path: docs/modules/ticket/ui.md:333
  evidence: The pop-in wireframe shows `Jenis: Gangguan`, which is a retired request-type label replaced by `Error Sistem` in the `## Software request types and categories` section directly above (`docs/modules/ticket/ui.md:299`) and in `apps/web/src/features/ticket/ticket.labels.ts:20` (`TICKET_TYPE_LABELS`).
  fix: Replace `Jenis: Gangguan` with `Jenis: Error Sistem` in the wireframe on line 333.
- id: B2-F4
  severity: low
  rule: writing-standard#7
  path: docs/lessons/L241-test-default-prop-path.md:20
  evidence: The first `## Guard` sentence in `docs/lessons/L241-test-default-prop-path.md:20` has 37 words (joining the test name and explanation with `:`), and the first `## Guard` sentence in `docs/lessons/L242-focus-return-mark-only-on-return.md:20` has 26 words, exceeding the 25-word descriptive limit (`docs/conventions/writing-standard.md` rule 7). `lessons.ts check` skipped both because `sentences()` splits only on `[.!?]` so the first sentence after `## Guard` starts with `#`. Compare `docs/lessons/L240-initial-focus-one-shot.md:20`, which ends the test citation with a period.
  fix: Split the test citation and its explanation into two sentences with a period after the closing quote in both `docs/lessons/L241-test-default-prop-path.md:20` and `docs/lessons/L242-focus-return-mark-only-on-return.md:20`.

Coverage:
- Standards & governance: `AGENTS.md` (Writing standard), `docs/conventions/writing-standard.md`, `.agents/skills/lessons-learned/{SKILL.md,references/template.md,scripts/lessons.ts}`, `.agents/prompt-review.md`, `scripts/check-workflow.ts`.
- Plan & review context: `/tmp/fiori-data-table/review/plan-2dcd124c.md` (`## Discovery` BR1–BR9, AC1–AC16, Clarifications D1–D3; `## Design` G1–G7, Per screen, Docs and rules; `## Tasks` T18 and notes N4; `## Ledger`), `/tmp/fiori-data-table/review/code-branch-b2-2dcd124c.diff`, `docs/reviews/2026-12-24-fiori-data-table-code-track-r1.md`, `docs/reviews/2026-12-24-fiori-data-table-code-track-r2.md`.
- Slice files (read in full): `docs/modules/category/ui.md`, `docs/modules/department/ui.md`, `docs/modules/holiday/ui.md`, `docs/modules/ticket/ui.md`, `docs/modules/ticket/work/ui.md`, `docs/lessons/L240-initial-focus-one-shot.md` (reference format), `docs/lessons/L241-test-default-prop-path.md`, `docs/lessons/L242-focus-return-mark-only-on-return.md`, `docs/lessons/README.md`.
- Code cross-checks at `2dcd124c`: `apps/web/src/components/ui/table/{data.tsx,data-table-grid.tsx,column-pin-control.tsx}`, `apps/web/src/features/category/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/holiday/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/department/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/activity-log/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/ticket/{ticket.labels.ts,components/index.tsx,components/table/columns.tsx,components/requester-cell.tsx,components/queue/queue-rows.tsx}`, `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`, `apps/web/src/test/components/table/data-table-grid.test.tsx`, and `docs/modules/ticket/assignment/ui.md` (for relative link and format comparison).

Limitations:
- Read-only review per Rule Zero without shell access; did not run `git` to verify commit `8b392667` in git history directly (verified its presence and scope in the plan ledger and `code-track-r2.md`), and relied on orchestrator evidence at `2dcd124c` for tests, `check:workflow`, `lessons.ts check`, `check:security`, and `apps/web` parity with `211f534a`. Slice B1 files outside this slice were not reviewed.

