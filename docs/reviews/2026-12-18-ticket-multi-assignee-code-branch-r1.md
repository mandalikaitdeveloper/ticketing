# CODE review branch r1 — ticket-multi-assignee

- Reviewed commit: `b974ecf` (whole branch, diff from merge base `e94a476`, apps and packages)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree; coordinated by QA

## Reply

Verdict: APPROVED
Summary: Integration across `@ticketing/shared`, `apps/api`, and `apps/web` matches ADR 0025 and the implemented assignment docs across all new wire fields (`helper_ids`, `helpers`, `viewer_relation`, `role`, `change_helpers`, helper notification types/audience), with no high or medium defects or S5/S6/S9/S11/S12 regressions found [Certain]. The ARC migration `20261218160000_ticket_helpers_live_row` correctly restricts `ticket_helpers_need_pic` to live rows at commit, and only two low-severity documentation sync gaps remain [Certain].

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/architecture/0025-ticket-helpers.md:32
  evidence: The `Consequences` section states `"One migration: the table, its FKs, the index on person_id (worklist and counts), two deferred constraint triggers, two values of NotificationType, and one value of NotificationAudience."`, whereas the branch ships two migrations: `20261218150844_ticket_helpers` and `20261218160000_ticket_helpers_live_row` (already documented in `docs/modules/ticket/assignment/data.md:170` and `docs/plans/2026-12-18-ticket-multi-assignee.md:110`).
  fix: Update `docs/architecture/0025-ticket-helpers.md:32` to note both migrations (`ticket_helpers` and the `ticket_helpers_live_row` follow-up adding the live-row guard to `ticket_helpers_need_pic`).

- id: F2
  severity: low
  rule: -
  path: apps/api/docs/DATABASE.md:164-208,218
  evidence: `docs/modules/ticket/assignment/data.md:3` cites `apps/api/docs/DATABASE.md` as the global ERD and `DATABASE.md:218` states `"A new model starts in schema.prisma with a migration. Update this ERD in the same commit."`, yet `DATABASE.md` omits the new `TicketHelper` (`ticket_helpers`) model and the added `NotificationType` (`ticket_helper_added`, `ticket_helper_removed`) and `NotificationAudience` (`helper`) values. (This file also predates `planned_start_at` and `procurement` from prior branches.)
  fix: Add `TicketHelper` (`ticket_helpers`) and the new notification enum values to `apps/api/docs/DATABASE.md` in the next records/docs sync.


## Dispositions (QA)

- F1 (low) — accepted and fixed: ADR 0025 Consequences names both migrations. A delta round confirms it (the ADR is outside the exempt paths of POLICY item 3).
- F2 (low) — follow-up: `apps/api/docs/DATABASE.md` misses `ticket_helpers`, the helper enum values, and the earlier `planned_start_at` and `procurement`. A separate docs branch syncs the ERD.
