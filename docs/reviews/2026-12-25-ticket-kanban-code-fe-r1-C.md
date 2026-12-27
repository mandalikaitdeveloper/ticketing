# CODE review fe r1, slice C — ticket-kanban

- Reviewed commit: `8724b17676ae71400751ffa6e2c3cf302a2f365d` (branch `feature/ticket-kanban-fe`), slice diff `/tmp/ticket-kanban-fe/slice-C.diff` (`6c8fbec4..8724b176`)
- Reviewer: Codex CLI 0.179.0, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Prompt: `/tmp/ticket-kanban-fe/prompt-C.txt`
- Dispositions: under each finding (coordinator, checked against the code)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: The Papan tab and resolve warning can treat a mutation cache update as a successful board read. The review also found stale write controls, pending-submit and keyboard focus problems, and input limits that reject text accepted by the shared contract.

Findings:
- id: C-F1
  severity: medium
  rule: BR3, FS01, T15
  path: apps/web/src/features/ticket/components/ticket-detail-page.tsx:85
  evidence: `showBoard` treats `dataUpdatedAt >= openedAt` as proof of a fresh GET. Mutation success and rollback both call `setQueryData` in `use.board.ts:53,57`. TanStack Query updates the timestamp and clears the error on those calls. Leave with a move pending, reopen `#papan`, and let the move fail before the new GET finishes. The rollback can reveal the old board. It can also clear a 404 that arrived before the rollback.
  fix: Track successful GET authorization separately from the mutable board cache. Test a late rollback with the current visit's GET pending and after it returns 404.
  disposition: ACCEPTED. See A-F1.
- id: C-F2
  severity: medium
  rule: BR19, T16
  path: apps/web/src/features/ticket/work/components/resolve-dialog.tsx:16
  evidence: `isFetchedAfterMount` also becomes true after a manual `setQueryData`. Open resolve while a board write is pending. If the write updates or rolls back the cache before the dialog's GET succeeds, the dialog can announce that count. The render condition also omits the current read-key check.
  fix: Require the current IT read key and a successful board GET for this opening before showing the warning. Test a cache write while the GET is pending and keep resolve available throughout.
  disposition: ACCEPTED. `isFetchedAfterMount` counts manual cache writes (query-core `queryObserver.ts:741`).
- id: C-F3
  severity: medium
  rule: BR6, DS-O03, FS01
  path: apps/web/src/features/ticket/board/components/board-tab.tsx:128
  evidence: A card dialog stores `editable` at open time. Column, move, and delete dialogs also stay actionable after the board refetch returns `can_edit: false`. For example, open Ubah kartu and resolve the ticket in another session. After the board refetch shows read-only, the open dialog still offers Simpan and sends a write that the API refuses.
  fix: Apply the latest `can_edit` to open dialogs. Disable submission when the board becomes read-only and preserve the draft until the user dismisses it.
  disposition: ACCEPTED. See B-F6.
- id: C-F4
  severity: medium
  rule: FU04, BR14
  path: apps/web/src/features/ticket/board/components/quick-add.tsx:44
  evidence: Escape and Batal can unmount the form during a pending POST. Reopening the same column creates a fresh `submitting` ref and mutation observer. Submitting the same title again queues a second POST. The API creates both cards.
  fix: Keep the pending state across form mounts or block dismissal and column switching until the POST settles. Test that cancel and reopen cannot submit a second request while the first is pending.
  disposition: ACCEPTED. The form cannot close while its POST is pending.
- id: C-F5
  severity: medium
  rule: FF08, FU04
  path: apps/web/src/features/ticket/board/components/delete-dialog.tsx:21
  evidence: The shared confirmation disables its footer while pending, but its `onOpenChange` still handles Escape, outside click, and the close button. After dismissal, an older delete can settle and call the board's `setDialog(undefined)`, closing a different dialog opened in the meantime.
  fix: Guard dismissal while the delete is pending. Bind asynchronous completion to the confirmation that started the request. Test Escape during a delayed delete.
  disposition: ACCEPTED. Guard in `delete-dialog.tsx`; the shared `ConfirmDialog` stays unchanged.
- id: C-F6
  severity: medium
  rule: FU05, DS-A02
  path: apps/web/src/features/ticket/board/components/quick-add.tsx:27
  evidence: The form calls `setFocus` immediately after `reset`, which clears React Hook Form's registered field refs. Clicking Tambah can therefore leave focus away from the cleared input. The existing test submits the form directly while the input already has focus. Escape is handled only on the input, and closing the form removes the focused element without restoring focus to Kartu.
  fix: Preserve the field ref when clearing the title. Handle Escape across the form and restore focus to Kartu on close. Test focus after activating Tambah and after pressing Escape from a form button.
  disposition: ACCEPTED.
