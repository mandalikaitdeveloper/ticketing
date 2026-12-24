# DESIGN review r2: fiori-ticket-assignment

Reviewed commit: fd0e7211 (delta b735ed96..fd0e7211) · Base: b09f11d8 · Stage: DESIGN round 2
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background

Verdict: REVISE. 1 medium, 1 low. Both accepted and fixed in the next commit. Round 1 F1–F9 confirmed fixed by the reviewer.

## Dispositions

- F1 (medium): accepted. N5 now uses the end-alignment meta of T7 (`justify-end` header content, `text-right` cells) and `justify-end` on the "Target" wrapper, matching N3 and `ui.md`. Cause: L233 (a rewritten section left an old bullet); no new lesson.
- F2 (low): accepted. Citation now `:70`, `:75-81`, and `:64` for "Hapus filter staf IT".

## Reviewer reply

Verdict: REVISE
Summary: Round 1 findings F1, F2, and F4–F8 are fixed as disposed across `docs/modules/ticket/assignment/ui.md`, `## Discovery`, and notes N2, N3, N7, and N9. One medium defect remains in the in-scope F3 fix: `N5 (dates, BR9)` was not updated and still prescribes `meta.headerClassName` and `meta.getCellClassName` with `text-right`, contradicting `N3` and `ui.md:619` and repeating the broken alignment mechanism from round 1 F3. One low citation slip remains from F9 in `Codebase findings`.

Findings:
- id: F1
  severity: medium
  rule: BR9, AC14, DS-G03 (r1 F3)
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:277-279; /tmp/fiori-assign/review/plan-fd0e7211.md:270-271; /tmp/fiori-assign/review/ui-fd0e7211.md:619; apps/web/src/components/ui/table/data-table-grid.tsx:246,252-260; apps/web/src/features/ticket/components/queue/queue-rows.tsx:101-104
  evidence: `N5 (dates, BR9)` at `plan-fd0e7211.md:277-278` still states `the queue uses meta.headerClassName and meta.getCellClassName with text-right tabular-nums`. This directly contradicts `N3` (`plan-fd0e7211.md:270-271`: `The same meta also carries an end alignment for the header content (justify-end) and the cells (text-right)`) and `ui-fd0e7211.md:619` (`the header content and the "Target" date with its mark use justify-end`). In `data-table-grid.tsx:246`, `meta?.headerClassName` applies to `<th>`, while header content sits inside `<div className="flex flex-1 items-center gap-1">` (`data-table-grid.tsx:253-260`), so `text-right` on `meta.headerClassName` does not right-align headers; likewise, the `"Target"` cell renders inside `<span className="flex flex-wrap items-center gap-2 whitespace-normal">` (`queue-rows.tsx:101-104`), where `text-right` alone does not right-align the flex content.
  fix: Update `N5` (`plan-fd0e7211.md:277-278`) to match `N3` and `ui.md:619`: date columns use the end-alignment column meta (`justify-end` on header content, `text-right` on cells) plus `tabular-nums`, and the `"Target"` flex cell wrapper uses `justify-end` (while pop-in dates keep `tabular-nums` left-aligned).

- id: F2
  severity: low
  rule: - (r1 F9)
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:49-50; apps/web/src/features/ticket/components/queue/queue-filters.tsx:64,68-70,75-81
  evidence: `Codebase findings` at `plan-fd0e7211.md:49-50` states `Each FilterSelect calls update at once, so a choice writes the URL at once (:64, :75-81).` In `queue-filters.tsx`, line `:64` is the `"Hapus filter staf IT"` `<Button>` (`onClick={() => update({ assignee_id: undefined })}`), whereas the staff `<FilterSelect>` calling `update` is at `:68-70` (`onChange` on `:70`); `:75-81` accurately covers `statusField`, `typeField`, and `priorityField`.
  fix: Cite `:64, :68-70, :75-81` (or note `:64` for `"Hapus filter staf IT"` and `:70, :75-81` for the four `FilterSelect` handlers).

Coverage: Checked `/tmp/fiori-assign/review/design-r1-record.md` (lines 1–92), `/tmp/fiori-assign/review/ui-r2-delta.diff` (lines 1–84), `/tmp/fiori-assign/review/plan-r2-delta.diff` (lines 1–213, focusing on `## Discovery` hunks and notes N2, N3, N5, N7, N9), `/tmp/fiori-assign/review/plan-fd0e7211.md` (lines 1–220 and 245–315 for context and exact line verification), `/tmp/fiori-assign/review/ui-fd0e7211.md` (lines 140–260 and 530–643), `.agents/prompt-review.md` (lines 1–255), `.agents/skills/frontend-design/SKILL.md` (lines 80–115), `.agents/skills/frontend-ui/references/data-table.md` (lines 140–180), and source files `apps/web/src/components/ui/form/select.tsx` (lines 1–150), `apps/web/src/components/ui/dialog.tsx` (lines 1–150), `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx` (lines 270–330), `apps/web/src/components/ui/table/use-column-pinning.ts` (lines 1–157), `apps/web/src/components/ui/table/data-table-grid.tsx` (lines 1–300), `apps/web/src/components/ui/table/data.tsx` (lines 270–415), `apps/web/src/features/ticket/components/queue/queue-filters.tsx` (lines 1–133), `apps/web/src/features/ticket/components/queue/queue-rows.tsx` (lines 1–150), and `apps/web/src/features/ticket/work/components/worklist/worklist-filters.tsx` (lines 1–40). Verified all r1 dispositions F1–F9 against the delta.
Limitations: Task table rows (T1–T21) and non-delta sections were intentionally excluded per round 2 DESIGN scope rules. Shell/terminal execution was prohibited (RULE ZERO), so no automated checks or browser measurements were run.
