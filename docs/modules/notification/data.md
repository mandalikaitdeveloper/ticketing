# Notification — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Decision record: `docs/architecture/0018-ticket-notification-write.md`.

S9 adds one model (`Notification`) and two enums. It adds one index to `Ticket`. `Person` and `Ticket` get back-relations only.

## Model

```mermaid
erDiagram
    PERSON ||--o{ NOTIFICATION : "receives (recipient_id)"
    PERSON |o--o{ NOTIFICATION : "is named (staff_id, nullable)"
    TICKET ||--o{ NOTIFICATION : "is about (ticket_number)"
    NOTIFICATION {
        int id PK "identity, also the order key"
        string recipient_id FK
        int ticket_number FK
        enum type "13 values in S9"
        enum audience "requester assignee previous_assignee it_admin"
        string staff_id FK "set only for assigned and reassigned"
        string dedupe_key "type:number:ref"
        datetime created_at
        datetime seen_at "null until seen"
        datetime read_at "null until read"
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Notification` (`notifications`) | New. One row for each recipient of each event (BR1, BR3) | PK `id` (`Int`, identity). FK `recipient_id` → `persons.id`, FK `staff_id` → `persons.id`, FK `ticket_number` → `tickets.number`, all `onDelete: Restrict`. `@@unique([recipient_id, dedupe_key])` (BR3, BR7). CHECK `notifications_staff_by_type`: `staff_id` is set exactly when `type` is `ticket_assigned` or `ticket_reassigned`. CHECK `notifications_read_after_seen`: `read_at IS NULL OR seen_at IS NOT NULL` | `@@index([recipient_id, id])` (the panel read); `@@index([recipient_id, seen_at])` (the count); `@@index([ticket_number])` (FK); `@@index([staff_id])` (FK); `@@index([created_at])` (retention) | planned |
| `Ticket` (`tickets`) | New index only. Back-relation `notifications` | unchanged | `@@index([status, target_at])` (the target job, FRM-IT-03 §XIII; deferred by S5 data.md → Reference check until a query needs it) | planned |
| `Person` (`persons`) | Back-relations `notifications` (`NotificationRecipient`) and `named_in_notifications` (`NotificationStaff`). No column | none | none | planned |

The migration is one logical change (D01), named `ticket_notification`. It is a `--create-only` migration because it holds hand SQL: the two CHECK constraints. It touches no existing row.

Why `id` is an `Int` identity and not a UUID: the panel orders by `id` descending. A UUID tie-breaker is random (L140). The identity grows with each insert, so the order is the insert order, and `created_at` stays for display and retention. The id is guessable, so the ownership check carries the protection (BR18, OWASP API1).

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `NotificationType` | `NOTIFICATION_TYPE` in `packages/shared/src/enums.ts` | `ticket_created`, `ticket_cancelled`, `ticket_rejected`, `ticket_assigned`, `ticket_reassigned`, `work_started`, `info_requested`, `requester_replied`, `it_replied`, `target_missed`, `ticket_resolved`, `ticket_reopened`, `ticket_closed` | planned |
| `NotificationAudience` | `NOTIFICATION_AUDIENCE` in `packages/shared/src/enums.ts` | `requester`, `assignee`, `previous_assignee`, `it_admin` | planned |

