# QA: ticket target start

Date: 2026-12-18 · Branch: `feature/ticket-target-start` · Plan: [2026-12-18-ticket-target-start](../plans/2026-12-18-ticket-target-start.md) · Issue: #183
Modules: [ticket/assignment](../modules/ticket/assignment/README.md#planned-start-and-finish), [it-calendar](../modules/it-calendar/README.md)
Head commit: `4a38cd8` (code); this report adds no code · Team mode: team · QA holder: Mikael
Result: PASS · Sign-off: Mikael (QA), 2026-12-18

## Environment

- API: `bun src/server.ts` on :4000 from the feature worktree · Web: `vite dev` on :4001 · Database: `ticketing_tstart_contract` (scratch development database of this branch, Redis index 7). Tests: `ticketing_tstart_contract_test`, Redis index 8; track runs used `ticketing_tstart_be_test`, Redis index 10.
- Accounts per role: scratch personas through `startSession` with the permission presets, because the local ERP SSO was not running. Requester "Rina Pratama" (`PRESET_REQUESTER`), IT Staff "Budi Santoso" (`PRESET_IT_STAFF`), IT Admin "Sari Lestari" (`PRESET_IT_ADMIN`). No password.
- Tools: Playwright (Chromium) for the screenshots at 1280 × 900 and 390 × 844 (`/tmp/target-start/visual/`, scratch, does not survive a reboot); `bun test` and Vitest suites for the cases below.

## Black box

The cases run as automated route, service, and component tests at `4a38cd8`. Visual cases ran in the browser. Evidence names the test file and title.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC77 | main | Assign a scheduled start 12 Jan 13:00 and finish 13 Jan 15:00, reload detail | Both targets in detail | Both returned and shown in "Jadwal (WIB)" | PASS | `ticket.assign.service.test.ts` "AC77, BR25 …"; `ticket-detail.test.tsx` "AC77 …"; screenshot `detail-1280.png` |
| BB2 | AC77 | main | Assign each of the five request types at the route (incident, service, access, project, procurement) | 200 for each, detail returns both targets | As expected | PASS | `ticket.route.test.ts` "AC77: assign succeeds for a %s ticket …" (`test.each`) |
| BB3 | AC78 | negative | "Jadwalkan" without date and time; missing `start_mode` at the route | Both fields marked; 422; nothing saved | Fields marked; 422; nothing saved | PASS | `assignment-dialog.test.tsx` "AC78 …"; `assignment-form-required.test.ts` "AC78 …"; `ticket.route.test.ts` |
| BB4 | AC79 | main | "Mulai sekarang" at 09:02, finish 17:00 | Start 09:02 (server time), status `new` | Start equals the request time; status `new` | PASS | `ticket.assign.service.test.ts` "AC79, BR26 …"; `ticket.route.test.ts` "AC79 …" |
| BB5 | AC80 | boundary | Save at 09:00 with start 08:59, 09:00, 09:01 | 08:59 and 09:00 refused on `planned_start_at` ("Pilih waktu mulai setelah waktu sekarang."); 09:01 accepted | As expected | PASS | `ticket.assign.service.test.ts` "AC80 …"; `ticket.route.test.ts` "AC80 …"; `assignment-target-field.test.ts` "AC80 …" |
| BB6 | AC81 | boundary | Start 13:00, finish 12:59, 13:00, 13:01 | 12:59 and 13:00 refused on `target_at`; 13:01 accepted | As expected | PASS | `ticket.assign.service.test.ts` "AC81 …"; `ticket.route.test.ts` "AC81 …"; `assignment-target-field.test.ts` "AC81 …" |
| BB7 | AC82 | main | Nonproject, 8 h default, start Mon 11 Jan 13:00 | Proposal 21:00 that day | 21:00, start echoed | PASS | `ticket.suggestion.service.test.ts` "AC82: an eight-hour default …" |
| BB8 | AC82 | negative | Project and procurement tickets | No proposal; manual finish required | `suggested_at: null`; the dialog asks no proposal and shows the manual help | PASS | `ticket.suggestion.service.test.ts` "AC82: a project and a procurement …"; `assignment-dialog.test.tsx` |
| BB9 | AC83 | boundary | API as IT Admin at `4a38cd8`: holiday 2027-01-18 in the database; `GET /api/app/tickets/1/target-suggestion?priority=high&start_at=2027-01-15T20:00:00%2B07:00` | Tue 19 Jan 04:00 WIB | 200: `start_at` `2027-01-15T13:00:00.000Z`, `hours` 8, `suggested_at` `2027-01-18T21:00:00.000Z` (Tue 19 Jan 04:00 WIB) | PASS | `/tmp/target-start/visual/bb-api.txt`; also `ticket.suggestion.service.test.ts` "AC83 …" (holiday outside today's 400-day window) |
| BB10 | AC84 | main | Assigned 11 Jan, planned 12–13 Jan; windows 11 Jan only and 12–13 Jan | No bar on 11 Jan; bar on 12–13 Jan | As expected; SQL and pure bar agree | PASS | `it-calendar.service.test.ts` "AC84 …", "N5 …"; `it-calendar.utils.test.ts` "AC84 …" |
| BB11 | AC85 | main | Planned 12 Jan, staff starts 11 Jan | Bar starts 11 Jan; detail keeps 12 Jan; open calendar refreshes after the start | As expected | PASS | `it-calendar.service.test.ts` "AC85, BR35 …"; `ticket.read.service.test.ts` "AC85, BR27 …"; `use.work.test.tsx` (calendar invalidation) |
| BB12 | AC86 | main | Reassign before work with a new start; reassign staff only | Both starts in history; staff-only keeps the start | As expected; history renders old and new in WIB | PASS | `ticket.reassign.service.test.ts` "AC86 …" (2); `assignment-dialog.test.tsx` "AC86 …" |
| BB13 | AC87 | negative | Work started; reassign with a new start; staff change alone | 409, nothing changes; staff alone 200 | As expected at service and route | PASS | `ticket.reassign.service.test.ts` "AC87 …"; `ticket.route.test.ts` "AC87 …" (2); `ticket.reprioritize.service.test.ts` "AC87 …" |
| BB14 | AC88 | main | Manual finish 16:00, start moves to 17:00, a late proposal arrives | 16:00 kept and flagged; proposal not applied | As expected | PASS | `assignment-dialog.test.tsx` "AC88 …"; `assignment-target-field.test.ts` "AC88 …" |
| BB15 | AC89 | negative | Automatic finish; priority change; proposal fails | Manual finish allowed | Failed proposal leaves the finish open; manual finish saves | PASS | `assignment-dialog.test.tsx` "AC89 …", "F5 r2" |
| BB16 | AC90 | main | Targets 09:00/17:00, wait from 10:00, answer 12:00 | Only the finish moves to 19:00 | Finish 19:00; start and first response unchanged | PASS | `reply.post.service.test.ts` "AC90, BR33 …" |
| BB17 | AC91 | main | Older assignment on 11 Jan without a start | Detail "Belum ditetapkan"; bar from 11 Jan | As expected | PASS | `it-calendar.service.test.ts` "AC91, BR34 …"; `ticket-detail.test.tsx` "AC91 …" |
| BB18 | AC92 | race | Two admins save different starts on one version at a held lock | One wins, one `STALE_VERSION`, one history row | As expected | PASS | `ticket.reassign.service.test.ts` "AC92 …"; `ticket.reprioritize.service.test.ts` "AC92 …" |
| BB19 | AB19 | permission | Requester sends valid targets to assign, reassign, change priority | 403; dates and history unchanged | As expected | PASS | `ticket.route.test.ts` "AB19 …" |
| BB20 | AB20 | negative | API at `4a38cd8`: IT Admin reads TKT-2 (version 2, `new`, `change_start` allowed); IT Staff `POST /2/start` (200, version 3); IT Admin `POST /2/change-priority` with version 2 and a new scheduled start; reread | 409 `STALE_VERSION`; nothing changes | 409 `STALE_VERSION`; reread: `in_progress`, version 3, `planned_start_at` unchanged (`2026-12-20T06:00:00.000Z`), assignee Budi Santoso. With version 3 the same request gives 409 `INVALID_STATUS_TRANSITION` (AC87) | PASS | `/tmp/target-start/visual/bb-api.txt`; also `ticket.reprioritize.service.test.ts` "AB20 …" |
| BB21 | AB21 | permission | Calendar viewer without ticket access opens a scheduled bar | `can_open: false`, `detail: null`, no start time, no "Buka Tiket" | As expected | PASS | `it-calendar.service.test.ts` "AB21 …"; `apps/web/src/test/it-calendar/calendar-dialogs.test.tsx` (hidden "Buka Tiket", unchanged) |
| BB22 | AC77–AC81 | visual | Assign dialog "Mulai sekarang" and "Jadwalkan" at 1280 and 390 px; detail at both widths | Elements of ui.md; pairs stack on narrow screens | As expected; see Q1 | PASS | `assign-now-*.png`, `assign-scheduled-*.png`, `detail-*.png`, `assign-scheduled-390-scrolled.png` |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR25 | `packages/shared/src/ticket/ticket.schema.ts:97` (assign), `:107` and `:121` (`checkStartPairing`) | `start_mode` required; `planned_start_at` with `scheduled` only; null refused | `ticket.schema.test.ts` "assign needs start_mode … (AC78)", "assign with scheduled needs planned_start_at … (AC77, AC78)", "assign with now refuses planned_start_at …", "planned_start_at null and a bad time are refused …" | PASS | |
| WB2 | BR26 | `apps/api/src/modules/application/ticket/ticket.service.ts:710` `resolveStart` | `now` → request time, always changed; `scheduled` → later than now; absent → stored | `ticket.assign.service.test.ts` "AC79 …", "AC80 …"; `ticket.reassign.service.test.ts` "BR26 …" | PASS | |
| WB3 | BR27 | `apps/api/src/modules/application/ticket/ticket.utils.ts:71` | `change_start` never moves status; `start` stays from `new` | `ticket.read.service.test.ts` "AC85, BR27 …" | PASS | |
| WB4 | BR28 | `ticket.service.ts:406` `suggestTarget`, `:442` `MANUAL_TARGET_TYPES` | anchor = `start_at` or now; manual types null; holiday window from the anchor day (`:427`) | `ticket.suggestion.service.test.ts` "AC82 …", "AC83 …" | PASS | `procurement` added after PR #187 (ticket BR40) |
| WB5 | BR29 | `apps/web/src/features/ticket/components/ticket-detail-page.tsx:192`; `it-calendar.utils.ts:43` | "Jadwal (WIB)" with both targets; scheduled bar from the planned day | `ticket-detail.test.tsx` "AC77 …"; `it-calendar.utils.test.ts` "AC84 …" | PASS | |
| WB6 | BR30 | `ticket.utils.ts:71`; `ticket.service.ts:734` `resolveSchedule` | `change_start` only from `new` + assigned; unchanged past start passes; new past start 422; reopen stays locked | `ticket.utils.test.ts` "AC87, BR30 …"; `ticket.reassign.service.test.ts` "BR30 …" (3) | PASS | |
| WB7 | BR31 | `assignment-dialog.tsx:78` (`finishSource`), `:122` `dropAutomaticFinish` | auto vs manual; sequence counter; edit opens manual; empty and failed answers | `assignment-dialog.test.tsx` "AC88 …", "AC89 …", "F5 r2", "F3 r1" | PASS | |
| WB8 | BR32 | `ticket.service.ts:771`, `:818`, `:964` | locked transaction, version first, history with old and new start | `ticket.reassign.service.test.ts` "AC86 …", "AC92 …" | PASS | |
| WB9 | BR33 | `apps/api/src/modules/application/ticket/reply/reply.service.ts:316` `shiftTarget` | the wait shift writes `target_at` only | `reply.post.service.test.ts` "AC90, BR33 …" | PASS | unchanged code |
| WB10 | BR34 | migration `20261218105014_ticket_planned_start`; `it-calendar.service.ts:128` | null start allowed; scheduled bar `COALESCE(planned_start_at, assigned_at)` | `ticket-planned-start.migration.test.ts`; `it-calendar.service.test.ts` "AC91, BR34 …" | PASS | no backfill |
| WB11 | BR35 | `it-calendar.service.ts:128`; `it-calendar.utils.ts` | after start: first `started` time; done unchanged | `it-calendar.utils.test.ts` "AC85, BR35 …", "BR35 …" | PASS | |
| WB12 | Q10 | migration CHECK `tickets_planned_start_order`; `resolveSchedule` | order rule only while `new` | `ticket-planned-start.migration.test.ts` "… (Q10)"; `ticket.reassign.service.test.ts` "Q10 …"; `assignment-target-field.test.ts` "Q10 …" | PASS | |
| WB13 | boundary | `packages/shared/src/lib/boundary.ts:57` | `zDateTime` normalized UTC within 1970..9999 | `boundary.test.ts` "refuses a value whose UTC instant is outside 1970-01-01 to 9999-12-31", "accepts the range edges and reads them back through zDate" | PASS | CODE branch r1 F2 |
| WB14 | activity log | `apps/api/src/modules/application/ticket/ticket.controller.ts:121` | "Ubah prioritas / jadwal / prioritas dan jadwal" | `ticket.route.test.ts` (F2 of the BE security review) | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-18-ticket-target-start-be-security.md` | 0 (F1 medium and F2 low fixed) | PASS |
| fe | `docs/reviews/2026-12-18-ticket-target-start-fe-security.md` | 0 (3 low/info dispositioned) | PASS |

`check:security` at `9e1bd3e`: `security-quality: PASS (80 changed files, 2 security scope(s))`. The final verify in `branch-finish` reruns it on the final commit.

CODE review (another model family): `codex:gpt-6.2-astra` (medium). Tracks: be r3 APPROVED, fe r3 APPROVED. Whole branch: r2 APPROVED at `4a38cd8` (`docs/reviews/2026-12-18-ticket-target-start-code-branch-r1.md`, `…-code-branch-r2.md`).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB22 | At 390 px the dialog footer (Batal, Tugaskan) is below the fold and reachable by scroll, not pinned. ui.md asks to "keep the footer accessible during scroll"; DESIGN.md has no sticky-footer rule | FE | fixed in `17807d2` (PR #195): pins `DialogFooter` at the bottom of every scrolling dialog |
| Q2 | low | CODE branch r1 F4 | History shows seconds only; a crafted sub-second start change shows equal text on both sides | FE | fixed in `52c7a91` (branch `bugfix/qa-low-followups`): the history shows the milliseconds inside one second |
| Q3 | low | CODE fe r3, be r3 | Two weak test assertions (empty-proposal case after a failure; boundary at `.000Z`) | FE, BE | fixed in `1331214` (split proposal cases) and `fec329d` (bound at `.999Z`), branch `bugfix/qa-low-followups`, with mutation proofs |

Scope note: the Postman collection has no ticket request (a gap since S2). This change adds none; `assignment/api.md` records it. Closed by PR #194 (`6d90415`), which adds the ticket requests.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open. Q1–Q3 are low and open for the user's decision at the end stop.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael (QA), 2026-12-18. End stop: the user merged PR #192 (`e94a476`) on 2026-12-18. Q2 and Q3 were fixed on 2026-12-21 (`bugfix/qa-low-followups`).
