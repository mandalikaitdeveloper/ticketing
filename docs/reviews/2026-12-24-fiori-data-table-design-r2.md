# DESIGN review r2: fiori-data-table

Reviewed commit: d2dc81b0 · Delta: c5690c50..d2dc81b0 · Stage: DESIGN round 2
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background

Verdict: APPROVED. 1 low. F1 accepted: T11 `Files` drops `department` (no column file change); fixed with the PLAN r1 fixes.

## Reviewer reply

Verdict: APPROVED
Summary: All nine round-1 findings (F1–F9) are resolved cleanly in `## Discovery`, `## Design`, and the `category` and `department` `ui.md` deltas, with no high or medium defects introduced. One low-severity file-list carryover remains in edited task row `T11`.

Findings:
- id: F1
  severity: low
  rule: -
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:359
  evidence: Edited task row `T11` still lists `apps/web/src/features/{category,holiday,department}/components/table/columns.tsx` in its Files column, whereas the F7 fix in `Per screen` (`:260`) and `docs/modules/department/ui.md:199` now states `(no column file change)` for Departemen (confirmed in `apps/web/src/features/department/components/table/columns.tsx:1-43`).
  fix: Change the `T11` Files list to `apps/web/src/features/{category,holiday}/components/table/columns.tsx` (keeping `department-columns-gaps.test.tsx` in the test run) so the task ownership matches `## Design` → `Per screen`.

Coverage: Checked `/tmp/fiori-data-table/review/design-r1-record.md`, the full `/tmp/fiori-data-table/review/design-r2-delta.diff`, and targeted context lines of `/tmp/fiori-data-table/review/plan-d2dc81b0.md` (`:35-55`, `:230-320`, `:350-385`); verified fix claims against `apps/web/src/components/ui/table/data.tsx:250-350`, `data-table-grid.tsx:1-150`, `column-pin-control.tsx`, `use-tooltip-focus-return.ts`, `src/test/components/table/data-table-grid.test.tsx:240-295`, `features/ticket/components/table/columns.tsx`, `features/ticket/work/components/worklist/worklist-rows.tsx`, `features/ticket/components/queue/queue-rows.tsx:1-150`, `features/activity-log/components/table/columns.tsx`, `features/category/components/table/columns.tsx`, `features/holiday/components/table/columns.tsx`, `features/department/components/table/columns.tsx`, `src/test/department/department-columns-gaps.test.tsx`, `docs/modules/holiday/ui.md`, and `.agents/skills/frontend-design/references/list-and-table.md:100-140`.
Limitations: Did not re-read unchanged sections outside the delta per round-2 rules, and did not run tests or shell commands per RULE 0.
