# Security review: ticket-request, BE track (S2)

Scope: apps/api (module `ticket/`, `middleware/permission.ts` `requireRole`, `app.routes.ts` mount)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 612c8cb (S1 BE head). Tasks: T7 to T13 (commits 81684a7, 837f80a, d962666, e48a9c2, eaa8142, 88d5285, f154198) and the fix commit of finding F1.
Findings: none high or medium. Two low findings fixed (F1 categories read skipped the person lookup; F6 the BSEC001 scan did not recognize a shared gate array). Four low or note findings accepted (F2 category check before the insert is not locked, F3 title search has no trigram index, F4 history rows keep typed text, F5 no statement-count helper). AB12 is the accepted limit of the global limiter.
Remediation: F1 fixed test-first (a RED service case and a RED route case, then green). F6 fixed by writing `requirePerm(...)` and `requireRole("requester")` in each route registration. F2 to F5 and AB12 need no code, with the reasons below.
Re-review: routes re-listed after the F1 fix (7 routes, all with the Requester gate). Affected tests green: `ticket.utils` 33, `ticket.create.service` 23, `ticket.read.service` 24, `ticket.change.service` 33, `ticket.route` 70, `permission` 21, `rate.limit` 17. `check:conventions` 0 error, `check:arch` 15 pass, `typecheck:heap` clean. After commit e6412e5 the scan `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` printed 7 BSEC001 findings (F6). After the F6 fix (commit "name requirePerm on each route registration") it printed `security-quality: PASS (41 changed files, 1 security scope(s))`. The scan base is 69203aa, so its diff includes the S1 commits until PR #106 merges.
Status: PASS

## Routes reviewed: 7

All seven routes run the same chain: `authenticate` (mount), `requirePerm(ticketing:role:requester)`, `requireRole("requester")`, `bodyLimit` (32 KiB, the 3 routes with a body), `validate(...)`, handler. The service reads the person row of the session `sub` first and scopes every read and write by `requester_id`.

| Route | Gate | Tests |
|---|---|---|
| `GET /api/app/tickets` | Requester gate, `validate("query")` | 401, 403 ×6 roles, 403 no person row, 422 ×9 query cases, own rows only, filters, paging, search text |
| `POST /api/app/tickets` | Requester gate, `bodyLimit`, `validate("json")` | 401, 403, 201 and 200 replay, 409 conflict, 422 ×10 + missing key, 413, `CREATE` activity row on a first create only |
| `GET /api/app/tickets/categories` | Requester gate (static path before `/:number`) | 401, 403, 403 no person row, 200 shared schema |
| `GET /api/app/tickets/:number` | Requester gate, `validate("param")` | 401, 403, 404 other person and missing (same body), 422 ×4 bad numbers, 200 shared schema |
| `GET /api/app/tickets/:number/changes` | Requester gate, `validate("param")`, `validate("query")` | 401, 403, 404, 422 `take=101` and unknown key, 200 shared schema |
| `PATCH /api/app/tickets/:number` | Requester gate, `bodyLimit`, `validate("param")`, `validate("json")` | 401, 403, 404, 409 stale and wrong status, 422 ×8 + missing version + bad category, 413, `UPDATE` row only on a changed value |
| `POST /api/app/tickets/:number/cancel` | Requester gate, `bodyLimit`, `validate("param")`, `validate("json")` | 401, 403, 404, 409 wrong status and second cancel, 422 ×3, 413, one `UPDATE` row |

There is no delete route (BR11). A `DELETE` gets 404 from the router (AC20, tested). The module has no self-service exception and no SSO protocol route.

## Business rules without a test (step 0)

None open for the BE track. Map: BR1, BR13, BR27 (`permission.test.ts` `requireRole`, `ticket.route.test.ts` gate cases), BR2 to BR5 and BR28 (shared schema tests of the contract lock, `ticket.route.test.ts` 422 cases, `ticket.create.service.test.ts` AC5 AC8 AC9), BR4 (AC11 AB14 AC62 AC63), BR6 (AC14 AC15 and `ticket-tables.migration.test.ts`), BR7 and BR8 (AC16 AC17), BR9 and BR29 (AC18 AC53 forced failure, AC47, AC54), BR10 (script title as typed, `ticket.route.test.ts`), BR11 (`ticket-tables.migration.test.ts` restrict, no delete route test), BR12 (AC22 AB2 AB10 AB3), BR14 (AC26 order), BR15 (AC24 paging), BR17 (AC13 neutral priority and target), BR19 to BR24 (AC32 to AC37, AC50, AC51, held-lock race), BR26 (AC40 to AC44, AC60, AC61, AC63), BR31 (existing `rate.limit.test.ts`, no new test). BR18, BR25, BR30, BR32 belong to the web. BR16 holds by the read join of the current names (AC16, history actor name test).

