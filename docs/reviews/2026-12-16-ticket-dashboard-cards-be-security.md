# Security review — ticket-dashboard-cards, BE track (S12)

Date: 2026-12-17 · Reviewer: BE holder (Mikael), agent `claude:claude-sonnet-5-5` (self-review, plan T13) · Branch: `feature/ticket-dashboard-cards-be`
Plan: [2026-12-16-ticket-dashboard-cards](../plans/2026-12-16-ticket-dashboard-cards.md) · Module docs: [`docs/modules/ticket/dashboard/`](../modules/ticket/dashboard/README.md) · ADR 0020

Scope: apps/api (modules/application/ticket/dashboard/: dashboard.schema.ts, dashboard.service.ts, dashboard.controller.ts, dashboard.route.ts; wiring in modules/application/app.routes.ts; tests in src/test/ticket/dashboard/ and src/test/migration/ticket-dashboard-cards.migration.test.ts)
Skill: backend-security-review
Findings: none of severity high or medium. Two low observations, both accepted limits (O1: the workload read has no row cap; O2: the database has no `statement_timeout`). Details below.
Remediation: none needed. The observations are accepted limits with a stated reason; O1 has the volume check of plan N5 (EXPLAIN recorded in the ledger).
Re-review: the evidence below was written after the last source commit (T12, `ff62e2d`). `bun run --cwd apps/api check:conventions` 0 error, 0 warn; `check:arch` 15 pass; `typecheck:heap` exit 0; the dashboard route test 62 pass. `check:security` output is recorded in the section "Scan output" at the end of this file.
Status: PASS

## Routes reviewed: 4

All four are `GET` and sit under `/api/app/tickets/dashboard`. The parent `appRoutes` runs `authenticate` first, so no route is public.

| Route | Gate (first to last) | Query | Handler |
|---|---|---|---|
| `GET /` | `requirePerm(roleItAdmin)`, `requireRole("it_admin")` | none | `notFoundHandler`: 404 (keeps the bare path away from `/:number`) |
| `GET /late` | `requirePerm(roleItAdmin)`, `requireRole("it_admin")`, `validate("query", QueryTicketDashboardSchema)` | strict empty | `readLate(now)` |
| `GET /workload` | same | strict empty | `readWorkload(now)` |
| `GET /first-response` | same | strict empty | `readFirstResponse(now)` |

The module has no POST, PUT, PATCH, or DELETE route. The siblings that share the mount point (`ticket.route.ts`, `work.route.ts`, `reply.route.ts`) are not changed by S12.

## 🔴 Must fix

None.

## 🟡 Should fix (accepted limits)

1. **O1 — `GET /workload` has no row cap (S22, D10).** The answer holds one row for each person with the IT Staff key and for each other assignee of an open ticket. The read scans the open tickets (seq scan at 60 % open, 10,000 tickets: 7.9 ms). Risk: a very large team or ticket table makes the read slower; an IT Admin can call it repeatedly, and the global limiter (S15) applies. Disposition: **accepted.** D10 does not apply to a fixed-size answer (api.md → Order of rows; README A7). The reader of the route is the IT Admin only. The size bound is the IT team. The measured plans of plan N5 are below the 100 ms threshold (the threshold is [Guessing], README A7). A volume change reopens this through the `TBD` row of A7.
2. **O2 — no database `statement_timeout` (S22, known gap of `owasp.md` API4).** A slow plan on a very large table is not cut by the database. Disposition: **accepted**, same repo-wide gap as the earlier slices. The 60 s Hono request timeout stays on. No S12 read opens a transaction.

## Business rule to test map (L007)

| Rule | Test |
|---|---|
| BR1 (role gate) | `dashboard.route.test.ts`: 401, 403 for P1, S1, Eka, and an `is_system` account whose derived role is IT Staff; 200 for IT Admin, Z, and an IT Admin who also holds the IT Staff key |
| BR2 (three cards) | `dashboard.route.test.ts` (three endpoints); order of the cards is FE (T18) |
| BR3, BR14, BR15 | `dashboard.late.service.test.ts` (AC5, AC6, AC18, AC22, AC23 with the S6 writer); `dashboard.predicate.test.ts` |
| BR4 | `dashboard.late.service.test.ts` (AC7, AC8, AC9) |
| BR5 | FE (T16). BE returns `late_minutes` (AC9: 4320 and 60) |
| BR6, BR7 | `dashboard.workload.service.test.ts` (AC10, AC11, tie order, S5 picker agreement) |
| BR8 | `dashboard.first-response.service.test.ts` (AC13 to AC17, AC26, rounding, window) |
| BR9 | the read uses the S6 column `first_responded_at` (AC13, AC14, AC26 fixtures) |
| BR10 | `dashboard.late.service.test.ts` AC18; no stored value, no job (no write path) |
| BR11 | FE (T15, T18) |
| BR12 | `dashboard.route.test.ts` AC20: no activity log row, no `ticket_changes` row; POST, PUT, PATCH, DELETE give 404 or 405 |
| BR13 | `dashboard.route.test.ts` AB3, AC21: exact keys against the shared schemas; no `email`, `sub`, `requester`, `description`, `priority`, or key flag at any depth |

