# Ticket work and close — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Base flows: [`../flow.md`](../flow.md) (S2), [`../reply/flow.md`](../reply/flow.md) (S3), [`../assignment/flow.md`](../assignment/flow.md) (S5). Decision records: ADR 0013 (write shape, history, version), ADR 0014 (storage), ADR 0015 (working time, validator key), [ADR 0016](../../../architecture/0016-ticket-work-and-close.md) (worker check, thread kinds, grace period, mark).

S6 adds six actions to the one validator and to the one write shape of S2. Three of them post text and files through the S3 post flow. It adds no queue, no job, and no call to another feature's service.

## Status lifecycle

```mermaid
stateDiagram-v2
    new_assigned --> in_progress: start, T7 (worker)
    in_progress --> waiting_requester: request info, T9 (worker)
    waiting_requester --> in_progress: answer, T10 (Requester reply)
    in_progress --> resolved: resolve, T12 (worker)
    resolved --> in_progress: still broken, T13 (Requester)
    resolved --> closed: close, T14 (worker or IT Admin, after the grace period)
    closed --> [*]
```

`new_assigned` comes from S5. T11 and T15 are S10. A reply in `new`, `in_progress`, or `waiting_requester` keeps the status, except the answer (T10).

| Action | Code | From | To | Who (actor kind) | Guard | Side effects | Status |
|---|---|---|---|---|---|---|---|
| start | T7 | `new`, assigned | `in_progress` | worker | the version matches | one `started` change, version +1, activity log `UPDATE` | planned |
| request_info | T9 | `in_progress`, assigned | `waiting_requester` | worker | the version matches; text 1 to 2000; files as S3 | one `question` entry with its files; `waiting_since` = now; `first_responded_at` if null; one `info_requested` change, version +1; activity log `UPDATE` | planned |
| answer | T10 | `waiting_requester` | `in_progress` | Requester (owner) through the reply post | as the S3 reply | one `reply` entry; `target_at` moved; `waiting_since` null; one `answered` change (not `replied`), version +1; activity log `CREATE` (the reply) | planned |
| resolve | T12 | `in_progress`, assigned | `resolved` | worker | the version matches; text; files | one `solution` entry; `resolved_at` = now; `close_allowed_at` = now + 5 working days; `first_responded_at` if null; one `resolved` change, version +1; activity log `UPDATE` | planned |
| reopen | T13 | `resolved` | `in_progress` | Requester (owner) | the version matches; text; files | one `explanation` entry; `resolved_at` and `close_allowed_at` null; one `reopened` change, version +1; activity log `UPDATE` | planned |
| close | T14 | `resolved` | `closed` | worker or IT Admin | the version matches; now ≥ `close_allowed_at` | one `closed` change, version +1; activity log `UPDATE` | planned |
| reply (changed S3) | – | `new`, `in_progress`, `waiting_requester` | same (except T10) | Requester (owner), worker, IT Admin | as S3 | one `reply` entry with `sender_role` = the label of the actor kind (a stored label, never an access source); for an IT sender `first_responded_at` if null; one `replied` change, version +1 | planned |

## Validator

| Item | Decision |
|---|---|
| Key | `(status, assigned)` of ADR 0015, plus the actor kind of the caller. ADR 0016 adds the actor kind as an input, because the worker is defined by the assignment and not by the keys alone (user Q2) |
| Actor kinds | `requester` (the requester of the ticket, holding `ticketing:ticket:reply-own`), `worker` (the assignee, holding `ticketing:ticket:work` at the request), `it_admin` (holding `ticketing:ticket:reply-all` or `ticketing:ticket:close-all`). The kinds follow the keys that the person holds (rbac flow.md → Allowed actions). A person can be `worker` and `it_admin` at once: an IT Admin who is the assignee. The service passes the set of kinds |
| Output | `transition(action, state, kinds)` returns the end status or throws. `allowedActions(state, kinds)` returns the actions of the table for the viewer |
| Time guard | The grace period is not in the table: it reads the clock. The close service checks it after the validator (Order of checks) |
| Web | The web never copies the table (FA01). It reads `allowed_actions`, `version`, and `close_allowed_at` |