## Findings

### 🔴 Must fix
None.

### 🟡 Should fix
**F1 (low, S01, flow.md → Access gate step 6). FIXED.** `GET /tickets/categories` did not read the person row, so a Requester key with no person row got 200 and the other six routes got 403. Risk: low (active category names only), but it broke the written gate. Fix: `listCategories(sub)` calls `requirePerson`; the controller passes the session `sub`. Proof: a RED service case and a RED route case, both green after the fix.

**F6 (low, S01, BSEC001). FIXED.** The first draft of the route file shared one `requesterGate` array through a spread in each registration. The scan reads each registration for the text `requirePerm(` and printed 7 findings. The gate itself worked (tests green), but the machine check could not prove it. Fix: each registration names `requirePerm(PERMISSIONS.ticketing.roleRequester)` and `requireRole("requester")`. The 70 route tests stayed green.

### Accepted
**F2 (low, D12, D13). The category check before the insert is not locked.** A category can become inactive between the check and the insert of a first create. The result is one ticket on a just-deactivated category. No invariant breaks: the foreign key `RESTRICT` holds, an edit may keep an inactive category (A7), and a replay skips the check (AC63). Accepted.

**F3 (low, S22). The title search has no trigram index.** The search runs after the `requester_id` filter, which the list index `(requester_id, updated_at, number)` serves, so it scans the tickets of one person. `take` is at most 100 and the search is at most 100 characters. data.md → Data rules records this decision. Accepted.

**F4 (note, S03, S17). A history row keeps the typed text.** A password in a title or description is stored twice (the ticket and the `before` and `after` of a history row). The form warns against it (BR30) and no other control exists. Start bundle note 4 recorded this risk. Accepted.

**F5 (note, T09). No statement-count helper.** `src/config/prisma.ts` exposes no query event. Hand review: `listTickets` runs one `findMany` and one `count` in parallel; `listTicketChanges` runs one ownership read, then one `findMany` and one `count`; `getTicket` runs one `findFirst` with relations in the same query (no `await` in a loop, no per-row call). The detail, the create answer, and the edit answer map from one select. T09 helper missing is recorded as a gap, as `testing.md` asks.

**AB12 (accepted limit). Mass creation.** One Requester can send a burst of creates. The global limiter answers 429 above 100 requests in 15 seconds, with a block of 300 seconds in production (`app.ts`, `rate.limit.ts`). In `NODE_ENV=test` the limiter returns at once, so no new test is possible (BR31, user Q9: no business quota). The existing `rate.limit.test.ts` stays green (17 pass).

