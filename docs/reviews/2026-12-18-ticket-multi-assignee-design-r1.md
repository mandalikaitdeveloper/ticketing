# DESIGN review r1 — ticket-multi-assignee

- Reviewed commit: `1e16aba1a629d988ae9a88bc023ebda531989d29`
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable detached worktree (Codex usage limit; user chose AGY)

## Reply

Verdict: REVISE
Summary: The "Multiple IT staff per ticket" design has 6 high and 7 medium findings that will break access control, notifications, counters, concurrency safety, and dual-key UX if implemented as written [Certain]. Key blockers are granting `remove` to helpers in `flow.md`, counting unclosable `resolved` tickets in helper menu counters, contradictory/broken helper notifications (promotion to PIC, self-notify, 404 link on removal), missed `assignee_id` readers and a PostgreSQL `READ COMMITTED` snapshot race in `scopeSql`, a `reassign` validation contradiction, and missing D13 database constraints.

Findings:
- id: F1
  severity: high
  rule: S01, S05, S6 BR17
  path: docs/modules/ticket/assignment/flow.md:253
  evidence: "`flow.md:253` states: 'A helper therefore gets `reply` and `remove` (own reply) in `allowed_actions`, and never a work action (AC95, AB22).' In the codebase, `remove` is Requester-only (`apps/api/src/modules/application/ticket/ticket.utils.ts:62` uses `own(K.ticketReplyOwn)`; `reply/reply.route.ts:36-51` gates both DELETE routes with `ticketReplyOwn`; `reply/reply.service.ts:90,127` uses `lockOwnTicket` with `requester_id`; `internal/reply-record.shared.ts:36` checks `sender_role === 'requester'`). IT replies are never removable (`docs/modules/ticket/work/ui.md:126,254`). [Certain]"
  fix: Remove `remove` from `flow.md:253`. State that a helper gets only `reply` in `allowed_actions`, while `remove` stays `own(ticket:reply-own)` for Requester plain replies only.

- id: F2
  severity: high
  rule: BR37, BR42, S7 BR3
  path: docs/modules/ticket/assignment/flow.md:270
  evidence: "`apps/api/src/modules/application/ticket/summary/summary.service.ts:45-46` defines the `worklist` menu counter as `assignee_id = person.id AND (status IN ('new', 'in_progress') OR (status = 'resolved' AND close_allowed_at <= now))`. Applying `flow.md:270` (`assignee_id = me OR EXISTS (... ticket_helpers ...)`) across that predicate counts `resolved` tickets ready to close for helpers, even though helpers cannot close or reply to `resolved` tickets (BR37). Similarly, `work/work.service.ts:35-39` puts `resolved` tickets in tab `to_close` ('Perlu Ditutup'), and `api.md:184` / `flow.md:270` do not specify whether helpers see `resolved` tickets in `Perlu Ditutup` or only in `active`/`history`. [Certain]"
  fix: Restrict the `status = 'resolved' AND close_allowed_at <= now` branch of `summary.service.ts:45-46` to `assignee_id = person.id` (PIC only), counting helper tickets only for `status IN ('new', 'in_progress')`. Explicitly state in `api.md`, `flow.md`, and `ui.md` how `Antrean Saya` tab `to_close` handles helper rows (either PIC-only or read-only with `Pendamping` badge).

- id: F3
  severity: high
  rule: BR41, BR43, S9 BR2, S9 BR16
  path: docs/modules/ticket/assignment/flow.md:265
  evidence: "Three notification defects in `flow.md:265`, `data.md:161`, `ui.md:486`, and `docs/architecture/0025-ticket-helpers.md:19` [Certain]: (1) Scenario — TKT-1 has PIC Budi and helper Andi; Admin reassigns PIC to Andi (AC99). Because Andi leaves `ticket_helpers`, `flow.md:265` ('writes one notification per added or removed helper') sends Andi both `ticket_reassigned` ('dialihkan kepada Anda') and `ticket_helper_removed` ('Anda dilepas dari TKT-1'). (2) Neither `flow.md:265` nor `data.md:161` defines the `dedupe_key` format (e.g. `<type>:<number>:v<version>`) or excludes `actor_id` (S9 BR2: an IT Admin who holds `ticket:work` and adds/removes themselves as helper must not self-notify). (3) `apps/web/src/features/ticket/notification/notification.labels.ts:77-79` routes every audience except `previous_assignee` to `/ticket/${n}`. Clicking `ticket_helper_removed` (`audience: 'helper'`) sends the removed helper to `/ticket/${n}`, which immediately returns 404."
  fix: Specify in `flow.md` and `ADR 0025`: (1) exclude the new PIC from `ticket_helper_removed` on reassign (and any person already receiving `ticket_reassigned` as `assignee`); (2) exclude `actor_id` (S9 BR2) and fix `dedupe_key` as `<type>:<number>:v<version>` with `skipDuplicates`; (3) define click links in `ui.md` and `docs/modules/notification/ui.md` so `ticket_helper_added` opens `/ticket/${n}` and `ticket_helper_removed` opens `/ticket/worklist` (matching `previous_assignee`, S9 Q6/BR16).

