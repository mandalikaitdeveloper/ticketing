# L241 — Test the default path of a shared component

Date: 2026-12-25 · Area: frontend · Source: review · Status: active
Keywords: test, default prop, shared component, DataTable, enableReorder, remount, focus, coverage

## Symptom

CODE track review r1 S1-F1 (fiori-data-table). The new pin tooltip and focus-return tests passed, but the remount code path in `column-pin-control.tsx` never ran in any test.

## Cause

The test helper rendered `DataTable` with `enableReorder={false}`. The header cell remounts on pin and unpin only with reorder on, which is the default for every caller. The tests covered a non-default configuration and missed the path that production uses.

## Rule

Test a shared component's new behavior with its default props first; add non-default cases after.

## Guard

Tests `data-table-grid.test.tsx` → "restores focus after pin $side and unpin with reordering, then shows the tooltip on $interaction": pin left, pin right, and unpin remount the trigger, keep focus on the new trigger, and keep the tooltip closed. Skill line: none yet (skill sync follow-up, plan N9 of #221).

## Evidence

Fix `8b392667`; review `docs/reviews/2026-12-24-fiori-data-table-code-track-r1.md` S1-F1.
