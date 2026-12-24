# CODE branch review r2: fiori-ticket-assignment

Reviewed commit: 4733979a (delta `b73d87d4..c9a0a8c7` and the docs of 94ba2b7d) · Base: b09f11d8 · Stage: CODE whole branch round 2
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background. Builder: Codex CLI `gpt-6.2-sol`.

Verdict: APPROVED. r1 F1, F2 and QA Q1–Q3 fixed. 1 low: accepted, fix dispatch 8 (the spec of dispatch 7 named only "Dibuat" and "Target"; "Diperbarui" is the third date column of BR9).

## Reviewer reply

Verdict: APPROVED
Summary: The round-2 delta cleanly resolves r1 docs items F1/F2 and QA findings Q1–Q3 while preserving full-width cell styling, below-`lg` card markup, and BR9/AC14 right alignment with `tabular-nums`. No high or medium defects were introduced; one low consistency gap remains where the third date column (`Diperbarui`) still renders raw `ParseDate` instead of `QueueDate`.

Findings:
- id: F1
  severity: low
  rule: -
  path: apps/web/src/features/ticket/components/queue/queue-rows.tsx:126-127
  evidence: `unassignedColumns` (`created`, line 116) and `assignedColumns` (`target`, line 123) now wrap `ParseDate(...)` in `QueueDate` so a date breaks at most between date and time, while `updated` ("Diperbarui", lines 126–127) shares `dateColumnMeta` (`whitespace-normal tabular-nums`, `align: "end"`) and renders as a full-width table column in "Sudah Ditugaskan" at `>= 1100 px` (e.g., 1440 px, 9 columns in 1134 px) but still calls `ParseDate(row.original.updated_at)` directly.
  fix: Render `<span className="whitespace-normal tabular-nums"><QueueDate value={row.original.updated_at} /></span>` in the `updated` cell so all three `dateColumnMeta` columns wrap consistently while keeping `.tabular-nums` in the pop-in line (AC14).

Coverage:
- Delta diff and prior review checked: `/tmp/fiori-assign/review/code-branch-r2-delta.diff` (117 lines), `/tmp/fiori-assign/review/code-branch-r1.out`.
- Docs fixes from `94ba2b7d` verified: `docs/DESIGN.md:975` (Known Deviations row updated to `DS-N02, DS-B05` for `column-pin-control.tsx`), `docs/modules/ticket/assignment/ui.md:575,578` (width rules updated to implemented `min-w-24` and confirmed 2026-12-24 CDP measure), and `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md:57` (`Re-review:` updated to `36 changed files`, `PASS`).
- Production files read in full and verified:
  - `apps/web/src/components/ui/table/data-table-grid.tsx` (Q1: line 128 removes `font-semibold` and applies semantic `text-muted-foreground` on pop-in `<dt>` only; lines 96–118 full-width `<td>` cells, `text-right`, `getCellClassName`, and line 287 `justify-end` header alignment unchanged).
  - `apps/web/src/features/ticket/components/queue/queue-rows.tsx` (Q2: line 94 adds `[dl_&]:[font-size:inherit]` scoped strictly to pop-in `<dl>`, leaving full-width `block text-xs text-muted-foreground` and below-`lg` card markup at lines 150–185 intact; Q3: lines 109–113 `QueueDate` keeps the `id-ID` date part in `whitespace-nowrap` and preserves `text-right`, `justify-end`, and `tabular-nums` inherited from `dateColumnMeta` on `created` and `target`).
  - Supporting files verified: `apps/web/src/lib/utils/index.ts` (`ParseDate` `Intl.DateTimeFormat("id-ID", ...)` format), `apps/web/src/components/ui/table/data.tsx`, `apps/web/src/features/ticket/components/target-mark-pill.tsx`, `apps/web/src/styles.css`, `docs/plans/2026-12-24-fiori-ticket-assignment.md` (BR1, BR9, AC1–AC3, AC14, ledger), `.agents/skills/frontend-dev-flow/references/rules.md`, `.agents/skills/frontend-code-review/SKILL.md`.
- Changed test files read in full:
  - `apps/web/src/test/components/table/data-table-pop-in.test.tsx:43-46` (asserts `!font-semibold` and `text-muted-foreground` on all rendered `tbody dl dt` elements).
  - `apps/web/src/test/ticket/ticket-queue.test.tsx:411-474` (asserts Q2 pop-in department class inside `dl`, Q3 `QueueDate` text and `.whitespace-nowrap` on both `Dibuat` and `Target` using UTC->WIB deterministic date, and BR9/AC14 `justify-end` + `text-right` + `tabular-nums` assertions).

Limitations:
- Read-only review without shell or terminal execution (RULE ZERO): relied on builder and orchestrator evidence for test runs (ticket UI 400/400, components 125/125, other table screens 69/69, changed test files 31/31), web gate (0 error, 0 warn, arch 10/10, logic 857/857), `verify-greps` (no hit), and `check:security` (`PASS`, 36 files).
- Could not inspect live rendered line-wrapping or pixel widths after Q3 (`whitespace-nowrap` on `"DD Mmm YYYY,"` in `Dibuat` and `Target`) in a browser; static width headroom indicates no overflow at 1024/1280/1440 px, pending the T18 browser recheck.