- id: F4
  severity: high
  rule: S05, D14, A02
  path: docs/architecture/0025-ticket-helpers.md:15
  evidence: "Three scope and concurrency gaps against the real codebase [Certain]: (1) `ADR 0025:15` and `flow.md:253` say '`ticketScope` ... take the helper ids', but `packages/shared/src/rbac/scope.ts:27-45` has `ticketScope(keys)` (keys only) and `scopeCovers(scope, personId, ticket)` sharing one `TicketRowScope.assigned` boolean for `read`, `reply`, and `close`. Widening `assigned` without separating `team` vs `assigned` in `TicketRowScope`, `scopeWhere`, and `scopeSql` (`ticket.service.ts:354-369`) would grant `close` to helpers. (2) Missing `assignee_id`/`grantsOf` callers omitted from `api.md:177-190` and `Codebase findings`: `GET /:number/changes` (`ticket.service.ts:491-492` passes `{ requester_id, assignee_id }` to `canRead`), `GET /:number/replies` (`reply.service.ts:220-224`), `POST /:number/attachments/:attachment_id/links` (`reply.service.ts:173-178`), `postReply` fast-path + `lockForReply` + P2002 catch (`reply.service.ts:61-72,261-267,286-289,363-367` never load `helper_ids`, so `canAct('reply', grants)` would throw 403 for helpers), and `listWorklist` (`work.service.ts:44-59,104` does not select `assignee_id` and hardcodes `assignee_id: person.id` in `grantsOf`). (3) Concurrency race (D14): in `lockForReply` (`reply.service.ts:68-69`) and `issueAttachmentLink` (`reply.service.ts:176-177`), placing `EXISTS (SELECT 1 FROM ticket_helpers ...)` inside `SELECT ... FROM tickets ... FOR UPDATE / FOR SHARE` evaluates `ticket_helpers` against the pre-wait statement snapshot under PostgreSQL `READ COMMITTED` EvalPlanQual; a helper removed while waiting on the ticket lock can still pass `FOR SHARE` (getting a presigned URL) or `postReply` replay instead of 404."
  fix: Update `ADR 0025`, `api.md`, and `flow.md` to: (1) split `TicketRowScope` (`team` for `read`/`reply`, `assigned` for `close`) and pass `helper_ids` into `scopeCovers`, `canOpenTicketDetail`, and `grantsOf`; (2) list `GET /:number/changes`, `GET /:number/replies`, `POST /:number/attachments/:attachment_id/links`, `postReply`, and `listWorklist` (`select assignee_id` + `helpers`) as affected callers; (3) lock `tickets` first (`FOR UPDATE`/`FOR SHARE`) and read `ticket_helpers` in a subsequent query inside the transaction to check scope on the post-lock committed snapshot.

- id: F5
  severity: high
  rule: BR36, BR41, H02
  path: docs/modules/ticket/assignment/flow.md:265
  evidence: "`flow.md:265` states: 'reassign = `helper_ids` or the current set, minus the new PIC; ... It checks the IT Staff key and \"not the PIC\" (422 on `helper_ids`)'. Subtracting the new PIC after resolving `helper_ids` contradicts `api.md:180,194` ('Absent keeps the helpers minus the new PIC'; 'no id equals the resulting PIC. A failure gives 422 on `helper_ids`') and `AC94`. Scenario: Admin sends `POST /reassign` with `{ assignee_id: Andi, helper_ids: [Andi] }` — under `flow.md:265` Andi is silently stripped and the request succeeds with 200 instead of 422. [Certain]"
  fix: Rewrite `flow.md:265` unambiguously: on `reassign`, subtract the new PIC only when `helper_ids` is absent (`undefined`); when `helper_ids` is explicitly provided and contains the new PIC, refuse the request with 422 on `helper_ids`.

