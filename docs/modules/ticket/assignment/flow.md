# Ticket assignment — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Base flows of the ticket: [`../flow.md`](../flow.md) (slice S2). Decision records: `docs/architecture/0013-ticket-change-contract.md` (write shape, history, version) and `docs/architecture/0015-working-time-and-assignment-validator.md` (validator key and working time).

S5 adds five actions to the one validator and to the one write shape of S2. It adds no queue, no job, and no call to another feature's service.

## Status lifecycle

S5 adds no status. The assignment is data on a `new` ticket (T6 keeps the status). The diagram splits `new` by the assignee, because the validator reads that fact (ADR 0015).

```mermaid
stateDiagram-v2
    [*] --> new_unassigned: create, T1 (Requester)
    new_unassigned --> new_unassigned: edit (Requester), change type (IT Admin)
    new_unassigned --> new_assigned: assign, T6 (IT Admin)
    new_unassigned --> cancelled: cancel, T4 (Requester)
    new_unassigned --> rejected: reject, T5 (IT Admin)
    new_assigned --> new_assigned: reassign T8, change priority or target (IT Admin)
    new_assigned --> rejected: reject, T5 (IT Admin)
    rejected --> [*]
    cancelled --> [*]
```

`new_assigned` leaves through S6 (T7 and later). T8 and the change of priority also apply to `in_progress` and `waiting_requester`. Those statuses have no producer in S5, so tests reach them with fixtures.

| Action | Code | From | To | Who | Guard | Side effects | Status |
|---|---|---|---|---|---|---|---|
| assign | T6 | `new`, no assignee | `new`, assignee set | grant `ticket:assign` | the version matches; an eligible IT Staff (BR5); a priority; a target later than the time of the request (BR7) | one `assigned` change, version +1, activity log `UPDATE` | planned |
| reassign | T8 | `new`, `in_progress`, or `waiting_requester`, with an assignee | same status, other assignee | grant `ticket:assign` | the version matches; an eligible IT Staff who differs from the current one (BR12); optional priority and target | one `reassigned` change, version +1, activity log `UPDATE` | planned |
| reject | T5 | `new`, with or without an assignee | `rejected` | grant `ticket:reject` | the version matches; a reason (BR11) | one `rejected` change, version +1, activity log `UPDATE` | planned |
| change type | F-13 | `new`, no assignee | same | grant `ticket:reclassify` | the version matches; the current category or an active one (BR14) | one `reclassified` change and version +1 when a value changed; activity log `UPDATE` | planned |
| change priority | F-14 | `new`, `in_progress`, or `waiting_requester`, with an assignee | same | grant `ticket:assign` | the version matches; a target only when the status is `new` or `in_progress` (BR13, BR7) | one `reprioritized` change and version +1 when a value changed; activity log `UPDATE` | planned |

T5 from a `new` ticket with an assignee ends in `rejected`, and the assignee stays (A9). The S2 rows edit and cancel gain the guard "no assignee" (BR17).

## Validator

| Item | Decision |
|---|---|
| Place and shape | The S2 file and function. The input is a ticket state `{ status, assigned }`. `assigned` is a boolean that the service reads from `assignee_id` under the row lock. `transition(action, state)` returns the end status or throws 409 `INVALID_STATUS_TRANSITION`. `allowedActions(state, grants)` returns the actions of the table that start from `state` and whose grant the viewer holds (rbac, 2026-12-17; was `role`) |
| Why a second key | The status pair cannot tell a `new` ticket with an assignee from one without. ADR 0013 names this case under "Revisit when". ADR 0015 decides the extension: the key is the pair `(status, assigned)`. The table stays one pure table |
| Why not a new status | The user decided that S5 adds no status (Q1). The FRM keeps `new` after T6 (§VII) |
| Rows added | Six rows below. The S2 rows keep their meaning and gain the column `Assignment` |
| Who | Each row names the actor kind: Requester or IT Admin. The route guard checks it. `allowedActions` filters by it, so a Requester never sees an IT Admin action |
| Web | The web never copies the table (FA01). The detail and the queue rows carry `allowed_actions` and `version`. The dialogs use them |

