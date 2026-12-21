# CODE review: ticket assignment and detail tabs, round 1

- Stage: CODE, round 1 of PR #206 (`bugfix/ticket-assignment-detail-ui` → `dev`)
- Reviewed commit: `f6ba8463` (diff `origin/dev...f6ba8463`, 24 files under `apps/web/src`, the module `ui.md` files, and the plan)
- Input: the diff, `docs/reviews/2026-12-21-ticket-queue-fe-security.md` (Status: PASS), SOP Gate run `50751712963` on `f6ba8463` (`ci-ok`, `frontend-gate`, `frontend-ui` green), `verify-greps.ts` (no hit, 769 added lines)
- Reviewer: `claude:opus-5.5`, other model family than the builder (Codex), read-only
- Skill: `frontend-code-review`

## Verdict

APPROVED, 0 high, 0 medium, 2 low findings. The low findings are accepted risks.

## Checks

- FS01: `assignmentAction` checks `ticketing:ticket:assign` and the server `allowed_actions`. Reject checks `ticketing:ticket:reject`. The classification button checks `change_type` and `ticketing:ticket:reclassify`. The route guard did not change.
- Contract: a PIC change from "Ubah Penugasan" calls `POST /reassign` with `assignee_id`, the changed fields, and `version`. `RequestTicketReassignSchema` accepts every field of the `changes` object. The PIC field shows only when `allowed_actions` holds `reassign`, so the server permits the call.
- `ui.md` agreement: the queue and detail show one assignment action (`assignment/ui.md` lines 135, 137, 215, 502). The button text changes from "Simpan" to "Alihkan" only for a different PIC.
- FD04: the queue filters on small screens write the same search parameters as the desktop filters. The detail tab is the URL hash, so a reload or a shared link keeps the tab.
- Tabs: Radix unmounts the inactive Riwayat panel, so the history query runs only on that tab. The Balasan panel uses `forceMount` with `hidden`, so a draft reply and its files stay. `TicketSectionNav` reads the same reply query key as the thread: no extra request.
- FU05: the direct row action has an `aria-label` with the ticket number. The mobile filter dialog has a title and a description.
- FT05: `useLayoutEffect` in `TicketSectionNav` only resets the scroll of `main`. It derives no state.
- No `any`, no native control, no palette color, no inline query key (verify-greps 6a–6i).

## Findings

### L1 (low): a reverted PIC choice keeps the helper removal

`apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:180`. A PIC choice removes that person from "Pendamping". When the admin then selects the current PIC again, the removed helper stays removed, and "Simpan" sends the smaller helper list. The field shows the list before the submit, so the admin can see the change. Accepted risk.

### L2 (low): the scroll reset also runs on the first render

`apps/web/src/features/ticket/components/ticket-section-nav.tsx:352`. The layout effect sets `main.scrollTop = 0` on mount, too. A route change already starts at the top, so no visible effect is expected. Accepted risk.