- id: F6
  severity: high
  rule: D13
  path: docs/modules/ticket/assignment/data.md:160
  evidence: "`data.md:160,167` and `docs/architecture/0025-ticket-helpers.md:14` keep both business invariants ('a helper row needs a PIC' and 'a helper is never the PIC') as service-only rules under the row lock, with no database constraint and no cited D13 exception. Rule D13 (`.agents/skills/backend-dev-flow/references/rules.md:118`) is a MUST rule: every business invariant must be backed by a database constraint as well as the service check. Moreover, `flow.md:271` ('count PIC rows plus helper rows per person') assumes disjointness without `UNION`/`DISTINCT`, so any direct write or fixture that violates `helper ≠ PIC` silently double-counts `open_tickets` and dashboard workload. [Certain]"
  fix: Add PostgreSQL `CONSTRAINT TRIGGER`s (or document an explicit approved D13 exception in `ADR 0025` if triggers are disallowed) enforcing `t.assignee_id IS NOT NULL AND t.assignee_id <> h.person_id` on `ticket_helpers` insert/update and `tickets` update of `assignee_id`. Use deduplicated `UNION` (not additive sums) in `open_tickets` and workload SQL queries so counts stay exact by construction.

- id: F7
  severity: medium
  rule: FA01, BR42, BR38
  path: apps/web/src/features/ticket/work/work-actions.ts:84
  evidence: "Not addressed by `ui.md` or `Codebase findings`. `work-actions.ts:84-89` (`backTarget`) returns `'worklist'` for a dual-key user (`ticket:read-own` + `ticket:read-assigned`) only when `allowed_actions` contains one of `['start', 'request_info', 'resolve', 'close', 'close_without_response']`. A helper has none of those. Scenario: Eka (holds Requester + IT Staff keys) is a helper on Rina's `waiting_requester` ticket and opens `/ticket/$number`. `backTarget` returns `'mine'`, so `ticket-detail-page.tsx:110` sets `itViewer = false` (showing 'Tiket Saya' back link and Requester alert 'IT membutuhkan jawaban Anda...'), and `reply-thread.tsx:33,102` sets `answering = true` (showing 'Kirim Tanggapan' instead of 'Kirim Balasan'). [Certain]"
  fix: Design how the web distinguishes a helper viewer from a Requester viewer on `/ticket/$number` (e.g. comparing `ticket.requester.id` against the current viewer or checking helper/PIC membership via a viewer-aware field or `session` person id, not work actions alone) and specify it in `ui.md` and `flow.md`.

- id: F8
  severity: medium
  rule: S1 A6, S5 BR16, BR47, D09
  path: apps/api/src/modules/application/ticket/ticket.service.ts:467
  evidence: "`ticket.service.ts:467-519` (`listTicketChanges`) extracts and batch-resolves current `persons.name` only for `before.assignee` / `after.assignee`. `flow.md:265` and `ADR 0025:18` store `helpers` as arrays of `{ id, name }` in `TicketChange.before` and `after`, but never specify: (1) batch-resolving current names for `before.helpers` / `after.helpers` in `listTicketChanges` (violating S1 A6 / S5 BR16 if a helper is renamed in ERP); (2) how `apps/web/src/features/ticket/components/ticket-history.tsx:12-41` renders the `helpers` array field (currently `fields` has no `helpers` key and `valueLabel` returns `'–'` for arrays) including empty-list transitions (`[]` → `[Andi]` and `[Andi]` → `[]`); (3) whether helper-set change detection is order-insensitive (set equality) and what order is stored in history JSON. [Certain]"
  fix: Add to `flow.md` and `api.md`: `listTicketChanges` collects all `id`s from `before.helpers` and `after.helpers` into the same single batched `persons` query (D09) and replaces their names with current names; helper equality compares ID sets ignoring input order; history stores helpers sorted by name; `ui.md:485` defines empty-list rendering (e.g. `'–'`) in `Riwayat`.

