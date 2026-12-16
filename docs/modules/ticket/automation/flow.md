# Ticket waiting automation — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Base flows: [`../flow.md`](../flow.md) (S2), [`../assignment/flow.md`](../assignment/flow.md) (S5), `../work/flow.md` (S6), `../../notification/flow.md` (S9). Decision records: ADR 0013 (write shape), ADR 0015 (working time), ADR 0016 (worker, `addWorkingDays`), ADR 0017 (holidays), ADR 0018 (notification write), [ADR 0021](../../../architecture/0021-ticket-waiting-automation.md).

S10 adds one action to the validator (T15), one job (reminder, drop, release adoption), one clock helper, and branches in three writers of other slices (S6 T9, S6 T10, S5 change priority).

## Status lifecycle

```mermaid
stateDiagram-v2
    in_progress --> waiting_requester: request info, T9 (S6; sets the moments)
    waiting_requester --> waiting_requester: priority drop, T11 (system job)
    waiting_requester --> in_progress: answer, T10 (S6; clears the moments)
    waiting_requester --> closed: close without response, T15 (worker or IT Admin, after the close moment)
    closed --> [*]
```

| Action | Code | From | To | Who (actor kind) | Guard | Side effects | Status |
|---|---|---|---|---|---|---|---|
| priority drop | T11 | `waiting_requester`, priority `high` or `medium` | same | system (job) | `next_priority_drop_at` ≤ now; the row still matches the selected drop moment and priority | priority one level down; next moments or null; `wait_priority_dropped` true; version +1; one `priority_dropped` change with a null actor; notices to the Requester, the assignee, every IT Admin | planned |
| reminder | – | `waiting_requester` | same | system (job) | `priority_reminder_at` ≤ now < `next_priority_drop_at` | one `priority_reminder` notice to the Requester; no ticket write | planned |
| close without response | T15 | `waiting_requester`, assigned | `closed` | worker, it_admin | the version matches; now ≥ `no_response_close_at` | `waiting_since`, the moments, and the flag cleared; version +1; one `closed_no_response` change with the reason; notices (BR16); activity log `UPDATE` | planned |

## Validator

One new row in the S6 table. The drop has no row: no person calls it, and the job guards it in SQL.

| Action | From status | Assignment | To | Actor kind | Added by |
|---|---|---|---|---|---|
| close_without_response | `waiting_requester` | assigned | `closed` | worker, it_admin | S10 |

`allowed_actions` holds `close_without_response` for a `waiting_requester` ticket when the viewer is a worker or an IT Admin, also before the close moment. The web disables it while `no_response_close_open` is false (ui.md). The time guard is not in the table; the service checks it after the validator.

## Order of checks inside the close service

| Order | Check | Code |
|---|---|---|
| 1 | The ticket exists in the scope of the viewer (IT Staff: assignee; IT Admin: any) | 404 `TICKET_NOT_FOUND` |
| 2 | The request version equals the stored version | 409 `STALE_VERSION` |
| 3 | The validator allows `close_without_response` for `(status, assigned)` and the kinds | 409 `INVALID_STATUS_TRANSITION` |
| 4 | `no_response_close_at` is set and `now` ≥ it | 409 `RESPONSE_WAIT_ACTIVE` |
| 5 | The write | 200 |

A waiting ticket without a close moment (a ticket that waits at the release, before the first job run) gives 409 `RESPONSE_WAIT_ACTIVE` at step 4. The checks run again after the row lock (S6 rule).

## Write shape (T15)

One transaction of the shape of ADR 0013 decision 2: lock the ticket row (`SELECT ... FOR UPDATE`), run the checks, then one `UPDATE` sets the status `closed`, `waiting_since` null, the three moments null, `wait_priority_dropped` false, and `version + 1`. Insert one change row, then the notifications (ADR 0018), then commit. The activity log comes after the commit (R002, R011).

## History rows

| `type` | `actor_id` | `before` | `after` |
|---|---|---|---|
| `priority_dropped` | null (Sistem) | `{ "priority": "high" }` | `{ "priority": "medium", "next_priority_drop_at": <ISO or null> }` |
| `closed_no_response` | the person | `{ "status": "waiting_requester" }` | `{ "status": "closed", "reason": "<text>" }` |

