# Security review: ticket-target-start (BE, tasks T7 to T11)

Date: 2026-12-18 · Reviewer: claude:sonnet (BE Mikael, self-review of position BE) · Contract SHA: `f4afcd4` · Fork SHA: `f423ea7` · Reviewed commits: `93ea647`, `72dd5b1`, `fb65211`, `8444d03`, `0b960d3` (`git diff f423ea7..0b960d3 -- apps/api`).

Scope: apps/api (`ticket/ticket.service.ts`, `ticket/ticket.utils.ts`, `it-calendar/it-calendar.service.ts`, `it-calendar/it-calendar.utils.ts`; tests under `src/test/ticket/`, `src/test/it-calendar/`, `src/test/migration/ticket-planned-start.migration.test.ts`)
Skill: backend-security-review
Findings: F1 (medium, should fix, fixed in `00772c5`): an unhandled 500 for a `start_at` at the end of the year 9999 on the target suggestion. F2 (low, should fix, fixed in `e74023e`): the activity log text of a change of priority named only the priority when only the start changed. No high finding.
Remediation: applied in the continuation launch. F1 (`00772c5`): `suggestTarget` refuses an anchor whose 400-day holiday window cannot be read with 422 on `start_at` ("Waktu mulai tidak valid") before the holiday read. F2 (`e74023e`): the service returns `priorityChanged` and `scheduleChanged`, and `changePriorityHandler` writes "Ubah prioritas", "Ubah jadwal", or "Ubah prioritas dan jadwal". ARC allowed the edit of the controller.
Re-review: done in the continuation launch, see the section Re-review. The scan `bun run check:security` is run by the orchestrator (O7) on the final commit.

Status: PASS

`Status: PASS` follows the rule of the skill: no 🔴 finding remains. F1 and F2 are 🟡 and are fixed.

## Routes reviewed

7 routes are in scope (6 of the ticket module and 1 of the IT work calendar). Four changed behavior; the others only map the new column:

| Route | Key | Change |
|---|---|---|
| `POST /api/app/tickets/:number/assign` | `ticket:assign` | stores `planned_start_at`, new field rules, history keys |
| `POST /api/app/tickets/:number/reassign` | `ticket:assign` | optional start, `change_start` check, history keys |
| `POST /api/app/tickets/:number/change-priority` | `ticket:assign` | optional start, `change_start` check, history keys |
| `GET /api/app/tickets/:number/target-suggestion` | `ticket:assign` | anchor `start_at`, holiday window from the anchor day |
| `GET /api/app/tickets/:number` and `/assignments` | read keys | return `planned_start_at` (mapper only) |
| `GET /api/app/it-calendar/entries` | calendar keys | the scheduled bar start uses the planned start |

No route is new, removed, or regated. `ticket.route.ts` and `it-calendar.route.ts` are unchanged. Each of the three write routes keeps `requirePerm` → `validate("param")` → `validate("json")` → handler, and the controller keeps `logActivity`.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| BR25, AC77, AC78 | `ticket.assign.service.test.ts` "AC77", `ticket.route.test.ts` "AC77: assign succeeds for a %s ticket", the 422 table "AC78" |
| BR26, AC79 to AC81 | `ticket.assign.service.test.ts` "AC79", "AC80", "AC81", "BR26"; route "AC80", "AC81" |
| BR27 | "AC79" (status stays `new`); `ticket.read.service.test.ts` "AC85, BR27" |
| BR28, AC82, AC83 | `ticket.suggestion.service.test.ts` "planned start as the anchor" (AC82, AC83, project and procurement) |
| BR29 (BE part), AC84, AC85, AC91 | `it-calendar.service.test.ts` "the planned start" (AC84, AC85, AC91), `it-calendar.utils.test.ts` |
| BR30, AC86, AC87 | `ticket.reassign.service.test.ts`, `ticket.reprioritize.service.test.ts`, route "AC87" |
| BR31 | web part (proposal sequence). The BE part is the echoed anchor: suggestion tests "echoes the start" |
| BR32, AC92, AB19, AB20 | history keys in the three service files; "AC92" races; route "AB19"; reprioritize "AB20" |
| BR33, AC90 | `reply.post.service.test.ts` "AC90, BR33" (characterization: no code changed) |
| BR34, AC91 | `ticket.read.service.test.ts` "BR34"; queue "BR34"; calendar "AC91, BR34" |
| BR35 | calendar "AC85, BR35"; utils "BR35" |
| Q10 | reassign and reprioritize "Q10"; migration test "accepts an in_progress ticket whose finish is before the planned start" |
| AB21 | `it-calendar.service.test.ts` "AB21" |
| N8 (CHECKs) | `ticket-planned-start.migration.test.ts` (9 cases) |

