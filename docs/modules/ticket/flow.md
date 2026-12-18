# Ticket — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens:
[ui.md](ui.md). Decision record for more than one slice:
`docs/architecture/0013-ticket-change-contract.md`.

S2 has one status lifecycle, one validator, one idempotency path, and one transaction shape. Later slices extend the validator and the change types. They keep the order of checks and the transaction shape.

## Status lifecycle

The enum holds seven statuses (data.md → Enums). S2 reaches two of them. The five others have no S2 transition. Their fixtures exist only for AC35.

```mermaid
stateDiagram-v2
    [*] --> new: create, T1 (Requester)
    new --> new: edit (requester of the ticket)
    new --> cancelled: cancel, T4 (requester of the ticket)
    cancelled --> [*]
```

| Action | Code | From | To | Who | Guard | Side effects | Status |
|---|---|---|---|---|---|---|---|
| create | T1 | no ticket | `new` | grant `ticket:create` | the four fields and a new idempotency key; an active category | one `created` change; activity log `CREATE` | planned |
| edit | none | `new` | `new` | the requester of the ticket | the version matches; the four fields; the current category or an active one (A7) | one `edited` change and version +1 when a value changed; activity log `UPDATE` | planned |
| cancel | T4 | `new` | `cancelled` | the requester of the ticket | the version matches | one `cancelled` change and version +1; activity log `UPDATE` | planned |

T5 to T15 belong to S5, S6, and S10. The product text keeps the numbers of FRM-IT-03 §VII. T2, T3, and T16 do not exist (S1 Q11).

## Validator

| Item | Decision |
|---|---|
| Place | One pure file in the ticket backend module with the approved suffix `.utils.ts` (A01, N1). The plan fixes the file name. It imports only the status enum of `@ticketing/shared`. No class and no Prisma (A07) |
| Shape | One table. Each row names an action, the statuses it starts from, the status it ends in, and the actor kind. The function `transition(action, from)` returns the end status or throws 409 `INVALID_STATUS_TRANSITION`. The function `allowedActions(status)` gives the actions of the table that start from `status` |
| S2 rows | `create` (no start status, ends in `new`), `edit` (start `new`, ends in `new`), `cancel` (start `new`, ends in `cancelled`). Three rows, not the 13 of FRM-IT-03 (open item 1) |
| Why not 13 rows | A row with no endpoint has no test (T07) and no consumer. BR22 says that every other pair gets 409. A later slice adds its rows with its endpoint and its tests (the extension rule of ADR 0013) |
| Actor and owner | The validator checks the status pair only. The action key is a route guard (access gate below). The owner is the S05 scope in the service: another person's ticket gives 404 before the validator runs |
| Who calls it | The create sets the first status from the `create` row, so `new` has one source. The edit and the cancel call `transition` under the row lock |
| Web | The web never copies the table (FA01). The detail answer carries `allowed_actions`, and the screen shows the buttons from it. The list stays free of it |
| `allowed_actions` | Built by grants: the keys of the viewer, the relation to the ticket (requester or assignee), and the status ([rbac flow.md](../rbac/flow.md) → Allowed actions). In S2: `["edit", "cancel"]` for a `new` own ticket when the viewer holds `ticket:update-own` and `ticket:cancel-own`; `[]` otherwise. It is a UX hint. The server checks again at each write |

## Access gate

Every ticket route runs the same chain, in this order (S01, S20):

| Step | Check | Answer |
|---|---|---|
| 1 | `authenticate` of `app.routes.ts`: access token and live session | 401 |
| 2 | The per-action key of the route (`requirePerm` or `requireAnyPerm`, [rbac api.md](../rbac/api.md)) | 403 when no key is held, before any row read. An `is_system` account passes a non-actor key only (rbac BR8) |
| 3 | (none: the S2 role check `requireRole("requester")` is replaced by the key of step 2, rbac 2026-12-17) | – |
| 4 | `bodyLimit` of 32 KiB on the two routes with a body (S06) | 413 |
| 5 | `validate(...)` of the param, query, or body | 422 |
| 6 | The service finds the person row by the session `sub` | 403 when no row exists |
| 7 | The service scopes each read and write by the key scope: own, assigned, or all (`ticketScope`, `scopeCovers`; [rbac flow.md](../rbac/flow.md) → Data scope) | 404 |