- id: F9
  severity: medium
  rule: BR46, S12 BR6, A21
  path: docs/modules/ticket/assignment/README.md:656
  evidence: "`apps/api/src/modules/application/ticket/dashboard/dashboard.service.ts:72-81` (`readWorkload`) returns both `open_count` and `late_count` per person and keeps former IT Staff via `HAVING holdsKey OR count(t.number) > 0`. `BR46` (`README.md:656`), `Q21` (`README.md:721`), `api.md:188`, and `flow.md:271-272` say 'Workload counts PIC and helper tickets. The late list keeps the PIC', which can be read two ways for `workload.items[].late_count`: either helper late tickets count in `late_count` too, or `late_count` stays PIC-only while `open_count` counts PIC + helpers (`AC104` checks only `open_count` and the late list, not `workload.late_count`). It also does not state whether a former IT Staff who is only a helper on an open ticket (A21) gets a 'Bukan Staf IT lagi' row in `readWorkload`. [Certain]"
  fix: Clarify in `BR46`, `AC104`, `api.md:188`, and `flow.md:271` whether `workload.items[].late_count` includes helper tickets or is PIC-only, and state explicitly whether a former IT Staff helper on an open ticket appears with `is_it_staff: false` (matching S12 BR6 + A21).

- id: F10
  severity: medium
  rule: BR37, T11, S01
  path: docs/modules/ticket/assignment/README.md:647
  evidence: "Work/close action coverage is inconsistent across the docs [Certain]: `BR37` (`README.md:647`) lists 'start, request info, resolve, close without response' (omitting normal `close`, T14); `api.md:189` and `ui.md:495` list 'start, request-info, resolve, close' (omitting `close-without-response`, T15); `AB22` (`README.md:683`) lists only 'start, request info, or resolve' (omitting both `close` and `close-without-response`, so T11 would miss abuse tests for both close endpoints). In `ui.md:491-496`, the permission matrix also omits the `is_system` column and omits HTTP status codes (e.g. 404 vs 403 when a helper calls work/close endpoints — `work.service.ts:135,156` returns 404)."
  fix: List all five PIC-only actions (`start`, `request-info`, `resolve`, `close`, `close-without-response`) consistently in `BR37`, `AB22`, `api.md:189`, and `ui.md:495`. Add the `is_system` column and HTTP refusal codes (`403`/`404`) to `ui.md:491-496`.

- id: F11
  severity: medium
  rule: C4, C13, module-documentation
  path: docs/modules/ticket/assignment/README.md:665
  evidence: "Five AC / UI traceability defects [Certain]: (1) `ui.md:481` and `api.md:183` cite `AC104` for the Penugasan Tiket queue (`+N` display and `assignee_id` filter matching PIC or helper), but `AC104` (`README.md:676`) tests only Dashboard workload, assign picker `open_tickets`, and late list — no AC covers the queue. (2) `AC101` (`README.md:673`) tests `ticket_helper_added` and no lateness, but never tests `ticket_helper_removed` (required by `BR43`). (3) `AC95` (`README.md:667`) says 'when Andi selects Mulai Proses' on screens `Detail, Antrean Saya`, which is untestable in UI because `ui.md:482,484` hides all work buttons from helpers. (4) `AC97` (`README.md:669`) names screen `Detail` but appears in no `Elements` row of `ui.md:476-487`. (5) `ui.md:501` says 'On a `resolved`, `closed`, `rejected`, or `cancelled` ticket the Pendamping field is read-only', which is an unreachable UI state because no assignment dialog opens on those statuses (`ticket.utils.ts:63-71`, `BR40`)."
  fix: Add an AC for the Penugasan Tiket queue (`+N` and `assignee_id` filter); add `ticket_helper_removed` (plus reassign-promotion non-removal) to `AC101`; split `AC95` UI assertion ('sees no work button') from API refusal (`AB22`, 404); link `AC97` in `ui.md` (or mark its Screen `-`); remove or correct the unreachable read-only rule at `ui.md:501`.