| Action | From status | Assignment | To | Actor kind | Added by |
|---|---|---|---|---|---|
| create | none | none | `new` | Requester | S2 |
| edit | `new` | no assignee | `new` | Requester | S2, guard by S5 |
| cancel | `new` | no assignee | `cancelled` | Requester | S2, guard by S5 |
| assign | `new` | no assignee | `new` | IT Admin | S5 |
| reject | `new` | any | `rejected` | IT Admin | S5 |
| reassign | `new`, `in_progress`, `waiting_requester` | assigned | same status | IT Admin | S5 |
| change_type | `new` (only with no assignee) | no assignee | same status | IT Admin | S5 |
| change_priority | `new`, `in_progress`, `waiting_requester` | assigned | same status | IT Admin | S5 |
| change_target | `new`, `in_progress` | assigned | same status | IT Admin | S5 |

`change_type` needs both conditions: the status is `new` AND the ticket has no assignee (A3). A `new` ticket with an assignee gets 409. `change_target` is separate so that the rule "no target change while waiting for the Requester" lives in the table (BR13, AC41). A request that carries `priority` is checked as `change_priority`. A request that carries `target_at` is checked as `change_target`. A reassign that carries either one is checked as that action too. Any refusal gives 409 and changes nothing. So a reassign with `target_at` on a `waiting_requester` ticket gives 409 `INVALID_STATUS_TRANSITION` (AC71). The reassign schema keeps `target_at` optional. `allowed_actions` of the detail lists `change_target` so that the dialogs know when the target field is read only.

Any pair that the table does not list gives 409 (BR21). The S2 pairs give the same answers as before for an unassigned ticket (AC65).

## Access gate and scope

The chains are in [api.md](api.md) → Gates. The service rules that belong here:

- The keys come from the session snapshot at each request, as in S2 (BR1). `allowed_actions` is built by grants: keys, relation to the ticket, and status ([rbac flow.md](../../rbac/flow.md) → Allowed actions). A missing key answers 403 before any row read; a ticket outside the key scope answers 404 (rbac BR5).
- The service finds the person row by the session `sub`. No row gives 403, and the user logs in again (AB15). A session that began before S5 has the row, because the login of S1 writes it for every account. The S1 amendment gives an `is_system` account a row too (user Q4b, BR23).
- The scope of a ticket read or write: the Requester gets `requester_id = person`, and another person's ticket gives 404. The IT Admin gets no condition on the requester (BR2, BR22). A missing ticket gives 404 for both. Ticketing has no tenant (S09).
- The IT Admin who also owns a ticket as a former Requester gets no special rule. Every IT Admin rule applies to it.

## Order of checks inside the service

The order of S2 holds: ownership or existence, version, validator, field rules, write ([`../flow.md`](../flow.md) → Order of checks). S5 adds the field rules of step 4:

| Order | Check | Code | Applies to |
|---|---|---|---|
| 1 | The ticket exists (and belongs to the person, for the Requester) | 404 `TICKET_NOT_FOUND` | every ticket read and write |
| 2 | The request version equals the stored version | 409 `STALE_VERSION` | every S5 write |
| 3 | The validator allows each implied action for `(status, assigned)` | 409 `INVALID_STATUS_TRANSITION` | every S5 write |
| 4a | The assignee exists, holds the IT Staff key at the last login, and (reassign) differs from the current assignee | 422 on `assignee_id` | assign, reassign |
| 4b | The target is later than `now` (a target that equals the stored one skips the check, BR7) | 422 on `target_at` | assign, reassign, change priority |
| 4c | The category is the current one of the ticket, or it exists and is active | 422 on `category_id` | change type |
| 5 | The write | 200 | every S5 write |

`STALE_VERSION` wins over the wrong status, as in S2 (D12). A request that fails the shared schema gives 422 before step 1. Examples: a missing field, an unknown key, a blank reason, and a target without an offset.

## Write shape

