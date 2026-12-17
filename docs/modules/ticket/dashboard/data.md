# Ticket dashboard cards — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base models: [`../data.md`](../data.md) (S2) and [`../assignment/data.md`](../assignment/data.md) (S5). Decision record: `docs/architecture/0020-dashboard-read-model-and-late-predicate.md`.

S12 adds no model, no column, and no enum value. It reads `tickets`, `ticket_changes`, and `persons`, and it adds one index to `tickets`. Every number of the dashboard is derived at the read (BR10, A3).

## Model

```mermaid
erDiagram
    PERSON |o--o{ TICKET : "works on (assignee_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    PERSON {
        string id PK
        string name
        bool is_system "holders of ticket:work come from person_permissions"
    }
    TICKET {
        int number PK
        enum status
        datetime target_at "S5, moved by S6 T10"
        string assignee_id FK
        datetime first_responded_at "S6, read by S12"
    }
    TICKET_CHANGE {
        int ticket_number FK
        enum type "assigned = first assignment"
        datetime created_at
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | No column. Reads `status`, `target_at`, `assignee_id`, `title`, and the S6 column `first_responded_at` | unchanged | `@@index([status, target_at])` (late read, BR3, BR4) exists from the S9 migration `ticket_notification` and is reused. New `@@index([first_responded_at])` (30-day read, BR8): the S6 lock declares none (lock check, 2026-12-16) | planned |
| `TicketChange` (`ticket_changes`) | none. The service reads the `assigned` row of a ticket | unchanged | the unique `(ticket_number, version)` serves the read by ticket | planned |
| `Person` (`persons`) | none. The service reads `id`, `name`, and the holders of `ticket:work` through `person_permissions` (replaced `holds_it_staff_key`, rbac 2026-12-17) | unchanged | none added. The workload read starts from the open tickets and the holders of `ticket:work` (flow.md → Reads) | planned |

The migration is one logical change (D01), named `ticket_dashboard_cards`. It holds only the `CREATE INDEX` statement on `first_responded_at` that Prisma declares, so it needs no hand SQL. It touches no row.

## Enums and constants

No Prisma enum changes. One constant is new and is not an enum: `TICKET_LATE_STATUSES` in `packages/shared/src/enums.ts` (value `new`, `in_progress`). It sits next to `TICKET_OPEN_STATUSES` of S5. The late read, the workload late count, and the late flag of S6 use it (ADR 0020 decision 3).

## Normalization

S12 adds no table and no stored value. Every value of an answer is derived at the read:

| Value | Derived from | Why not stored |
|---|---|---|
| late count and late rows | `status` in `TICKET_LATE_STATUSES` and `target_at < now` | It changes with time alone, with no write that could update a stored flag (README weak point 4) |
| `late_minutes` | `now - target_at` | the same |
| `open_count`, `late_count` per person | a grouped count of `tickets` by `assignee_id` | A stored counter needs an atomic update at every status change of S5, S6, and S10 (D08). S5 made the same choice for `open_tickets` |
| first assignment time | the `created_at` of the `assigned` row of the ticket | The history row is the record of the assignment (S5 BR16). A column `assigned_at` repeats it (D13: one source of truth) |
| `average_minutes`, `ticket_count` | `first_responded_at` and the first assignment time over 30 days | A snapshot goes stale and needs a job. The read is one aggregate over an index range |

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `tickets.first_responded_at` ("Balasan IT pertama"; §XV "Isi first_responded_at jika masih kosong" at the first IT reply or question, and at T12) | read, not written | S6 owns the column and its writers (PRD → S6 scope; README BR9). S12 needs it at its contract lock (flow.md → Contract lock check) |
| `tickets.assigned_at` ("Penugasan pertama"; §XV "T6 … isi assigned_at") | not taken | The `assigned` history row holds the same time (S5 BR16). A column would need a backfill and a new writer in the S5 assign code. S5 made the same choice (`../assignment/data.md` → Reference check) |
| §XIII index `(status, target_at)` | taken, already present | The late read filters by status and orders by target (BR3, BR4). The S9 migration `ticket_notification` added it before the S12 lock. The plan confirms the use with one `EXPLAIN` on a seeded table |
| §XIII indexes `(status, updated_at)`, `(status, next_priority_drop_at)` | not taken | No S12 read uses them. S10 owns the priority drop |
| §XIV `GET /api/dashboard` | changed | One endpoint per card (api.md → Endpoints) |
| `notifications`, `holidays` | not taken | S9, S8. The late time is calendar time (A1), so holidays do not change it |

L137 check: S12 adds no invariant (no CHECK, no trigger, no unique index), so no fixture or script can break. The new indexes change no write.

## Delete strategy (D11)

S12 adds no data, so it has no delete strategy. The models it reads keep theirs: `Ticket` and `TicketChange` are never deleted (S2), and a person who is an assignee cannot be deleted (S5, FK `Restrict`).

## Data rules

- A late ticket has the status `new` or `in_progress` and `target_at < now`, with `now` taken once per request (BR3, flow.md → Time). `target_at` equal to `now` is not late.
- A late ticket always has an assignee and a target, because the CHECK `tickets_assignment_complete` ties them (S5 data.md).
- A ticket has at most one `assigned` history row. The assign action (T6) needs a ticket with no assignee, and no action clears an assignee (S5 BR19). A reassign writes `reassigned`. The read still takes the earliest `assigned` row, so a second row in a later slice cannot double a ticket.
- A ticket with `first_responded_at` and no `assigned` row is not in the average (BR8: "never assigned").
- Times are stored in UTC. The 30-day window is 720 hours back from `now`. Asia/Jakarta has no daylight saving time, so the window is the same in local time.
- Row bounds: the late answer holds at most 5 rows. The workload answer holds one row per IT Staff and per other assignee of an open ticket. The first-response answer is one row (S22).
