# Ticket assignment — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base model of the ticket: [`../data.md`](../data.md) (slice S2). Decision record: `docs/architecture/0013-ticket-change-contract.md` (history and version) and `docs/architecture/0015-working-time-and-assignment-validator.md` (validator key and working time).

S5 adds one model (`TicketTargetDefault`). It changes two models: `Ticket` gets the assignee, and `TicketChange` gets five new type values. `Person` gets a back-relation only, with no column and no DDL.

## Model

```mermaid
erDiagram
    PERSON ||--o{ TICKET : "requests (requester_id)"
    PERSON |o--o{ TICKET : "works on (assignee_id, nullable)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    PERSON ||--o{ TICKET_CHANGE : "acts (actor_id)"
    TICKET {
        int number PK
        string assignee_id FK "new, null until assigned"
        enum priority "set by assign"
        datetime target_at "set by assign"
        int version
    }
    TICKET_CHANGE {
        int id PK
        enum type "adds 5 values"
    }
    TICKET_TARGET_DEFAULT {
        enum priority PK "high medium low"
        int resolution_hours "1 to 720"
        datetime updated_at
    }
```

`TICKET_TARGET_DEFAULT` has no relation. A ticket stores its own target and never reads the default again (BR10).

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | New column `assignee_id` (nullable). `priority` and `target_at` of S2 get their writer | FK `assignee_id` → `persons.id`, `onDelete: Restrict`. CHECK `tickets_assignment_complete`: `num_nulls(assignee_id, priority, target_at) IN (0, 3)`, so the three values are all set or all empty (BR4, BR19, D13) | `@@index([assignee_id, status])` (FK, staff filter, open count); `@@index([status, number])` (oldest-first view `unassigned`) | planned |
| `TicketChange` (`ticket_changes`) | Five new values of `TicketChangeType` (below). No new column | unchanged | unchanged | planned |
| `TicketTargetDefault` (`ticket_target_defaults`) | New. One row for each priority: the default hours (BR10) | PK `priority` (enum `TicketPriority`); CHECK `ticket_target_defaults_hours_range`: `resolution_hours BETWEEN 1 AND 720` (A12, D13) | the PK | planned |
| `Person` (`persons`) | Back-relation `assigned_tickets` only. The two relations to `Ticket` get names (`TicketRequester`, `TicketAssignee`) because Prisma needs them for two relations between one pair of models | none | none | planned |

The migration is one logical change (D01), named `ticket_assignment`. It is a `--create-only` migration because it holds hand SQL. The SQL is the five `ALTER TYPE ... ADD VALUE`, the CHECK of `tickets`, the CHECK of the defaults, and the insert of the three default rows (8, 24, 48). The insert follows the category rows of S1: the migration seeds data that the product needs (AC27). A new enum value cannot be used in the transaction that adds it (H06). The migration uses none. The migration touches no existing row: every S2 ticket has the three values empty, so the CHECK holds.

Tickets of S2 keep `assignee_id` null. No backfill exists.

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `TicketChangeType` | `TICKET_CHANGE_TYPE` in `packages/shared/src/enums.ts` | S2: `created`, `edited`, `cancelled`. S5 adds `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized` | planned |

`TicketPriority` and `TicketStatus` do not change. `bun run check:parity` fails when the two lists differ (D06).

One constant is new and is not an enum: `TICKET_OPEN_STATUSES` in `packages/shared/src/enums.ts` (value `new`, `in_progress`, `waiting_requester`). The count `open_tickets` uses it, and S7 reuses it for the load of the staff.

