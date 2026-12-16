# CODE review r1 — ticket-dashboard-cards, BE track (S12)

Reviewed commit: 539d5c8 · Diff base: 7fc1574 (orchestrator merge of S8) · Stage: CODE (track, whole slice in 2 parts)
Author: Claude Code (claude-sonnet-5-5) · Reviewer: Codex CLI, model gpt-6-luna, effort medium, read-only, new session per part (roster of the launch brief, cap 5)
Plan tasks: T7 to T13 · Rounds so far: 1

| Part | Files | Verdict |
|---|---|---|
| Slice 1: source, wiring, migration test, predicate test, DATABASE.md, security evidence (9 files) | `dashboard.service.ts`, `dashboard.controller.ts`, `dashboard.route.ts`, `dashboard.schema.ts`, `app.routes.ts`, `ticket-dashboard-cards.migration.test.ts`, `dashboard.predicate.test.ts`, `DATABASE.md`, the security evidence | APPROVED (one low finding, accepted) |
| Slice 2: the fixture and the four service and route tests (5 files) | `dashboard.fixture.ts`, `dashboard.late.service.test.ts`, `dashboard.workload.service.test.ts`, `dashboard.first-response.service.test.ts`, `dashboard.route.test.ts` | REVISE (one medium finding, rejected with evidence; a test added) |

Raw replies: `/tmp/ticketing-waves/s12-be/review-r1-slice1.out` and `review-r1-slice2.out` (scratch). The reviewer replied in Indonesian.

## Slice 1 — Verdict: APPROVED

Summary: no high or medium finding. One low capacity risk of the workload read, already recorded as an accepted limit in the security evidence.

### F1 (low) — `GET /workload` has no row cap (S22, D10) — `dashboard.service.ts:69`

Evidence of the reviewer: `readWorkload` returns every IT Staff and every assignee of an open ticket, with no row cap. The 10,000-ticket EXPLAIN measures the query, not the answer size.

Disposition: **accepted as a known limit, no change.** It is O1 of the security evidence. api.md → Order of rows says the bound is the IT team (README A7), and D10 does not apply to a fixed-size answer. The reviewer agrees and asks only for a re-check when the size exceeds A7.

Coverage and Limitations of the reviewer: all nine files, the contract, `targetMark`, the Prisma schema, the migration, the neighbor route, and the permission middleware. It did not run tests or gates, and it did not review `ui.md` or the frontend.

## Slice 2 — Verdict: REVISE

Summary of the reviewer: most cases have a test with a fixed time, a prefixed fixture, and an assertion on the result and the SQL count. AC17 does not prove that a `rejected` ticket is excluded when that ticket has a first response.

### F1 (medium) — AC17 test does not exclude a `rejected` ticket that has a first response (T01, T06) — `dashboard.first-response.service.test.ts:90`

Evidence of the reviewer: the `rejected` ticket has no `responseAt`, so the empty result also holds if the query only excludes tickets without a response and never reads the status. AC17 says a ticket rejected after the assignment must be absent.

Disposition: **rejected as a defect of the test, with evidence; a test is added that fixes the intended behavior.**

- README AC17 reads: "a ticket assigned but with no first response yet, **or** rejected after the assignment ... is not in the average and not in the count". Both cases are tickets with no first response. A reject sets no `first_responded_at`: the S6 writers set it at the first IT reply, the first question, and a resolve (`flow.md` → Contract lock check, item 1).
- `flow.md` → First-response read lists its filters: the window on `first_responded_at`, a first `assigned` row, and nothing on the status. BR8 says "tickets whose first response time is in the last 30 days". A status filter would be a rule that no document states. The reviewer's reading needs that rule.
- So the existing AC17 test is correct for its two cases. What the review shows is a missing pair: no test fixes the behavior of a `rejected` ticket that does hold a first response.

Fix (test only, no code change): the case "the read has no status filter: a rejected ticket that holds a first response in the window counts" (120 minutes, count 1). RED by mutation (L009): I added `AND t.status <> 'rejected'` to the first-response statement, the new case failed (14 pass, 1 fail), and I restored the statement; `git diff` of `dashboard.service.ts` is empty. GREEN: 15 pass.

If the user wants rejected tickets out of the average, that is a rule change for `SA`: BR8 and AC17 must say it first. I report this as an open question in the PR body.

Coverage and Limitations of the reviewer: AC5 to AC7, AC9 to AC11, AC13 to AC18, AC20 to AC24, AC26, AB1 to AB4, AB8, and the statement count were matched with tests. AC8, AC12, AC16, AC19, AC25, and AB5 to AB7 are outside the BE tests (UI or QA). It did not run tests.

## Evidence run after the fix

| Command | Exit |
|---|---|
| `bun run --cwd apps/api test src/test/ticket/dashboard/dashboard.first-response.service.test.ts` (mutation) | 1 (1 fail) |
| same, restored | 0 (15 pass) |
| `bun run --cwd apps/api typecheck:heap` | 0 |

## Candidate lessons

- A review finding about a test that proves "absent" must be checked against the rule text first: the fixture of a negative case should differ from a positive case only by the one input the rule names (here the status), or the rule has no such input.