No rule of BR25 to BR35 that touches the BE lacks a test. BR31 and the web side of BR29 belong to the FE track.

## Findings

### 🟡 Should fix

1. **F1 — `apps/api/src/modules/application/ticket/internal/holiday-window.shared.ts:16`, called from `ticket.service.ts` `suggestTarget` — a crafted `start_at` gives an unhandled 500 (E04, A10, S22)**
   Risk: an IT Admin (or a stolen admin session) sends `GET /tickets/:n/target-suggestion?priority=high&start_at=9999-12-31T23:59:59Z`. The Jakarta day of the anchor is `10000-01-01`. `loadHolidayDates` builds `new Date("10000-01-01T00:00:00.000Z")`, an Invalid Date, and Prisma throws `PrismaClientValidationError`. `errorHandler` logs "Unhandled Exception" and answers the generic body `INTERNAL_SERVER_ERROR` with status 500 (read in `middleware/error.handler.ts`). No data leaks and no state changes, but a client error becomes a server error and an alert, and the call is cheap to repeat.
   Evidence (probe, read only, `/tmp/target-start/probe-holiday.test.ts`): `2027-01-11T00:00:00Z` → OK; `9999-12-31T00:00:00Z` → OK; `9999-12-31T23:59:59Z` → `PrismaClientValidationError` on `db.holiday.findMany()`. The pure probe (`/tmp/target-start/probe-dates.ts`) shows the same Invalid Date for the window start. `zDateTime` accepts any four-digit year, so the schema does not stop it.
   Fix (BE only, no contract change): in `suggestTarget`, before the Promise.all, refuse an anchor whose Jakarta day is after `9998-12-31` with `fieldRefused("start_at", "Waktu mulai tidak valid.")` (422). Add one test in `ticket.suggestion.service.test.ts`: `start_at` `9999-12-31T23:59:59Z` gives 422 on `start_at`, and `9999-12-31T00:00:00Z` stays 200. Alternative for ARC: bound `start_at` in `QueryTicketTargetSuggestionSchema`. The service guard is enough and keeps the contract.
   The write routes are not affected: the finish must be later than the start, and `zDateTime` cannot name a finish after the year 9999, so an assign with such a start gives 422 on `target_at`.

2. **F2 — `apps/api/src/modules/application/ticket/ticket.controller.ts:119` — the activity log of change-priority names only the priority (A09, S02)**
   Risk: a request that changes only the start writes "Ubah prioritas tiket TKT-n". An auditor who reads the activity log cannot see that a schedule changed. The history row (`reprioritized` with the start keys) holds the facts, so no data is lost. Low severity.
   Fix: build the text from the fields of the request: "Ubah jadwal tiket TKT-n" when only `start_mode` or `target_at` is present, and keep "Ubah prioritas tiket TKT-n" otherwise. The controller is outside the BE write list of this plan (`Must not write`: anything not listed), so ARC decides who applies it. Both texts contain only the ticket number: no user value reaches the log (S26).

## Remediation