| Action | From status | Assignment | To | Actor kind | Added by |
|---|---|---|---|---|---|
| start | `new` | assigned | `in_progress` | worker | S6 |
| request_info | `in_progress` | assigned | `waiting_requester` | worker | S6 |
| resolve | `in_progress` | assigned | `resolved` | worker | S6 |
| reopen | `resolved` | assigned | `in_progress` | requester | S6 |
| close | `resolved` | assigned | `closed` | worker, it_admin | S6 |
| reply | `new`, `in_progress`, `waiting_requester` | any | same, or `in_progress` from `waiting_requester` for the requester | requester, worker, it_admin | S3 (`new`, requester), widened by S6 |
| remove | `new`, `in_progress`, `waiting_requester` | any | same | requester, own `reply` items only. An own entry of another kind (an explanation) gives 409 `INVALID_STATUS_TRANSITION`; an item of another sender gives 404 (S3) | S3, kind guard by S6 |

The S2 and S5 rows keep their meaning. Any pair that the table does not list gives 409. `allowed_actions` holds `close` for a `resolved` ticket when the viewer is a worker or an IT Admin, also before `close_allowed_at`. The web shows it disabled until then (ui.md).

## Access gate and scope

The chains are in [api.md](api.md) → Gates. The service rules:

- The keys come from the session snapshot at each request (S1 BR2). A missing key answers 403 before any row read.
- "Holds `ticket:work`" reads the effective keys of the session. `ticket:work` is an actor key, so the `is_system` bypass does not give it (rbac BR8). History: replaced `holdsItStaffKey(session)` (rbac, 2026-12-17).
- The scope of a read is the union of the read keys (`ticketScope`, `scopeCovers`; rbac flow.md → Data scope): `ticket:read-own` gives `requester_id = person`; `ticket:read-assigned` gives `assignee_id = person`; `ticket:read-all` gives no condition. Out of scope gives 404 `TICKET_NOT_FOUND`, the same as a missing number (BR3, AB1, rbac BR5).
- A worker action by a holder of `ticket:work` who is not the assignee gets 404 on start: the work scope is the assigned tickets (BR4). A person without `ticket:work` gets 403.
- After a reassign, the scope of the old assignee no longer holds the ticket. The next request gets 404 (AB3).

## Order of checks inside the service

The S2 order holds: scope, replay, version, validator, field rules, write. S6 fills it as follows:

| Order | Check | Code | Applies to |
|---|---|---|---|
| 1 | The ticket exists in the scope of the viewer. The scope reads the requester or the assignee, never the status | 404 `TICKET_NOT_FOUND` | every S6 read and write |
| 2 | The actor kind of the action is in the kinds of the caller (an IT Admin who is not the worker on a worker action) | 403 | start, request-info, resolve |
| 3 | Replay: the same sender and key, the same hash and kind, the same ticket (S3 rule) | 200 replayed, or 409 `IDEMPOTENCY_CONFLICT` | request-info, resolve, reopen, reply |
| 4 | The request version equals the stored version | 409 `STALE_VERSION` | every S6 write |
| 5 | The validator allows the action for `(status, assigned)` and the kinds | 409 `INVALID_STATUS_TRANSITION` | every S6 write |
| 6 | Now ≥ `close_allowed_at` | 409 `GRACE_PERIOD_ACTIVE` | close |
| 7 | Files: count, size, kind from the bytes (S3) | 422 | request-info, resolve, reopen, reply |
| 8 | The write | 200 | every S6 write |

Checks 1 to 6 run again after the row lock, in the same order, as in S3. The reads before the lock are fast paths only. Step 7 runs before the first object reaches the storage (S3 rule).

Replay comes before every status rule. A request whose key and hash match a stored entry of the same ticket, kind, and sender returns at step 3 with 200 and `replayed: true`. It never reaches the version check, the validator, the grace check, or the T10 branch. So a retry of an answer that already moved the ticket to `in_progress` (or later to `resolved`, or back to `waiting_requester` after a new question) gets the replay, never 409, and never a second status change. Only the scope of step 1 and the actor kind of step 2 run before the replay, as in S3: they read who the person is on the ticket, not its status. A retry after a reassign therefore gets 404 for the old assignee, because the person is no longer in scope.

