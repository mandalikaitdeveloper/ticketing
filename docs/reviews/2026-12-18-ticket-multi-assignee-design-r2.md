# DESIGN review r2 — ticket-multi-assignee

- Reviewed commit: `253c545` (delta from `1e16aba`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree. Two launches before this one failed with "model … not recognized" (CLI error, no review); a trivial prompt then worked

## Reply

Verdict: REVISE
Summary: Round 1 findings F1, F2, F4, F5, F7–F9, and F11–F15 are resolved in the delta, but the fixes for F3, F6, and F10 introduce 1 high and 2 medium defects [Certain]. Specifically, `api.md:206-207` specifies a `dedupe_key` format with a trailing UUID that overflows `notifications.dedupe_key` (`VARCHAR(64)`), `data.md:169` leaves `tickets.assignee_id -> NULL` unguarded by `tickets_pic_not_helper`, and `ui.md:496` wrongly marks `is_system` as denied for `close` and `close without response`.

Findings:
- id: F1
  severity: high
  rule: D13, S9 BR7, H06
  path: docs/modules/ticket/assignment/api.md:206-207
  evidence: "The delta sets helper notification dedupe keys to `ticket_helper_added:<n>:v<version>:<person>` and `ticket_helper_removed:<n>:v<version>:<person>`. In `apps/api/prisma/schema.prisma:387`, `notifications.dedupe_key` is `@db.VarChar(64)` (unchanged by migration `ticket_helpers`), and `<person>` is a 36-char UUID (`Person.id`). Scenario: removing a helper on ticket #100 v2 yields `ticket_helper_removed:100:v2:<36-char-uuid>` = 65 chars (same for #10 v10, or `ticket_helper_added:1000:v10:<uuid>` = 65 chars), which fails PostgreSQL `22001 value too long for type character varying(64)` and rolls back `assign`/`reassign`/`change-priority`. Moreover, `schema.prisma:396` already enforces `@@unique([recipient_id, dedupe_key])`, and `apps/api/src/modules/application/ticket/notification/notification.service.ts:94` uses `${event.type}:${event.ticket_number}:v${event.version}` without `:<person>`. [Certain]"
  fix: Drop `:<person>` from both rows of `api.md:206-207` so they use `ticket_helper_added:<n>:v<version>` and `ticket_helper_removed:<n>:v<version>`, matching `notification.service.ts:94` and `@@unique([recipient_id, dedupe_key])`.

- id: F2
  severity: medium
  rule: D13
  path: docs/modules/ticket/assignment/data.md:169
  evidence: "`data.md:169` specifies `tickets_pic_not_helper` (`AFTER UPDATE OF assignee_id ON tickets DEFERRABLE INITIALLY DEFERRED`) as checking 'no `ticket_helpers` row of the ticket has `person_id = assignee_id`'. Scenario: a ticket has PIC Budi and helper Andi; `UPDATE tickets SET assignee_id = NULL, priority = NULL, target_at = NULL WHERE number = 1` passes `tickets_assignment_complete`, does not fire `ticket_helpers_need_pic` (which is on `ticket_helpers`), and passes `tickets_pic_not_helper` because SQL `person_id = NULL` evaluates to `UNKNOWN` (false), committing helper rows on an unassigned ticket and breaking the D13 invariant 'a helper row needs a PIC'. [Certain]"
  fix: Update `data.md:169` so `tickets_pic_not_helper` rejects any `ticket_helpers` row of the ticket when `NEW.assignee_id IS NULL` as well as when `person_id = NEW.assignee_id` (i.e., fail if `EXISTS (SELECT 1 FROM ticket_helpers h WHERE h.ticket_number = NEW.number AND (NEW.assignee_id IS NULL OR h.person_id = NEW.assignee_id))`).

- id: F3
  severity: medium
  rule: S01, S05, module-documentation
  path: docs/modules/ticket/assignment/ui.md:496
  evidence: "In the permission matrix at `ui.md:496`, the `System (is_system)` column for `Start, request info, resolve, close, close without response` says `deny (actor key)`. In `packages/shared/src/rbac/permissions.ts:17,21`, neither `ticketCloseAssigned` nor `ticketCloseAll` has `actor: true`; `effectiveKeys` (`packages/shared/src/rbac/scope.ts:7`) therefore grants `ticketCloseAll` to `is_system`, allowing `POST /:number/close` and `POST /:number/close-without-response` (`apps/api/src/modules/application/ticket/work/work.route.ts:59,67`, matching `docs/modules/ticket/work/ui.md:251` where `is_system` is `allow` for close). [Certain]"
  fix: Update the `System (is_system)` cell at `ui.md:496` to `allow (close and close without response only; start, request info, resolve deny 403 actor key)`, or split `start/request info/resolve` and `close/close without response` into two matrix rows.

- id: F4
  severity: low
  rule: A02, module-documentation
  path: docs/modules/ticket/assignment/flow.md:253
  evidence: "`flow.md:253` states '`scopeCovers`, `scopeWhere`, `scopeSql`, `canOpenTicketDetail`, and `grantsOf` take `{ requester_id, assignee_id, helper_ids }`'. In `apps/api/src/modules/application/ticket/ticket.service.ts:354-369`, `scopeWhere(session, family, personId)` and `scopeSql(session, family, personId)` build query filters and do not accept a ticket object; moreover, per `flow.md:260`, `scopeSql` is no longer used for helper-scoped locking queries. [Certain]"
  fix: State at `flow.md:253` that `scopeCovers`, `canOpenTicketDetail`, and `grantsOf` take `{ requester_id, assignee_id, helper_ids }`, while `scopeWhere` expands `team` to `assignee_id = me OR helpers some person_id = me` (and `scopeSql` stays `assigned`-only for `close`).

- id: F5
  severity: low
  rule: C4, C13
  path: docs/modules/ticket/assignment/README.md:673
  evidence: "`AC100` reads: 'Given Andi helper on an `in_progress` ticket and Budi PIC on a resolved ticket ready to close, then Andi's Antrean Saya shows the first with \"Pendamping\" and counts it, and the \"Perlu Ditutup\" tab of Andi does not list the second.' It does not state that Andi is also a helper on the second (resolved) ticket, so a test matching the literal text would not verify BR42's exclusion of helper `resolved` tickets from `Perlu Ditutup` and the counter. [Certain]"
  fix: Clarify `AC100` at `README.md:673` to 'Given Andi helper on an `in_progress` ticket and Budi PIC with Andi helper on a resolved ticket ready to close, ...'.

- id: F6
  severity: low
  rule: D12, module-documentation
  path: docs/architecture/0025-ticket-helpers.md:17
  evidence: "Two stale statements remain in `ADR 0025` after round 1 fixes [Certain]: (1) line 17 still says 'A request that changes the helpers is checked as it', contradicting the F12 fix in `api.md:199` and `flow.md:268` (`helper_ids !== undefined` checks `change_helpers` whether or not the list differs); (2) line 34 still cites `(A22)` after F14 renumbered that assumption to `A17` in `README.md:747` and `data.md:164`."
  fix: Change line 17 of `docs/architecture/0025-ticket-helpers.md` to 'A request that carries `helper_ids` is checked as it' and update `(A22)` on line 34 to `(A17)`.

Coverage:
Reviewed the full round-2 delta `/tmp/multi/design-r2.diff` (`1e16aba..253c5450212f0577139021cf382ef09aac9843bd`) and round-1 dispositions (`docs/reviews/2026-12-18-ticket-multi-assignee-design-r1.md`) across all 13 changed doc files (`docs/architecture/0025-ticket-helpers.md`, `docs/modules/ticket/assignment/{README,api,data,flow,ui}.md`, `docs/modules/{department,it-calendar,notification}/flow.md`, `docs/modules/ticket/{reply,summary,work}/flow.md`, `docs/modules/ticket/dashboard/README.md`), verified against `apps/api/prisma/schema.prisma`, `packages/shared/src/rbac/{permissions,scope}.ts`, `packages/shared/src/ticket/ticket-access.ts`, `apps/api/src/modules/application/ticket/{ticket.utils,ticket.service,ticket.controller}.ts`, `apps/api/src/modules/application/ticket/work/work.{service,route}.ts`, `apps/api/src/modules/application/ticket/reply/reply.{service,route}.ts`, `apps/api/src/modules/application/ticket/notification/notification.service.ts`, `apps/web/src/features/ticket/{ticket.labels,work/work-actions,components/ticket-detail-page,components/ticket-history,reply/components/reply-thread}.ts(x)`, and `docs/modules/{ticket/work,it-calendar}/ui.md`.

### Coverage (owasp.md — delta)
- Idempotency: found (F1: helper notification `dedupe_key` overflows `VARCHAR(64)`).
- Race conditions: found (F2: `tickets_pic_not_helper` trigger allows `assignee_id -> NULL` with helper rows; F4's lock-then-read-helpers fix verified in `flow.md:260` and `AB25`).
- N+1: not found (checked `flow.md:284,286` batched helper and history person reads, `UNION` grouped counts).
- A01 Access control / API1 / API5 / API7: found (F3: `ui.md:496` `is_system` close cell inaccurate; F1/F4/F10 access fixes verified). Tenant isolation: n/a (S09). SSRF/API7: n/a.
- A02 Misconfiguration / API8: not found (no route/CORS/header change in delta).
- A03 Supply chain: n/a (DESIGN stage).
- A04 Cryptography: n/a (no secret/token/cookie change).
- A05 Injection: not found (tagged-template SQL and plain-text rendering unchanged).
- A06 Insecure design / API6: not found (F2 counter/`to_close`, F3 promotion/self-notify/link, F5 reassign 422, F12 `helper_ids !== undefined` all fixed in delta).
- A07 Authentication / API2: n/a (no session/SSO change).
- A08 Data integrity: found (F1 `dedupe_key` truncation/failure; F2 incomplete D13 trigger; F8 history name resolution and F12 activity log fixed).
- A09 Logging and alerting: not found (`api.md:200` fixes `change-priority` activity log subject).
- A10 Exceptional conditions: found (F1 runtime 500 on `dedupe_key` > 64 chars).
- API3 Object properties: not found (`viewer_relation` exposes only the viewer's own relation enum; `helpers` exposes `{ id, name }`).
- API4 Resource consumption: not found (`.max(100)` aligned across `README.md`, `api.md`, `ui.md`, `ADR 0025`).
- API9 Inventory: not found (all affected endpoints and strict-answer schemas now listed in `api.md:179-193,216`).
- API10 Third-party APIs: n/a.

Limitations:
- Could not run shell commands (`git`, `rg`, `bun`) under the no-shell reviewer rule; relied on `/tmp/multi/design-r2.diff` and direct file reads in `/Users/mandalika/Documents/Mandalika/ticketing-review-multi`.
- Did not re-read untouched sections outside the delta per the round-2 scope rule.

## Dispositions (ARC)

All six accepted and fixed in the next commit: F1 dedupe key without the person id; F2 trigger also refuses a null PIC with helper rows; F3 matrix splits the close row and allows `is_system`; F4 list filters described per relation; F5 AC100 names Andi on the resolved ticket; F6 ADR wording and A17.
