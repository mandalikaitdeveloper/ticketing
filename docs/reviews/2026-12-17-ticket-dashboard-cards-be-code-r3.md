# CODE review r3 — ticket-dashboard-cards, BE track (S12), merge of origin/main

Reviewed commit: 83a14c3 (merge of `c8b7fc6` = origin/main into `eebb24e`, the head approved in r1 and r2) · Input: `git show --cc 83a14c3` (only the hunks that differ from both parents) · Stage: CODE, delta
Author: Claude Code (claude-sonnet-5-5) · Reviewer: Codex CLI, model gpt-6-luna, effort medium, read-only, new session
Previous records: [r1](2026-12-17-ticket-dashboard-cards-be-code-r1.md), [r2](2026-12-17-ticket-dashboard-cards-be-code-r2.md)

Verdict: APPROVED

Summary of the reviewer: the merge keeps the `Ticket` row with its indexes and modules of S6, S7, S9, and S12. The S12 mount is present once and stays before the ticket route. The S7 prefix still reaches the S7 handlers, and the S12 paths do not collide with them.

Findings: none.

Coverage of the reviewer: the saved `--cc` diff; the whole of `apps/api/docs/DATABASE.md`; `app.routes.ts`; `ticket.route.ts`; `dashboard.route.ts`; `summary.route.ts`; the dashboard and summary `api.md`; plan T12, N6, and N7.
Limitations of the reviewer: it ran no git command, test, or gate. Test and gate results came from the author.

## What the merge changed (author)

- One conflict: `apps/api/docs/DATABASE.md`, row `Ticket`. Resolved with the Edit tool: the S6 text, the S7 index `tickets_resolved_at_idx`, the S12 index `tickets_first_responded_at_idx`, the S9 note, and the modules `ticket`, `ticket/work`, `ticket/summary`, `ticket/dashboard`. No other row changed.
- `app.routes.ts` merged without a conflict. It mounts `/me`, `/activity-logs`, `/integration-clients`, `/departments`, `/persons`, `/tickets/dashboard` (S12), `/tickets`, `/target-defaults`, `/notifications` (S9), `/holidays`, `/categories`, and `/it-calendar` (S11), once each. The S7 summary routes (`/counters`, `/dashboard/status-counts`, `/dashboard/priority-counts`, `/dashboard/category-counts`, `/dashboard/resolution-time`) are mounted inside `ticket.route.ts`. The S12 router answers only `/`, `/late`, `/workload`, and `/first-response`, so the two sets of paths do not overlap.
- The slot databases already held every migration of main (`prisma migrate deploy` on dev and test: no pending migration).

## Evidence run on the merge commit

| Command | Result |
|---|---|
| `bun run --cwd apps/api test src/test/ticket/` | exit 0, 1399 pass, 0 fail |
| `bun run --cwd apps/api typecheck:heap` | exit 0 |
| `bun run --cwd apps/api check:conventions` | exit 0, 0 error, 0 warn |
| `bun run --cwd apps/api check:arch` | exit 0, 15 pass |
| `bun run --cwd apps/api test` (full, once) | exit 0, 2369 pass, 0 fail |

The known flake of the S3 test "a failing delete after a failed insert leaves one orphan_upload row" did not appear in this run, and I did not change it.

Disposition: nothing to fix. The loop ends at this `APPROVED`.