Rules of the guard (rbac, 2026-12-17, implemented):

- A missing key answers 403 before any row read. A ticket outside the key scope answers 404 (rbac BR5).
- A person who holds several keys gets the union of the scopes (rbac BR4, BR7). The old cases "IT Admin, IT Staff, Eka, and Z get 403 on `POST /tickets`" now follow the keys: a person without `ticket:create` gets 403. A person with `ticket:create` creates, whatever other keys the person holds.
- An `is_system` account passes a non-actor key. It needs the actor key `ticket:create` to create (rbac BR8).
- Step 6 is a lookup by the unique `sub`. A session that began before S1 has no person row until the next login. The person gets 403 and logs in again. This case exists only on the deploy day.
- The keys come from the session snapshot, as in S1. A person that lost the key in ERP gets 403 after the next login (BR27, AC45). The tickets stay.
- History (replaced by rbac, 2026-12-17): the S2 design added the middleware `requireRole`. It no longer exists.

## Order of checks inside the service

| Order | Check | Code | Applies to |
|---|---|---|---|
| 1 | The ticket exists and belongs to the person | 404 `TICKET_NOT_FOUND` | detail, changes, edit, cancel |
| 2 | The version of the request equals the stored version | 409 `STALE_VERSION` | edit, cancel |
| 3 | The validator allows the action from the stored status | 409 `INVALID_STATUS_TRANSITION` | edit, cancel |
| 4 | Create: the category exists and is active. Edit: the category is the current one of the ticket, or it exists and is active (A7) | 422 `VALIDATION_ERROR` on `category_id` | create, edit |
| 5 | The write | 200 or 201 | create, edit, cancel |

Which 409 wins (open item 3): `STALE_VERSION`. Reason: each change of the ticket raises the version, so a stale request also saw an older status. The client must reload first. A wrong-status answer is only possible with the current version: the client saw the status and still sent a wrong action. The edit checks the version before the category. A stale request with a bad category gets the 409.

## Create

```mermaid
sequenceDiagram
    actor U as Requester
    participant W as apps/web
    participant A as apps/api
    participant DB as PostgreSQL
    U->>W: fill the form (key K made at page open)
    W->>A: POST /api/app/tickets (four fields, K)
    A->>A: gate, validate, find person by sub
    A->>DB: read ticket by (requester_id, K)
    alt found, same hash
        A-->>W: 200 replayed true, the ticket as it is now
    else found, other hash
        A-->>W: 409 IDEMPOTENCY_CONFLICT
    else not found
        A->>DB: read category (active)
        A->>DB: BEGIN
        A->>DB: insert ticket (status new, version 1, department of the person, hash)
        A->>DB: insert change created (version 1)
        A->>DB: COMMIT
        A->>A: logActivity CREATE
        A-->>W: 201 replayed false
    end
```

Steps and decisions:

1. The server sets the number, the requester, the department, the status, the version, and the times. The request carries the four fields and the key only (BR5, BR7, S10).
2. The two inserts are in one `prisma.$transaction` (BR9, D03). A failure of the change insert leaves no ticket (AC18).
3. The department is `persons.department_id` read in step 6 of the gate. A person with no department gives a ticket with none (BR8, AC17).
4. The activity log row is written after the commit, by the controller, on a first create only. A replay changes nothing, so it writes no row.
5. The answer is the detail of the ticket plus `replayed`.
6. A replay (same key, same hash) skips the category check and every create validation after the gate. The category is checked only on a first create, in the not-found branch (BR4, BR26).

## Idempotency