The reason is plain text, stored as typed (BR14). The detail reads `close_reason` from the latest `closed_no_response` row in the same query as the S5 `reject_reason`.

## Branches in the writers of other slices

| Writer | Branch | Holiday read | Rule |
|---|---|---|---|
| S6 T9 request info | The same `UPDATE` sets `no_response_close_at` = `addWorkingDays(now, 5)`. When the priority is `high` or `medium`, it also sets `priority_reminder_at` = `addWorkingDays(now, 4)` and `next_priority_drop_at` = `addWorkingDays(now, 5)`. `wait_priority_dropped` = false | yes, one bounded read before the lock | BR2, BR3, BR13 |
| S6 T10 answer (inside the reply post) | The locked read takes `wait_priority_dropped`. The same `UPDATE` clears the three moments and the flag. The notification event gets `priority_dropped_in_wait` = the flag | no | BR9, BR12 |
| S5 change priority, and S5 reassign with a priority, while `waiting_requester` | New `low`: clear the reminder and the drop moments. Old `low` and new `high` or `medium`: set them from `now` (+4, +5). Otherwise keep. The close moment and the flag are kept | yes, only for the rise from `low` | BR11 |
| S9 recipient resolver, event 8 "Requester replied" | When `priority_dropped_in_wait` is true, add every IT Admin (audience `it_admin`) to the assignee | – | BR12 |
| S9 recipient resolver, new events | `priority_reminder`: the Requester. `priority_dropped`: the Requester, the assignee, every IT Admin. `ticket_closed_no_response`: the Requester; the assignee when the actor is an IT Admin. The actor is removed (S9 BR2); the job has no actor | – | BR4, BR7, BR16 |

The holiday read is the one of ADR 0017: the dates of a bounded window from the date of `now` (400 days) in one query, built into a set, and passed as `workingDayPredicate(holidays)`.

## Waiting job

| Item | Decision |
|---|---|
| Queue and schedule | Queue `QUEUES.ticketWaiting`. BullMQ Job Scheduler with the fixed id `ticket-waiting-automation`, pattern `*/5 * * * *`, `tz` `Asia/Jakarta` (BR20, J09). Registered in `src/worker.ts` |
| Lock | Redis `SET NX` with a TTL, released in `finally` (the S9 target job pattern). A run that does not get the lock ends at once |
| `now` | `businessNow()` once at the start of the run, passed to each step. A test passes a fixed value |
| Holiday set | One bounded read: the dates from the earliest base date of the run (the oldest drop moment or the run date) to the run date + 400 days. One set for the run |
| Steps | 1. Release adoption. 2. Drops. 3. Reminders. In this order, so a reminder whose drop is due is never sent (A1) |
| Batch | At most 500 tickets per step and run (S22). The rest waits for the next run |
| Idempotency | The guarded `UPDATE` drops a row once. The unique `(recipient_id, dedupe_key)` writes a notice once (BR8, J03). The lock only saves work |
| Failure | A failed step rolls back its own transaction and logs with winston. The next run retries. BullMQ attempts: the S9 default |

### Step 1 — release adoption (BR21)

Select the tickets with `status = 'waiting_requester'` and `no_response_close_at IS NULL` (at most 500). Compute the moments from `now` in TypeScript: the close moment for every priority, the reminder and the drop moments for `high` and `medium`. Write them in one `UPDATE ... FROM unnest(...)` with the guard `status = 'waiting_requester' AND no_response_close_at IS NULL`. No version change, no history row, no notice. After the first run following the release, this step finds no row, because every T9 sets the close moment.

### Step 2 — drops (BR5 to BR8)

