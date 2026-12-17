# CODE review r3: ticket-waiting-automation, BE track (S10), merge of origin/main

Reviewed commit: e95ebd4 (the merge of `origin/main` bbf2a26 into the S10 branch 2d146cf)
Input: `git show --cc e95ebd4`, the hunks that differ from both parents (one hunk, `apps/api/docs/DATABASE.md`)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, a new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 3 of 5. Earlier rounds: `...-code-r1.md` (REVISE, fixed), `...-code-r2.md` (APPROVED)

## The merge

One conflict, in `apps/api/docs/DATABASE.md`: the rows `Ticket` and `TicketChange`. Resolution: the `Ticket` row keeps S6, S7, the S12 index `tickets_first_responded_at_idx`, the S9 late-read note, and the S10 moments, flag, four CHECKs, and two indexes, and its module list names `ticket/dashboard`. The `TicketChange` row keeps the S10 text about the nullable actor. `app.routes.ts` merged without a conflict.

Wiring check after the merge (each item once): `app.routes.ts` mounts `/tickets/dashboard` and `/tickets` (the ticket route mounts the work, summary, and reply routes once each), `/it-calendar`, `/holidays`, `/notifications`; `worker.ts` registers the attachment cleanup, the target job, the waiting job, the retention job; `queue.ts` has the six `QUEUES` keys, including `TICKET_WAITING`.

Checks after the merge: `test src/test/ticket/` 1502 pass, 0 fail; `typecheck:heap`, `check:conventions`, `check:arch` exit 0; the full API test 2496 pass, 0 fail.

## Verdict: REVISE (two low findings, both outside the S10 plan)

### F1 (low, BR22): the dashboard read defaults use `new Date()`

`ticket/dashboard/dashboard.service.ts` lines 42, 69, 97 and `dashboard.controller.ts` lines 15, 17, 19 read the real clock. On a test server the cards use the real time while the ticket reads use the test time.

Disposition: not accepted in this dispatch; recorded for a decision of the orchestrator and ARC. Evidence: plan T10 names the S5, S6, S8, and S9 paths. S12 (dashboard) and S7 (summary counters, the same pattern in `summary.controller.ts` and `summary.service.ts`) came after the plan, and the dispatch rule says not to change the code of earlier slices unless a plan row names it. The fix is small and sits inside the BE write path (`ticket/`): switch the defaults and the controller arguments to `businessNow()`, with a case in `clock-default.offset.test.ts`. The effect is limited to a test server with `TEST_CLOCK_AT` (BR22); production reads are unchanged.

### F2 (low, BR22): `it-calendar.service.ts` `listEntries` defaults `now` to `new Date()`

Line 154. Same reason on a test server (the Jakarta "today" and the overdue bars).
Disposition: not accepted. `apps/api/src/modules/application/it-calendar/` is outside the BE write paths of S10. Follow-up for the orchestrator: one small task for the S11 owner, or a bugfix PR on the three folders together (F1 and F2).

## Reviewer coverage

Idempotency: not found. Race conditions: not found. N+1: not found.

## Candidate lessons

1. A plan that switches the default clock of the existing slices lists the later slices too, or the next slice that lands (S7, S11, S12 here) keeps `new Date()`. Add a grep of `new Date()` defaults over the whole `modules/application/` to the `feature-plan` check of a cross-slice change.