Every S5 write on a ticket is one transaction of the shape in ADR 0013 decision 2. The service locks the ticket row with `SELECT ... FOR UPDATE` (D14) and runs the checks in the order above. Then it writes the ticket with `version + 1` (`{ increment: 1 }`, D08), inserts one history row, and commits. The activity log call comes after the commit and outside it (R002, R011). The lock query selects the number and adds no `requester_id` condition for the IT Admin.

```mermaid
sequenceDiagram
    actor U as IT Admin
    participant W as apps/web
    participant A as apps/api
    participant DB as PostgreSQL
    U->>W: choose staff, priority, target (proposal from the server)
    W->>A: POST /api/app/tickets/:number/assign (assignee_id, priority, target_at, version)
    A->>A: gate, validate, find person by sub, read now once
    A->>DB: BEGIN, lock the ticket row
    A->>A: version, validator, staff eligible, target after now
    A->>DB: read the staff person (holds the IT Staff key)
    A->>DB: update ticket (assignee, priority, target, version + 1)
    A->>DB: insert change assigned (version, actor, before, after)
    A->>DB: COMMIT
    A->>A: logActivity UPDATE
    A-->>W: 200 the ticket
```

S5 specific decisions:

1. `now` is read once at the start of the service call and passed down. The service takes it as an argument with the default `new Date()`, so a test passes a fixed value (AC18). No test mocks the clock.
2. The staff read is a table read of `persons` inside the ticket service (A02: no import of the S1 service). It uses the predicate of S1 BR7. One service test proves that the picker list of S1 and this check agree (AC15, AC70).
3. A change of type or priority that changes no value answers 200, writes nothing, and keeps the version (the pattern of S2 A1). Assign, reassign, and reject always change a value.
4. Two writers on one version cannot both commit: the second waits at the lock, reads the new version, and gets `STALE_VERSION` (AC47, AC50). The Requester edit and an assignment follow the same path (AC57). If the Requester read the ticket after the assignment, the validator refuses the edit instead (AC54).
5. The unique index `(ticket_number, version)` is the second line of defence (D13).

## History rows

New `type` values and their shapes. A row holds only the changed fields, as in S2.

| `type` | `before` | `after` |
|---|---|---|
| `assigned` | `{ "assignee": null, "priority": null, "target_at": null }` | `{ "assignee": { "id", "name" }, "priority", "target_at" }` |
| `reassigned` | `{ "assignee": { "id", "name" } }`, plus `priority` and `target_at` when changed | the new `assignee`, plus the changed `priority` and `target_at` |
| `rejected` | `{ "status": "new" }` | `{ "status": "rejected", "reason": "<text>" }` |
| `reclassified` | the changed `type` and `category` (`{ "id", "name" }`) | the new values |
| `reprioritized` | the changed `priority` and `target_at` | the new values |

- The actor is the person of the session, also for an `is_system` account (BR23).
- The `target_at` value is an ISO 8601 UTC string. The web shows it in Asia/Jakarta.
- The read of the history shows the current name of each assignee when the person exists, and the stored name otherwise (S1 A6, BR16). It does one batched read of the persons of the page, so no query runs for each row (D09).
- The reason is plain text, stored and returned as typed (BR20). The detail reads `reject_reason` from the row of type `rejected` (data.md → Normalization).
- Nobody updates or deletes a row (S17).

## Idempotency

S5 adds no `idempotency_key`. Rule S11 applies to a request that posts a document, stock, or money. An S5 action creates no document. It changes a ticket that carries a version. A replay of a successful action carries the old version, so it gets 409 `STALE_VERSION` and changes nothing (BR15, AB6). The 409 tells the web to reload, and the reload shows the first result.

## Target proposal

| Step | Detail |
|---|---|
| 1 | The dialog asks `GET /tickets/:number/target-suggestion?priority=`. The IT Admin gate runs |
| 2 | The service reads the ticket (404 when missing) and the default hours of the priority |
| 3 | A `project` or `procurement` ticket answers `suggested_at: null` (BR8, AC21; ticket BR40, AC71) |
| 4 | Another type calls `proposeTarget(now, hours)` of `src/lib/working-time.ts`: add the calendar hours, then move a result on Saturday or Sunday to Monday at the same time of day, in Asia/Jakarta (ADR 0015) |
| 5 | The dialog puts the value in the target field. The IT Admin may change it. The write endpoint validates the sent value and stores it |