| Item | Decision (S11, T08) |
|---|---|
| Record | The ticket row is the record: `idempotency_key` and `request_hash` with the unique index `(requester_id, idempotency_key)`. No second table. The record lives as long as the ticket (data.md) |
| Scope | One person. Rina and Dani can use the same key (AC44) |
| Hash | SHA-256 of the four fields after trim and normalization, in a fixed key order. The key is not part of the hash. Same text gives the same hash (A2). An edit never changes `idempotency_key` or `request_hash`, so the hash is always that of the create request |
| Replay | Same person, same key, same hash: answer 200 with `replayed: true` and the first ticket. No new row, no new number, no activity log row. An edit never changes `idempotency_key` or `request_hash`. A replay after an edit compares with the hash of the create request, and answers 200 with the ticket as it is now. Both replay paths (the read before the insert, and the P2002 catch path) answer 200 with `replayed: true` and the ticket as it is now: the same number and the current values, also when an edit landed in between. The first result of a create is the ticket resource, so no response snapshot is stored (S11, T08, D13). |
| Other body | Same person, same key, other hash: 409 `IDEMPOTENCY_CONFLICT`, no row (A2, AC42) |
| First create | 201 with `replayed: false` |
| Why 200 for a replay | The status tells a client that nothing was created now. The flag repeats it for a client that reads the body only (T08) |
| Race | The read before the insert is a fast path for the replay and for the replay of a ticket whose category went inactive. It is not the guard. A loser of the race reads the ticket again and skips the category check on that replay read, so an edit between the two calls shows in its answer (AC61). The unique index is the guard (D13). Two parallel calls both miss the read. One insert wins. The other raises P2002 on the index (E03), is caught outside the transaction, and takes the replay path: read, compare the hash, answer 200 or 409 (AC41) |
| Gap | The losing insert uses one number of the sequence. The gap is allowed (BR6) |
| Retention | None to build. The record is the ticket |
| Reuse | S3 and later document posts add the same two columns and the same unique index to their table. The helper moves to `src/lib/` at the second use (AGENTS.md → Coding guidelines 3) |
| Web | One key for each page open. Reuse it for a retry after a network error. Make a new key after a success and after a 409 `IDEMPOTENCY_CONFLICT` (ui.md → Forms) |

## Edit and cancel

Both run one transaction with the row locked (D14). Reasons: the checks need a stable ticket, and the edit needs the old values for the history. One mechanism also keeps the order of checks the same for both (D12 allows a locked check-then-act).

```mermaid
sequenceDiagram
    participant A as apps/api service
    participant DB as PostgreSQL
    A->>DB: BEGIN
    A->>DB: SELECT number FROM tickets WHERE number and requester_id FOR UPDATE
    alt no row
        A-->>A: 404 TICKET_NOT_FOUND
    end
    A->>DB: read the ticket (version, status, fields)
    A->>A: version equal? else 409 STALE_VERSION
    A->>A: transition(action, status), else 409 INVALID_STATUS_TRANSITION
    A->>DB: edit only: category is the current one, or read it (active), else 422
    alt edit with no changed value
        A-->>A: nothing to write
    else a value changes or cancel
        A->>DB: update ticket (fields or status, version + 1)
        A->>DB: insert change (type, version, actor, before, after)
    end
    A->>DB: COMMIT
    A->>A: logActivity UPDATE when a row was written
```

Steps and decisions:

1. The lock query is a tagged `tx.$queryRaw` (D04). It selects the number only. A second request for the same ticket waits at this query.
2. After the wait the second request reads the new version. Two cancels with version 1: one succeeds and the other gets 409 `STALE_VERSION` (AC37). An edit and a cancel behave the same way.
3. The edit compares the four trimmed values with the stored ones. No difference: the answer is 200 with the unchanged ticket, the version stays, and no change row is written (A1, AC54). The version check still runs first (AC51).
4. The edit shape is all four fields and `version` (open item 2). Reason: the edit form always holds the four values, and one field set serves the create and the edit schema. Any field of the request that the ticket does not own is a 422 (BR28, AB1).
5. `@@unique([ticket_number, version])` on `ticket_changes` is the second line of defence. Two writers for one version cannot both commit (D13).
6. The transaction passes `tx` to every call (D03, R011). The activity log call is outside it.