Why five types and not one `assignment_changed`: each action has its own history shape. Each has its own label in the Riwayat section (ADR 0013 decision 3). A reader filters by type without parsing the JSON. The cost is five `ADD VALUE` statements in one migration.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Ticket` (`tickets`) | `number`; `(requester_id, idempotency_key)` | `assignee_id`, `priority`, and `target_at` depend on the ticket and are facts of its current state. The assignee name is not stored: the read joins it (S1 A6) | BCNF |
| `TicketTargetDefault` (`ticket_target_defaults`) | `priority` | `resolution_hours` and `updated_at` depend on the priority | BCNF |

Values that look derived, with their reason (`backend-database` → schema-design §1):

- `Ticket.target_at` is a business input of the IT Admin. The default hours only propose it. After the write it is the ticket's own fact. A later change of a default never recomputes it (BR8, BR10).
- `open_tickets` of a person is derived and is not stored. A filtered relation count reads it for the page of persons in one query. A stored counter would need an atomic update at each status change of S6 and S10 (D08), and the read is cheap.
- The reject reason is not a column of `tickets`. The history row of type `rejected` holds it in `after.reason`. `rejected` is final, so a ticket has at most one such row. A column would repeat the same text in two places that must agree. The detail reads the row through the unique key `(ticket_number, version)`. Revisit when S6 adds a solution text with the same display.
- `TicketChange.before` and `after` of the new types hold the assignee as `{ id, name }` as it was then. The read replaces `name` with the current name when the person exists (flow.md → History rows).

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `tickets.assignee_id` | kept | BR4, BR12 use it. The FK is `Restrict`, like the other person FKs |
| `tickets.assigned_at` | not taken | No S5 rule reads it. The history row holds the time of the assignment (BR16). A later slice adds a nullable column when it needs one (S7 load, S10) |
| `tickets` index list of §XIII (`(assignee_id, status)`, `(status, updated_at)`, `(status, target_at)`) | changed | `(assignee_id, status)` is taken. `(status, number)` is added for the oldest-first view. `(status, updated_at)` and `(status, target_at)` come with the query that needs them (D02), after an `EXPLAIN` in the plan |
| `target_defaults` (`priority` PK, `resolution_hours`, `version`) | changed | Table name `ticket_target_defaults` (the model prefix of S2). `resolution_hours` is kept. `version` is not taken: the three numbers carry no invariant between them, and the last write wins (api.md → Default hours). The activity log records each change |
| `ticket_events` | see S2 | The history table is `ticket_changes` (S2 data.md). S5 adds its types |
| `holidays` | not taken | S8 |
| `notifications` | not taken | S9 |

L137 check: `scripts/`, `prisma/seed-data/`, `packages/shared/scripts/`, and the test fixtures hold no `assignee`, `priority`, or `target_at` column (grep run 2026-12-16 on the S5 worktree). One writer must change: `resetDatabase()` in `apps/api/src/test/setup.ts`. It runs `TRUNCATE ticket_changes, tickets RESTART IDENTITY`, which clears the new column with the rows. The same function must restore the three rows of `ticket_target_defaults` to 8, 24, and 48. A test changes them (AC28, AC29), and the migration seeds them once. A test fixture that writes a ticket with a priority must also write an assignee, or the CHECK refuses the row. That is the intended effect.

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Ticket` | never (S2) | Kept. No route deletes it or its assignee (BR19) | The FK `Restrict` also blocks the deletion of an assignee while a ticket points to that person |
| `TicketChange` | never, no update path (S17) | Kept with its ticket | A correction is a new row |
| `TicketTargetDefault` | never | Three fixed rows. No route inserts or deletes a row. The PUT updates the three rows | A missing row is a defect. The service answers a server error and does not invent a value |

The retention job of S1 stays open (S2 A6). With S5 a person who is the assignee of a ticket cannot be deleted, because of the FK.

## Data rules

- The three values `assignee_id`, `priority`, and `target_at` are all set or all empty. The database refuses a row with a mix (D13). No action clears them: a reassign names another person (BR19).
- A rejected ticket keeps its assignee (A9) and its priority and target. An unassigned reject has all three empty. Assign (T6) sets all three together, and change priority keeps the target. The CHECK holds.
- A later slice that clears the assignee, the priority, or the target must clear all three or change this CHECK.

### Writers of `assignee_id`, `priority`, `target_at`

Every path that writes a ticket in S1, S2, and S5, with what it writes to the three columns.

| Writer | Writes | Note |
|---|---|---|
| S1 | none | S1 has no ticket write. It reads `persons`, `departments`, and `categories` |
| S2 create (`POST /tickets`) | all three null | The create schema has no input for them (S2 BR5) |
| S2 edit (`PATCH /tickets/:number`) | none | Writes title, description, type, category |
| S2 cancel (`POST /tickets/:number/cancel`) | none | Writes the status |
| S5 assign | all three set | One `UPDATE` with the three values |
| S5 reassign | `assignee_id`; `priority` and `target_at` only when sent, never null | The ticket already has all three |
| S5 change_priority | `priority`, and `target_at` when sent, never null | The ticket already has all three |
| S5 reject | none | An assigned ticket keeps all three. An unassigned ticket keeps all three empty |
| S5 change_type | none | Writes type and category |
| `resetDatabase()` | truncate | Removes the rows |

No release and no data exist before S7. So no stored row can violate the CHECK at migration time: the migration adds the CHECK while every row has all three null. S6 and later slices are bound by the guard sentence above.
- `Ticket.version` rises by 1 in the same statement that writes the change (`{ increment: 1 }`, D08), inside the locked transaction (flow.md → Write shape).
- `ticket_target_defaults.resolution_hours` is an `Int`. The range 1 to 720 gives at most 30 days of hours (A12).
- Times are stored in UTC. The proposal and the weekday check use Asia/Jakarta (ADR 0015).
- Search: no trigram index in S5. The IT queue search is `contains` on `title` over all tickets, with the status and assignee filters before it. The plan runs `EXPLAIN` on a seeded table. It adds a `pg_trgm` index in a later migration when the result needs it (S22, D02). The expected volume is `TBD <!-- verify with the process owner: tickets per year -->`.
- Row bounds: the queue answer holds at most 100 rows (D10). The staff options read holds at most 100 persons. The history read is paged.

## Planned start and finish