S8 passes a holiday-aware day predicate to the same function. S10 adds its working-day count on the same predicate and the same zone (ADR 0015).

## Default hours

`PUT /target-defaults` runs one `prisma.$transaction` of three updates, one for each priority (D03). The activity log writes one `UPDATE` row after the commit, with the three new values in its text. No history table exists for settings: the activity log is the record (S17 covers documents with a history, and a setting is not one). The proposal reads the three rows at each call. No cache exists, so a change shows at once.

## Open count and staff options

The picker and the staff filter read `GET /persons?it_staff=true&take=100`. The person service adds `open_tickets` with one filtered relation count for the page of persons (D09, no query for each person). A ticket counts when its assignee is the person and its status is in `TICKET_OPEN_STATUSES`. The IT Staff of a service desk fit in one page of 100. When the list passes 100 persons the plan adds a server search to the picker. The order is `name`, then `id` (S1).

## Web flow

| Case | Decision |
|---|---|
| 409 on any S5 action | The web shows the toast of ui.md → Forms, closes the dialog, and reloads the ticket and the queue |
| Proposal | A new priority choice asks the server again and replaces the target field. A failed read leaves the field empty |
| Row menu | The menu shows the actions of the row item. The dialog opens with the `version` of that item. A stale row gives 409 and a reload |
| After an action | The detail and the queue refresh. A row that no longer matches its tab leaves the list |

## Jobs and cross-module calls

S5 has no queue, no job, and no call to another feature's service.

| Name | Kind | Detail | Status |
|---|---|---|---|
| Key guard | middleware | `requirePerm` and `requireAnyPerm` with the per-action keys. `requireRole` is replaced by these key guards (rbac, 2026-12-17). It stays free of ticket rules | implemented |
| Working time | `src/lib/working-time.ts` | Pure functions: `proposeTarget` and the weekday check in Asia/Jakarta, with a day predicate argument. No Prisma and no import of a module (A08). S8 and S10 reuse it | planned |
| Person and category reads | table reads inside `ticket.service.ts` | The staff eligibility read and the category read, as in S2. No import of another feature (A02) | planned |
| Open count | relation count inside the S1 person service | One query for the page of persons. It reads `tickets` through the relation. It imports no ticket service | planned |
| Person row of an `is_system` account | login (S1 amendment) | The login writes a person row for every account (user Q4b). S5 relies on it for the history actor | planned (S1 branch) |
| Sidebar entries and home redirect | web | The menu reads the key list of `GET /api/app/me`. A holder of `ticket:read-all` and `ticket:assign` gets "Penugasan Tiket" and "Pengaturan → Target Bawaan". The home redirect follows D1 | planned |

## Planned start and finish