## Write shape

Every S6 write is one transaction of the shape in ADR 0013 decision 2: lock the ticket row with `SELECT ... FOR UPDATE` (D14), run the checks, write the ticket with `version + 1` (D08), insert the entry and its file rows (text actions), insert one history row, commit. The activity log call comes after the commit (R002, R011). The text actions follow the S3 post sequence for the storage: the objects are put after the checks and before the transaction, and a failed transaction queues the objects for the S3 cleanup (ADR 0014).

`first_responded_at` is set with a conditional write in the same statement (`COALESCE(first_responded_at, now)`), so a race cannot set it twice. `close_allowed_at` comes from `addWorkingDays(now, 5, workingDayPredicate(holidays))` of `src/lib/working-time.ts` (ADR 0016, ADR 0017). The service reads the holiday dates of a bounded window from the date of `now` (400 days, the window of ADR 0017) in one query before the lock, and builds the set.

```mermaid
sequenceDiagram
    actor U as Worker
    participant W as apps/web
    participant A as apps/api
    participant S as Storage (S3)
    participant DB as PostgreSQL
    U->>W: Tandai Selesai (text, files)
    W->>A: multipart POST /tickets/:number/resolve (body, files, version, key)
    A->>A: gate, schema, file shape
    A->>DB: read ticket in scope, replay lookup (fast path)
    A->>S: put objects (after the checks)
    A->>DB: BEGIN, SELECT ticket FOR UPDATE
    A->>A: scope, kinds, replay, version, validator
    A->>DB: insert solution entry and files, update ticket (status, resolved_at, close_allowed_at, first_responded_at, version + 1), insert change resolved
    A->>DB: COMMIT
    A->>A: activity log UPDATE
    A-->>W: 200 detail, replayed false
```

## Answer (T10) inside the reply post

The S3 reply post gets one branch. It runs only for a first post: a replay returned at step 3 before it. After the checks, when the sender is the Requester and the locked status is `waiting_requester`:

1. `wait = now - waiting_since` (exact time).
2. `target_at = shiftTarget(target_at, wait)` of `src/lib/working-time.ts`: add `wait`, then move a result on a non-working day of Asia/Jakarta to the next working day at the same time of day (BR13). The predicate is `workingDayPredicate(holidays)` of ADR 0017, with the holiday dates of a 400-day window from the date of the raw result, read in one query before the lock (user Q8).
3. The update sets the status `in_progress`, the new `target_at`, `waiting_since` null, and `version + 1`.
4. The change row is `answered` with `before` `{ status, target_at }` and `after` `{ status, target_at, reply_id, attachments }`.

An IT reply on `waiting_requester`, and a Requester reply on another status, run the S3 path with a `replied` change (BR12, BR14).

## Lateness mark

`targetMark(ticket, now)` is a pure function in the ticket module. It runs at each read of a detail or a list row. No column, no job (ADR 0016).

| Status | Rule | Result |
|---|---|---|
| `new` with an assignee, `in_progress` | `now > target_at` | `overdue`, else null |
| `waiting_requester` | never late (BR23) | null |
| `resolved`, `closed` with `resolved_at` | `resolved_at <= target_at` | `on_time`, else `overdue` |
| `closed` without `resolved_at` (S10), `new` without an assignee, `rejected`, `cancelled` | – | null |

The `now` of a list read is one value for the whole page. The service takes the clock as an argument, so a test freezes it (AC56).

## History rows

New `type` values and their shapes. A row holds only the changed fields, as in S2.

