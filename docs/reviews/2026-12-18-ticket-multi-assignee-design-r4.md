# DESIGN review r4 — ticket-multi-assignee

- Reviewed commit: `3ada85f` (delta from `253c545`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree (one launch failed with "model not recognized" before this one)

## Reply

Verdict: APPROVED
Summary: All six accepted round-2 findings (F1–F6) are fixed in `/tmp/multi/design-r4.diff` and confirmed present in the worktree at `3ada85f83b9a5b19fff01f35afac6f7d8209c3e2` with no high or medium defects introduced [Certain]. One low-severity wording imprecision remains in `docs/modules/ticket/assignment/flow.md:253` describing `scopeSql` as a list filter that expands `team`, though the next sentence and line 260 explicitly prohibit using helper checks inside locking statements.

Findings:
- id: F1
  severity: low
  rule: A02, module-documentation
  path: docs/modules/ticket/assignment/flow.md:253
  evidence: "`flow.md:253` calls `scopeSql` a list filter that expands `team` to `assignee_id = me or a helper row of me`. In `apps/api/src/modules/application/ticket/ticket.service.ts:360-369`, `scopeSql` is a tagged SQL `AND` fragment for locked single-row reads (`work.service.ts:142` for `close`, `reply.service.ts:63` for `reply`, and `reply.service.ts:173` for `read`), not a list filter; because `flow.md:253,260` forbids putting the helper `EXISTS` inside locking statements, a `team` branch on `scopeSql` has no locking caller and risks misuse if left callable for `read`/`reply`. [Certain]"
  fix: Clarify at `flow.md:253` (or during plan/build) that `scopeWhere` is the list filter that expands `team`, while `scopeSql` stays `assigned`-only for `close` locking reads (`reply` and attachment link lock by `number` first and check `scopeCovers` after reading `ticket_helpers`).

Coverage:
Checked the full round-4 delta `/tmp/multi/design-r4.diff` (`253c545..3ada85f83b9a5b19fff01f35afac6f7d8209c3e2`) and round-2/round-3 review records (`docs/reviews/2026-12-18-ticket-multi-assignee-design-r2.md`, `docs/reviews/2026-12-18-ticket-multi-assignee-design-r3.md`) against all six modified worktree files: `docs/architecture/0025-ticket-helpers.md:1-38`, `docs/modules/ticket/assignment/README.md:635-748`, `docs/modules/ticket/assignment/api.md:175-216`, `docs/modules/ticket/assignment/data.md:145-178`, `docs/modules/ticket/assignment/flow.md:240-287`, and `docs/modules/ticket/assignment/ui.md:480-503`. Confirmed every round-2 fix (F1–F6) against `apps/api/prisma/schema.prisma:370-405`, `apps/api/src/modules/application/ticket/notification/notification.service.ts:75-115`, `packages/shared/src/rbac/permissions.ts:1-60`, `packages/shared/src/rbac/scope.ts:1-45`, `apps/api/src/modules/application/ticket/ticket.service.ts:340-380`, `apps/api/src/modules/application/ticket/reply/reply.service.ts:57-73,167-197`, `apps/api/src/modules/application/ticket/work/work.service.ts:121-164`, `apps/api/src/modules/application/ticket/work/work.route.ts:1-74`, `docs/modules/ticket/work/ui.md:235-265`, and `docs/modules/ticket/reply/flow.md:264-266`.

### Coverage (owasp.md — delta)
- Idempotency: not found (R2 F1 verified fixed at `api.md:206-209`: `ticket_helper_added:<n>:v<version>` and `ticket_helper_removed:<n>:v<version>` fit `VARCHAR(64)` and pair with `@@unique([recipient_id, dedupe_key])` at `schema.prisma:387,396`, matching `notification.service.ts:94`).
- Race conditions: not found (R2 F2 verified fixed at `data.md:169`: `tickets_pic_not_helper` rejects any `ticket_helpers` row when `assignee_id` is null or equals `person_id`; `flow.md:253,260` keeps helper checks out of locking statements).
- N+1: n/a (no query-loop change in delta).
- A01 Access control / API1 / API5 / API7: not found (R2 F3 verified fixed at `ui.md:496-497`: `Start, request info, resolve` denies `is_system` on actor key `ticket:work`, while `Close, close without response` allows `is_system` via non-actor `ticket:close-all`, matching `permissions.ts:16,17,21`, `scope.ts:7`, `work.route.ts:28-72`, and `docs/modules/ticket/work/ui.md:244-251`). Tenant isolation: n/a (S09). SSRF/API7: n/a.
- A02 Misconfiguration / API8: n/a (no config, route, or header change in delta).
- A03 Supply chain: n/a (DESIGN stage).
- A04 Cryptography: n/a (no secret, token, or cookie change in delta).
- A05 Injection: not found (`scopeSql` remains tagged SQL; no raw interpolation added).
- A06 Insecure design / API6: not found (R2 F5 `AC100` at `README.md:673` now verifies BR42 helper exclusion on resolved tickets; R2 F6 `ADR 0025:17` aligns `change_helpers` trigger with `api.md:199` and `flow.md:268`).
- A07 Authentication / API2: n/a (no auth/session change in delta).
- A08 Data integrity: not found (R2 F1 dedupe key length and R2 F2 null-PIC trigger gap both closed).
- A09 Logging and alerting: n/a (no logging change in delta).
- A10 Exceptional conditions: not found (`api.md:206-209` avoids `22001` `VARCHAR(64)` overflow).
- API3 Object properties: n/a (no property change in delta).
- API4 Resource consumption: n/a (no limit change in delta).
- API9 Inventory: n/a (no endpoint change in delta).
- API10 Third-party APIs: n/a.

Limitations:
- Could not run shell commands (`git rev-parse`, `git diff`, `rg`) under the no-shell reviewer rule; relied on `/tmp/multi/design-r4.diff` and direct reads of the six modified files and referenced source files in `/Users/mandalika/Documents/Mandalika/ticketing-review-multi`.
- Did not re-audit untouched sections outside the round-4 delta per the round-4 scope rule.

## Dispositions (ARC)

- F1 (low) — accepted and fixed with the plan commit: flow.md names `scopeWhere` as the list filter and keeps `scopeSql` PIC-only; plan N4 repeats it.