- id: F12
  severity: medium
  rule: D12, S02, H02
  path: docs/modules/ticket/assignment/api.md:195
  evidence: "Three contract/behavior ambiguities [Certain]: (1) `api.md:195` and `flow.md:261` state 'A request that changes the helpers is checked as `change_helpers`', whereas `ticket.service.ts:978-980` checks `change_priority`, `change_target`, and `change_start` whenever the field is present (`!== undefined`), regardless of whether the value differs. Reading 'changes' literally would let `{ helper_ids: [same] }` return 200 no-op on a `resolved` ticket instead of 409 `INVALID_STATUS_TRANSITION`. (2) `apps/api/src/modules/application/ticket/ticket.controller.ts:118-122` logs `Ubah prioritas tiket TKT-n` when neither `priorityChanged` nor `scheduleChanged` is true — changing only helpers would write a misleading activity log unless updated, and `api.md` specifies no activity log text (unlike `api.md:159` for planned start). (3) `packages/shared/src/ticket/ticket.schema.ts:163` currently requires one of priority, target, or start (`Isi prioritas, target, atau waktu mulai`) and needs the updated message including helpers."
  fix: Clarify in `api.md` and `flow.md` that `change_helpers` runs whenever `helper_ids !== undefined` (matching `change_priority`/`change_target`/`change_start`); define the `changePriorityHandler` activity log wording when helpers change (e.g. 'Ubah penugasan tiket TKT-n' or subject listing pendamping); update the refine error message of `RequestTicketChangePrioritySchema`.

- id: F13
  severity: medium
  rule: S22, BR36, BR45
  path: docs/modules/ticket/assignment/README.md:720
  evidence: "Two conflicts between discovery decisions and design specs [Certain]: (1) `Q20` (`README.md:720`) records the user decision as 'One bar per ticket with all names; the staff filter matches PIC or helper', whereas `BR45` (`README.md:655`), `AC103` (`README.md:675`), and `ui.md:487` specify PIC plus `'+N'` on the bar and full names only in the summary (and `ui.md:487` writes `'Budi +2'` without clarifying whether `title` remains as `'<title> · Budi +2'` per `it-calendar/ui.md:65`, or how Day dialog and phone agenda render it). (2) `BR36` (`README.md:646`) and `ui.md:479` state 'No count limit', while `api.md:193` and `ADR 0025:16` enforce `.max(100)` (required by S22). In addition, `api.md:193` checks UUID uniqueness without specifying case-insensitive comparison or lowercase normalization (so `['AAA...', 'aaa...']` could bypass uniqueness checks while `persons.id` is lowercase text)."
  fix: Confirm with the user (or record explicitly in `Q20`/Clarifications) that bars show `'<title> · <PIC> +N'` and the summary lists all names, and specify Day dialog / phone agenda formatting; state the 100-item technical API cap (S22) consistently in `BR36` and `ui.md:479`; normalize `helper_ids` to lowercase (or check uniqueness case-insensitively) in the shared schema/service.

- id: F14
  severity: low
  rule: AGENTS.md (Language, Workflow)
  path: docs/modules/ticket/assignment/README.md:610
  evidence: "Four documentation hygiene gaps in `README.md` [Certain]: (1) Lines 610–612 still say `Status — Ready` and `Next: SA writes the ui.md requirements, then ARC`, with no SA/ARC self-review note and no `SOP decisions` delta rows for Multiple IT staff. (2) `ui.md:457` cites `Design choice D5 (user, 2026-12-18)`, but `D5` is absent from `README.md:705-728` Clarifications. (3) `README.md:633` uses Indonesian `[Kemungkinan Besar]` instead of `[Likely]` inside an English doc. (4) `README.md:724-728` numbers assumptions `A20–A22` after `A14` (`README.md:407`), skipping `A15–A19`."
  fix: Update `README.md:610-612` status and add SA/ARC self-review + `SOP decisions` rows; record `D5` in Clarifications; change `[Kemungkinan Besar]` to `[Likely]`; renumber `A20–A22` to `A15–A17` (or note why `A15–A19` are skipped).

