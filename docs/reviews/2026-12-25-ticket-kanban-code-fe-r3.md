# CODE review: ticket-kanban fe, round 3 (cap)

Reviewer: codex:gpt-6.2-sol (effort medium, read-only). Builder: claude:sonnet.
Reviewed commit: `7860868d`. Delta: `3a1229f5..7860868d`.

Verdict: REVISE
Summary: The board stays hidden after a denied GET, and a late write preserves the edit permission from the last GET. The new drag handler can save a drop from the wrong finger or reuse a release point from a previous drag. The Round 2 rationale for restoring the resolve warning after a failed GET also conflicts with the module spec.

Round 2 check:
- R2-S-F1: fixed - `board.queries.ts:18` caches a denial as `null`, and `ticket-detail-page.tsx:85` requires a board answer. A later 500 retains `null`, a late write preserves it, and window focus retries it immediately. The same-visit test covers 200 → 404 → 500 → late write → 200.
- R2-S-F2: disposition disputed - A successful write can provide a valid count, but `ui.md:161` and T16 require a failed board read to suppress the warning. `use.board.ts:72` still clears the query error through `setQueryData` and preserves the qualifying `readAt`, so the warning can return while the replacement GET is pending.
- R2-S-F3: fixed - `use.board.ts:72` carries forward `read.can_edit`. `use.board-queue.test.tsx:160` covers a read-only GET, a delayed editable write answer, and a failing final GET.
- R2-S-F4: fixed - `board-columns.tsx:122` skips the drag overlay and rejects a release when the top remaining element is outside the board. The header tests cover mouse releases for cards and columns. The same hit test serves touch.
- R2-S-F5: fixed - `board-tab.tsx:72` closes both delete confirmations when the board becomes read-only. The tests check that the destructive action disappears and focus returns to the board.
- R2-S-F6: disposition accepted - `InputForm` derives the label target and DOM ID from the field name. The ticket edit form also uses `title`. The installed Zod version rejects `.pick()` on the refined update schema. The accepted exception leaves the FF01–FF03 deviations in place.
- R2-S-F7: not fixed - `ResolveDialogProps` is named and the changed board imports use aliases. The `../../components/assignment/dialog-feedback` import identified in the Round 2 C-F13 check remains at `resolve-dialog.tsx:7` and crosses folders under FA05.
- R2-T-F1: fixed - `board-dialogs.test.tsx:72` requires both delete confirmations to close on a read-only GET and stay closed when editing returns.
- R2-T-F2: fixed - For a single pointer, `board-columns.tsx:117` recomputes the drop from the release coordinates. Tests cover an outside release after an inside preview and a valid release after an outside preview. The additional touch cases are described below.
- R2-T-F3: fixed - `use.board-queue.test.tsx:99` moves two cards into the same slot. Reversing the projection swaps their order and fails the assertion.
- R2-T-F4: fixed - `use.board-queue.test.tsx:139` records committed layouts through settlement and checks the cached write answer while the final GET stays pending.
- R2-T-F5: disposition accepted - Quick add still translates `card_title` to `title`. It uses the shared title validator and retains the same documented DOM ID exception as R2-S-F6.
- R2-T-F6: fixed - `board-tab.test.tsx:315` derives the tab stops and navigates through them before activating the controls with Enter. Removing the submit button from the tab order would fail the focus assertion.
- R2-T-F7: fixed - `resolve-dialog-board.test.tsx:103` requires the write promise to resolve to the distinct seven-open-card answer. The tests verify that the pending-read case caches the answer without a warning and that the denied-read case retains `null`.
- R2-V4: fixed - `board-columns.tsx:25` reduces horizontal edge detection from 20% to 5% and acceleration from 10 to 2. The board also removes scroll snap during a drag. Actual scroll distances and last-column reachability remain unverified in a browser.

Dispositions on the round 2 check:
- R2-S-F2: the dispute is ACCEPTED and replaces the round 2 rejection. `ui.md` (Resolve dialog) says that a failed board read shows no `Alert`. Only a later GET 200 may bring the count back.
- R2-S-F7: ACCEPTED (low). The import in `resolve-dialog.tsx:7` moves to the `@` alias.

Findings:
- id: R3-F1
  severity: medium
  rule: BR11, BR14
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:53
  evidence: The listener takes `changedTouches[0]` without matching the finger that started the drag. The installed `TouchSensor` attaches to the original target and ends on any `touchend` it receives. If a second finger starts on that target, moves to another column, and lifts while the first finger is still down, `endTarget` can save and announce the second finger’s destination.
  fix: Bind touch movement and release to the initiating touch identifier. Ignore unrelated touch endings and verify that lifting a second finger sends no write.
  disposition: ACCEPTED. dnd-kit binds the touch sensor to the start target (`core.esm.js:1031-1041`) and ends on any `touchend` there. The drag then ends without a write.

- id: R3-F2
  severity: medium
  rule: BR6, AC12
  path: apps/web/src/features/ticket/board/components/board-columns.tsx:119
  evidence: The release ref survives drag start and cancellation. If a read-only GET removes the column handle during a touch drag, the sensor can receive `touchend` on the detached target without the event reaching the window listener. `endTarget` can reuse the previous drag’s coordinates, and `end` has no `editable` guard. This can announce a move and send a request that the API rejects.
  fix: Clear release state at drag start and cancellation. Require a release captured for the active drag, and cancel the drop if editing becomes unavailable.
  disposition: ACCEPTED. A `touchend` on a detached target does not reach `window`, so the old point stays. The release is cleared at each drag start, and a drop needs `editable`.

- id: R3-F3
  severity: low
  rule: AC27
  path: apps/web/src/test/ticket/board/board-drag.test.tsx:196
  evidence: The auto-scroll regression test only checks the `snap-x` class. Removing `autoScroll={AUTO_SCROLL}` restores the default edge and acceleration while all three assertions still pass.
  fix: Verify scroll behavior at a narrow viewport with horizontal overflow. Check that a drag near the edge does not skip the intended column and can still reach the last column.
  disposition: ACCEPTED (low). Browser evidence on `7860868d`: at 768 px the board scrolls 468 px in about 2.5 s (before: about 0.2 s), and a drop on the third column stays there.

Coverage: Both Round 2 records, the supplied delta, all 21 listed delta files, and the relevant callers and installed sensor and query code. Checked the board UI and API docs, relevant BR and AC rows, T14–T17, frontend rules, design and testing policy, shared board schemas, and recorded frontend security evidence. Applied the pending done-column check icon and tooltip decision.

Limitations: Static review only. Commit identity came from the supplied context. Test results, browser hit testing, physical touch behavior, responsive scroll distances, and live announcements were not independently verified.