`bun run check:parity` fails when a Prisma enum and its shared list differ (D06). S10 adds its types with `ALTER TYPE ... ADD VALUE` (H06, additive). The web renders an unknown type with a fallback text (ui.md → Event text).

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Notification` (`notifications`) | `id`; `(recipient_id, dedupe_key)` | `type`, `audience`, `staff_id`, `ticket_number`, and `created_at` are facts of the event for this recipient. `seen_at` and `read_at` are the state of this row. No column repeats a ticket or person fact | BCNF |

Values left out on purpose:

- No `message` column (FRM-IT-03 §XIII names one). The web renders the text from `type`, `audience`, the ticket number, and the current staff name (user Q9, BR15). A stored text would copy user data, go stale after a rename, and need a retention of its own.
- No title column. The read joins the current title of the ticket (user Q9).
- No `actor_id`. No event text names the actor, and the history of the ticket already records it (S17). The actor only filters the recipients (BR2).
- `priority` (nullable `TicketPriority`) is the new level of a `priority_dropped` notice (BR23, migration `notification_drop_priority`). The waiting job writes it in the same insert. The migration backfilled old rows from the `ticket_changes` row of the same version (the suffix `:v<version>` of `dedupe_key`); a row with no history row keeps NULL. The CHECK `notifications_priority_by_type` runs one way: a level needs the type `priority_dropped`. A level on the `priority_dropped` notice may be NULL only for such an old row.
- `staff_id` is the IT Staff named by the event at that time: the new assignee of an assign or a reassign. The text shows the current name of that person (S1 A6).
- The `dedupe_key` holds the ticket number, which `ticket_number` also holds. The key is a guard value, not a fact to read. It keeps one unique index for every kind of event, also the S10 schedules (FRM-IT-03 §XV).

## `dedupe_key`

| Event source | Key | Why it is unique per event |
|---|---|---|
| A ticket action (events 1 to 9, 11 to 13 of README → Events and recipients) | `<type>:<number>:v<version>`. `<version>` is the ticket version after the change | Each change raises the version by 1 and writes one history row with the unique `(ticket_number, version)` (ADR 0013) |
| The target job (event 10) | `target_missed:<number>:t<target_at as epoch milliseconds>` | One notification for each target value (BR8, BR9) |
| S10 schedules | `<type>:<number>:s<schedule time as epoch milliseconds>` (S10 decides) | FRM-IT-03 §XV: type, ticket, recipient, and schedule time |

The recipient is the other column of the unique index, so the key never names the person. A key is at most 64 characters (`VarChar(64)`). The longest type has 17 characters, a number at most 10 digits, and an epoch in milliseconds 13.

## Reference check

| Reference element (FRM-IT-03 §XIII) | Decision | Reason |
|---|---|---|
| `notifications.user_id` | changed: `recipient_id` | The repo names a person reference by its purpose in the row (`requester_id`, `assignee_id`, `actor_id`) |
| `notifications.ticket_id` | changed: `ticket_number` | The ticket key is its `number` (S2 data.md, L048) |
| `notifications.type` | kept as an enum | 13 values in S9 |
| `notifications.message` | not taken | See Normalization (user Q9) |
| `notifications.dedupe_key` (unique) | changed: unique with `recipient_id` | One event writes one row for each recipient. A key unique alone would need the recipient inside the text |
| `seen_at`, `read_at`, `created_at` | kept | BR11 to BR13 |
| `audience`, `staff_id` | added | The link of the old IT Staff (BR16, user Q6) and the staff name of the text (BR15) |
| tickets index `(status, target_at)` | added now | The target job is its first query (D02) |

L137 check: `scripts/`, `apps/api/prisma/`, `packages/shared/scripts/`, and the test fixtures hold no `notifications` table or column (grep run 2026-12-16 on this worktree). `resetDatabase()` in `apps/api/src/test/setup.ts` must clear `notifications` before `tickets` and `persons`, because of the `Restrict` FKs (L144).

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Notification` | hard delete by the retention job only | Rows older than 90 days, seen or not (BR20, user Q5). No route deletes a row | A notification is a pointer to the ticket, not a record. The ticket history stays the record (S17) |
| `Ticket`, `Person` | never (S2, S1) | Kept | The `Restrict` FKs of `notifications` never block a delete, because no delete path exists |

## Data rules

- One row for each recipient and event. The unique index refuses a second one, and every writer uses `ON CONFLICT DO NOTHING` (Prisma `createMany` with `skipDuplicates`) (BR3, BR7, D13).
- `seen_at` and `read_at` only move from null to a time. No path sets them back to null. A read sets `seen_at` too when it is null, so the CHECK holds.
- `audience` holds one value per row. A person in two groups of one event gets one row with the first audience of the order `requester`, `assignee`, `previous_assignee`, `it_admin` (A2).
- Times are stored in UTC and shown in Asia/Jakarta (S2 BR18).
- Row bounds: the panel read returns at most 20 rows (BR14). The count reads the unseen rows of one person, at most 90 days of them (BR20).
- Volume: one row for each recipient of each event. With 2 IT Admins and 30 tickets a day, event 1 writes 60 rows a day. The expected volume is `TBD <!-- verify with the process owner: tickets per day and IT Admin count -->`. The 90-day retention bounds the table.