Status: implemented (`docs/plans/2026-12-18-ticket-target-start.md`, branch `feature/ticket-target-start`, QA pending). Rules: [README → Planned start and finish](README.md#planned-start-and-finish). Decision record: [ADR 0024](../../../architecture/0024-ticket-planned-start.md). No new queue, job, notification, or cross-module call.

### Validator row

| Action | From status | Assignment | To | Grant | Added by |
|---|---|---|---|---|---|
| change_start | `new` | assigned | same status | `ticket:assign` (all) | ADR 0024 |

A request that carries a start (`start_mode`) is checked as `change_start`, also inside a reassign or a change of priority, as `change_target` is today (ADR 0015 decision 8). No transition returns a ticket to `new` (`ticket.utils.ts` → `TRANSITIONS`), so a reopen never unlocks the start (BR30). A reject also locks it. `allowed_actions` lists `change_start` so the dialogs show the start read-only after work begins. The assign action sets the start itself and needs no `change_start`.

### Order of checks (additions)

The S5 order holds. Step 4 gains these rules, after the staff check:

| Order | Check | Code | Applies to |
|---|---|---|---|
| 4b-1 | Resolve the start: `now` gives the request `now`; `scheduled` gives `planned_start_at`; absent keeps the stored value (null for an older ticket) | none | assign, reassign, change priority |
| 4b-2 | A changed scheduled start is later than `now` (BR26, AC80). `now` passes by definition | 422 on `planned_start_at` | same |
| 4b-3 | A changed finish is later than `now` (BR7, unchanged) | 422 on `target_at` | same |
| 4b-4 | While the status is `new` and the resulting start is not null, the resulting finish is later than the resulting start (BR26, AC81). Runs also when only the start changed (AC88) | 422 on `target_at` | same |

Step 4b-4 is also the database CHECK `tickets_planned_start_order` (data.md), so a write that skips the service rule fails. "Changed" compares the instant with the stored instant. The mode `now` always counts as changed. The 409 of `change_start` comes at step 3, so a start on a started ticket refuses the whole request before any field rule (AC87). The version check at step 2 comes before it (AB20, AC92).

### Write shape and history

The write stays one locked transaction (S5 → Write shape). `now` is read once per call and is the stored start for the mode `now` (AC79). The history rows:

| `type` | Start in `before` | Start in `after` |
|---|---|---|
| `assigned` | `planned_start_at: null` | the stored start |
| `reassigned`, `reprioritized` | the old start (null for an older ticket), only when changed | the new start, only when changed |

A reassign that only changes the staff keeps the start and records no start key (AC86). A change of priority with only a new start is a `reprioritized` row with the start keys alone. The type name stays: a new history type would add an `ALTER TYPE` for no reader that needs it.

### Target proposal (changed)

| Step | Detail |
|---|---|
| 1 | The dialog asks `GET /target-suggestion?priority=&start_at=` with the scheduled start. With "Mulai sekarang" it omits `start_at` |
| 2 | The service sets the anchor to `start_at`, or to `now` when absent |
| 3 | It reads the holiday dates from the Jakarta day of the anchor for 400 days with `loadHolidayDates(anchor)` (ADR 0017 decision 4) |
| 4 | A type in `MANUAL_TARGET_TYPES` (`project`, `procurement`) answers `suggested_at: null` (BR28, ticket BR40). Another type answers `proposeWithHolidays(anchor, hours, isWorkingDay)` (AC82, AC83). A guard stop still answers 200 with `suggested_at: null` and a warning log (ADR 0017 decision 4) |
| 5 | The answer echoes `start_at` (the anchor). The web keeps the existing request sequence counter of the dialog: only the answer of the latest request applies (BR31). For `scheduled`, the web also checks that the echo equals the sent start |

### Web flow (changed)

| Case | Decision |
|---|---|
| Start inputs | The assign dialog always shows the start choice: the `assign` action covers it. The reassign and change priority dialogs show it editable only when `allowed_actions` holds `change_start`. Otherwise they show the start read-only and send no start |
| Finish source | The form tracks whether the finish is automatic or manual (`finish_source`). A new assignment starts `auto`. An edit dialog opens with the stored finish as `manual`, so a change of priority or start never replaces it (BR31) |
| Proposal on a manual finish | The form shows the proposal as helper text "Usulan: <tanggal>, <jam>" with a ghost button "Gunakan usulan". The button sets the finish and switches the source to `auto` |
| Proposal trigger | A change of priority, start mode, or start time asks again. Only the answer of the latest request applies (the sequence counter). A late answer is ignored |
| Invalid finish | While the ticket is `new` (the assign dialog, or an edit with `change_start` in `allowed_actions`), the form shows "Target selesai harus setelah target mulai." and keeps both values. After work begins the form checks only "after now" (README → Q10). The server checks again (step 4b-4) |
| Failed proposal | The form shows "Usulan tidak dapat dimuat. Isi target sendiri." and leaves the finish editable (AC89) |
| After save | Invalidate the detail, the queue, the history, and the calendar entries queries |

## Multiple IT staff per ticket

Status: implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`, branch `feature/ticket-multi-assignee`, QA pending). Rules: [README → Multiple IT staff per ticket](README.md#multiple-it-staff-per-ticket). Decision record: [ADR 0025](../../../architecture/0025-ticket-helpers.md).

### Relations and scope

| Relation | Means | Used by |
|---|---|---|
| `own` | the person is the Requester | unchanged |
| `assigned` | the person is the PIC (`assignee_id`) | work actions, close family, lateness, `to_close` |
| `team` (new) | the person is the PIC or a helper | read family (`ticket:read-assigned`), reply family (`ticket:reply-assigned`), detail link, worklist active tabs and history, counters, calendar filter |

- `TicketRowScope` splits its flag: `read` and `reply` carry `team`, `close` carries `assigned`. `scopeCovers`, `canOpenTicketDetail`, and `grantsOf` take `{ requester_id, assignee_id, helper_ids }`. `scopeWhere` (the list filter) takes the person id and expands `team` to "`assignee_id` = me or a helper row of me". `scopeSql` (the fragment of locked single-row reads) stays `assigned`-only and serves close. Reply, the attachment link, and the history read lock by number and check `scopeCovers` after reading the helpers (next section).
- A helper gets `reply` in `allowed_actions`, never `remove` (Requester only, `ticket.utils.ts:62`) and never a work action (AC95, AB22).
- `viewer_relation` on the detail: `requester` when the viewer is the Requester, else `pic`, else `helper`, else `none`. The web picks the IT view from it (`work-actions.ts:84–89` today reads the work actions).
- Callers that change: the detail and history reads, the reply thread, `postReply` (fast path, `lockForReply`, P2002 replay), the attachment link, `listWorklist` (select `assignee_id` and the helper ids; no hard-coded `assignee_id: person.id`), the counter, `open_tickets`, workload, calendar, notifications, and the history names.

### Lock, then read helpers

A scope check that needs helpers locks the ticket first (`FOR UPDATE` or `FOR SHARE` on `tickets`), then reads `ticket_helpers` in a separate query inside the same transaction. Under `READ COMMITTED` the second query sees the rows committed before the lock was granted, so a helper removed while waiting is refused (AB25). The scope check never puts an `EXISTS` on `ticket_helpers` inside the locking statement.

### Validator row

| Action | From status | Assignment | To | Grant | Added by |
|---|---|---|---|---|---|
| change_helpers | `new`, `in_progress`, `waiting_requester` | assigned | same status | `ticket:assign` (all) | ADR 0025 |

A request with `helper_ids !== undefined` is checked as `change_helpers` after the version check, as the other change actions are.

### Write shape

The S5 locked transaction holds. After the version and validator checks, the service resolves the new helper set:

| Action | `helper_ids` absent | `helper_ids` sent |
|---|---|---|
| assign | empty | the list |
| reassign | the current set minus the new PIC | the list; containing the new PIC → 422 |
| change priority | the current set | the list |

Then: check the IT Staff key and "not the PIC" (422 on `helper_ids`); compare sets by id, ignoring order; delete the removed rows; insert the added rows (one `createMany`); write the ticket with `version + 1`; insert one history row with `helpers` before and after (sorted by name) when the set changed; write one notification per added or removed helper with the recipients and dedupe keys of api.md → Notifications (actor excluded, the new PIC excluded from "removed"). A request that changes nothing writes nothing (S5 decision 3).

### Reads

- Detail, queue page, calendar window, history page: one batched read of `ticket_helpers` joined to `persons` for the page (D09), ordered by name. History collects every id of `assignee` and `helpers` in `before` and `after` into the one existing `persons` read and shows current names (S1 A6).
- Worklist active tabs, history tab, and counter: `assignee_id = me OR EXISTS (SELECT 1 FROM ticket_helpers h WHERE h.ticket_number = t.number AND h.person_id = me)`; `role` is `pic` when `assignee_id = me`. The `to_close` tab and the "ready to close" counter part keep `assignee_id = me`.
- `open_tickets` and workload `open_count`: count distinct (ticket, person) pairs from a `UNION` of the PIC pairs and the helper pairs (D09; disjoint by the triggers, distinct by construction). Workload `late_count` and the late list read only `assignee_id`. The workload keeps former IT Staff who are a PIC or a helper of an open ticket (S12 BR6, A16).
- Lateness notices read only `assignee_id` (BR43). The first IT reply rule already counts any IT sender, so a helper reply sets the first response (BR39).
