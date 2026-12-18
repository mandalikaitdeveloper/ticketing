# Notification — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Decision records: `docs/architecture/0013-ticket-change-contract.md` (write shape, version) and `docs/architecture/0018-ticket-notification-write.md` (the notification write).

S9 adds one write step to every ticket event, two BullMQ jobs, and the reads of the bell.

## Lifecycle of a notification

```mermaid
stateDiagram-v2
    [*] --> unseen: event (ticket action or target job)
    unseen --> seen: panel open (seen up to id)
    unseen --> read: click on the item (sets seen too)
    seen --> read: click on the item
    unseen --> [*]: retention job after 90 days
    seen --> [*]: retention job after 90 days
    read --> [*]: retention job after 90 days
```

No path goes back. No person deletes a row (BR20).

## Where the code lives

| Part | Place | Reason |
|---|---|---|
| Recipient resolver | `apps/api/src/modules/application/ticket/notification/`, a pure function in the service file (no Prisma) | Rule A02 forbids a service import across top-level features. The ticket services import the writer from their own top-level feature `ticket` (ADR 0018) |
| Writer `notifyTicketEvent(tx, event)` | same service file. Takes the transaction client of the caller (A05) | It runs inside the locked transaction of each ticket event (BR6) |
| Bell reads and marks | same folder: `notification.{schema,service,controller,route}.ts` | One feature folder for the table |
| Target job, retention job | `apps/api/src/modules/application/ticket/notification/jobs/`: `*.queue.ts`, `*.worker.ts`, `*.service.ts` | The pattern of `modules/auth/cleanup/`. The worker registers them (J01) |
| Web | `apps/web/src/features/ticket/notification/`; the bell component goes into `components/layout/topbar.tsx` | Module parity: the BE path `ticket/notification` (FL rules) |
| Contract | `packages/shared/src/ticket/notification/notification.schema.ts`; enums in `packages/shared/src/enums.ts` | H01 |

## Event write

Every ticket event of README → Events and recipients runs this step in its own locked transaction. The step comes after the history row and before the commit (ADR 0013 decision 2, ADR 0018).

```mermaid
sequenceDiagram
    actor U as Actor
    participant A as ticket service
    participant N as notifyTicketEvent
    participant DB as PostgreSQL
    U->>A: action (for example assign)
    A->>DB: BEGIN, lock the ticket row
    A->>A: checks (version, validator, fields)
    A->>DB: update ticket (version + 1), insert history row
    A->>N: event (type, number, version, actor, actor role, requester, assignee, previous assignee)
    N->>DB: read the ids of every IT Admin (only when the event needs them)
    N->>N: resolve recipients, remove the actor, one row per person
    N->>DB: insert notifications, ON CONFLICT DO NOTHING
    A->>DB: COMMIT
    A->>A: logActivity (outside the transaction)
```

| Step | Decision |
|---|---|
| Input | `type`, `ticket_number`, `version` (after the change), `actor_id`, `actor_role` (the sender kind of the event: `requester`, `it_staff`, or `it_admin`; it follows the grants of the actor, not a role of the session). `actor_role` is a field of the in-process event, set at the event time. It is never a column and never an authorization role. Other input: `requester_id`, `assignee_id` (after the change), `previous_assignee_id` (reassign only) |
| IT Admin set | One query: the ids of the holders of `ticket:assign` in `person_permissions` (`personIdsHolding`; BR4; replaced `holds_it_admin_key`, rbac 2026-12-17). It runs only for events 1, 2, 8 (no assignee), 10, and 12. An `is_system` person without the key is not in it |
| Resolver | A pure function. It applies the table below, removes the actor (BR2), and keeps one row per person with the audience order `requester`, `assignee`, `previous_assignee`, `it_admin` (BR3, A2). An empty result writes nothing |
| Insert | One `createMany` with `skipDuplicates` (BR7). `staff_id` is the new assignee for events 4 and 5. `dedupe_key` is `<type>:<number>:v<version>` (data.md) |
| Failure | Any error rolls the whole action back (BR6). The caller answers its usual error. No retry path exists, because nothing was written |
| Cost | At most two queries per event (D09). No query runs for each recipient |

