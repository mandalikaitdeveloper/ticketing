# CODE review r1: ticket-dashboard, BE track (S7)

Stage: CODE (track `be`, Full tier), round 1 of 5, scope: the whole slice in 2 sessions
Reviewer: codex gpt-6-luna, effort medium, read-only, a new session for each slice (roster answer of the run launch: reviewer, model, and effort named by the orchestrator)
Builder: claude:claude-sonnet-5-5
Reviewed commit: d92538f. Diff base: 9d14959 (the orchestrator merge at launch). Only the commits of this slice are in the diff: 4a6b6c3, 8e4d40e, 692b65e, 3c81752, 5af7fc3, d92538f.
Diffs: /tmp/ticketing-waves/s7-be/review-d92538f-s1-source.diff, /tmp/ticketing-waves/s7-be/review-d92538f-s2-tests.diff
Specs: /tmp/ticketing-waves/s7-be/review-r1-s1.spec.md, /tmp/ticketing-waves/s7-be/review-r1-s2.spec.md
Raw replies: /tmp/ticketing-waves/s7-be/review-r1-s1.md, /tmp/ticketing-waves/s7-be/review-r1-s2.md

## Verdict

Verdict: APPROVED (both slices)
Findings: none.

| Slice | Files | Verdict |
|---|---|---|
| 1 (source, migration test, DATABASE.md, security evidence) | `summary.service.ts`, `summary.controller.ts`, `summary.route.ts`, `summary.schema.ts`, `ticket.route.ts`, `ticket-dashboard.migration.test.ts`, `DATABASE.md`, `2026-12-16-ticket-dashboard-be-security.md` | APPROVED, no finding |
| 2 (tests and fixture) | `summary.fixture.ts`, `summary.counters.service.test.ts`, `summary.counts.service.test.ts`, `summary.resolution.service.test.ts`, `summary.route.test.ts` | APPROVED, no finding |

Slice 1 reviewer checked: the module docs, plan tasks T7 to T13, ADRs 0022, 0020, 0016, and 0012, every file of the slice, the shared contract, the permission middleware, the roles helper, the neighbor route, and the migration; the SOP decisions against the rule catalog. OWASP block: idempotency and races n/a (read-only), N+1 not found, A05 not found (tagged SQL, bound values), API3 not found (strict DTOs), API4 not found (the aggregation cost is the accepted risk of the security evidence).

Slice 2 reviewer checked: AC1 to AC9, AC13 to AC19, AC21, AC23 to AC32, and AB1 to AB5 and AB9 against the tests; the expected values against fixture C and fixture R; that every 403 case uses `is_system: false`; that no `.skip`, `.only`, or `.todo` exists; that the tests assert business results, statuses, schemas, and statements, not only that a call succeeded.

Limitations named by the reviewer: it ran no test and no gate (as the spec says). The author's evidence: 116 summary tests pass, typecheck clean, `check:conventions` 0 error, `check:arch` 15 pass, `check:security` PASS.

Accepted risks (low, open): none beyond F1 to F4 of the security evidence file.

## Candidate lessons

1. `spyOn(prisma, "$queryRaw")` and `spyOn(prisma.<model>, ...)` see no call. A "query log" test counts the statements with a spy on `pg` `Client.prototype.query` (`ticketStatementsOf` in `summary.fixture.ts`). This confirms the S8 lesson and gives the working alternative.
2. A route test has no test clock. A fixture that dates a rule in the future (here a grace period in Jan 2027) gives a different count when the calendar moves. Move such dates to fixed values far in the past or the future inside the route test.
3. For an unmounted new route, RED is the missing mount line: the new route test fails (55 fail) until `ticket.route.ts` mounts the leaf.
