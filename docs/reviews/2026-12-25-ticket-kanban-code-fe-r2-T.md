# CODE review fe r2, slice T (tests) — ticket-kanban

- Reviewed commit: `3a1229f5ebe5a54b481d40cf67a98ef9fa2d34cb` (branch `feature/ticket-kanban-fe`), delta `8724b176..3a1229f5`, `/tmp/ticket-kanban-fe/r2-slice-T.diff`
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/r2-prompt-T.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] The delta adds useful regression coverage for late writes, failed moves, and pointer placement. It still leaves read-only delete controls actionable and misses outside releases where the last drag update was inside the board. The queue tests can pass with reversed projection order or a transient flashback.

Round 1 check:
- A-F1: fixed - `board-visit.test.tsx` covers a late move success or failure after a denied read. The write handler preserves the denial.
- A-F2: fixed - `use.board.ts` projects pending moves over server data. The queue tests cover an earlier success and a later failure.
- A-F3: fixed - `use.board-queue.test.tsx:119` completes a GET with another editor’s change before failing the move. The newer server state survives.
- A-F4: fixed - The form sends position `199`. The API contract clamps it to the end at execution time.
- A-F5: not fixed - Date and ID validation now comes from the shared contract. Quick add still uses `card_title`.
- A-F6: fixed - `board.logic.test.ts:263` checks that a stale ticket member option is replaced by the marked former-member option.
- A-F7: disposition accepted - `board.move.ts` uses the server’s lateness calculation once the move settles. The accepted risk is limited to the pending projection.
- B-F1: fixed - `board-drag.test.tsx` crosses a card midpoint and asserts the line, announcement, and request position.
- B-F2: not fixed - An outside movement clears the target. The release handler can still consume a previous inside target.
- B-F3: fixed - The pointer test drops into a gap and asserts position `1`.
- B-F4: fixed - The queue tests cover a pending move surviving an earlier write answer and being removed after failure.
- B-F5: fixed - A write preserves the preceding GET’s `readAt`. The remount test covers a late success while the current GET is pending.
- B-F6: not fixed - The delete handler blocks the request, but both confirmation buttons labeled “Hapus” remain enabled after `can_edit` becomes false.
- B-F7: fixed - The move dialog guards submission synchronously. Its test settles the first request so serialization cannot hide a second request.
- B-F8: fixed - The form validates the column ID against the shared schema. The stale-column test verifies an inline error and no request.
- B-F9: fixed - The dialog tests check focus return to the menu trigger and to the title.
- B-F10: fixed - The three updated icon controls each have a focus-triggered tooltip assertion.
- B-F11: disposition disputed - Named props were added. FA05 requires the alias across folders, so neighboring `../` imports do not establish an exception.
- C-F1: fixed - The visit tests cover write settlement before the GET and after a 404. Cache writes preserve the GET timestamp.
- C-F2: fixed - `resolve-dialog.tsx` requires a current read key and a successful GET for the opening. The new tests still need to prove that their mock write settled successfully.
- C-F3: not fixed - Card, column, and move forms disable submission. Delete confirmations still offer an enabled destructive action.
- C-F4: fixed - Quick add blocks dismissal during the POST and uses ticket-scoped pending state across tab remounts.
- C-F5: fixed - The delete test tries Escape and the close button during the write. The close callback also targets the dialog that started it.
- C-F6: fixed - The tests move focus to Tambah before submitting and to Batal before dismissing. They assert the resulting focus.
- C-F7: disposition accepted - The accessible-name issue is in the existing shared date picker and is tracked separately.
- C-F8: disposition disputed - The native limit also rejects letters from supplementary Unicode planes. The shared contract measures trimmed code points, so its accepted input range is wider.
- C-F9: fixed - The picker uses the rendered option count. The tests cover 12 and 13 options.
- C-F10: fixed - The opener-specific focus tests distinguish menu entry from title entry.
- C-F11: fixed - The fields are stacked. The test checks that the two-column class is gone.
- C-F12: not fixed - The changed converter test still passes `card_title` and expects a translation to `title`.
- C-F13: disposition disputed - `resolve-dialog.tsx:8` still uses `../../components/assignment/dialog-feedback`, despite the disposition’s stated `../../` cleanup. FA05 also applies to the retained `../` imports.
- D-F1: fixed - The failed queued move preserves the preceding answer. The final-cache test leaves the final GET pending so it cannot supply the expected answer.
- D-F2: fixed - The new test cancels first, checks that the card remains, then confirms one DELETE and checks that the card disappears.
- D-F3: fixed - The service suite asserts successful response identity and propagates the same `ApiClientError`.
- D-F4: fixed - The tab suite covers `read-all` alone and a deferred 403 with cached board data.
- D-F5: fixed - The test submits twice while the first create is pending, then checks the exact next title and total request count.
- D-F6: not fixed - The new test exercises keyboard menu navigation and selection, but directly focuses and clicks the picker and submit button.
- D-F7: fixed - The deferred GET test checks that the warning is absent while pending and that resolve still succeeds after failure.