### Recipient table (the resolver)

| Event `type` | Requester (`requester`) | Assignee after the change (`assignee`) | Old assignee (`previous_assignee`) | Every IT Admin (`it_admin`) |
|---|---|---|---|---|
| `ticket_created` | – | – | – | yes |
| `ticket_cancelled` | – | – | – | yes |
| `ticket_rejected` | yes | yes, when set | – | – |
| `ticket_assigned` | yes | yes | – | – |
| `ticket_reassigned` | yes | yes | yes | – |
| `work_started` | yes | – | – | – |
| `info_requested` | yes | – | – | – |
| `requester_replied` | – | yes, when set | – | yes, when the ticket has no assignee (BR22) |
| `it_replied` | yes | yes, when `actor_role` is `it_admin` | – | – |
| `ticket_resolved` | yes | – | – | – |
| `ticket_reopened` | – | yes | – | yes |
| `ticket_closed` | yes | yes, when `actor_role` is `it_admin` | – | – |

`target_missed` has no row here: the target job writes it (below). The actor is removed after the table, for every row. S10 adds its types and the branch "prioritas pernah turun" of `requester_replied` to this table (user Q8).

### Writers (call sites)

S9 builds in wave W5, after S2, S3, S5, and S6 (PRD → Build order, D11), so every call site exists. Each call is one line in the transaction of the action.

| Slice | Action | Event `type` | Note |
|---|---|---|---|
| S2 | create (T1) | `ticket_created` | Version 1. Only the first insert writes. Both replay paths of S2 (the read before the insert, and the P2002 catch) write nothing (AC25) |
| S2 | cancel (T4) | `ticket_cancelled` | |
| S3 | reply of the Requester | `requester_replied` | S3 BR4: only while `new` |
| S5 | assign (T6) | `ticket_assigned` | |
| S5 | reassign (T8) | `ticket_reassigned` | `previous_assignee_id` is the assignee before the change |
| S5 | reject (T5) | `ticket_rejected` | |
| S6 | start (T7) | `work_started` | |
| S6 | request information (T9) | `info_requested` | Only this event, not also `it_replied` (A4) |
| S6 | reply of the Requester in `in_progress`, and T10 | `requester_replied` | T10 writes only this event (A4) |
| S6 | reply of the IT Staff or the IT Admin | `it_replied` | |
| S6 | resolve (T12) | `ticket_resolved` | |
| S6 | still broken (T13) | `ticket_reopened` | |
| S6 | close (T14) | `ticket_closed` | |

S2 edit, S3 delete of a reply or an attachment, S5 change type, and S5 change priority write no notification (user Q2). The S6 action names are those of FRM-IT-03 §VII. When S6 locks its contract, the plan maps each row to the S6 endpoint.

## Target job

| Item | Decision |
|---|---|
| Schedule | BullMQ Job Scheduler with the fixed id `notification-target-missed`, pattern `*/5 * * * *`, `tz` `Asia/Jakarta` (J09, A1) |
| Lock | Redis `SET NX` with a TTL, released in `finally` (the pattern of `modules/auth/cleanup/cleanup.queue.ts`). A run that does not get the lock ends at once |
| Work | One SQL statement (tagged template, D04): select the tickets with `status` in (`new`, `in_progress`), `assignee_id` set, and `target_at < now` (a target equal to `now` is not late: BR26, ADR 0020 decision 3). For each, the recipients are the assignee and every IT Admin, one row per person (assignee first). The IT Admins are fixed at the first run of a target (D1): the IT Admin branch adds a row only when no `target_missed` row with this `dedupe_key` exists yet, so a person who becomes an IT Admin later gets none for it. The assignee branch has no such guard, so a new assignee gets one at the next run. Two limits: the guard reads the rows of the statement snapshot, so it relies on the Redis lock for runs that do not overlap; and the retention job can delete the rows of a target that is still late, so the next run writes the current set again (accepted limit, user 2026-12-18: a target late for more than 90 days is rare, so no first-run mark column or table). Insert with `ON CONFLICT (recipient_id, dedupe_key) DO NOTHING`. `dedupe_key` is `target_missed:<number>:t<target_at epoch ms>` |
| `now` | The service takes `now` as an argument with the default of the database clock, so a test passes a fixed value (AC15, AC18) |
| Idempotency | The unique index makes a second run, a retry, and a parallel run write nothing new (BR7, AC16, AC26, J03). The lock only saves work |
| Actor | None. The job is the system, so nobody is removed (BR2 needs an actor) |
| `waiting_requester` | Not selected: the target stops while the ticket waits (FRM-IT-03 §VIII, AC17) |
| A new target | Gives a new key, so a new notification when it passes too (BR9, AC19) |
| Index | `tickets (status, target_at)` (data.md) |
| Failure | BullMQ retries 3 times with exponential backoff (J05). The next run in 5 minutes covers a lost run, because the query reads every past target that has no row yet |