- **F1: fixed in `00772c5`.** The guard `holidayWindowReadable` in `ticket.service.ts` refuses an anchor whose Jakarta day plus 400 days is after 9999-12-31, and answers 422 `VALIDATION_ERROR` on `start_at`. The guard runs before the holiday read. The contract is unchanged. Tests: service "F1" (the error is a `ValidationError` on `start_at`, and `holiday.findMany` is not called); route "F1" (422 on `start_at`, not 500). RED: the service test failed with `PrismaClientValidationError` (Invalid Date) before the fix.
- **F2: fixed in `e74023e`.** `changeTicketPriority` returns `priorityChanged` and `scheduleChanged`. The controller writes "Ubah prioritas tiket TKT-n", "Ubah jadwal tiket TKT-n", or "Ubah prioritas dan jadwal tiket TKT-n". Test: route "F2" (three requests, three texts). RED: the test received "Ubah prioritas" three times before the fix.

## Re-review

Commands run on `e74023e` (the fixes are `00772c5` and `e74023e`):

- `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`: exit 0 (conventions 0 error, 0 warn; arch 22 pass, 0 fail; typecheck clean).
- `bun run --cwd apps/api test src/test/ticket/ src/test/it-calendar/`: 1946 pass, 0 fail, exit 0.
- `bun run --cwd apps/api test:migration`: 189 pass, 0 fail, exit 0.
- `bun run check:parity`: 0 error, 0 warn, exit 0.

Result: F1 and F2 are closed. No new finding. The checklist walk of the first review:

- **Authorization (S01, S05):** all three write routes and the suggestion keep `requirePerm(ticket:assign)`. A Requester gets 403 on all four with valid targets, and the dates and the history stay (route "AB19"). 401 on all four with a start in the request (route "401 on assign, reassign, change-priority, and the suggestion"). The actor comes from the session (`sessionSub`, `sessionActor`), never from the body (S10). `change_start` has the grant `ticket:assign` with relation `all`, as `change_target` does; a Requester and a worker never get it in `allowed_actions` (utils test "AB19").
- **SQL (D04, D05, D09):** the only changed SQL is `candidateQuery`: one new column `t.planned_start_at` and `COALESCE(candidate.planned_start_at, candidate.assigned_at)`. It is a tagged template with no interpolated value. No new loop and no `await` in a loop. The suggestion path swaps an inline holiday read for `loadHolidayDates`, one bounded read (`take: 400`).
- **Input (H02, H03, S06):** unchanged shared schemas. `planned_start_at` and `start_at` pass `zDateTime` (offset required, real calendar date). The pairing rule refuses `now` with a time, a time without a mode, and `null`. Route tests cover each. The gap is the year range (F1).
- **Data exposure (H04, E04, S03):** `planned_start_at` joins the detail and the queue item through the mapper. The detail is visible to the Requester of the ticket, the assignee, and the read-all holder, as the target is (BR29). The calendar entry gains no field (AB21: the entry keys are the same eight keys, and the response holds no `planned_start_at`). The refusal messages are fixed Indonesian strings with no internal text.
- **Fraud and integrity (S10, S11, S13, S14, D12, D13, D14, T07):** the server computes the start for `now` (the request `now`, read once) and the actor, the status, and the version. No idempotency key is needed: the actions create no document, and a replay carries the old version and gets 409 (assignment flow.md → Idempotency). Every write is one locked transaction with a version check before any field rule (assign test "the version check wins over a bad start"; reprioritize test "AB20"). The two CHECKs `tickets_planned_start_assigned` and `tickets_planned_start_order` back the service rules (migration test). The history stays append-only; the start keys record old and new values (S17). Race tests: "AC92" for reassign and change priority at a held lock.
- **Configuration (S04, S07, S08):** no variable, no dependency, no CORS change. `bun audit` is not needed.
- **Jobs and integrations (J04, J06, C04):** none touched. The wait shift (`reply.service.ts`) is unchanged and moves only the finish (test "AC90").
- **Organization scope (S09):** no organization boundary is added.
- **Resource limits (S22):** the suggestion read stays at most 400 holiday rows. The calendar cap and the number of queries are unchanged.

