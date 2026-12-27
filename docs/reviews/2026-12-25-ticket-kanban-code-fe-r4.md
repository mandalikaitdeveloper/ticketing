# CODE review: ticket-kanban fe, round 4 (fix-only)

- Reviewed commit: `90651e11` (branch `feature/ticket-kanban-fe`), delta `7860868d..90651e11`
- Reviewer: Codex CLI, model `gpt-6.2-sol`, effort medium, read-only
- Builder: Claude Code `claude-sonnet` (fe executor); coordinator `claude-opus-5-6`
- Dispositions: none needed (no finding)

## Reviewer reply (verbatim)

Verdict: APPROVED
Summary: All five findings are fixed in the reviewed delta. The resolve warning stays hidden after a failed GET until a GET returns 200, and the Papan tab stays visible after a 5xx if a GET already succeeded during that visit.

Round 3 check:
- R3-F1: fixed - `board-columns.tsx:55,180` records the initiating touch identifier and uses it to match the release. `board-drag.test.tsx:223` checks that lifting a second finger cancels the drag without a write.
- R3-F2: fixed - `board-columns.tsx:119–125,178–189` clears the release point at drag start and cancellation, and checks `editable` before resolving a drop. The detached-target test isolates the stale release point, and the mouse and keyboard tests cover drops after edit access changes. Valid mouse and keyboard drops still reach the move handlers.
- R3-F3: fixed - `board-drag.test.tsx:287` checks actual `scrollBy` calls with stubbed geometry. At 60 px from the edge it expects no calls, and at 5 px it expects a step of at most 2 px. The default threshold and acceleration violate these assertions.
- R2-S-F2: fixed - `use.board.ts:73–76` preserves `readFailed` across write answers. `resolve-dialog-board.test.tsx:140` checks that two successful writes leave the warning hidden and that a fresh GET restores it.
- R2-S-F7: fixed - `resolve-dialog.tsx:7` uses the `@/` alias for `AssignmentDialogProps`, and line 25 retains the named `ResolveDialogProps` type.

Findings:
None.

Coverage: All six delta files, the Round 3 record and reopened Round 2 entries, the board tab and ticket detail callers, the resolve dialog shell, and the relevant dnd-kit sensor and auto-scroll code. Checked the board UI and API requirements, relevant BR and AC rows, T14–T17, shared board schemas, frontend rules, design and testing policy, and frontend security evidence. Applied the pending done-column icon and tooltip decision.

Limitations: Static review only. Commit identity came from the supplied context. Test and gate results, physical touch behavior, browser scroll reachability, and assistive technology announcements were not independently verified.