## Retention job

| Item | Decision |
|---|---|
| Schedule | Job Scheduler id `notification-retention`, pattern `30 2 * * *` (02:30 WIB, after the session cleanup at 02:00), `tz` `Asia/Jakarta` |
| Lock | Redis `SET NX`, released in `finally` |
| Work | Delete the rows with `created_at < now - 90 days`, in batches of at most 10 000 rows per statement, until a batch deletes none (S22). Log the count with winston |
| Idempotency | A second run finds nothing to delete |
| Activity log | None: the job is the system, and no person acts |

## Bell reads

| Read or write | Decision |
|---|---|
| List | `WHERE recipient_id = person ORDER BY id DESC LIMIT 20`, with the ticket (`number`, `title`) and the staff (`id`, `name`) in the same query. A second query counts `seen_at IS NULL` for the person. Two queries in total |
| Seen | One `UPDATE ... SET seen_at = now WHERE recipient_id = person AND seen_at IS NULL AND id <= up_to_id`, then the count. No transaction is needed: one write |
| Read | One `UPDATE ... SET read_at = now, seen_at = COALESCE(seen_at, now) WHERE id = :id AND recipient_id = person AND read_at IS NULL`. A count of 0 then reads the row: missing or not own gives 404; already read gives 200 with no change |
| Concurrency | No version. The marks only move forward, so two tabs that mark at once end in the same state |

## Web flow

| Case | Decision |
|---|---|
| Poll | One query for `GET /notifications` with a refetch every 60 seconds. The refetch pauses while the tab is hidden and runs at once when the tab is visible again (TanStack Query `refetchInterval` and `refetchOnWindowFocus`, BR17). One observer only: the bell in the top bar |
| Open | The panel refetches the list. When the answer has `unseen_count` above 0, the web sends seen with the largest `id` of the list, then sets the count to the answer |
| Click | The web sends read when `read_at` is null, then opens the link of ui.md → Link per recipient, then closes the panel. A failed read still opens the link |
| Logout | The query cache is cleared with the session, as for every query (S2 BR25 flow) |
| Unknown type | The fallback text of ui.md → Event text |

## Jobs and cross-module calls

| Name | Kind | Detail | Status |
|---|---|---|---|
| `notifyTicketEvent` | call from the ticket services of S2, S3, S5, S6 | Same top-level feature `ticket`, so rule A02 holds | planned |
| IT Admin set | table read of `persons` inside the notification service | No import of the S1 person service (A02) | planned |
| Target job | BullMQ, worker process | `ticket/notification/jobs/` | planned |
| Retention job | BullMQ, worker process | same folder | planned |
| R002 exempt list | `apps/api/scripts/conventions/r002-log-activity.ts` | The seen and read handlers, each with its reason (api.md → Activity log) | planned |

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../ticket/assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../architecture/0025-ticket-helpers.md). Two types, `ticket_helper_added` and `ticket_helper_removed`, audience `helper`, actor excluded, the new PIC excluded from "removed"; lateness recipients unchanged (BR43, AC101).