```mermaid
sequenceDiagram
    participant J as Waiting job
    participant DB as PostgreSQL
    J->>DB: SELECT number, priority, next_priority_drop_at WHERE status = waiting_requester AND priority IN (high, medium) AND next_priority_drop_at <= now ORDER BY next_priority_drop_at LIMIT 500
    J->>J: compute per row: new priority, next moments (addWorkingDays from the old drop moment) or null
    J->>DB: BEGIN
    J->>DB: UPDATE tickets FROM unnest(values) SET priority, moments, wait_priority_dropped = true, version + 1 WHERE status = waiting_requester AND next_priority_drop_at = old moment AND priority = old priority RETURNING number, version, requester_id, assignee_id
    J->>DB: INSERT ticket_changes (one per returned row, actor null)
    J->>DB: INSERT notifications ... ON CONFLICT (recipient_id, dedupe_key) DO NOTHING
    J->>DB: COMMIT
```

- The guard of the `UPDATE` makes the race with the answer safe. When the answer commits first, the row no longer matches, and the row is not returned (BR9, AB7). PostgreSQL rechecks the `WHERE` of an `UPDATE` on a row that a concurrent transaction changed (READ COMMITTED).
- The next moments count from the old drop moment, not from `now` (FRM §XV SQL; A1). After a long outage the next run can drop again.
- `dedupe_key` of a drop notice: `priority_dropped:<number>:v<version>` (the S9 form `<type>:<number>:v<version>`).
- No statement runs per row inside a loop (D09). The service builds the values in memory, then runs three statements.

### Step 3 — reminders (BR4)

One `INSERT ... SELECT` into `notifications`: the tickets with `status = 'waiting_requester'`, `priority_reminder_at <= now`, and `next_priority_drop_at > now`, recipient `requester_id`, type `priority_reminder`, audience `requester`, `dedupe_key` `priority_reminder:<number>:r<priority_reminder_at epoch ms>`, `ON CONFLICT DO NOTHING`. No ticket write. The reminder moment stays until the drop moves it, and the key stops a second notice.

## Business clock

| Item | Decision |
|---|---|
| Helper | `src/lib/clock.ts` → `businessNow(): Date`. It returns the real time plus the offset fixed at the start of the process |
| Offset | `TEST_CLOCK_AT` (an ISO 8601 instant) − the real time at the first read of the module. Empty value: offset 0 |
| Guard | `env.ts`: `DEPLOYMENT_STAGE` is one of `local`, `test`, `production`. With `NODE_ENV=production` it has no default, so a missing value stops the start. `TEST_CLOCK_AT` set with the stage `production` throws at the start, in the API and in the worker (BR22, AB6) |
| Readers | Every ticket service and ticket job that takes `now` as an argument uses `businessNow()` as the default: S5 (assign, reassign, change priority, proposal), S6 (all actions, the mark, the open flags), S8 (`jakartaToday` callers), S9 (target job), S10 (job, T15) |
| Not readers | Sessions, PASETO, refresh cookies, rate limits, attachment links, notification seen and read times, `created_at` defaults of the database |
| Log | The start logs one warning line with the offset when it is not 0, so a test server shows it in its log |

On the test server the history and the bell show the database time of each row, not the test time. QA reads the moments in the detail.

## Web flow

| Case | Decision |
|---|---|
| 409 `RESPONSE_WAIT_ACTIVE` | The toast of ui.md → Forms names the close moment; the dialog closes; the detail and the lists reload |
| Other 409 on the close | The S6 toast and a reload |
| After the close | Invalidate the detail, the thread, the history, "Antrean Saya", "Penugasan Tiket", and "Tiket Saya" |
| Disabled close actions | From `no_response_close_open` and `close_open` only. The web compares no time (BR24) |
| History actor | `actor` null shows "Sistem" |

## Jobs and cross-module calls

| Name | Kind | Detail | Status |
|---|---|---|---|
| Waiting job | BullMQ Job Scheduler | Above. Its processor lives in the ticket module (`modules/application/ticket/`), registered in `src/worker.ts` | planned |
| Working time | `src/lib/working-time.ts` | Reuses `addWorkingDays` (ADR 0016) and `workingDayPredicate` (ADR 0017). No new function | planned |
| Notifications | S9 writer `notifyTicketEvent(tx, event)` | Three new events and one branch of event 8. The job passes no actor | planned |
| Business clock | `src/lib/clock.ts` | New helper; every ticket `now` default | planned |
