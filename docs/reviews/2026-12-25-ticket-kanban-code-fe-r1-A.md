# CODE review fe r1, slice A — ticket-kanban

- Reviewed commit: `8724b17676ae71400751ffa6e2c3cf302a2f365d` (branch `feature/ticket-kanban-fe`), slice diff `/tmp/ticket-kanban-fe/slice-A.diff` (`6c8fbec4..8724b176`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/prompt-A.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: Slice A can show cached board data after a denied read. Queued moves can also lose their optimistic placement, leave a failed placement visible, or save a card above the requested bottom position.

Findings:
- id: A-F1
  severity: medium
  rule: FS01, BR3, T15
  path: apps/web/src/features/ticket/board/use.board.ts:57
  evidence: Start a move as a helper, then leave and reopen the detail after losing board scope. If the new GET returns 404 before the move fails, rollback calls `setQueryData` with the old board. TanStack Query clears the GET error and sets a new `dataUpdatedAt`. The tab gate at `ticket-detail-page.tsx:85` then accepts the old board as a successful read of this visit.
  fix: Gate the tab on the outcome of the actual GET for this visit. Keep optimistic updates, rollback, and mutation responses from clearing a read denial. Add a regression test for this order of events.
  disposition: ACCEPTED (with B-F5, C-F1). The tab must count only a GET 200 of this visit.

- id: A-F2
  severity: medium
  rule: T14, FQ01
  path: apps/web/src/features/ticket/board/use.board.ts:45
  evidence: A queued move runs `onMutate` before its network turn. An earlier successful write then replaces the board and erases the queued placement. If both writes fail, the queued move has no rollback snapshot and can remain visible when the final GET also fails. The tests at `use.board.test.tsx:108` and `:127` cover a failed queued non-move and an isolated failed move.
  fix: Derive the displayed board from the latest server answer and the pending moves in queue order. Remove each settled move from that projection. Test two queued moves with success, failure, and a failed final GET.
  disposition: ACCEPTED (with B-F4, D-F1). The cache keeps server answers only; pending moves are projected on top in queue order.

- id: A-F3
  severity: medium
  rule: T14, FQ01
  path: apps/web/src/features/ticket/board/use.board.ts:57
  evidence: A GET can start after `onMutate` and complete while the move remains pending. If that GET contains another editor’s saved change and the move then fails, rollback replaces the newer server answer with the pre-move snapshot. The other editor’s change stays hidden if the final GET fails.
  fix: Keep the latest server answer separate from pending placement. On failure, remove the pending move and retain the latest server answer. Test a completed GET between optimistic placement and write failure.
  disposition: ACCEPTED. Same fix as A-F2.

- id: A-F4
  severity: medium
  rule: BR14, AC27
  path: apps/web/src/features/ticket/board/board-form.schema.ts:52
  evidence: A target column contains A. While an add of B is pending, choose “Paling bawah” for C. The converter queues position 1. The add commits first, so the server inserts C at index 1 and saves `[A, C, B]`.
  fix: Send the shared maximum valid position for “Paling bawah.” The server clamps it to the end of the list at execution time. Test a queued add followed by a bottom move.
  disposition: ACCEPTED. Send the shared maximum position; the server clamps it (`board.service.ts:179`).

- id: A-F5
  severity: medium
  rule: FF01, FF02, FF03
  path: apps/web/src/features/ticket/board/board-form.schema.ts:12
  evidence: The form schemas use standalone `z.object` definitions. The edit form accepts any string as `target_date` or `assignee_id`, and the move form accepts an empty `column_id`. The quick-add form renames the shared `title` field to `card_title` to avoid a DOM ID collision.
  fix: Derive the form schemas from the shared request shapes and retain their date and ID validation. Adapt the clear value and position choice at the form boundary. Give each form control a unique DOM ID while retaining `title` as the field name.
  disposition: ACCEPTED. Derive the date and the ids from the shared shapes; field name `title` with its own DOM id (with B-F8, C-F12).

- id: A-F6
  severity: low
  rule: BR16, AC31
  path: apps/web/src/features/ticket/board/board-form.schema.ts:65
  evidence: If a fresh board answer marks Sari’s stored assignment `is_member: false` while cached ticket detail still lists her as a helper, `assigneeOptions` shows “Sari” without the former-member label.
  fix: Use the board’s `is_member` flag for the stored assignee. Replace any matching option from stale ticket detail with the marked option.
  disposition: ACCEPTED.

- id: A-F7
  severity: low
  rule: BR17, AC32, AC33
  path: apps/web/src/features/ticket/board/board.move.ts:19
  evidence: Moving a past-target card out of the done column preserves its old `is_late: false` while the write is pending. The board immediately shows the card in an open column without its late mark.
  fix: Represent lateness as pending when a card leaves the done column until the server supplies the new mark. Add the reverse direction to the optimistic lateness test.
  disposition: REJECTED, accepted risk (low). The server computes `is_late` (BR17, `board.service.ts` readBoardAnswer); a client value would be a second rule. The mark returns with the write answer.

Coverage: Reviewed the full slice A diff and all seven slice files against the five board module documents, T14–T17, the frontend rule catalog, design and testing rules, and the code, security, and auth checklists. Compared the shared contract and backend routes and service with frontend requests. Read the relevant UI call sites and test sources for tab gating, drag and announcements, dialog focus return, loading, error, empty and read-only states, and double submit. Applicable web OWASP checks covered access control, races, cache integrity, and exceptional conditions. The inspected service uses one request per board read, sends no server-owned fields, and introduces no token storage, user-controlled request URLs, or HTML rendering.

Limitations: Static review only. Git, tests, gates, and browser checks were outside the review instructions. The security evidence records results through `ec84337f`. Runtime behavior at `8724b17676ae71400751ffa6e2c3cf302a2f365d` remains unverified.
