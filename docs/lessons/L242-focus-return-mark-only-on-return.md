# L242 — Mark a focus return only when the focus returns

Date: 2026-12-25 · Area: frontend · Source: review · Status: active
Keywords: tooltip, focus return, onCloseAutoFocus, onInteractOutside, popover, radix, useTooltipFocusReturn

## Symptom

CODE track review r1 S1-F2 (fiori-data-table). After a click outside the pin popover, the next Tab onto the pin trigger showed no tooltip.

## Cause

Design G3 said to call `markFocusReturn` on every popover close. Radix calls `onCloseAutoFocus` also after an outside dismissal, but then it does not focus the trigger. The mark stayed set and blocked the next real keyboard focus.

## Rule

Call markFocusReturn only when the close moves the focus back to the trigger; skip it after an outside dismissal.

## Guard

Test `data-table-grid.test.tsx` → "shows the pin tooltip when focus returns after an outside dismissal": the tooltip opens when the trigger gets focus after an outside pointer down. `column-pin-control.tsx` tracks the outside dismissal in `onInteractOutside`. Skill line: none yet (skill sync follow-up, plan N9 of #221).

## Evidence

Fix `8b392667`; review `docs/reviews/2026-12-24-fiori-data-table-code-track-r1.md` S1-F2.
