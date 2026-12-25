# CODE review fe r2, slice S (source) — ticket-kanban

- Reviewed commit: `3a1229f5ebe5a54b481d40cf67a98ef9fa2d34cb` (branch `feature/ticket-kanban-fe`), delta `8724b176..3a1229f5`, `/tmp/ticket-kanban-fe/r2-slice-S.diff`
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/r2-prompt-S.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: The pending-move projection removes failed moves without restoring an old snapshot. The read gate can still expose cached board content after a denial, and a delayed write can undo a newer read-only state. A drop over the sticky ticket header can still send a move.

Round 1 check:
- A-F1: not fixed - An immediate late write preserves the 404, but a subsequent failed GET can replace that denial and reveal the cached board. See R2-S-F1.
- A-F2: fixed - `use.board.ts:23–39` projects pending moves in queue order and removes settled moves without snapshot rollback. The queue tests cover earlier success, two failures, and a failed final GET.
- A-F3: fixed - `use.board.ts:75–80` leaves the cached GET answer in place when a move fails. `use.board-queue.test.tsx:119` covers a GET that returns another editor’s change before the failure.
- A-F4: fixed - `board-form.schema.ts:58–59` sends position 199 for “Paling bawah.” The backend clamps it against the list at execution time.
- A-F5: not fixed - The date and ID validators now come from the contract. The forms still rebuild request shapes with `z.object`, and quick add retains `card_title`. See R2-S-F6.
- A-F6: fixed - `board-form.schema.ts:67–75` replaces the stale member option when the board marks the stored assignee as a former member.
- A-F7: disposition accepted - The mark can be absent while a move out of done is pending. The server supplies the authoritative mark in the successful response, consistent with the accepted temporary behavior.
- B-F1: fixed - `board.move.ts:107–111` uses the pointer and the target-card midpoints. `board-columns.tsx:78–95` and `:117–130` use the resulting destination for the announcement, preview, and write.
- B-F2: not fixed - The rectangle check handles ordinary exits, but the sticky header can cover a point inside the rectangle. See R2-S-F4.
- B-F3: fixed - `board.move.ts:107–111` maps a gap between cards to the adjacent insertion slot. The mouse test asserts position 1 for that gap.
- B-F4: fixed - Pending moves remain projected over an earlier write answer. Failed moves leave the projection without replacing the confirmed cache.
- B-F5: not fixed - A write no longer advances `readAt`, but the gate can reauthorize cached content after a denial followed by a transient failure. See R2-S-F1.
- B-F6: not fixed - Card, column, and move dialogs react to `can_edit: false`, but a late write can restore `true`, and delete confirmation remains enabled while read-only. See R2-S-F3 and R2-S-F5.
- B-F7: fixed - `move-card-dialog.tsx:35–46` uses a synchronous guard. The test resolves the first request so a queued duplicate would be observable.
- B-F8: fixed - `board-form.schema.ts:25–28` uses the shared column ID validator. `move-card-dialog.tsx:38–43` keeps the dialog open with a field error when the selected column disappears.
- B-F9: fixed - `board-tab.tsx:123–126,139–141` records the actual opener and returns focus to it or the board fallback.
- B-F10: fixed - `board-column.tsx:62–72,87–99` and `board-card.tsx:86–99` add tooltips around the three icon triggers.
- B-F11: disposition disputed - The named props were added to the listed board components. Neighboring relative imports do not establish an exception to FA05’s cross-folder alias rule. See R2-S-F7.
- C-F1: not fixed - The rollback path is gone, but the denial still depends on the latest query error. See R2-S-F1.
- C-F2: not fixed - The current read key and GET timestamp are checked. A write can still clear a later GET failure and restore the warning. See R2-S-F2.
- C-F3: not fixed - The dialog guards use the current cached `can_edit`, which a stale write answer can restore. Delete also leaves its confirmation enabled. See R2-S-F3 and R2-S-F5.
- C-F4: fixed - `quick-add.tsx:27–34` checks for pending creates synchronously, including creates from an earlier form mount. The add and cancel buttons also observe that state.
- C-F5: fixed - `delete-dialog.tsx:20–36` guards dismissal while the request is pending. `board-tab.tsx:75–76` binds completion to the dialog that started it.
- C-F6: fixed - `quick-add.tsx:35–37` clears the field without dropping its ref. Escape is handled across the form, and closing restores focus to “Kartu.”
- C-F7: disposition accepted - `date-picker.tsx:75` confirms the accessible-name issue in the existing shared control. The separate bugfix disposition fits this slice’s scope.
- C-F8: disposition disputed - The native cap is stricter, but the impact is broader than emoji. It also counts other supplementary characters as two units and counts surrounding whitespace that the shared schema trims.
- C-F9: fixed - `card-dialog.tsx:122–123` uses the displayed option count. Tests exercise the 12- and 13-option boundary.
- C-F10: fixed - The card menu and the card title now supply different focus return IDs.
- C-F11: fixed - Target and Pelaksana are direct children of the same one-column form.
- C-F12: not fixed - `quick-add.tsx:53` still registers `card_title`. See R2-S-F6.
- C-F13: disposition disputed - The `../../board/use.board` import was replaced. FA05 still applies to the new cross-folder board import, and `resolve-dialog.tsx:24` still declares an inline props shape. See R2-S-F7.
- D-F1: fixed - The queue test rejects a move after the previous write succeeds. The last-answer test holds the final GET pending so it cannot supply the asserted answer.
- D-F2: fixed - `board-tab.test.tsx:403–421` cancels first and checks that the card remains with zero DELETEs. It then confirms and checks that the card disappears.
- D-F3: fixed - `board.service.test.ts:55–67` asserts response identity and propagation of `ApiClientError`.
- D-F4: fixed - `board-tab.test.tsx:88–108` covers `read-all` alone and cached content during and after a deferred 403.
- D-F5: fixed - `board-tab.test.tsx:215–232` attempts a second create while the first is pending and verifies a new create after settlement.
- D-F6: not fixed - `board-tab.test.tsx:308–343` checks keyboard menu and option selection, but manually focuses the dialog controls and clicks the submit button. It can pass when the submit control is unreachable by Tab.
- D-F7: fixed - `resolve-dialog-board.test.tsx:107–117` holds the GET pending, checks that resolve stays enabled, then rejects the GET and checks again.