Status: implemented (`docs/plans/2026-12-18-ticket-target-start.md`, branch `feature/ticket-target-start`, QA pending). Decision record: [ADR 0024](../../../architecture/0024-ticket-planned-start.md). Rules: [README → Planned start and finish](README.md#planned-start-and-finish).

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | New column `planned_start_at` (`DateTime?`, UTC). "Target Mulai" on the screens. `target_at` stays "Target Selesai" | CHECK `tickets_planned_start_assigned`: `planned_start_at IS NULL OR assignee_id IS NOT NULL`. CHECK `tickets_planned_start_order`: `status <> 'new' OR planned_start_at IS NULL OR target_at > planned_start_at` (D13). The order CHECK ends when work begins (README → Q10) | none. The calendar reads the column on rows that the status index already selects (it-calendar data.md) | implemented |

The migration is one logical change (D01), named `ticket_planned_start`. It is a `--create-only` migration for the two hand CHECKs. It adds the column and the CHECKs and changes no row. Every existing row has `planned_start_at` null, so both CHECKs hold. The wait shift writes `target_at` only on `waiting_requester` tickets, so it never meets the order CHECK. No backfill: BR34 forbids an invented start.

- `planned_start_at` is a business input of the IT Admin, or the server `now` of the request for the mode `now`. It is not derived: the mode is not stored, and no rule reads it after the save (ADR 0024 decision 2). Form: BCNF (it depends on the ticket only).
- The actual start stays the earliest `ticket_changes` row of type `started` (S6). No `started_at` column is added.
- The history JSON of `assigned`, `reassigned`, and `reprioritized` may hold `planned_start_at` as an ISO 8601 UTC string, or null for an older assignment.

### Writers of `planned_start_at`

| Writer | Writes | Note |
|---|---|---|
| S2 create | null | The create schema has no input for it |
| S5 assign | set (always) | BR25. The mode `now` stores the request `now` |
| S5 reassign, change priority | set, only when the request carries a start that differs from the stored one | Only while the status is `new` (validator `change_start`) |
| S5 reject, change type; S6 start, request info, resolve, reopen, close; S10 jobs; the Requester answer | none | The wait shift moves `target_at` only (BR33) |
| `resetDatabase()` | truncate | Removes the rows |

L137 check: grep `planned_start` in `scripts/`, `prisma/seed-data/`, `packages/shared/scripts/`, and the test fixtures at the contract task. A fixture that inserts a ticket with `planned_start_at` must also set an assignee, and a `new` fixture needs a later `target_at`, or a CHECK refuses it. That is the intended effect.

## Multiple IT staff per ticket

Status: implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`, branch `feature/ticket-multi-assignee`, QA pending). Decision record: [ADR 0025](../../../architecture/0025-ticket-helpers.md).

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `TicketHelper` (`ticket_helpers`) | New. One row per helper of a ticket | PK `(ticket_number, person_id)`; FK `ticket_number` → `tickets.number` `Restrict`; FK `person_id` → `persons.id` `Restrict`; deferred constraint triggers (below) | `@@index([person_id])` (worklist, counter, open count, workload, calendar filter) | implemented |
| `Ticket`, `Person` | Back-relations only: `Ticket.helpers`, `Person.helper_tickets` (relation name `TicketHelperPerson`). No column | unchanged | unchanged | implemented |
| `Notification` | `NotificationType` + `ticket_helper_added`, `ticket_helper_removed`; `NotificationAudience` + `helper` | `notifications_staff_by_type` unchanged: helper notices have `staff_id` null | unchanged | implemented |

Migration `ticket_helpers` (D01, `--create-only` for the hand SQL): the table, FKs, index, three `ALTER TYPE … ADD VALUE`, and two constraint triggers. No new enum value is used in the same transaction (H06). No row changes; existing tickets have no helpers (A17).

### Invariants (D13)

- `ticket_helpers_need_pic` — `CONSTRAINT TRIGGER … AFTER INSERT OR UPDATE ON ticket_helpers DEFERRABLE INITIALLY DEFERRED`: the ticket has a non-null `assignee_id` that differs from `person_id`.
- `tickets_pic_not_helper` — `CONSTRAINT TRIGGER … AFTER UPDATE OF assignee_id ON tickets DEFERRABLE INITIALLY DEFERRED`: no `ticket_helpers` row of the ticket exists when `assignee_id` is null, and none has `person_id = assignee_id`.
- Migration `20261218160000_ticket_helpers_live_row` makes `ticket_helpers_need_pic` skip a row deleted later in the same transaction (BE security F4).
- Deferred, so the service may delete the new PIC's helper row and update `assignee_id` in either order inside one transaction. The service checks the same rules first under the ticket row lock (D14) and answers 422; the triggers are the second line.
- "A helper holds `ticketing:ticket:work`" is checked when added only (A16), so it is a service rule, not a constraint.

### Other decisions

- Delete strategy (D11): a removed helper is a hard delete of its row; the history row (`TicketChange.before/after.helpers`) keeps the record. A ticket is never deleted. The FK `Restrict` blocks deleting a person who is a helper, as for the PIC.
- Normalization: BCNF. The helper name is not stored on the row; reads join `persons`. History stores `{ id, name }` sorted by name, as the assignee is.
- Writers: assign (insert), reassign (delete the new PIC's row; replace when `helper_ids` is sent), change priority (replace when sent), `resetDatabase()` (truncate `ticket_helpers` with the tickets).
- L137: grep `ticket_helpers` in `scripts/`, seeds, and fixtures at the contract task.
