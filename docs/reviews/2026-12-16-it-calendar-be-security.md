# Security review: it-calendar, BE track (S11)

Scope: apps/api (module `it-calendar/`: `it-calendar.{schema,utils,service,controller,route}.ts`, the mount in `app.routes.ts`, `lib/working-time.ts` `jakartaDayStart`, `ticket/ticket.service.ts` detail and history scope)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 005de12 (orchestrator merge at launch). Tasks: T7 to T11 (commits 609fd6a, 7598303, 1e40e60, 641b050, 4248076).
Findings: none high or medium. Four low or note findings accepted (F1 the candidate query scans `tickets` and grows with the table, F2 the title and the assignee id of every shown ticket reach every role by design, F3 the 422 `CALENDAR_TOO_MANY_ENTRIES` answer tells any role that a window is dense, F4 no per-endpoint rate limit).
Remediation: none needed in code. F1 to F4 need no change, with the reasons below. The review found one gap of evidence, not of code: BR2 (no write action) had no test. It is fixed: `it-calendar.route.test.ts` now asserts 404 for POST, PUT, PATCH, and DELETE on both paths. CODE review r1 and r2 led to one code change: the IT Staff list has a logged ceiling of 1 000 instead of a silent cut at 200.
Re-review: routes re-listed after T11 (2 registrations, both name `requireAnyPerm(`). `bun run --cwd apps/api test src/test/it-calendar/` 68 pass, 0 fail (utils 19, service 28, route 21; the service count includes 5 cases that CODE review r1 and r2 added). `src/test/ticket/` 999 pass, 0 fail (994 before T8, plus 5 cases). `src/test/lib/working-time.test.ts` 65 pass. `check:conventions` 0 error, `check:arch` 15 pass, `typecheck:heap` clean. Mutation proofs (guard removed, test failed, guard restored): the viewer filter (`extended` always true: AC18 fails), the Asia/Jakarta day bounds (UTC bounds: the edge test fails), the role filter check (AB2 fails), the cap (AC41 fails), the route gate (AC2 fails), the shared predicate in the ticket service (6 tests fail, 2 of them new). Final verify on 4a437ff: full `bun run --cwd apps/api test` 1968 pass, 0 fail; `test:migration` 123 pass; `check-parity.ts --strict` 0 error. `bun run check:security -- --base 69203aa --head HEAD` (merge base of origin/main) printed `security-quality: PASS (160 changed files, 1 security scope(s))`.
Status: PASS

## Routes reviewed: 2 (all of the module)

Every registration names its guards itself (BSEC001 reads the text `requireAnyPerm(`).

| Route | Gate | Tests (`it-calendar.route.test.ts`) |
|---|---|---|
| `GET /api/app/it-calendar/entries` | `requireAnyPerm(requester, it-staff, it-admin)`, `requireRole("requester","it_staff","it_admin")`, `validate("query")` strict | 401 without a session; 403 for Noa (no role key), also with an invalid query (the gate runs before the query is read); 403 for a role key with no person row; 200 for Rina, S1, A1, Z; 422 ×7 (63 days, `to` before `from`, 30 Feb, a time part, a wrong format, a huge window, a missing `from`); 422 for `role`, `viewer`, `fields`, and for a bad `staff_id`, `label`, `type`, `mine` |
| `GET /api/app/it-calendar/it-staff` | the same gate, no query | 401; 403 Noa; 403 no person row; 200 for the four viewers; the answer has `id` and `name` only |

Business rules to tests (L007), backend side. BR1: route AC1, AC2, AC47. BR2: route (no write route). BR3 to BR7: `it-calendar.utils.test.ts` and service AC4 to AC14. BR8: route AC15, AC16, AB3; service AC17. BR9: route AB1, AC18 to AC21, AC46. BR10: route AC23, AC24; ticket read tests (the shared predicate). BR11: service and route AC25 to AC29, AB2, AB7. BR13: service (holidays), route. BR21: service AC41, AC42, AB8; route. BR23: service (current name). BR12, BR14 to BR20, BR22, BR24 belong to the web track.

## Findings