## History rows (open item 5)

| `type` | `version` | `before` | `after` |
|---|---|---|---|
| `created` | 1 | null | `{ "status": "new" }` |
| `edited` | the new ticket version | the changed fields with their old values | the same keys with the new values |
| `cancelled` | the new ticket version | `{ "status": "new" }` | `{ "status": "cancelled" }` |

- The keys of an `edited` row are `title`, `description`, `type`, and `category`. Only a changed field appears. A category value is `{ "id", "name" }`.
- The actor is the person of the session. The read shows the current name of the actor (S1 A6).
- The detail reads the history through its own paged endpoint, oldest first, 20 rows a page (api.md, user D3).
- Nobody updates or deletes a row (S17). The history shows no password: the text is what the Requester typed, and the form warns against a password (BR30).

## Web flow: unsaved text on the create page

| Item | Decision |
|---|---|
| Dirty flag | A jotai atom in `apps/web/src/lib/`. The create page sets it when the title or the description has a non-space character, and clears it on unmount. The atom lives outside the feature, so `components/layout/` can read it without a cross-feature import |
| Logout | `LogoutMenuItem` reads the flag. With text, it opens the logout confirm dialog first. Without text, it acts at once (BR25, LG-09) |
| Batal and menu links | A router blocker (`useBlocker`) opens the discard dialog when the flag is set. The user chose this guard (D1, BR32). It covers Batal and menu links, and the logout item covers Keluar. No guard acts on a reload or a tab close |
| Reload | No prompt. The form is empty after a reload (BR25, AC38) |
| Another person on the browser | The atom and the form state live in memory only. The logout clears the session, and the next page load starts with an empty atom (AB13) |

## Jobs and cross-module calls

S2 has no queue, no job, and no call to another feature's service.

| Name | Kind | Detail | Status |
|---|---|---|---|
| Person, department, and category reads | table reads inside `ticket.service.ts` | One read of `persons` by `sub` for each request. The ticket reads `departments` and `categories` through relations. No import of another feature (A02). A shared person reader moves to `src/lib/` when a second feature needs it (ADR 0012 → Revisit) | planned |
| Key guard | middleware | `requirePerm` and `requireAnyPerm` in `src/middleware/permission.ts`; `requireRole` is replaced by these key guards (rbac, 2026-12-17) | implemented |
| Sidebar entry and home redirect | web | The menu reads the key list of `GET /api/app/me` (no `role`). `homeFor` chooses the home page by keys; the redirect waits for the ticket routes ([rbac ui.md](../rbac/ui.md)) | planned |

## Software request types and categories (ARC, 2026-12-18)

Rules: [README](README.md#software-request-types-and-categories) (BR35 to BR44). Data: [data.md](data.md#software-request-types-and-categories-arc-2026-12-18).

- `procurement` uses the status lifecycle and the validator of every type. Create starts it as `new`. No transition checks the type (BR39).
- Change type (S5) moves a ticket to and from `procurement` with the same guards. The `reclassified` row stores the keys. The web app shows the labels of BR35 (AC72).
- Target proposal: the service answers `suggested_at: null` when the type is in the set `{project, procurement}` ([assignment flow.md](assignment/flow.md) → Target proposal, step 3).
- Labels: the web app keeps one label map, `TICKET_TYPE_LABELS` in `apps/web/src/features/ticket/ticket.labels.ts`. The calendar imports it (rule FA03). `CALENDAR_TYPE_TEXT` is removed (BR37).
- Examples: the create form and the change type dialog read one example map in `ticket-fields.tsx` (BR38, AC70).
- The category move runs once in the migration (data.md). No job and no endpoint repeats it.
- Issue #183 (`feature/ticket-target-start`, its BR28) makes a `project` need a manual finish. The branch that merges second adds `procurement` to that rule.
