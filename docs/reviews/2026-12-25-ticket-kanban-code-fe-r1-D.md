# CODE review fe r1, slice D — ticket-kanban

- Reviewed commit: `8724b17676ae71400751ffa6e2c3cf302a2f365d` (branch `feature/ticket-kanban-fe`), slice diff `/tmp/ticket-kanban-fe/slice-D.diff` (`6c8fbec4..8724b176`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/prompt-D.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Slice D leaves gaps in the required coverage for queued rollback, service responses, and card deletion. Several tests can pass even when the behavior named in the test regresses.

Findings:
- id: D-F1
  severity: medium
  rule: T14 / FQ01
  path: apps/web/src/test/ticket/board/use.board.test.tsx:108
  evidence: The queue failure case rejects a delete, and the rollback case rejects a standalone move. Neither catches a queued move restoring a snapshot taken before an earlier successful write. The successful queue case also returns the same value from the last write and the final GET, so the GET can mask a missing cache update.
  fix: Queue a move behind a deferred write. Let the first write change the board, reject the move, and hold the final GET pending while asserting that rollback preserves the first write. In the success case, assert the last write answer before resolving the final GET.
  disposition: ACCEPTED. See A-F2.

- id: D-F2
  severity: medium
  rule: AC40 / T15
  path: apps/web/src/test/ticket/board/board-tab.test.tsx:365
  evidence: The confirmation test never clicks Batal. It returns an unchanged board after confirmation and checks only the request and dialog closure. The separate focus test supplies a board without the card but never asserts that the card disappears.
  fix: Cancel first and assert that the card remains and no DELETE is sent. Reopen, confirm, and assert one DELETE and that the card disappears.
  disposition: ACCEPTED.

- id: D-F3
  severity: medium
  rule: FD02 / FD03 / T14
  path: apps/web/src/test/ticket/board/board.service.test.ts:7
  evidence: The `apiFetch` mock returns `undefined`, and every test checks only the call arguments. The suite would still pass if a service discarded a successful board response. It also never checks whether a rejected `ApiClientError` reaches the caller.
  fix: Return a typed board fixture from the mock and assert that GET and a write return it. Reject with an `ApiClientError` and assert that the service propagates it. Keep the exact request assertions.
  disposition: ACCEPTED.

- id: D-F4
  severity: low
  rule: BR3 / T15
  path: apps/web/src/test/ticket/board/board-tab.test.tsx:95
  evidence: The successful tab cases use `read-assigned`, and the only initial server denial exercised is 404. The suite would miss a detail-page regression that drops `read-all` from its gate or accepts cached data after an initial 403.
  fix: Test the detail tab with `read-all` alone. Add a cached-board case with a deferred 403 and assert that the tab and card content stay hidden through settlement.
  disposition: ACCEPTED.

- id: D-F5
  severity: low
  rule: FU04 / S11
  path: apps/web/src/test/ticket/board/board-tab.test.tsx:221
  evidence: The quick-add test dispatches one form submit and resolves the write immediately. It cannot detect removal of the pending-submit guard. A second accepted POST creates a second card under the documented API contract.
  fix: Hold the first create pending, attempt a second submit, and assert that only one request is sent. After success, submit a different title and assert that the next request is accepted.
  disposition: ACCEPTED.

- id: D-F6
  severity: low
  rule: FU05 / DS-A02 / T15
  path: apps/web/src/test/ticket/board/board-tab.test.tsx:292
  evidence: The test named “moves a card from the menu with the keyboard” uses Enter only to open the menu. It clicks the menu item, column option, radio, and submit button. The card drag test exercises arrow keys, but it cannot catch a keyboard regression in the non-drag dialog flow.
  fix: Exercise the menu and move dialog with keyboard input through submission. Assert the request and where focus returns.
  disposition: ACCEPTED.

- id: D-F7
  severity: low
  rule: BR19 / T16
  path: apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx:64
  evidence: The cached-count failure test uses an immediately rejected GET and checks for absence only afterward. A stale warning shown while the request is pending can escape the test.
  fix: Hold the GET pending with a cached nonzero count. Assert that the warning is absent and resolve remains available, then reject the GET and check both again.
  disposition: ACCEPTED (with C-F2).

Coverage: Reviewed `slice-D.diff` and all six listed test files in full. Checked the five board documents, BR/AC/AB rows, T14–T17, frontend security evidence, AGENTS.md, product context, frontend rules, relevant DESIGN and testing-policy sections, and the three frontend review checklists. Compared request shapes, route permissions, and board responses with the shared schema and backend board code. For applicable web OWASP checks, reviewed permission gating, literal text rendering, payload properties, request counts, duplicate submission, cache integrity, and failure handling.

Limitations: Read-only review of slice D. Test results, gates, responsive layout, physical drag, and screen-reader behavior were not independently verified. Slices A–C were outside the verdict.