| # | Sev | File | Finding | Disposition |
|---|---|---|---|---|
| F1 | low | `it-calendar.service.ts` `candidateQuery` | The query filters `tickets` by status and by the resolve column (index `resolved_at` exists) and plans as a sequential scan at 10 000 tickets: 10.2 ms for a 42-day window and 12.5 ms for an old 42-day window (N7, below the 100 ms threshold). The history lookups run for every open ticket and every ticket resolved since `from`, so the work grows with the table and with the age of the window. A bound on `created_at` was tried and removed (CODE review r2 F1): no constraint orders `created_at` before the history rows, so the bound could hide a backfilled ticket. | Accepted. The plan says an index is an ARC migration and only when the plan passes the threshold. It does not. Volume is under 300 tickets per month (data.md), so 10 000 tickets is about three years of data. Re-measure at ten times that; the likely index is on `ticket_changes (type, created_at)`. API4:2023 stays met by the cap of 2 001 rows, the 62-day window, and the global rate limiter. |
| F2 | low | `it-calendar.service.ts` `toEntry` | Every viewer gets the title, the department, and the assignee id and name of every shown ticket. A Requester can type confidential text in a title. | Accepted by design (BR9, FRM §X `K`, ADR 0019). The mitigation is the helper text under "Judul" (BR19, S2 and FE track). The requester identity, the number, and the description never leave for a viewer without the extended fields (AB1 test on the raw JSON). |
| F3 | note | `it-calendar.service.ts` | The 422 `CALENDAR_TOO_MANY_ENTRIES` tells any role that a window holds many tickets. | Accepted. Every shown ticket is visible to every role anyway (F2), so the count adds no data. |
| F4 | low | `it-calendar.route.ts` | No per-endpoint rate limit. | Accepted. The global limiter of `app.ts` (100 requests per 15 s per identity in production) covers it. The read costs about 10 to 12 ms at 10 000 tickets (F1). S15 lists no read of this kind. |

## Coverage (owasp.md)

- Idempotency: n/a: two GET reads, no stock, money, or document effect (S11 applies to POST).
- Race conditions: n/a: a snapshot read with no write and no check-then-act (data.md → Data rules, D12 not needed for a read).
- N+1: not found. Hand review (Ticketing has no statement-count helper, T09): `listEntries` runs one person read, one candidate query (history facts as correlated aggregates in the same statement), and one holiday read. `listItStaff` runs two reads. The per-row mapping is in memory. EXPLAIN in the final report shows the index scans on `ticket_changes_ticket_number_version_key`.
- A01 Access control / API1 / API5 / API7: not found. Both routes gated by role (S01); the role comes from the session, never from the request (AB6 test, 422 for `role`); `can_open` and the ticket detail scope call one shared predicate, so the link never shows for a 404 ticket (AB4); no outbound URL (API7 n/a). Tenant isolation: n/a (S09).
- A02 Misconfiguration / API8: not found. No new env variable, no CORS or header change, no debug route.
- A03 Supply chain: n/a: no dependency change, so `bun audit` did not run.
- A04 Cryptography: n/a: no secret, token, or key handled by the module.
- A05 Injection: not found. The one raw query is a `Prisma.sql` template with `Prisma.join` and bound values; the status and type filters are bound; no `$queryRawUnsafe` (BSEC003). The scratch EXPLAIN script used `$queryRawUnsafe` under `/tmp` only, on the slot test database. Titles reach the client as JSON text; the web track escapes them (BR22).
- A06 Insecure design / API6: not found. Abuse cases AB1, AB2, AB3, AB6, AB7, AB8 have tests (AB4 is an S2 test, AB5 is a web test). No mutating endpoint, so the abuse-case walk below is read-only.
- A07 Authentication / API2: not found. The module sits behind `authenticate` in `app.routes.ts`; the route test proves 401 on both paths.
- A08 Data integrity: n/a: no write, no history row. S02 does not apply to a GET.
- A09 Logging and alerting: not found. The read writes no log of user text. The request logger already logs the query string of the request; the filters hold ids and enums only.
- A10 Exceptional conditions: not found. Errors are `ForbiddenError` and `ValidationError` with stable codes (`CALENDAR_FILTER_FORBIDDEN`, `CALENDAR_TOO_MANY_ENTRIES`); no hand-thrown 500; a bad `jakartaDayStart` input throws `RangeError`, which the schema makes unreachable.
- API3 Object properties: not found. The response is mapped field by field and parsed with the shared schema in every route test. The raw JSON of Dani, Rina, S1, A1, and Z were compared: a viewer without the extended fields gets `detail: null`, and no key `type`, `description`, `requester`, `target_at`, or `status` exists in any entry. The wire shape is the same for every role.
- API4 Resource consumption: found F1 and F4 (low, accepted). Window at most 62 days (schema), at most 2 001 candidate rows read (`LIMIT`), the history lookups measured at 10 to 12 ms for 10 000 tickets (F1), the staff list at a ceiling of 1 000 with a logged warning when it is reached (CODE review r1 F1), the 60 s request timeout stays, the global rate limiter applies.
- API9 Inventory: found, for the records position: the two endpoints are in `api.md`; the Postman collection and `apps/api/docs/ERROR_HANDLING.md` (the two new codes) belong to `ARC` (T24, outside the BE paths).
- API10 Third-party APIs: n/a: no outbound call.

## Abuse-case walk

Both endpoints are GET reads, so questions 1, 2, 5, 6, and 7 do not apply (no body, no effect, no posted record, no file, no CSV).

| Endpoint | 3 low-priv | 4 other scope |
|---|---|---|
| `GET /entries` | ok: a session with no role key is 403, and the IT-only `type` filter and the Requester-only `mine` filter are 403 for the other roles (S14 n/a) | ok: another person's ticket shows five fields only, with `detail: null` and `can_open: false` (S05, AB1) |
| `GET /it-staff` | ok: 403 without a role key | ok: id and name only (AB7) |
