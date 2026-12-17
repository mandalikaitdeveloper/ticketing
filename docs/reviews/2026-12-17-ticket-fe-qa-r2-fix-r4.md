# CODE review r4 — keyboard operation of the select, and focus return (dispatch 11)

Reviewed commit: round 1 on `3350042`, round 2 (delta only) on `2ca3c92`. Delta base `22a1121` (the end of r3 of this series). Branch `feature/ticket-fe`, local only (the push stays on hold).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5). FE position.
Which rows bind (L199): the WAI-ARIA combobox and listbox pattern (ArrowUp and ArrowDown move, Enter selects, Escape closes and returns focus to the trigger, Home and End optional, the focused input and the list have an accessible name); DS-W (Indonesian accessible text); the focus-return rule of the shared `DialogContent`. The public props of `SelectForm` and `SelectFilter` did not change.

## Finding A: a select without search is not keyboard operable

Symptom (QA r2): the popover list of `SelectForm` without search (Kategori on `/ticket/new`) has no input. Focus stays on the popover content, and ArrowDown and Enter do nothing. The searchable variant and Radix Select work.
Cause: cmdk reads the keys from the element that has focus inside its root. With `canSearching` false the list had no focusable element. `SelectFilter` had the same defect.
Fix (`869fbb8`, `2ca3c92`): `ListKeyboardInput`, a `readOnly`, `autoFocus` `CommandInput` inside an `sr-only` wrapper, in both components. Focus moves into the list when it opens. ArrowUp, ArrowDown, Home, End, and Enter work through cmdk. Space picks the active option. Escape closes the list and Radix returns focus to the trigger.
Tests (`select-keyboard.test.tsx`, 14 cases for the two components): all 12 first cases failed on an assertion before the fix. `@testing-library/user-event` is not a dependency of the app and the task did not ask for a new one, so the tests send keys with `fireEvent.keyDown` to `document.activeElement`: a test fails when focus is not inside the list. A browser turns Enter or Space on a button into a click, so the open step is a click on the trigger.

## Finding B: focus return after Escape (Ubah Kategori, Hapus Hari Libur)

- Hapus Hari Libur (`ConfirmDialog`) and Ubah Nama Hari Libur: the earlier fix in `DialogContent` already covers them (`ConfirmDialog` uses the same component). Tests prove it.
- Ubah Kategori: not covered. Root cause: `CategoryPage` built `columns` in `useMemo` with the whole result objects of `useMutation` as dependencies. They change on every render, so the columns were rebuilt, the row cells were remounted, and the Ubah button that opened the dialog was gone when the dialog closed. Fix (`325d698`): the deps are `mutateAsync`, which is stable. Test: Escape on the dialog returns focus to the Ubah button of the row (failed before).

## Slices and verdicts

| Slice | Files | Round 1 | Round 2 |
|---|---|---|---|
| 1 | `select.tsx`, `select-keyboard.test.tsx` | REVISE (1 medium) | APPROVED |
| 2 | `category/components/index.tsx`, `category-page.test.tsx`, `holiday-page.test.tsx` | APPROVED | – |

## Dispositions

- **S1-F1 (medium): the hidden input has no accessible name. Accepted, and the reviewer was right.** cmdk sets `aria-labelledby` on the input to the label element of the `Command`; it wins over `aria-label`, and that label was empty. A test showed an empty name. The list also kept cmdk's English default name "Suggestions". Both components now pass the field label (or the placeholder) to `Command` and `CommandList`; the tests check the name of the focused input and of the listbox (`2ca3c92`). Round 2: APPROVED.
- Slice 2: no finding. The reviewer checked that `mutateAsync` is stable, and read the column memo of the department page (stable deps).

## Limits

- Safari does not focus a button on click, so there is no opener to refocus after a mouse click there. Keyboard use is not affected.
- jsdom has no real keyboard or screen reader. QA should check the Kategori select on `/ticket/new` with the keyboard in the browser, and with a screen reader if one is at hand.
- English default props remain in `SelectForm` (`placeholder="Select an option"`, `searchPlaceholder="Search..."`, `emptyMessage="No results found"`). Screens pass Indonesian texts, and a test of the searchable variant reads "Search...". I left them. A follow-up can change the defaults.

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 115 files, 727 logic tests pass), `bun run --cwd apps/web test:ui` (72 files, 608 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (see the dispatch report).

## Candidate lessons

- A cmdk list without an input has no focus target and no keys. Give it a hidden input, and name the `Command` and the `CommandList` with `label`: cmdk wires `aria-labelledby` to that label and ignores `aria-label`.
- `useMemo` deps that hold a whole `useMutation` result object are never stable. Use `mutateAsync`, or the columns and the row buttons are rebuilt on every render, and a dialog loses its opener.
- A test that finds its target with `getByRole` can hide a defect when the same node holds focus by itself. Check that the focused element is the control inside the list, not the container.
