# DESIGN review r3 — ticket-multi-assignee

- Reviewed commit: `fbea664` (delta from `253c545`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree
- Note (ARC): partly void. The fix script of r2 stopped after api.md, and the commit and the launch ran anyway (L212, second time in this job). The reviewer confirmed F1 and repeated F2–F6.

## Reply

Verdict: REVISE
Summary: Round 2 F1 (`docs/modules/ticket/assignment/api.md:206-209`) is fixed in `/tmp/multi/design-r3.diff` with no new defect introduced, but accepted round 2 findings F2–F6 (2 medium, 3 low) were omitted from both the delta and the worktree at `fbea6641c9121d352270f6d72f88ddfc2b0f9acb` [Certain]. All five remain unfixed in `data.md`, `ui.md`, `flow.md`, `README.md`, and `0025-ticket-helpers.md`.

Findings:
- id: F1
  severity: medium
  rule: D13
  path: docs/modules/ticket/assignment/data.md:169
  evidence: "Round 2 F2 (accepted in `docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md:82`) is not in `/tmp/multi/design-r3.diff` and remains unfixed at `data.md:169`: `tickets_pic_not_helper` still checks only 'no `ticket_helpers` row of the ticket has `person_id = assignee_id`'. Scenario: `UPDATE tickets SET assignee_id = NULL, priority = NULL, target_at = NULL WHERE number = 1` on a ticket with helper rows passes because SQL `person_id = NULL` is `UNKNOWN`, leaving orphan helper rows without a PIC. [Certain]"
  fix: Update `docs/modules/ticket/assignment/data.md:169` so `tickets_pic_not_helper` rejects any `ticket_helpers` row of the ticket when `NEW.assignee_id IS NULL` or `person_id = NEW.assignee_id`, and include the file in the next commit.

- id: F2
  severity: medium
  rule: S01, S05, module-documentation
  path: docs/modules/ticket/assignment/ui.md:496
  evidence: "Round 2 F3 (accepted in `docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md:82`) is not in `/tmp/multi/design-r3.diff` and remains unfixed at `ui.md:496`: the `System (is_system)` column for `Start, request info, resolve, close, close without response` still reads `deny (actor key)`. In `packages/shared/src/rbac/permissions.ts:17,21`, `ticketCloseAssigned` and `ticketCloseAll` do not set `actor: true`, so `effectiveKeys` (`packages/shared/src/rbac/scope.ts:7`) grants `ticketCloseAll` to `is_system` for `POST /:number/close` and `POST /:number/close-without-response` (`apps/api/src/modules/application/ticket/work/work.route.ts:59,67`, matching `docs/modules/ticket/work/ui.md:251`). [Certain]"
  fix: Split `ui.md:496` into `Start, request info, resolve` (`is_system`: `deny (actor key)`) and `Close, close without response` (`is_system`: `allow`), or state that `is_system` allows close and close without response only, and include the file in the next commit.

- id: F3
  severity: low
  rule: A02, module-documentation
  path: docs/modules/ticket/assignment/flow.md:253
  evidence: "Round 2 F4 (accepted in `docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md:82`) is not in `/tmp/multi/design-r3.diff` and remains unfixed at `flow.md:253`: it still says '`scopeCovers`, `scopeWhere`, `scopeSql`, `canOpenTicketDetail`, and `grantsOf` take `{ requester_id, assignee_id, helper_ids }`'. In `apps/api/src/modules/application/ticket/ticket.service.ts:354-369`, `scopeWhere(session, family, personId)` and `scopeSql(session, family, personId)` build query filters and take no ticket object. [Certain]"
  fix: Update `flow.md:253` so only `scopeCovers`, `canOpenTicketDetail`, and `grantsOf` take `{ requester_id, assignee_id, helper_ids }`, while `scopeWhere` expands `team` to PIC or helper and `scopeSql` stays `assigned`-only for `close`.

- id: F4
  severity: low
  rule: C4, C13
  path: docs/modules/ticket/assignment/README.md:673
  evidence: "Round 2 F5 (accepted in `docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md:82`) is not in `/tmp/multi/design-r3.diff` and remains unfixed at `README.md:673`: `AC100` still says 'Given Andi helper on an `in_progress` ticket and Budi PIC on a resolved ticket ready to close...' without naming Andi as a helper on the second (resolved) ticket, so a literal test would not exercise BR42's exclusion of helper `resolved` tickets from `Perlu Ditutup`. [Certain]"
  fix: Update `AC100` at `README.md:673` to state that Andi is also a helper on the second (resolved) ticket.

- id: F5
  severity: low
  rule: D12, module-documentation
  path: docs/architecture/0025-ticket-helpers.md:17,34
  evidence: "Round 2 F6 (accepted in `docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md:82`) is not in `/tmp/multi/design-r3.diff` and remains unfixed in `docs/architecture/0025-ticket-helpers.md`: line 17 still says 'A request that changes the helpers is checked as it' (contradicting `api.md:199` and `flow.md:268`), and line 34 still cites `(A22)` instead of `(A17)` (`README.md:747`, `data.md:164`). [Certain]"
  fix: Update line 17 to 'A request that carries `helper_ids` is checked as it' and line 34 from `(A22)` to `(A17)`.

Coverage:
Checked the full round-3 delta `/tmp/multi/design-r3.diff` (only `docs/modules/ticket/assignment/api.md:206-209`), round-2 findings and ARC dispositions (`docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md`), and all six affected doc targets in `/Users/mandalika/Documents/Mandalika/ticketing-review-multi`: `docs/modules/ticket/assignment/{api,data,ui,flow,README}.md` and `docs/architecture/0025-ticket-helpers.md`. Verified F1's fix and F2–F5's open status against `apps/api/prisma/schema.prisma:375-403`, `apps/api/src/modules/application/ticket/notification/notification.service.ts:81-106`, `packages/shared/src/rbac/{permissions,scope}.ts`, `apps/api/src/modules/application/ticket/ticket.service.ts:346-376`, `apps/api/src/modules/application/ticket/work/work.route.ts:57-72`, and `docs/modules/ticket/work/ui.md:240-255`.

### Coverage (owasp.md — delta)
- Idempotency: not found (checked `api.md:206-209`; `ticket_helper_added:<n>:v<version>` and `ticket_helper_removed:<n>:v<version>` fit `VARCHAR(64)` and pair with `@@unique([recipient_id, dedupe_key])` at `schema.prisma:387,396`, matching `notification.service.ts:94`).
- Race conditions: found (F1: round-2 F2 `tickets_pic_not_helper` null-PIC trigger gap remains unfixed at `data.md:169`).
- N+1: n/a (delta only changes notification dedupe keys in `api.md:206-209`).
- A01 Access control / API1 / API5 / API7: found (F2: round-2 F3 `ui.md:496` `is_system` close matrix cell remains unfixed). Tenant isolation: n/a (S09). SSRF/API7: n/a.
- A02 Misconfiguration / API8: n/a (no config/route/header change in delta).
- A03 Supply chain: n/a (DESIGN stage).
- A04 Cryptography: n/a (no secret/token/cookie change in delta).
- A05 Injection: n/a (no SQL/HTML/header/log pattern change in delta).
- A06 Insecure design / API6: found (F1/F2 open from round 2; delta itself in `api.md:206-209` adds no defect).
- A07 Authentication / API2: n/a (no auth/session change in delta).
- A08 Data integrity: found (F1 open from round 2; `api.md:206-209` dedupe-key truncation fix verified).
- A09 Logging and alerting: n/a (no logging change in delta).
- A10 Exceptional conditions: not found (checked `api.md:206-209`; dedupe key max 42–44 chars avoids PostgreSQL `22001` overflow on `VARCHAR(64)`).
- API3 Object properties: n/a (no schema property change in delta).
- API4 Resource consumption: n/a (no limit change in delta).
- API9 Inventory: n/a (no endpoint inventory change in delta).
- API10 Third-party APIs: n/a.

Limitations:
- Could not run shell commands (`git status`, `git show`, `git diff`) under the no-shell reviewer rule; relied on `/tmp/multi/design-r3.diff` and direct file reads in `/Users/mandalika/Documents/Mandalika/ticketing-review-multi`.
- Could not verify git commit metadata directly; note that the prompt's delta command comment cites `253c545..253c5450212f0577139021cf382ef09aac9843bd`, while `/tmp/multi/design-r3.diff` itself matches the exact `api.md` change present in the worktree alongside the unfixed `data.md`, `ui.md`, `flow.md`, `README.md`, and `0025-ticket-helpers.md`.

## Dispositions (ARC)

Same as r2 (all accepted). The remaining fixes are in the r4 commit, checked with `git show --stat` before the launch.