- id: F15
  severity: low
  rule: module-documentation, H06
  path: docs/modules/notification/flow.md:161
  evidence: "Three cross-doc pointer/inventory gaps [Certain]: (1) `docs/modules/notification/flow.md:161` and `docs/modules/ticket/dashboard/README.md:362` carry a copy-pasted note claiming '(relation `team`, BR42–BR46)', even though neither module uses relation `team` and they correspond to `BR43` and `BR46` respectively; `docs/modules/ticket/work/flow.md:184` omits `BR37` (PIC-only work actions). (2) Three affected modules have no pointer at all: `docs/modules/ticket/summary/` (counters), `docs/modules/ticket/reply/` (thread read, reply, attachment link), and `docs/modules/department/` (`open_tickets` on `GET /persons`). (3) `data.md:162` omits the Prisma back-relations required on `Ticket` and `Person`, and `api.md:202` omits `ResponseTicketCreateSchema` and `ResponseTicketWorkResultSchema` (which extend `ResponseTicketSchema`) from the strict-answer inventory."
  fix: Tailor each module pointer to its exact rules/relation; add pointers to `ticket/summary/flow.md`, `ticket/reply/flow.md`, and `department/flow.md`; note the Prisma back-relations in `data.md:162` and the full strict-answer inventory in `api.md:202`.