No rule is without a test on the BE side. BR2 (order), BR5, and BR11 belong to the FE track.

## Checklist walk

0. Business rules: mapped above.
1. Authorization: 4 of 4 registrations name `requirePerm(` and `requireRole(` in the route file (BSEC001). The role check runs before `validate` and before any read (AB1). The actor is never read: the reads take no identity and no input, so S10 has nothing to forge. S05: the IT Admin reads all tickets and persons by design (README → Scope; S09 open decision, not claimed). 401 and 403 tests exist for each route (the 403 tokens have `is_system: false`, except the one case that proves `requireRole`).
2. SQL: three `Prisma.sql` statements through `$queryRaw`. Values bound: `now` and `period_start` as ISO strings with a `timestamptz` cast, the five statuses as bound parameters with `::"TicketStatus"` casts, the limit 5. `Prisma.join` builds the status lists from the constants `TICKET_LATE_STATUSES` and `TICKET_OPEN_STATUSES`. No `$queryRawUnsafe`, no `Prisma.raw`, no dynamic `ORDER BY` (fixed in the statement). No `await` in a loop. One statement per read, proven by a pg-level statement recorder in each service test (late: 1, workload: 1, first response: 1 with and without a row).
3. Input: the query schema is a strict empty object. `?scope=all`, `?take=10000`, `?assignee_id=x`, `?page=1`, and `?sortBy=number` give 422 on each endpoint. A Requester with a bad query gets 403 first. No body exists (GET), so no `bodyLimit` and no `c.req.json()`. No `z.coerce`.
4. Data exposure: answers are mapped DTOs, `.strict()` in the shared schema. The late row holds `number`, `title`, `target_at`, `late_minutes`, and the assignee `id` and `name`. The workload row holds the person `id` and `name`, `is_it_staff`, and two counts. The persons table holds `email`, `sub`, and key flags; none reaches the answer (test at any depth). The person name is work data about a person: it goes only to the IT Admin (BR1, UU 27/2022 Pasal 16 ayat (2), README A6). The ticket `title` is user text; the web renders text (AB8, FE track). Errors: the 404 comes from `NotFoundError` with the default text; no Prisma text, path, or stack. No hand-thrown 500. The controllers log nothing and take no user value into a message.
5. Configuration: no new variable, secret, or dependency (`bun.lock` unchanged), so `bun audit` is not required. CORS and `secureHeaders` unchanged.
6. Jobs and integrations: none added. No queue, no worker, no outbound call, no storage. Nothing runs between requests (BR10).
7. Organization scope: the change adds no organization or tenant boundary and claims no isolation between deployments (S09).
8. Fraud and integrity: S12 writes nothing (BR12), so S10 to S14, S17, D12 to D14, idempotency, and race tests are n/a. The reads each run as one statement and so see one snapshot (count and rows agree). Two abuse cases need a human check (AB6, AB7) and are recorded below.
9. Identity and consumption: `/api/app/*` takes only the PASETO access token (`authenticate` at `appRoutes`, S20). No identity or role is read from a path, header, or body. No outbound request (S21, S23). No debug or documentation route (S24). The global limiter covers the routes; the test mounts the real `appRoutes` under the production limiter with one request per window and sees 200 then 429, and `app.ts` skips only `/health` (S15, S22). Bounds: late is `LIMIT 5`; first response is one row; workload is accepted as O1.

## Abuse cases of the module (T11)