### Abuse-case walk (changed paths)

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| POST assign | ok: the stored start is the request `now` or a checked future time; no actor, status, or version field is read | ok: the same body twice gives one effect and one 409 (tests "AC50", "AC92") | ok: 403 for a Requester (AB19) | n/a: an IT Admin action on all rows by design (BR2) | ok: a start or a finish in the past gives 422; a finish at or before the start gives 422 (AC80, AC81) | n/a: no posted record; a started ticket gives 409 for a start change (AC87) | n/a |
| POST reassign | ok: an unknown key gives 422; a start on a started ticket gives 409 | ok: a replay carries the old version and gets 409 | ok: 403 | n/a | ok: same field rules | ok: `in_progress` and later give 409 for a start (AC87); a reject or a reopen never unlocks it (BR30) | n/a |
| POST change-priority | ok: `planned_start_at: null` gives 422 | ok: the stored start sent again writes nothing and keeps the version | ok: 403 | n/a | ok: same field rules | ok: 409 after work begins | n/a |
| GET target-suggestion | n/a: a read; the anchor is the caller's own input and the echo is the same instant in UTC | ok: read only | ok: 403 for a Requester | n/a | ok (was F1, fixed in `00772c5`): a start at the end of the year 9999 gives 422 | n/a | n/a |
| GET it-calendar/entries | n/a | ok: read only | ok: the viewer rules are unchanged (AB21) | ok: a Requester gets `can_open: false` and `detail: null` on another person's bar | n/a | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. No create path changed; every change carries the ticket version (S5 flow.md → Idempotency).
- Race conditions: not found. One locked transaction per write with a version check; "AC92" and "AB20" prove one winner and one history row.
- N+1: not found. No loop over rows; the suggestion reads the holiday window once.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed; the gates and the 401, 403 tests are listed above. Tenant isolation: n/a (S09).
- A02 Misconfiguration / API8: not found. No config, CORS, or header change.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a.
- A05 Injection: not found. One tagged SQL template; no value from input is interpolated.
- A06 Insecure design / API6: not found. The abuse-case walk above is complete; the Q10 case (a finish before the planned start after work begins) is a user decision, recorded in ADR 0024.
- A07 Authentication / API2: n/a. No auth code changed.
- A08 Data integrity: not found. Two CHECKs back the field rules; the history records the start; the activity log keeps one row for each mutation (F2 is about its wording only).
- A09 Logging and alerting: found, low (F2): the text of the change-priority activity log. No secret or user value in any log.
- A10 Exceptional conditions: found, medium (F1): an unhandled 500 for a start at the end of the year 9999.
- API3 Object properties: not found. `planned_start_at` is an intended response field; no internal field is added.
- API4 Resource consumption: not found. The holiday read stays at 400 rows; the calendar cap is unchanged. F1 costs one cheap failing call.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a. No outbound call.

## Tests run for this review

- `bun run --cwd apps/api typecheck`: exit 0 on `0b960d3`.
- `bun run --cwd apps/api test src/test/ticket/ src/test/it-calendar/`: 1943 pass, 0 fail, exit 0 on `0b960d3`.
- `bun run --cwd apps/api test:migration`: 189 pass, 0 fail (run on `72dd5b1`; no migration or schema file changed after it).
- `bun run --cwd apps/api check:conventions`: 0 error, 0 warn on `0b960d3`.
- `bun run --cwd apps/api check:arch`: 22 pass, 0 fail on `0b960d3`.
- Mutation checks (L009): ignoring `start_at` in `suggestTarget` failed 7 tests; dropping the `change_start` check in `reassignTicket` failed the route test "AC87"; reverting only the SQL `bar_start` failed the calendar test "N5". Each change was restored before the commit.