- id: C-F7
  severity: medium
  rule: FU05, DS-A02
  path: apps/web/src/components/ui/form/date-picker.tsx:75
  evidence: The Target trigger uses `aria-label={label}`, which overrides its visible date or placeholder. A screen reader focusing a populated field hears “Target” without its value. The field error at line 143 also has no programmatic association with the trigger. Slice C uses this control at `card-dialog.tsx:114`.
  fix: Expose the field label and current value in the accessible name or description. Associate validation errors with the trigger and verify populated, empty, and invalid states.
  disposition: REJECTED for this track: outside its files. The shared `date-picker.tsx` has this label since `cb0ef1bb`, before the track, and other screens use it. Reported to the user as a separate bugfix.
- id: C-F8
  severity: medium
  rule: BR7, BR12, FF02
  path: apps/web/src/features/ticket/board/components/column-dialog.tsx:69
  evidence: Native `maxLength` counts UTF-16 code units before trimming. The shared schema counts Unicode code points after trimming and explicitly accepts 40 emoji in a column name, 120 in a title, and 2,000 in notes. Ordinary browser input reaches the native cap at half those lengths. The same mismatch occurs at `quick-add.tsx:42` and `card-dialog.tsx:110,112`.
  fix: Use the shared schema's length semantics for entry and validation. Make the notes counter use the same unit. Test the shared contract's non-BMP boundary through the forms.
  disposition: REJECTED, lowered to low, accepted risk. The native limit is only stricter, so no invalid text passes. The ticket forms use the same limit (`ticket-fields.tsx:67,75`). Only text with many emoji meets it.
- id: C-F9
  severity: low
  rule: DS-O02
  path: apps/web/src/features/ticket/board/components/card-dialog.tsx:117
  evidence: Search uses `ticket.helpers.length + 1` instead of the rendered option count. A PIC and 11 helpers produce 13 options once “Tanpa pelaksana” is included, but the search stays hidden. A former assignee can add another option.
  fix: Choose the searchable picker using `options.length`. Cover the 12- and 13-option boundary.
  disposition: ACCEPTED.
- id: C-F10
  severity: low
  rule: FU05, DS-A02
  path: apps/web/src/features/ticket/board/components/board-tab.tsx:129
  evidence: Both the card title and the Ubah menu item open the same dialog action. Closing it always focuses the card title, including when the keyboard user opened it from the menu.
  fix: Pass the opener with the dialog action. Restore focus to the menu trigger for menu entry and the card title for direct entry.
  disposition: ACCEPTED. See B-F9.
- id: C-F11
  severity: low
  rule: DS-O01
  path: apps/web/src/features/ticket/board/components/card-dialog.tsx:113
  evidence: `sm:grid-cols-2` puts Target and Pelaksana side by side in the dialog. DS-O01 requires one column in a dialog.
  fix: Stack both fields at every dialog width.
  disposition: ACCEPTED (DS-O01).
- id: C-F12
  severity: low
  rule: FF03
  path: apps/web/src/features/ticket/board/components/quick-add.tsx:42
  evidence: The form renames the request field `title` to `card_title`. The stated reason is avoiding a duplicate DOM ID, which can be set independently of the form field name.
  fix: Keep the field name `title` and give the input a distinct DOM ID.
  disposition: ACCEPTED. See A-F5.
- id: C-F13
  severity: low
  rule: FA05, FT06
  path: apps/web/src/features/ticket/work/components/resolve-dialog.tsx:5
  evidence: New imports cross folders through relative paths, including `../../board/use.board` here and `../board/components/board-tab` in `ticket-detail-page.tsx:12`. New components also declare inline props shapes, including `delete-dialog.tsx:5`, `column-dialog.tsx:20`, and `quick-add.tsx:54`.
  fix: Use `@/` for cross-folder imports and declare named component props types.
  disposition: PARTLY ACCEPTED. See B-F11.

Coverage: Reviewed the slice C diff and all nine listed files in full. Checked all five board module documents, the BR and AC rows, plan tasks T14–T17, the frontend security evidence, repository and frontend rules, relevant design and testing sections, and the code review, security, and auth checklists. Traced the affected UI through the board hooks, service, shared schemas, backend route and scope checks, and shared form and dialog controls. Read the relevant board and resolve test cases. For applicable web OWASP rows, checked access gating, cache and submit races, exceptional states, request fields, plain-text rendering, and request count. The board reads use one whole-board response with no per-row requests.

Limitations: Static review only. Git, tests, gates, and browser checks were outside the requested review method. The commit identity comes from the supplied context. Drag behavior outside slice C and responsive or assistive-technology behavior were not independently exercised.