| ID | Case | Disposition | Evidence |
|---|---|---|---|
| AB1 | Wrong role | covered | `dashboard.route.test.ts`: 403 for P1, S1, Eka, and an `is_system` IT Staff on each of the three endpoints |
| AB2 | Query tampering | covered | `dashboard.route.test.ts`: 422 for five parameters on each endpoint |
| AB3 | Excess data | covered | `dashboard.route.test.ts`: exact keys and forbidden keys at any depth; `*.service.test.ts`: keys equal the shared schema |
| AB4 | Expensive read | covered | the limiter case above; late has 5 rows; the first-response answer is one row; workload is O1 |
| AB5 | Old number taken as current | FE | the page shows `generated_at` and loads on focus (T15, T18). The BE returns `generated_at` of the one server `now` (service tests) |
| AB6 | Hidden lateness | accepted limit, QA case | The IT Admin moves a target forward: the ticket leaves the card by design (BR3, BR15). The S5 history keeps the old target, the new target, and the actor (S5 BR16). QA case in T24 |
| AB7 | Gamed first response | accepted limit, QA case | A short first reply counts as S6 defines the first response (BR9). The reply and the history show it. The BE returns no per-staff average (A8; the answer has one number). QA case in T24 |
| AB8 | Stored script | FE | the BE returns the title and the name as plain strings; the web renders text (T18) |

## Abuse-case walk

The module has no mutating endpoint, so the seven questions of the skill for a mutating endpoint do not apply. Read-side answers:

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| GET /late, /workload, /first-response, / | ok: no input exists, the query schema is strict and empty (S10, AB2) | ok: a read has no effect; the answer is a pure function of the rows and `now` | ok: 403 for P1, S1, Eka, and `is_system` IT Staff (S01) | n/a: the IT Admin reads all by design (S09 open) | n/a: no amount input | n/a: no write | n/a: no file or export |

## Coverage (owasp.md)

- Idempotency: n/a: the module adds no POST and writes nothing.
- Race conditions: n/a: no write and no check-then-act. Each read is one statement on one snapshot.
- N+1: not found: checked each service. One `$queryRaw` per read and a pg-level statement recorder that counts 1 statement per read (late with a count and 5 rows in one statement; workload for all persons in one statement; first response with a lateral subquery in one statement).
- A01 Access control / API1 / API5 / API7: not found: checked 4 of 4 registrations for `requirePerm(` then `requireRole("it_admin")`; 401 and 403 tests; `is_system` with an IT Staff key is refused by `requireRole`; mount order proven (dashboard before `/:number`, three mutations of the mount and the gate each fail a test). No object id exists in the module (API1 n/a). No outbound request (API7 n/a). Tenant isolation: n/a (S09).
- A02 Misconfiguration / API8: not found: no new variable, header, CORS change, or debug route. The 404 of the bare path comes from the handler. Gap unchanged: `apps/web` sets no CSP (FS08, outside this track).
- A03 Supply chain: n/a: no dependency added or changed; `bun.lock` is untouched.
- A04 Cryptography: n/a: the module stores no secret and issues no token. It adds no env variable.
- A05 Injection: not found: three tagged-template statements, bound values, enum casts, no `Prisma.raw`, no dynamic identifier, no user value in a log message or header.
- A06 Insecure design / API6: not found: the abuse-case table has a disposition for AB1 to AB8; AB6 and AB7 are accepted limits with QA cases. The read has no business flow a script can abuse beyond the global limiter.
- A07 Authentication / API2: not found: the PASETO access token and the live SSO session are checked by `authenticate` for every route (401 test on each endpoint). The module adds no credential type.
- A08 Data integrity: n/a: no write, no history, no job. The activity log is not written (R002 covers write methods only; AC20 proves no row).
- A09 Logging and alerting: not found: the controllers log nothing and the module has no user value in any log. No alerting rule exists in the repo (known gap, not S12).
- A10 Exceptional conditions: not found: `NotFoundError` from the handler; `errorHandler` renders every error; no hand-thrown 500; no fire-and-forget work.
- API3 Object properties: not found: the answers are `.strict()` DTOs mapped from rows; test of forbidden keys at any depth; the client sets no property.
- API4 Resource consumption: found: O1 (workload has no row cap; accepted) and O2 (no `statement_timeout`; accepted, repo-wide gap). Late is `LIMIT 5`; the query is empty and strict; the global limiter and the 60 s timeout apply. EXPLAIN (ANALYZE) on 10,000 tickets: late 5.8 ms, workload 7.9 ms, first response 2.8 ms.
- API9 Inventory: not found: the three endpoints are in `docs/modules/ticket/dashboard/api.md`. The Postman collection belongs to `ARC` (T22).
- API10 Third-party APIs: n/a: the module calls no third-party API.

## Scan output

Run on the committed evidence (`8b49547`), base `69203aa` (merge base of `origin/main` and `HEAD`, 2026-12-17):

```
security-quality: PASS (158 changed files, 1 security scope(s))
```

The stack below this branch (S1, S2, S3, S5, S6, S8) is not on `main` yet, so the 158 files include earlier slices. The S12 evidence file is the one this scan reads for the scope of this branch.