Findings:
- id: R2-S-F1
  severity: medium
  rule: FS01, BR3, T15
  path: apps/web/src/features/ticket/components/ticket-detail-page.tsx:86
  evidence: A successful GET shows the board. The viewer loses board scope, and a GET returns 404, hiding the tab. A later retry ends in 500 while TanStack Query retains the previous data and replaces the 404 in `error`. Its old `readAt` still qualifies for this visit, so the tab and cached cards reappear without another GET 200. The Round 1 regression test remounts with an old `readAt`, which can keep the tab hidden even if the write-side denial guard is removed.
  fix: Keep read denial in state that only a successful GET can clear. Test a same-visit sequence of 200, 404, and 500 with a late write still pending.
  disposition: ACCEPTED. The denial must stay until a GET 200.

- id: R2-S-F2
  severity: medium
  rule: BR19, T16
  path: apps/web/src/features/ticket/board/use.board.ts:71
  evidence: Resolve opens and its GET shows a nonzero count. A later GET fails with 500 and hides the warning. A pending write then succeeds. `setQueryData` clears the query error and copies the earlier `readAt` onto the write answer, so `resolve-dialog.tsx:19–21` shows that answer’s count while the next GET is pending. The UI spec says a failed board read shows no warning.
  fix: Track the GET outcome and progress used by the resolve warning separately from mutation cache updates. Test 200, then 500, then a delayed write success with the next GET held pending.
  disposition: REJECTED, accepted risk (low). The count comes from a write answer that the server sent with status 200 after the failed read, so it is true. The warning only informs and never blocks (ui.md, resolve dialog). The final GET follows at once.

