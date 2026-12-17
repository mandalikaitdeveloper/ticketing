# CODE review r3 — IT calendar on a 375 px phone (dispatch 10)

Reviewed commit: `61bbeb8` (delta base `bf83f66`, the end of r1 and r2 of this series). Branch `feature/ticket-fe`, local only (the push stays on hold).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5). FE position.
Which rows bind (L199): `docs/modules/it-calendar/ui.md` → the phone view (seven day sections, every bar a full-width row), DS-L07 of `docs/DESIGN.md`, and the rule that the whole title stays reachable (accessible name, summary dialog).

## Finding and cause

QA r2: at 375 px the day cards of `/it-calendar` grew to 942 px with a long ticket title, and `<main>` scrolled sideways.
Cause: the agenda grid and the bar list had an `auto` grid track. An `auto` track grows to the min-content of its items, and the bar button is `whitespace-nowrap`, so one long title set the width of every card. The span inside the button already had `truncate`, but a `truncate` span does not shrink a parent that cannot shrink.

## Fix (`1083f5c`)

- `grid-cols-[minmax(0,1fr)]` on the agenda grid, the bar list of each day, and the list of the day dialog.
- `min-w-0` on each day card; `min-w-0 max-w-full` on the bar button.
- The title is cut by CSS only (`truncate`). The whole title stays in the DOM, so it is the accessible name of the bar. The summary dialog shows it in full (`break-words`).

Tests (`calendar-agenda-width.test.tsx`): the class contract for the three lists, the day card, and the bar; the title span has `truncate`; the bar text holds the whole title. All four failed on an assertion before the fix. jsdom has no layout, so the tests cannot prove the pixel width. **QA verifies the layout in the browser at 375 px**, with a title like the one in `calendar-agenda-width.test.tsx`.

## Search test (`9dc334b`)

The IT calendar is in `route-search-leak.test.tsx`: `?foo=1`, a bad `view`, a bad `date`, a number as the date, and a bad staff id or label. `useCalendarState` falls back to the month view and today, and keeps a valid view and date next to an unknown key. No code change was needed: `CalendarSearchSchema` has a fallback per field and is not strict. The cases pin that.

## Slice and verdict

| Slice | Files | Verdict |
|---|---|---|
| 1 | `calendar-week-agenda.tsx`, `calendar-bar.tsx`, `calendar-day-dialog.tsx`, `calendar-agenda-width.test.tsx`, `route-search-leak.test.tsx` | APPROVED, no finding |

The reviewer checked the arbitrary Tailwind class, the shared use of `CalendarBar` by the desktop grids, the other grids and flex rows of the calendar, and the calendar cases of the search test. It noted that it could not run the browser, so the layout and the screen reader behavior are not proven by this review.

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 115 files, 727 logic tests pass), `bun run --cwd apps/web test:ui` (71 files, 591 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (PASS, 365 changed files, 1 scope).

## Candidate lessons

- A grid track left at `auto` takes the min-content of a `whitespace-nowrap` child. For a list that holds user text, write `grid-cols-[minmax(0,1fr)]` and `min-w-0` on the cell. A `truncate` on the inner span is not enough.
- jsdom cannot prove a layout. Pin the class contract in a test and ask QA to check the pixel width in the browser.
