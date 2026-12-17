# QA: target-missed-recipients

Date: 2026-12-18 · Branch: `bugfix/target-missed-recipients` · Plan: [2026-12-18-target-missed-recipients](../plans/2026-12-18-target-missed-recipients.md)
Modules: [notification](../modules/notification/README.md), [ticket/dashboard](../modules/ticket/dashboard/README.md)
Head commit: `f5f12f3` · Team mode: team · QA holder: Mikael
Result: PENDING (the user signs; the black box runs through the tests of the job, which has no screen) · Sign-off: pending

## Environment

- API: no server (the target job has no route; the tests call the service) · Web: none · Database: `ticketing_d1_be_test`, Redis `REDIS_DB` 5
- Accounts: the fixture cast of `notification.fixture.ts` (Rina requester; A1, A2, A3 IT Admin; S1, S2 IT Staff); one extra IT Admin created inside the test
- Tools: `bun run --cwd apps/api test` (serial, real Postgres and Redis)

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC15 | main | `in_progress` ticket, assignee S1, target in the past; run the job | S1, A1, A2, A3 get one row each (4) | 4 rows, audiences `assignee` and `it_admin` | PASS | `target-missed.service.test.ts` → "AC15: ..." |
| BB2 | AC42 | main | After AC15, reassign to S2 with the same target; run | S2 gets one row; S1, A1, A2, A3 get none new (1 written) | 1 row for S2 with audience `assignee`; total 5 | PASS | "AC42: a reassign with the same target ..." |
| BB3 | AC42 | boundary | Reassign back to S1; run | Nothing written | 0 written, total 5 | PASS | same test |
| BB4 | AC43 | main | After AC15, create a person with the IT Admin keys; run | The person gets no row; 0 written | 0 written, 0 rows for the person | PASS | "AC43: a person who becomes an IT Admin ..." |
| BB5 | AC43 | boundary | Then move the target of TKT-7 to a later value and run when that value has passed | The person gets one row with the new key (5 written) | 5 written, key `target_missed:<n>:t<new epoch>` | PASS | same test |
| BB6 | AC43 | main | After AC15, add the IT Admin, then reassign to S2; run | S2 gets one row; the new admin gets none | 1 written, 0 for the admin | PASS | "AC43: the new assignee still gets a row ..." |
| BB7 | AC16, AC26 | negative | Run twice, and run twice in parallel | No second row | 0 written on the second run; 4 rows after the parallel pair | PASS | existing cases, green |
| BB8 | dashboard AC27 | main | Ticket first assigned 1 Feb 10:00, first response 12:00, status `rejected`; read the card at 10 Feb 10:00 | 120 minutes from 1 ticket ("2 jam") | `average_minutes` 120, `ticket_count` 1 | PASS | `dashboard.first-response.service.test.ts` → "AC27: ..." |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR8, AC43 | `target-missed.service.ts:32-38` | IT Admin branch: `NOT EXISTS` a `target_missed` row with this key. True on the first run, false later | `target-missed.service.test.ts` → "AC43: a person who becomes an IT Admin ..." | PASS | RED before the fix: `toBe(0)` received 1 |
| WB2 | BR5, BR8, AC42 | `target-missed.service.ts:30` | Assignee branch has no guard: a new assignee gets a row; the old key conflicts | "AC42: a reassign with the same target ..." | PASS | Mutation: the branch set to `WHERE false` fails AC42 and 10 more cases (L009) |
| WB3 | BR3 | `target-missed.service.ts:33` | `p.id <> t.assignee_id`: an assignee who is an IT Admin gets one row | "BR3: an assignee who is an IT Admin ..." | PASS | unchanged |
| WB4 | BR8, BR26 | `target-missed.service.ts:42` | `target_at < now`; equal is not late | "a target equal to `now` is not late ..." | PASS | unchanged; `flow.md` now says `<` |
| WB5 | BR7 | `target-missed.service.ts:43` | `ON CONFLICT (recipient_id, dedupe_key) DO NOTHING` | "AC16 ..." and "AC26 and AB5 ..." | PASS | unchanged |
| WB6 | BR9, AC19 | `target-missed.service.ts:37` | A new `target_at` gives a new key, so the guard is false again | "AC19: a new target value that passes ..." | PASS | the full set is written for the new target |
| WB7 | BR8 | `target-missed.worker.ts:20` | The Redis lock serializes runs; the guard relies on it | none new (F1 of review r1, accepted) | PASS | the limit is in `flow.md` |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-18-target-missed-recipients-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna`, round 1, verdict CHANGES REQUESTED (2: one rejected with evidence, one accepted as a documented limit), record `docs/reviews/2026-12-18-target-missed-recipients-code-r1.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | WB7, review r1 F1 | The guard reads the statement snapshot, so two overlapping runs could write the set of their moment. The worker lock prevents overlap | BE | accepted; documented in `flow.md` |
| Q2 | low | WB1, review r1 F2 | The retention job (90 days) can delete the rows of a target that is still late; the next run then writes the current IT Admin set again. A persistent first-run mark needs a column or a table | ARC | open follow-up for the user (schema change) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: pending (the user signs).