Coverage:
Checked `AGENTS.md`, `docs/product-context.md`, `.agents/prompt-review.md`, `.agents/skills/backend-dev-flow/references/rules.md`, `.agents/skills/backend-dev-flow/references/rules/owasp.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, all target docs (`docs/modules/ticket/assignment/{README,ui,api,data,flow}.md`, `docs/architecture/0025-ticket-helpers.md`, and pointers in `it-calendar/flow.md`, `ticket/work/flow.md`, `notification/flow.md`, `ticket/dashboard/README.md`), plus related module docs (`it-calendar/{README,api,ui}.md`, `notification/{README,ui}.md`, `ticket/work/ui.md`, `ticket/dashboard/{api,flow}.md`, `ticket/summary/README.md`, `ticket/reply/flow.md`) and all listed source files (`schema.prisma`, `20261216154810_ticket_notification/migration.sql`, `scope.ts`, `ticket-access.ts`, `ticket.schema.ts`, `enums.ts`, `permissions.ts`, `work.schema.ts`, `it-calendar.schema.ts`, `notification.schema.ts`, `ticket.utils.ts`, `ticket.service.ts`, `ticket.controller.ts`, `ticket.route.ts`, `work.service.ts`, `work.route.ts`, `summary.service.ts`, `dashboard.service.ts`, `person.service.ts`, `notification.service.ts`, `target-missed.service.ts`, `ticket-waiting.service.ts`, `reply.service.ts`, `reply.route.ts`, `reply-record.shared.ts`, `it-calendar.service.ts`, `persons-holding.ts`, `worker.ts`, `setup.ts`, `assignment-dialog.tsx`, `assignment-form.schema.ts`, `ticket-detail-page.tsx`, `ticket-history.tsx`, `ticket.labels.ts`, `use.ticket.ts`, `ticket.queries.ts`, `work-actions.ts`, `work.queries.ts`, `reply-thread.tsx`, `dashboard.queries.ts`, `summary.queries.ts`, `notification.labels.ts`).

### Coverage (owasp.md)
- Idempotency: not found (checked `assign`/`reassign`/`change-priority` carry `version` per S5 BR15; `postReply` keeps `idempotency_key` per S3; helper notification dedupe key gap logged in F3).
- Race conditions: found (F4: PostgreSQL `READ COMMITTED` EPQ snapshot race on `EXISTS (... ticket_helpers ...)` in `lockForReply` and `issueAttachmentLink`; F6: missing D13 DB constraint for `helper ≠ PIC` and `helpers need a PIC`).
- N+1: not found (checked `flow.md:269-271`: batched `ticket_helpers` read for detail/queue/calendar, grouped queries for `open_tickets`/workload; F8 notes `listTicketChanges` must also batch-read helper names).
- A01 Access control / API1 / API5 / API7: found (F1: `flow.md:253` wrongly grants `remove` to helpers; F4: `TicketRowScope.assigned` vs `team` split and missed callers `GET /:number/changes`, `GET /:number/replies`, attachment links, `listWorklist` hardcoded `assignee_id`; F10: `AB22`/`BR37` omit close/close-without-response; SSRF/API7 n/a: no outbound URL added). Tenant isolation: n/a (S09).
- A02 Misconfiguration / API8: not found (checked no new route, CORS, or header changes; existing 32 KiB `bodyLimit` in `ticket.route.ts:32` holds for up to 100 UUIDs).
- A03 Supply chain: n/a (DESIGN stage; no dependency added).
- A04 Cryptography: n/a (no secret, key, token, or cookie change).
- A05 Injection: not found (checked tagged-template SQL requirement D04 on `EXISTS`/grouped queries and plain-text React rendering of helper names; no raw SQL interpolation or `dangerouslySetInnerHTML`).
- A06 Insecure design / API6: found (F2: helper menu counter counts unclosable `resolved` tickets; F3: contradictory/self/404 helper notifications; F5: `reassign` silent PIC stripping vs 422; F10: incomplete `AB22`).
- A07 Authentication / API2: n/a (no session, SSO, or credential change).
- A08 Data integrity: found (F6: missing D13 DB constraints; F8: history `helpers` name resolution and ordering; F12: `changePriorityHandler` misleading activity log when only helpers change). No new background job (J02 n/a).
- A09 Logging and alerting: found (F12: `changePriorityHandler` activity log does not record helper-only changes accurately; alerting has no repo rule).
- A10 Exceptional conditions: not found (checked existing `AppError` codes 404/409/422 reused; F10 notes missing refusal status codes in `ui.md` permission matrix).
- API3 Object properties: not found (checked `helpers` exposes only `{ id, name }`, no `email`, `sub`, or permission flags; calendar `helpers` aligns with FRM §X showing IT Staff names to all viewers).
- API4 Resource consumption: found (F13: `BR36`/`ui.md:479` claim 'No count limit' while `api.md:193` enforces `.max(100)` per S22; calendar remains capped at `CALENDAR_ENTRIES_MAX = 2000` and queue at `take <= 100`).
- API9 Inventory: found (F4, F15: `api.md:177-190` omits `GET /:number/changes`, `GET /:number/replies`, `POST /:number/attachments/:attachment_id/links`, `POST /:number/close-without-response`, and `GET /notifications`; `api.md:202` omits `ResponseTicketCreateSchema`/`ResponseTicketWorkResultSchema`).
- API10 Third-party APIs: n/a (no outbound third-party API call added or changed).

Limitations:
- Could not run shell commands (`git diff`, `rg`, `grep`) under the no-shell tool rule, so I could not mechanically search the entire repository for any other `assignee_id` or `assigned_tickets` readers outside the listed source files and the additional files I opened directly (for example, other frontend table/calendar components whose exact filenames were not listed in the prompt).
- Could not verify the exact git diff of commit `1e16aba1a629d988ae9a88bc023ebda531989d29`; reviewed the working tree contents of all named target files and source files directly.

## Dispositions (SA/ARC)

All 15 accepted; fixed in the next commit.

- F1 — helpers get `reply`, never `remove` (flow.md Relations, ui.md matrix, BR38).
- F2 — BR42 and A18: "Perlu Ditutup" and its count stay with the PIC; helper rows in active tabs and history.
- F3 — BR43 and api.md Notifications: actor excluded, new PIC excluded from "removed", dedupe keys, "dilepas" opens Antrean Saya.
- F4 — flow.md: `TicketRowScope` split (team vs assigned), every caller listed, lock then read helpers; AB25 added.
- F5 — reassign: absent → minus the new PIC; sent with the new PIC → 422 (flow.md table, AC99).
- F6 — two deferred constraint triggers (data.md Invariants); counts use distinct pairs.
- F7 — detail gains `viewer_relation`; the web picks the IT view from it.
- F8 — history: batched current names for `helpers`, sorted by name, set comparison, "–" for empty.
- F9 — BR46: `late_count` PIC-only; former IT Staff helper stays visible.
- F10 — five PIC-only actions everywhere; `is_system` column; 404 for a helper on work endpoints.
- F11 — AC106 (queue), AC101 removed + promotion, AC95 split, AC97 screen linked, unreachable read-only rule removed.
- F12 — `change_helpers` when `helper_ids` is sent; activity text names the parts; refine message.
- F13 — Q20 record matches the asked option; bar text "<title> · PIC +N" in bar, day dialog, agenda; API cap 100 in BR36; lowercase uniqueness.
- F14 — status line, SOP decisions rows, D5 in Clarifications, [Likely], assumptions renumbered A15–A18.
- F15 — pointers tailored; summary, reply, department pointers added; back-relations; full strict-answer inventory.