- id: R2-S-F3
  severity: medium
  rule: BR6, AC12, T14
  path: apps/web/src/features/ticket/board/use.board.ts:72
  evidence: A board write commits while the ticket is active, but its `can_edit: true` response is delayed. Another session resolves the ticket. A GET completes with `can_edit: false` and locks the open card dialog. The delayed write then replaces the whole cached answer and gives it the newer GET’s `readAt`. Simpan becomes enabled again and can send a write that returns 409. If the final GET fails, the stale editable state stays visible.
  fix: Preserve the edit decision from a GET completed after the write began. Reconcile competing board snapshots without discarding newer confirmed state. Test the delayed write with a read-only GET and a failing final refresh.
  disposition: ACCEPTED. `can_edit` comes only from a GET; a write answer never changes it.

- id: R2-S-F4
  severity: medium
  rule: BR11, BR14, AC27
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:36
  evidence: On desktop, `ticket-detail-page.tsx:145` renders a sticky header above the board. Scrolling can place a column’s rectangle under that header. A point over the header can therefore pass `pointerOverId`’s rectangle check and select a column or card slot. `end` submits the resulting move. The outside-drop tests move to a point outside the stubbed rectangle before firing mouseup, so they miss this case.
  fix: Verify that the pointer is over the visible board at release. Reject points covered by the header or clipped out of the board, and test an obscured destination for both drag types.
  disposition: ACCEPTED.

- id: R2-S-F5
  severity: low
  rule: DS-O03
  path: apps/web/src/features/ticket/board/components/delete-dialog.tsx:36
  evidence: Open Hapus and refresh to `can_edit: false`. The dialog shows the read-only message but still renders an enabled destructive Hapus button. Clicking it throws locally, and `dialog.confirm.tsx:47–55` catches the error and leaves the dialog open.
  fix: Disable or hide the destructive confirmation while read-only, keep Batal available, and assert the control state in the dialog test.
  disposition: ACCEPTED (with R2-T-F1).

- id: R2-S-F6
  severity: low
  rule: FF01, FF02, FF03
  path: apps/web/src/features/ticket/board/board-form.schema.ts:12
  evidence: The changed forms still build standalone `z.object` shapes, and line 22 renames `title` to `card_title`. The DOM ID collision is real because `input.tsx:45,55` derives both the label target and the input ID from `name`. The accepted field-name fix is still missing.
  fix: Derive the form shapes from the shared request schemas and let the input wrapper accept a separate ID for the label and input. Register quick add as `title`.
  disposition: REJECTED, accepted risk (low). `InputForm` takes its DOM id from the name (`components/ui/form/input.tsx:45,55`), a shared file outside this track; `title` would repeat the id of the ticket edit dialog. The update schema has a refinement, so zod 4 refuses `.pick()`; each field still uses the shared validator.

- id: R2-S-F7
  severity: low
  rule: FA05, FT06
  path: apps/web/src/features/ticket/components/ticket-detail-page.tsx:13
  evidence: The new `../board/board.errors` import crosses folders without `@/`. FA05 states that cross-folder imports must use the alias. `resolve-dialog.tsx:24` also retains an inline props shape after the accepted named-props change.
  fix: Use the `@/` alias for the cross-folder import and declare named props for `ResolveDialog`.
  disposition: ACCEPTED. This also settles B-F11 and C-F13: imports that this track added use `@/` across folders.

Coverage: All four Round 1 records, the supplied slice S delta, and all 18 listed slice files. Checked relevant detail-route, board API, dialog, form, sticky-header, TanStack Query, and dnd-kit code. Compared the board UI and API docs, relevant BR and AC rows, T14–T17, shared schemas, frontend rules, design and testing policy, security evidence, and targeted regression test sources. Applied the pending done-column icon and tooltip decision.

Limitations: Static review only. The commit identity came from the supplied context. Git, tests, gates, browser layout, physical mouse and touch interaction, and assistive technology were outside the authorized review method. The other slice was checked only where its test sources supported a Round 1 disposition or a slice S finding.

## Coordinator finding (browser check, same batch)

- id: R2-V4
  severity: medium
  rule: AC27
  path: apps/web/src/features/ticket/board/components/board-columns.tsx (DndContext)
  evidence: At 768 px, a drag of a card toward the third column scrolls the board from 0 to 468 px in about 240 ms (default auto-scroll of dnd-kit). The third column leaves the pointer and the card lands in the fourth. The announced target and the saved target agree.
  disposition: ACCEPTED. Slower auto-scroll and a smaller edge; the last column stays reachable.
