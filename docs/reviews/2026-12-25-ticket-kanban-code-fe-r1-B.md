# CODE review fe r1, slice B — ticket-kanban

- Reviewed commit: `8724b17676ae71400751ffa6e2c3cf302a2f365d` (branch `feature/ticket-kanban-fe`), slice diff `/tmp/ticket-kanban-fe/slice-B.diff` (`6c8fbec4..8724b176`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/prompt-B.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] A pointer drop can save a different position from the one shown, and a failed queued move can remain visible as if it succeeded. The board can also expose edit controls after a refresh revokes edit access.

Findings:
- id: B-F1
  severity: medium
  rule: BR14, AC27
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:33
  evidence: Collision detection uses the pointer, but insertion uses the dragged card’s top edge. If the user grabs a card 40 px from its top and releases 10 px below the target card’s midpoint, the pointer is in the lower half while the top edge is still 30 px above the midpoint. The move inserts before the target. The preview has a separate mismatch because `onDragOver` only runs when the target ID changes. Crossing the midpoint of the same card can change the saved position without updating the line or announcement.
  fix: Compute insertion from the pointer and use the same live destination for the line, announcement, and write. Test movement across the midpoint of a single target card.
  disposition: ACCEPTED. `placeOf` uses the overlay top; the target uses the pointer (`board-columns.tsx:29-39`).

- id: B-F2
  severity: medium
  rule: BR11, BR14
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:17
  evidence: Column collisions always choose the nearest column. Card collisions fall back to `closestCorners` when the pointer hits nothing. Releasing over the ticket header or outside the board can still produce a valid target and send a move.
  fix: Reject pointer drops outside the board’s valid drop area. Test that outside releases for both cards and columns send zero writes.
  disposition: ACCEPTED. `closestCorners` and `closestCenter` always return a target (`board-columns.tsx:17-26`).

- id: B-F3
  severity: medium
  rule: BR14, AC27
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:21
  evidence: In a destination column containing `[D, E, F]`, the pointer in the visible gap between D and E hits the column but no card. `board.move.ts:47` interprets that column hit as append, so dropping A there produces `[D, E, F, A]`.
  fix: Resolve gaps inside a populated column to the adjacent insertion slot. Keep append for the area below the last card.
  disposition: ACCEPTED. A column hit means append (`board.move.ts` dropTarget).

- id: B-F4
  severity: medium
  rule: T14, FQ01
  path: apps/web/src/features/ticket/board/use.board.ts:43
  evidence: TanStack Query runs `onMutate` for a queued write before its network turn. Queue a card move behind a pending rename. The move updates the cache without a rollback snapshot. If the rename succeeds, its response erases the pending move preview. If both writes fail and the final GET fails too, the rejected move stays in the cache. The hook tests cover a lone optimistic rollback and a queue of non-optimistic writes, leaving this combination untested.
  fix: Keep the last confirmed board and replay pending moves in order. Remove a failed move immediately and refresh when the queue drains. Test both sequences with deferred responses.
  disposition: ACCEPTED. See A-F2.

- id: B-F5
  severity: medium
  rule: BR3, FS01, T15
  path: apps/web/src/features/ticket/components/ticket-detail-page.tsx:85
  evidence: `dataUpdatedAt >= openedAt` accepts any board cache update. A write started on an earlier visit can finish after the user reopens the ticket. `use.board.ts:51` cancels the new GET and stores the earlier write response, which can show Papan and its contents before the current visit receives a GET 200. If the viewer lost membership between visits, the eventual 404 hides the tab only after that display.
  fix: Gate the tab on a successful authorized GET for the current visit. Test a remount with a write still in flight and a subsequent GET that returns 404.
  disposition: ACCEPTED. See A-F1.

- id: B-F6
  severity: medium
  rule: BR5, BR6, DS-O03
  path: apps/web/src/features/ticket/board/components/board-tab.tsx:127
  evidence: Open an edit or move dialog and then refresh the board to `{ can_edit: false, board: … }`. The card dialog keeps the editable flag captured when it opened. The other write dialogs also stay mounted without checking the current flag. The refreshed board therefore still offers actions the API will reject.
  fix: Use the current `can_edit` for open dialogs and guard their submit paths. Test permission or window loss while a write dialog is open.
  disposition: ACCEPTED (with C-F3).

- id: B-F7
  severity: low
  rule: FU04
  path: apps/web/src/features/ticket/board/components/move-card-dialog.tsx:29
  evidence: The form leaves “Pindahkan” enabled and has no synchronous guard. Two submit events before validation and dialog unmount can each call `onMove`. The board scope serializes those requests and the move endpoint accepts both. The security evidence at line 40 says every form blocks a second submit.
  fix: Guard submission synchronously, disable the submit action while submitting, and test that two rapid submit events produce one move.
  disposition: ACCEPTED.

- id: B-F8
  severity: low
  rule: FF02, FF06
  path: apps/web/src/features/ticket/board/components/move-card-dialog.tsx:24
  evidence: `board-form.schema.ts:24` accepts any string for `column_id`, including the empty fallback and a selected column removed by a refresh. Its converter still emits a request for either value. The dialog closes on submit before it can show field-level API validation errors.
  fix: Reuse the shared `column_id` validator, verify that the selected column remains available, and keep the dialog open when a field needs correction. Preserve the specified toast and reload for 404 and 409.
  disposition: ACCEPTED. The dialog also checks that the chosen column still exists.

- id: B-F9
  severity: low
  rule: FU05, DS-A02
  path: apps/web/src/features/ticket/board/components/board-tab.tsx:129
  evidence: Opening “Ubah” from the card menu and closing the dialog always focuses the card title. Opening the same dialog from the title and opening it from the menu share the same return target.
  fix: Record which control opened the dialog. Restore focus to that control and use the board fallback if it has disappeared.
  disposition: ACCEPTED (with C-F10).

- id: B-F10
  severity: low
  rule: DS-B05
  path: apps/web/src/features/ticket/board/components/board-column.tsx:56
  evidence: The column drag handle, column menu at line 78, and card menu at `board-card.tsx:83` have accessible names but lack the tooltips required for icon-only buttons.
  fix: Add tooltips to the three icon buttons while preserving their activator and menu-trigger behavior.
  disposition: ACCEPTED (DS-B05).

- id: B-F11
  severity: low
  rule: FT06, FA05
  path: apps/web/src/features/ticket/board/components/board-tab.tsx:32
  evidence: `BoardTab`, `BoardColumns`, `BoardColumn`, `BoardCard`, and `MoveCardDialog` declare props inline. `BoardTab` and the other components that import board helpers via `../` also bypass the required `@/` alias for cross-folder imports.
  fix: Declare named props types and use the repository alias for imports across folders.
  disposition: PARTLY ACCEPTED (with C-F13). Named props types and `@/` instead of `../../`. A `../` import inside the ticket feature stays: it is the pattern of the neighbor files (`work/components/start-confirm-dialog.tsx:2-3`).

Coverage: Reviewed the full slice B diff and all six slice files, the five board module docs and their BR/AC rows, plan T14–T17, and the frontend security evidence. Cross-checked the relevant repository rules, design and accessibility rules, testing policy, review and auth checklists, shared board contract, API route and service behavior, and the supporting frontend hooks, helpers, and tests. Applicable frontend OWASP checks covered tab and request authorization, duplicate submissions, cache integrity, HTTP N+1, text injection, error exposure, and client-supplied fields. No per-row request or HTML rendering sink was found in this slice.

Limitations: Static review only. Git, tests, gates, browser interaction, and assistive technology checks were outside the authorized review. The commit identity and recorded verification results were taken from the supplied review inputs.
