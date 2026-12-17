# QA: target default order

Date: 2026-12-17 · Branch: `feature/target-default-order` · Plan: [2026-12-17-target-default-order](../plans/2026-12-17-target-default-order.md)
Modules: [ticket/assignment](../modules/ticket/assignment/README.md)
Head commit: code `1bdb462`, review fix `5561fcd`; the QA report commit is the branch head · Team mode: team · QA holder: Mikael
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-17

## Environment

- API: `app.request()` route tests, no network port · Web: not in scope · Database: `ticketing_tgt_be_test`, `REDIS_DB` 8 (never the production database)
- Accounts per role: IT Admin `admin`, `is_system` account `z`, Requester `rina`, IT Staff `staff`, key-only `reader` and `manager` (session fixtures, no password)
- Tools: `bun test --serial` (API), `bun test` (shared)

## Black box

Each case is a route test through `app.request()`. The test file is `apps/api/src/test/ticket/target-default/target-default.route.test.ts`; the Evidence column gives the exact test title.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC72 | negative | PUT 100, 48, 24 as IT Admin | 422, a message on `high_hours` and one on `medium_hours`, rows stay 8, 24, 48, no activity row | as expected | PASS | "AC72: 422 with a detail on high_hours and one on medium_hours for 100, 48, 24, and nothing changes" |
| BB2 | AC73 | negative | PUT 30, 24, 48 and PUT 8, 60, 48 | 422, only the broken pair is named, rows unchanged | as expected | PASS | "AC73: 422 for %s names only that pair, and nothing changes" (2 cases: high above medium, medium above low) |
| BB3 | AC74 | boundary | PUT 24, 24, 24 | 200, rows stored | as expected | PASS | "AC74: equal values are accepted" |
| BB4 | AC75 | main, permission | PUT 6, 24, 720; PUT a broken order without a token and as Requester | 200; 401; 403 (not 422) | as expected | PASS | "AC75: a valid order is accepted, and a broken order gives 401 without a token and 403 for a Requester" |
| BB5 | AC76 | data | Rows hold 100, 48, 24 (direct write); GET; PUT the same; PUT 8, 24, 48 | GET 200 with the stored values; 422; 200 and the valid rows | as expected | PASS | "AC76: a stored broken order (a save before BR24) is read as stored, and one valid save repairs it" |
| BB6 | AC29 | boundary | PUT 1, 720, 720 | 200 (limits 1 and 720 still pass) | as expected | PASS | "AC29: 1 and 720 hours are accepted" |
| BB7 | AC29 | negative | PUT 0, 721, 1.5, -1, "8", a missing key, an extra key | 422, rows unchanged | as expected | PASS | "422: %s, and nothing changes" (7 cases) |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR24 | `packages/shared/src/ticket/target-default/target-default.schema.ts` `superRefine`, high vs medium | `high > medium` adds an issue on `high_hours`; `high <= medium` adds none | `packages/shared/src/ticket/target-default/target-default.schema.test.ts` → "AC72: refuses a broken order with one message on each field that is too big (BR24)", "AC73: names only the broken pair", "AC74: accepts equal values and a valid order" | PASS | |
| WB2 | BR24 | same file, medium vs low | `medium > low` adds an issue on `medium_hours`; equal adds none | `packages/shared/src/ticket/target-default/target-default.schema.test.ts` → "AC72: refuses a broken order with one message on each field that is too big (BR24)", "AC73: names only the broken pair", "AC74: accepts equal values and a valid order" | PASS | |
| WB3 | BR24, A12 | same file, `valid(...)` guard | a pair with an out-of-range, fractional, or non-number value gets no order issue (Zod 4 runs `superRefine` after a field error) | the same schema test file → "refuses 0, 721, a fraction, text, and null in each field (A12)", "a range error on one field gives no order message" | PASS | Found in the first GREEN run: the guard was missing and duplicate issues showed |
| WB4 | BR24 | `target-default.route.ts` `validate("json", RequestTargetDefaultSchema)` | the route validator runs the schema before the service. The service has no second path | `target-default.route.test.ts` → "AC72: 422 with a detail on high_hours and one on medium_hours for 100, 48, 24, and nothing changes", "AC73: 422 for %s names only that pair, and nothing changes", "AC74: equal values are accepted", "AC75: a valid order is accepted, and a broken order gives 401 without a token and 403 for a Requester", "AC76: a stored broken order (a save before BR24) is read as stored, and one valid save repairs it" | PASS | No service change: the PUT carries all three values |
| WB5 | A14 | `target-default.service.ts` `getTargetDefaults`, `ticket.service.ts:406` | GET returns stored values with no order check; the proposal reads one priority by `findUnique` | `target-default.route.test.ts` → "AC76: a stored broken order (a save before BR24) is read as stored, and one valid save repairs it" | PASS | No data migration |

## Security review

The change adds a validation rule on an existing endpoint. It adds no route, no permission key, no query, and no new input field.
`bun run check:security` on the branch: PASS, 7 changed files, 0 security scopes. No evidence file is required.

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | none (0 security scopes) | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna` effort medium, see the review records `docs/reviews/2026-12-17-target-default-order-*.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | WB3 | The first version of the order check ran on a field that already failed its range check and added a second issue on that field | BE | fixed before the first commit of the schema |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-17 (given in the orchestrator session).