### Found during the build, not by this review
The plan guess in N11 ("Prisma `contains` escapes `%` and `_`") was wrong. AC28 failed in the T11 RED run. T11 escapes `\`, `%`, and `_` before the `contains` value (`escapeLike` in `ticket.service.ts`). AC28 has cases for `%`, `_`, a backslash, and quote text.

## Coverage (owasp.md)
- Idempotency: found and covered. `POST /tickets` stores `idempotency_key` and `request_hash` on the ticket row with `UNIQUE (requester_id, idempotency_key)`, written in the same transaction as the ticket and its `created` row. Tests: replay (AC40), other body 409 (AC42), parallel identical ×10 (AC41), key per person (AC44), replay after an edit (AC60), forced order on a second connection (AC61), replay after the category went inactive (AC63). Mutation proof: with the P2002 path disabled, 4 tests failed.
- Race conditions: found and covered. Edit and cancel take `SELECT … FOR UPDATE` on the ticket row in one transaction, check the version (409 `STALE_VERSION`), then the validator (409), then write `version + 1`. `UNIQUE (ticket_number, version)` is the second guard. Tests: ten parallel cancels, an edit with a cancel, a held-lock race with both callers waiting. Mutation proof: without `FOR UPDATE`, 2 race tests failed.
- N+1: not found. Hand review in F5.
- A01 Access control / API1 / API5 / API7: not found. Seven routes with the Requester gate; `requireRole` closes the `is_system` and two-key bypass of `requirePerm` (Z, Eka); every read and write is scoped by `requester_id` and answers 404 for another person's number, with the same body as a missing number; the actor is the session `sub`, never a body field. No outbound request. Tenant: n/a (S09).
- A02 Misconfiguration / API8: not found. `bodyLimit` 32 KiB on the three body routes; no new CORS, header, or debug route.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: not found. The request hash is SHA-256 of the four fields; no secret and no stored password.
- A05 Injection: not found. One tagged-template raw query (`FOR UPDATE`, bound parameters); the search is bound through Prisma with `\`, `%`, `_` escaped; no sort input; activity descriptions hold the ticket number only.
- A06 Insecure design / API6: not found. Abuse-case walk below; the server sets the number, requester, department, status, version, and times; the validator and the constraints guard the status.
- A07 Authentication / API2: not found. One credential type (PASETO access token) on `/api/app`; `authenticate` checks the live session; no change to login or refresh.
- A08 Data integrity: not found. `UPDATE` and `CREATE` activity rows on every mutation (none on a replay or a no-op edit); the history table has no update or delete path (S17); a cancelled ticket cannot change again.
- A09 Logging and alerting: not found. Activity rows carry no user text; alerting has no rule (as the catalog says).
- A10 Exceptional conditions: not found. `AppError` subclasses with stable codes; a P2002 of the idempotency index is caught outside the transaction and mapped to 200 or 409; no internal text leaves the API.
- API3 Object properties: not found. Strict request schemas (`status`, `priority`, `requester_id`, `department_id`, `number` give 422); the answer maps field by field and never names `idempotency_key`, `request_hash`, `requester_id`, or the `sub` (tested).
- API4 Resource consumption: found, accepted (F3, AB12). `take` at most 100, search at most 100, body at most 32 KiB, categories at most 100 rows. The database `statement_timeout` gap is the known repo gap (S22).
- API9 Inventory: not found. Seven routes under `/api/app/tickets`, all in `docs/modules/ticket/api.md`. The Postman collection belongs to ARC (T27).
- API10 Third-party APIs: n/a. No third-party call.

## Abuse-case walk

| Case | Result | Proof |
|---|---|---|
| AB1 tampered authority fields | 422, the server sets them | `ticket.route.test.ts`: extra `status`, `requester_id`, `priority`, `number`, `department_id`, `version` on create; extra fields on edit; `reason` on cancel |
| AB2 cross-owner read | 404, same body as a missing number | `ticket.read.service.test.ts` (same message), `ticket.route.test.ts` detail and changes |
| AB3 cross-owner change | 404, ticket unchanged | `ticket.change.service.test.ts`, `ticket.route.test.ts` edit and cancel |
| AB4 wrong role | 403 on all 7 endpoints, no change | `ticket.route.test.ts` for IT Admin, IT Staff, Eka, Z, no role key |
| AB5 wrong state | 409, no change | `ticket.change.service.test.ts` (7 statuses, cancelled, in_progress) |
| AB6 stale version | 409 `STALE_VERSION`, no change | `ticket.change.service.test.ts`, `ticket.route.test.ts` |
| AB7 parallel change | one 200, rest 409, one history row | `ticket.change.service.test.ts` (10 parallel cancels, edit with cancel, held lock) |
| AB8 double submit | one ticket, every answer holds it | `ticket.create.service.test.ts` (10 parallel) |
| AB9 stored script | stored and returned as typed (the web shows it as text) | `ticket.route.test.ts` script title; web test belongs to FE |
| AB10 number enumeration | 404 for every number that is not an own ticket, same body | `ticket.route.test.ts` |
| AB11 oversized input | 422 for `take`, search, title, description; 413 for a body above 32 KiB | `ticket.route.test.ts` |
| AB12 mass creation | 429 above the global limit | accepted limit, `rate.limit.test.ts` stays green |
| AB13 draft leak | web only | not in the BE scope |
| AB14 bad category | 422 on `category_id`, no change | `ticket.create.service.test.ts`, `ticket.change.service.test.ts`, `ticket.route.test.ts` |
| AB15 key misuse | 409, own new ticket, or 422 | `ticket.create.service.test.ts`, `ticket.route.test.ts` |
| AB16 access after key loss | 403, tickets stay and do not change | `ticket.route.test.ts` (`lost` token, and a stale token after the key flag changed) |

Per mutating endpoint (create, edit, cancel): 1 tamper ok (S10), 2 repeat ok (S11, D14), 3 low-privilege ok (S01, N5), 4 other scope ok (S05), 5 amount n/a (no amount), 6 posted record n/a (a cancelled ticket refuses edit and cancel), 7 file or CSV n/a (no file in S2).
