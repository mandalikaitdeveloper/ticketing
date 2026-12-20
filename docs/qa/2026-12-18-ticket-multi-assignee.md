# QA: ticket multi assignee

Date: 2026-12-19 · Branch: `feature/ticket-multi-assignee` · Plan: [2026-12-18-ticket-multi-assignee](../plans/2026-12-18-ticket-multi-assignee.md)
Modules: [ticket/assignment](../modules/ticket/assignment/README.md#multiple-it-staff-per-ticket), with pointers in it-calendar, ticket/work, ticket/reply, ticket/summary, ticket/dashboard, notification, department
Head commit: `9abd9d5` (code unchanged since `b974ecf`); this report adds no code · Team mode: team · QA holder: Mikael
Result: PASS · Sign-off: Mikael (QA), 2026-12-19

## Environment

- API: `bun src/server.ts` on :4000 from the feature worktree · Web: `vite dev` on :4001 · Database: `ticketing_tmulti_contract` (scratch development database of this branch, Redis index 11). Test runs: `ticketing_tmulti_contract_test` (Redis 12) and the be track `ticketing_tmulti_be_test` (Redis 14).
- Accounts per role: scratch personas through `startSession` with the permission presets (the local ERP SSO is not running). Requester Rina and Eko (`PRESET_REQUESTER`), IT Staff Budi, Andi, Citra (`PRESET_IT_STAFF`), IT Admin Sari (`PRESET_IT_ADMIN`). No password.
- Tools: `/tmp/multi/visual/bb.py` (API calls, output `/tmp/multi/visual/bb-api.txt`), Playwright Chromium for screenshots (`/tmp/multi/visual/*.png`, scratch). The user approved the browser run on 2026-12-19.

## Black box

API rows ran against the running app at `b974ecf` code. Other rows cite the automated tests at the same code.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC93 | main | Sari assigns TKT-1: PIC Budi, helpers Andi and Citra | 200; detail lists both helpers | 200; helpers Andi Wijaya, Citra Lestari | PASS | `bb-api.txt` "AC93"; screenshot `detail-1280.png` |
| BB2 | AC94 | negative | Helper Eko (no IT Staff key); helper = PIC; Andi twice (one uppercase) | 422 on `helper_ids`, nothing saved | 422 `VALIDATION_ERROR` for each | PASS | `bb-api.txt` "AC94" (3 rows); `ticket.route.test.ts` |
| BB3 | AC95 | permission | Andi (helper) reads TKT-1; Andi calls start; Budi calls start | Helper: `reply` only, no work action, no `remove`; start 404; PIC start 200 | `allowed_actions` = `["reply"]`; 404 `TICKET_NOT_FOUND`; Budi 200 `in_progress` | PASS | `bb-api.txt` "AC95", "AB22" |
| BB4 | AC96 | main | Andi reads detail and history, opens an attachment link, and posts a text reply (multipart) | each allowed; the reply saves as an IT reply | 201 reply; link 201 in tests | PASS | `bb-api.txt` "AC96/AC97"; `reply.route.test.ts:112` "AC96: a helper posts a reply with a file (201 …)"; `reply.post.service.test.ts:664` "AC96: a helper posts a reply with a file …"; `attachment.link.route.test.ts:49` "AC96: a helper gets 201 with the link …". The live run sent a text reply only: the scratch server had no object storage |
| BB5 | AC97 | main | First IT reply comes from Andi | `first_responded_at` set | set (`2026-12-18T17:08:28.080Z`) | PASS | `bb-api.txt`; `reply.post.service.test.ts` |
| BB6 | AC98 | main / negative | Ubah Penugasan on `in_progress` TKT-1 with helpers `[Andi]`; on a `resolved` ticket | Citra removed; 409 on resolved | helpers `[Andi]`; 409 in tests | PASS | `bb-api.txt` "AC98"; `ticket.reprioritize.service.test.ts` |
| BB7 | AC99 | main / negative | TKT-2 PIC Budi, helper Andi; reassign to Andi with `helper_ids: [Andi]`; then without a list | 422; then Andi PIC, Budi gone, no helpers | 422; then PIC Andi, helpers `[]` | PASS | `bb-api.txt` "AC99" (2 rows) |
| BB8 | AC100 | main | Andi opens Antrean Saya | TKT-1 with "Pendamping", no row action; counter counts it | role `helper`; badge shown, no action; counter 2 | PASS | `bb-api.txt` "AC100"; `worklist-andi-1280.png`; `summary.counters.service.test.ts` |
| BB9 | AC101 | main | Citra added then removed; Andi promoted to PIC on TKT-2 | Citra: added and removed notices; Andi: reassign notice, no removed | as expected | PASS | `bb-api.txt` "AC101" (2 rows); `target-missed.service.test.ts` (no lateness notice to a helper) |
| BB10 | AC102 | main | Rina opens TKT-1 | PIC and helpers shown; `viewer_relation` requester | as expected | PASS | `bb-api.txt` "AC102" |
| BB11 | AC103 | main | Calendar with PIC Budi and helper Andi | one bar per ticket with the PIC and "+N"; helper filter matches | one bar per ticket; the bar text is cut in the month cell (Q1); filter by a helper in tests | PASS | `calendar-1280.png`; `it-calendar.service.test.ts`; `calendar-grid.test.tsx` |
| BB12 | AC104 | main | Picker `open_tickets` after the assignments | PIC and helper each counted once | Andi 2, Budi 1, Citra 0 | PASS | `bb-api.txt` "AC104"; `dashboard.workload.service.test.ts` (late count PIC-only) |
| BB13 | AC105 | main / race | Helper change history; stale version; two parallel saves | old and new lists; stale saves nothing; one winner | as expected in tests | PASS | `ticket.reprioritize.service.test.ts`; `ticket.read.service.test.ts` |
| BB14 | AC106 | main | Sari filters the queue by helper Citra | TKT-1 listed with `helpers` | 1 row with 2 helpers | PASS | `bb-api.txt` "AC106"; `ticket-queue.test.tsx` (desktop and mobile "+N") |
| BB15 | AB22 | permission | Andi calls start and resolve on TKT-1 | 404, nothing changes | 404 for both | PASS | `bb-api.txt` "AB22" (2 rows); `work.close.service.test.ts`, `work.close-no-response.service.test.ts` |
| BB16 | AB23 | permission | Citra, removed from TKT-1, reads it | 404 | 404 | PASS | `bb-api.txt` "AB23"; `reply.post.service.test.ts`, `attachment.link.service.test.ts` |
| BB17 | AB24 | negative | Helper without the IT Staff key | refused before any write | 422 | PASS | BB2; `ticket.assign.service.test.ts` |
| BB18 | AB25 | race | Helper removed while a reply, an attachment link, or a history read waits on the lock | refused after the lock | refused (held-lock tests) | PASS | `ticket.read.service.test.ts`, `attachment.link.service.test.ts`, `reply.post.service.test.ts` |
| BB19 | AC93–AC95 | visual | Tugaskan dialog at 1280 and 390 px; Pendamping list open; detail at both widths | fields "PIC" and "Pendamping", open counts, detail facts | as expected | PASS | `assign-1280.png`, `assign-390.png`, `assign-pendamping-open-*.png`, `detail-*.png` |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR36 | `packages/shared/src/ticket/ticket.schema.ts:78–86` (`helper_ids`); `ticket.service.ts` helper resolution under the lock | max 100, lowercase unique, IT Staff key, not the PIC | `ticket.schema.test.ts` (helper_ids cases); `ticket.assign.service.test.ts` "AC94 …"; `ticket.route.test.ts` "AC94 …" | PASS | |
| WB2 | BR37 | `apps/api/src/modules/application/ticket/ticket.utils.ts:78` and the PIC rows; `work.service.ts` PIC scope | work and close grants keep `assigned` | `ticket.utils.test.ts` "AC95 …"; `work.close.service.test.ts` "AB22 …" | PASS | |
| WB3 | BR38 | `packages/shared/src/rbac/scope.ts:15–41` (`team`); `reply/reply.service.ts` | read and reply use `team`; `remove` stays Requester-only | `scope.test.ts`; `reply.delete.service.test.ts` (helper cannot delete) | PASS | |
| WB4 | BR39 | `reply/reply.service.ts` (`first_responded_at` on any IT sender) | helper is an IT sender | `reply.post.service.test.ts` "AC97 …" | PASS | |
| WB5 | BR40 | `ticket.service.ts:1021`, `:1175` (`change_helpers` when `helper_ids` is sent) | LIVE statuses only | `ticket.reprioritize.service.test.ts` "AC98 …" | PASS | |
| WB6 | BR41 | `ticket.service.ts` reassign helper set | absent: minus new PIC; sent with new PIC: 422 | `ticket.reassign.service.test.ts` "AC99 …" | PASS | |
| WB7 | BR42 | `work/work.service.ts:81–107` (`to_close` PIC-only, `role`) | active and history tabs include helpers | `work.list.service.test.ts`; `summary.counters.service.test.ts` "AC100 …" | PASS | A18 |
| WB8 | BR43 | `notification/notification.service.ts:114` `notifyHelperChanges` | actor and new PIC excluded; dedupe keys | `ticket.reprioritize.service.test.ts` "BR43 …"; `notification.assignment.service.test.ts` | PASS | |
| WB9 | BR44 | `ticket.service.ts:162` `viewerRelationOf`; detail mapper `helpers` | every reader sees helpers | `ticket.read.service.test.ts` "AC102 …"; `ticket-detail.test.tsx` | PASS | |
| WB10 | BR45 | `it-calendar/it-calendar.service.ts:113`, `:157` | filter PIC or helper; batched helper read | `it-calendar.service.test.ts` "AC103 …"; `calendar-grid.test.tsx` | PASS | |
| WB11 | BR46 | `department/person/person.service.ts:57`; `dashboard/dashboard.service.ts:75–92` (`readWorkload`) | open count PIC + helper pairs; late count PIC-only | `person.service.test.ts` "AC104 …"; `dashboard.workload.service.test.ts` "AC104 …"; `dashboard.late.service.test.ts:27` "AC104: a late ticket with helpers counts once, and its row names the PIC, never a helper" | PASS | |
| WB12 | BR47 | `ticket.service.ts` history `helpers` before and after; `personIdsOf` and `withCurrentNames` (`:562–585`) for current names | sorted, set comparison, current names | `ticket.reprioritize.service.test.ts` "AC105 …"; `ticket.read.service.test.ts` "AC105 …" | PASS | |
| WB13 | D13 | migrations `20261218150844_ticket_helpers`, `20261218160000_ticket_helpers_live_row` | two deferred triggers; live-row guard | `ticket-helpers.migration.test.ts` | PASS | |
| WB14 | A15 | reject path (no helper write) | reject keeps helpers | `ticket.reject.service.test.ts` | PASS | |
| WB15 | A17 | `apps/api/prisma/migrations/20261218150844_ticket_helpers/migration.sql` (DDL and triggers only, no INSERT) | old tickets have no helpers | `ticket.assign.service.test.ts:429` "AC93: an absent helper_ids and an empty list store no row …"; `it-calendar.service.test.ts` "AC103 …" (`helpers: []`) | PASS | |
| WB15a | A16 | `ticket.service.ts` helper resolution (key checked on added ids only); `dashboard.service.ts:75–92` | a former IT Staff helper stays | `dashboard.workload.service.test.ts:57` "A16: a former IT Staff who is a helper …"; `ticket.reprioritize.service.test.ts:147` "A16: a helper who lost the IT Staff key stays …" | PASS | |
| WB15b | A18 | `work/work.service.ts:81` (`to_close` PIC-only); `dashboard.service.ts:75–92` (`readWorkload` late count) and `:111–121` (`readLate`) | Perlu Ditutup and late count stay with the PIC | `work.list.service.test.ts:66` "AC100: the history tab lists a closed ticket of a helper, and Perlu Ditutup never lists …"; `dashboard.workload.service.test.ts:25` "AC104: a helper counts the open ticket in open_count and not in late_count …"; `dashboard.late.service.test.ts:27` | PASS | |
| WB16 | activity log | `ticket.controller.ts:19` `changedParts` | names priority, schedule, helpers | `ticket.route.test.ts` (three texts) | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-18-ticket-multi-assignee-be-security.md` | 0 (F1–F4 fixed; F5 rejected with reason) | PASS |
| fe | `docs/reviews/2026-12-18-ticket-multi-assignee-fe-security.md` | 0 (both fixed) | PASS |

`check:security` at `04f671c`: `security-quality: PASS (128 changed files, 2 security scope(s))`.

CODE review (another model family): `agy:gemini-4-neon-high`. Tracks: be r2 APPROVED, fe r2 APPROVED. Whole branch: r1 APPROVED with two low findings, r2 APPROVED at `9abd9d5` (`docs/reviews/2026-12-18-ticket-multi-assignee-code-branch-r1.md`, `…-code-branch-r2.md`).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB11 | The calendar month cell cuts the bar text, so "· Budi +1" is not visible at 1280 px; the summary shows the PIC and the helpers | FE | fixed in `17807d2` (PR #195): splits the bar text so the PIC and "+N" stay visible (AC103) |
| Q2 | low | CODE fe r1 F6 | The badge remove control stays a `span role="button"` inside the trigger button | FE | fixed in `17807d2` (PR #195): moves the chips out of the trigger, with a real `Button` per chip |
| Q3 | low | CODE be r1 F4, be r2 F1 | No SQL-count proof for the history read; the `withPic` migration case uses a non-PIC helper | BE | fixed in `3c613f3` (batched persons reads, SQL count) and `b0a9f3f` (PIC as the live-row helper), branch `bugfix/qa-low-followups` |
| Q4 | low | CODE branch r1 F2 | `apps/api/docs/DATABASE.md` misses `ticket_helpers` and the earlier `planned_start_at` and `procurement` | ARC | fixed in `6d90415` (PR #194): syncs `DATABASE.md` with `schema.prisma` |

Scope note: the Postman collection has no ticket requests (a gap since S2). Closed by PR #194 (`6d90415`), which adds the ticket requests.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open. Q1–Q4 are low and open for the user's decision at the end stop.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael (QA), 2026-12-19. End stop: the user merged PR #193 (`cd1c797`) on 2026-12-19. Q3 was fixed on 2026-12-21 (`bugfix/qa-low-followups`).