Findings:
- id: R2-T-F1
  severity: medium
  rule: BR5, BR6, DS-O03
  path: apps/web/src/test/ticket/board/board-dialogs.test.tsx:64
  evidence: The test accepts an enabled “Hapus” button as long as clicking it sends nothing. `delete-dialog.tsx:24` throws after activation, and its `ConfirmDialog` call leaves the confirm button enabled.
  fix: Disable confirmation when the board becomes read-only. Keep dismissal available and assert both behaviors.
  disposition: ACCEPTED (with R2-S-F5).

- id: R2-T-F2
  severity: medium
  rule: BR11, BR14
  path: apps/web/src/test/ticket/board/board-drag.test.tsx:61
  evidence: The test sends an outside move and waits before releasing. If the last processed move was inside and the release lands outside, `board-columns.tsx:92` still uses the last `over`. The installed mouse and touch sensor end handler ignores the release coordinates.
  fix: Validate the final mouse or touch release against the board. Test an outside release immediately after an inside preview for both cards and columns.
  disposition: ACCEPTED.

- id: R2-T-F3
  severity: medium
  rule: T14, FQ01
  path: apps/web/src/test/ticket/board/use.board-queue.test.tsx:95
  evidence: Moving a column and moving a card between fixed column IDs produce the same layout in either projection order. Reversing the pending-move reducer would pass this test.
  fix: Queue two moves whose order affects the layout, such as moving two cards into the same slot. Assert the layout before and after each answer.
  disposition: ACCEPTED.

- id: R2-T-F4
  severity: medium
  rule: T14, FQ01
  path: apps/web/src/test/ticket/board/use.board-queue.test.tsx:142
  evidence: All five samples run inside one async `act`. React can hold renders until that scope exits. The test also never checks the rendered layout after `act` exits, so every sample can read the initial optimistic result.
  fix: Record each committed layout through settlement. Assert that none returns to the old position and that the write answer reaches the cache while the final GET stays pending.
  disposition: ACCEPTED.

- id: R2-T-F5
  severity: low
  rule: FF03
  path: apps/web/src/test/ticket/board/board.logic.test.ts:236
  evidence: The changed converter test preserves `card_title`. The shared create request names the field `title`, and `quick-add.tsx` still maps validation errors to the renamed field.
  fix: Use `title` throughout the form. Give the input and label a unique DOM ID independently of the registered field name.
  disposition: REJECTED, accepted risk (low). See R2-S-F6.

- id: R2-T-F6
  severity: low
  rule: DS-A02, T15
  path: apps/web/src/test/ticket/board/board-tab.test.tsx:324
  evidence: The test calls `.focus()` on the picker and submit button and dispatches clicks. It can pass if either control is removed from the tab order.
  fix: Exercise tab navigation and keyboard activation through submission. Keep the exact request and focus-return assertions.
  disposition: ACCEPTED.

- id: R2-T-F7
  severity: low
  rule: BR19, T16
  path: apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx:97
  evidence: The helper swallows write rejection and checks only that the warning stays hidden. Both late-answer tests can pass when the write fails before delivering its answer.
  fix: Assert that the write succeeds. Use a distinguishable answer to verify that the pending-read case processes the write without showing the warning and that the denied-read case preserves the denial.
  disposition: ACCEPTED.

Coverage: Read the four round-one records, the slice T diff, and all 11 listed slice files. Traced the query, mutation, tab, resolve, drag, dialog, and focus paths through their callers and shared controls. Checked the relevant board UI, API, BR and AC rows, T14–T17, frontend rules, design and testing policy, shared board contract, and recorded frontend security evidence.

Limitations: Static review only. No files were changed. Git, tests, gates, browser interaction, and physical touch behavior were not independently verified. The commit identity and recorded verification results come from the supplied review inputs.
