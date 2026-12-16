# Security review: ticket-dashboard, BE track (S7)

Scope: apps/api (module `ticket/` with the new leaf `summary/`: `summary.schema.ts`, `summary.service.ts`, `summary.controller.ts`, `summary.route.ts`; the mount line in `ticket.route.ts`; `apps/api/docs/DATABASE.md`)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 9d14959 (orchestrator merge at launch). Tasks: T7 to T11 (commits 4a6b6c3, 8e4d40e, 692b65e, 3c81752, 5af7fc3).
Findings: none high or medium. Four low or note findings accepted (F1 the status, priority, and category counts scan every ticket with no period, F2 the resolution-time read joins the history of each ticket of 30 days, F3 the category card is bounded by the category table only, F4 AB6 the waiting time can be gamed by an IT Staff).
Remediation: none needed. F1 to F4 need no code, with the reasons below. No defect of the first draft reached a commit: the route test found that fixture C dates itself in Jan 2027 while a route has no test clock, so the route test moves the two grace periods to fixed dates (a test fix, not a product change).
Re-review: routes re-listed after T11 (every registration names `requirePerm(` or `requireAnyPerm(`). Affected tests: `test src/test/ticket/summary` 116 pass, 0 fail; `test src/test/ticket/summary/summary.route.test.ts src/test/ticket/ticket.route.test.ts` 237 pass, 0 fail. `check:conventions` 0 error, 0 warn. `check:arch` 15 pass. `typecheck:heap` clean. Final verify on the final commit: full `bun run --cwd apps/api test` 2005 pass, 0 fail; `test:migration` 126 pass, 0 fail; `check-parity --strict` 0 error. `bun run check:security` (merge base of `origin/main`) printed: `security-quality: PASS (158 changed files, 1 security scope(s))`.
Status: PASS

## Routes reviewed: 5 new (the 5 rows of api.md → Endpoints), and the mount of `ticket.route.ts`

Every registration names its guards itself (BSEC001 reads the text `requirePerm(` or `requireAnyPerm(`).

| Route | Gate | Tests (`summary.route.test.ts`) |
|---|---|---|
| `GET /tickets/counters` | Counter gate: `requireAnyPerm(requester, it-staff, it-admin)`, `validate("query", QueryTicketCountersSchema)`; the service derives each counter from the session and takes the person row by `sub` | 401; 403 for a key that is no role key; 403 for a session with no person row (no read runs); 200 for the six role columns with the exact four keys and the null pattern (AC7 to AC9, AB3); AB9 lost key; 422 ×4 (`person_id`, `scope`, `assignee_id`, `requester_id`) with no read (AC13, AB2) |
| `GET /tickets/dashboard/status-counts` | IT Admin gate: `requirePerm(it-admin)`, `requireRole("it_admin")`, `validate("query", QueryTicketDashboardSchema)` | 401; 403 for Rina, Staf S1, Eka, Staf S2, Dani and a person with no role key, with no read (AC18, AB1); 200 for A1, Z, A2 (AC19); keys equal the shared schema keys (AC21, AB5); 422 for `?scope=all` (AB2) |
| `GET /tickets/dashboard/priority-counts` | same | same |
| `GET /tickets/dashboard/category-counts` | same | same |
| `GET /tickets/dashboard/resolution-time` | same | same |

No route is public. No route writes (BR19): the call of the five routes leaves the activity log, `ticket_changes`, and the ticket rows unchanged (AC23). The mount sits before `/:number`: `GET /tickets/1` still reaches the detail, and `GET /tickets/counters/1` gives 404. One case runs the routes behind the limiter and gets 429 on the second call (AB4). The S2, S3, S5, S6, and S8 routes in `ticket.route.ts` are unchanged; their route tests pass.

## Business rules without a test (step 0)

None open for the BE track. Map: BR2 to BR4 (`summary.counters.service.test.ts` AC1 to AC7, AC4 boundary), BR1 and BR8 (null matrix in the service test and the route test, AC8, AC9, AB3, AB9), BR7 (AC13, AB2: 422 and no read), BR9 (AC18, AC19, AB1), BR11 to BR13 (`summary.counts.service.test.ts` AC14 to AC17), BR14 to BR16 (`summary.resolution.service.test.ts` AC24 to AC32 and the edge cases: clamp to 0, no `assigned` row, `answered` at `resolved_at`, an open question after the resolve), BR17 (AC21, AB5: exact keys; the category object has `id`, `name`, `is_active` only), BR19 (AC23). BR5, BR6, BR10, BR18 (display, polling, page) are FE scope; AB7 and AB8 are UI tests. AB6 is a QA case.

## Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | low | The status, priority, and category counts read every ticket with no period (Q3), so the cost grows with the table. `EXPLAIN (ANALYZE)` on 10,000 tickets in the slot test database: status 4.9 ms, priority 3.5 ms, category 5.5 ms (S22) | accepted: the bound of 100 ms per read (plan N5, [Guessing]) holds by a factor of 20. Only the IT Admin reaches them, one read per card per page load. An index is a contract change (ARC) if a plan ever shows a slow read |
| F2 | low | The resolution-time read joins the `assigned`, `info_requested`, and `answered` history rows of every ticket resolved in 30 days. EXPLAIN on 10,000 tickets (2,143 in the window): 10.5 ms, with the unique `(ticket_number, version)` index and the new `tickets (resolved_at)` index | accepted: well under the bound, and one statement. ADR 0022 "Revisit when" names a stored waiting total if the volume grows |
| F3 | note | The category card has no `take` and no page: it returns each active category and each category with a ticket | accepted: the answer is bounded by the category table, which the S8 settings keep short (api.md → Order of rows; D10 does not apply to a fixed-size answer). It shows category names to the IT Admin only; names are shown as text by the web (AB8) |
| F4 | note | AB6: an IT Staff can send a question only to pause the clock of the average | accepted limit with a QA case (plan T24): the waiting time is subtracted as KPI-05 says, and each question is a thread entry and a history row with its sender (S6 BR15, BR27) |

## Abuse-case walk

All five endpoints are GET reads, so the write questions (6 posted record, 7 file or CSV) do not apply.

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file |
|---|---|---|---|---|---|---|---|
| `GET /counters` | ok (the strict empty query gives 422 for any parameter; the scope comes from the session snapshot and the person row of `sub` only, AB2) | ok (a read; same answer, no effect) | ok (403 with no role key; a Requester gets null for the other two counters, AB3) | ok (the filters hold the id of the person from the session; AC5 shows no ticket of another person) | n/a | n/a | n/a |
| `GET /dashboard/*` (4) | ok (strict empty query, 422) | ok (a read) | ok (403 for the Requester, IT Staff, and Eka, before any read, AB1) | ok (the IT Admin reads all tickets by design, S5 BR2; no department or tenant condition, S09) | n/a | n/a | n/a |

## Coverage (owasp.md)

Integrity classes: idempotency: n/a (no write, no `idempotency_key`; a replay of a read has no effect). Race conditions: n/a for the five reads: each is one statement, so its numbers come from one snapshot; the three card reads of one page load may differ by a ticket created between them, which the module docs state (flow.md → Reads) and each card shows its own `generated_at`. N+1: not found (one statement per read; the cost tests count the statements that read `tickets`: 1 each, 0 for a null counter, a 403, or a 422; no `await` in a loop).

OWASP Top 10:2025: A01 Broken Access Control: checked, no finding (counter gate by any role key, IT Admin gate `requirePerm` plus `requireRole`, role check before any read, scope from the session). A02 Security Misconfiguration: n/a (no config change). A03 Software Supply Chain: n/a (no dependency change; `bun audit` not needed). A04 Cryptographic Failures: n/a (no secret, no token handling changed). A05 Injection: not found (tagged `Prisma.sql` and `$queryRaw` only; every value, `now`, the person id, and the status lists are bound; no `Prisma.raw`; the counter aliases are literal text). A06 Insecure Design: found F4 (accepted limit). A07 Authentication Failures: not found (`authenticate` is unchanged; the key check reads the session). A08 Software or Data Integrity: not found (the server owns the clock: one `now` per request, returned as `generated_at`; no input decides a number). A09 Logging and Alerting: not found (reads write no activity log, by BR19; no value is logged). A10 Mishandling of Exceptional Conditions: not found (a missing person gives 403 before any read; no hand-made 500).

OWASP API Top 10:2023: API1 BOLA: not found (each counter filter holds the id of the person from the session; no id comes from the request). API2 Broken Authentication: n/a (unchanged). API3 Property Level Authorization: not found (strict answer schemas; the answers hold counts, averages, category names, and times; no person, title, requester, or email, BR17; a counter that the viewer does not see is null, BR8). API4 Resource Consumption: found F1, F2, F3 (accepted); the global limiter covers the routes (AB4 case); one statement per read; no body. API5 Function Level Authorization: not found (the four cards need the IT Admin key and role; the counter route needs a role key). API6 Sensitive Business Flows: found F4 (accepted). API7 SSRF: n/a (no outbound call). API8 Misconfiguration: n/a. API9 Inventory: not found (5 endpoints of api.md; the Postman collection is a T22 task of ARC). API10 Unsafe Consumption: n/a (no third-party response).

## Checked, no issue

- Authorization: 5 routes gated; 401 and 403 tests for each; the 403 tokens have `is_system: false`. Z (`is_system`) passes both gates by the bypass, and its derived role is IT Admin (AC8, AC19).
- SQL: no `Unsafe` raw call and no `Prisma.raw`; the status lists use `Prisma.join` with the enum cast; no `await` in a loop; the answers have a fixed size (1 row, 7, 4, 3, or one row per category).
- Input: the strict empty query schemas give 422 for any key; no `z.coerce.*`; no body.
- Data exposure: answers are mapped DTOs and `.strict()`; the exact-key tests compare the answer keys with the shared schema keys.
- Jobs: no queue and no job in S7.
- Organization scope: no organization boundary added; no isolation claim.
- Contract drift: no neutral value of another slice was replaced, because S7 owns no field in an S2, S5, or S6 answer.