| `type` | `before` | `after` |
|---|---|---|
| `started` | `{ "status": "new" }` | `{ "status": "in_progress" }` |
| `info_requested` | `{ "status": "in_progress" }` | `{ "status": "waiting_requester", "reply_id", "attachments": <count> }` |
| `answered` | `{ "status": "waiting_requester", "target_at" }` | `{ "status": "in_progress", "target_at", "reply_id", "attachments": <count> }` |
| `resolved` | `{ "status": "in_progress" }` | `{ "status": "resolved", "reply_id", "attachments": <count>, "close_allowed_at" }` |
| `reopened` | `{ "status": "resolved" }` | `{ "status": "in_progress", "reply_id", "attachments": <count> }` |
| `closed` | `{ "status": "resolved" }` | `{ "status": "closed" }` |

The text of a question, a solution, or an explanation is not copied into the history: the thread entry holds it, and `reply_id` points to it. The times are ISO 8601 UTC strings. Nobody updates or deletes a row (S17).

## Idempotency

The three text actions and the reply post carry `idempotency_key` and follow the S3 record: the unique index `(sender_id, idempotency_key)` on `ticket_replies`, and a hash of the text, the files, the ticket number, and the kind. A replay answers 200 with `replayed: true` and the ticket as it is now. Start and close carry no key: a replay carries the old version and gets 409 `STALE_VERSION` (S5 rule).

## Lists

| List | Query | Note |
|---|---|---|
| worklist | `assignee_id = person AND status IN (<tab statuses>)`, optional `search`, `status`, `priority`; order per tab (api.md) | One page of rows, then the mark for each row from the same `now`. `allowed_actions` per row from the validator with the kinds of the caller |
| "Tiket Saya" (S2, changed) | the S2 filter; order `(status = 'waiting_requester') DESC, updated_at DESC, number DESC` | Prisma cannot order by an expression. The service uses a tagged `$queryRaw` for the ordered numbers of the page, then one `findMany` by those numbers (D09, no query per row). The plan may pick two queries (waiting group, then the rest) when the count arithmetic is simpler |
| S5 queue (changed) | unchanged | adds the mark and `close_allowed_at` per row |

## Web flow

| Case | Decision |
|---|---|
| 409 on any S6 action | The toast of ui.md → Forms, the dialog closes, the detail and the list reload. `GRACE_PERIOD_ACTIVE` names the time in the toast |
| After an action | The detail, the thread, the history, "Antrean Saya", "Penugasan Tiket", and "Tiket Saya" queries are invalidated |
| Text dialogs | One `idempotency_key` per dialog open, new after a success. A retry after a cut line reuses it (S3) |
| Close button | Disabled while now < `close_allowed_at`. The web compares only for the display |

## Jobs and cross-module calls

S6 has no queue and no job.

| Name | Kind | Detail | Status |
|---|---|---|---|
| Working time | `src/lib/working-time.ts` | Adds `addWorkingDays(from, days, isWorkingDay?)` and `shiftTarget(target, waitMs, isWorkingDay?)` beside `proposeTarget` and the S8 `workingDayPredicate`. The step "move to the next working day at the same time" is shared by `proposeTarget` and `shiftTarget` (ADR 0016). The resolve and the answer pass `workingDayPredicate(holidays)` (ADR 0017, user Q8) | planned |
| Holiday read | table read inside the ticket services | One bounded read of `holidays` dates (400 days) per resolve and per answer, as the S5 proposal does (ADR 0017 decision 3). No import of the holiday service (A02) | planned |
| Notifications | S9 (ADR 0018) | S9 T11 adds `notifyTicketEvent(tx, event)` to each S6 action after the S6 merge. S6 adds no call | planned (S9) |
| Actor-key check | key registry | `ticket:work` is an actor key (`actor: true`); `holdsItStaffKey` is replaced by this flag (rbac, 2026-12-17) | implemented |
| Storage | S3 module | The text actions reuse the S3 put, the cleanup queue, and the link flow (ADR 0014) | planned |
| Sidebar and home redirect | web | "Antrean Saya" for a session with the IT Staff key; the IT Staff home redirect to `/ticket/worklist` | planned |

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../../architecture/0025-ticket-helpers.md). Antrean Saya lists PIC and helper tickets in the active tabs and history with `role`; "Perlu Ditutup" and every work action stay with the PIC (BR37, BR42, AB22).
