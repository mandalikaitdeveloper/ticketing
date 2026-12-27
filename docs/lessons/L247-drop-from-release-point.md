# L247 — A drag saved the card in another column than the user chose

Date: 2026-12-25 · Area: frontend · Source: browser · Status: active
Keywords: dnd-kit, drag, drop, touch, release, autoScroll, scroll-snap, kanban

## Symptom

At 768 px a drag toward the third column saved the card in the fourth column. The board scrolled 468 px in about 0.2 s. In other cases a release over the page header, or the lift of a second finger, still saved a move.

## Cause

dnd-kit reports the last `over`, not the release point, and its touch sensor ends on any `touchend` of the start target. Its default auto-scroll starts at a fifth of the width. Scroll snap turns each small scroll step into a jump of one column.

## Rule

Decide a dnd-kit drop from the release point of the starting finger, and set autoScroll limits for narrow boards.

## Guard

`apps/web/src/test/ticket/board/board-drag.test.tsx`: release point, second finger, detached target, read-only board, edge and speed of the auto-scroll. Check a drag board in a browser at 375, 768, and 1440 px. Fold candidate: `frontend-ui`.

## Evidence

`docs/reviews/2026-12-25-ticket-kanban-code-fe-r2-S.md` (R2-S-F4, R2-V4) and `-r3.md` (R3-F1, R3-F2); fixes `8519b96f`, `17c38e98`, `83c5bcb9`.
