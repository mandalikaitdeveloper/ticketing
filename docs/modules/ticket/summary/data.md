# Ticket summary — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base models: [`../data.md`](../data.md) (S2), [`../assignment/data.md`](../assignment/data.md) (S5), [`../work/data.md`](../work/data.md) (S6). Decision record: `docs/architecture/0022-menu-counters-and-resolution-time.md`.

S7 adds no model, no column, no enum value, and no constant. It reads `tickets`, `ticket_changes`, and `categories`, and it adds one index to `tickets`. Every counter and every count is derived at the read (BR7, S12 ADR 0020 decision 1).

## Model

```mermaid
erDiagram
    CATEGORY ||--o{ TICKET : "classifies (category_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    CATEGORY {
        string id PK
        string name
        int sort_order
        bool is_active "S8"
    }
    TICKET {
        int number PK
        enum status
        enum priority "null = Belum Ditetapkan"
        string requester_id FK
        string assignee_id FK
        datetime close_allowed_at "S6, read by the worklist counter"
        datetime resolved_at "S6, read by the average"
    }
    TICKET_CHANGE {
        int ticket_number FK
        int version
        enum type "assigned, info_requested, answered"
        datetime created_at
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | No column. Reads `status`, `priority`, `requester_id`, `assignee_id`, `category_id`, and the S6 columns `close_allowed_at` and `resolved_at` | unchanged | New `@@index([resolved_at])` (the 30-day read, BR14). The counters reuse `(requester_id, updated_at, number)`, `(assignee_id, status)`, and `(status, number)` | planned |
| `TicketChange` (`ticket_changes`) | none. The service reads the rows of type `assigned`, `info_requested`, and `answered` of the tickets in the 30-day read | unchanged | the unique `(ticket_number, version)` serves the read by ticket | planned |
| `Category` (`categories`) | none. The service reads `id`, `name`, `sort_order`, and `is_active` | unchanged | none added. The table is small | planned |

The migration is one logical change (D01), named `ticket_dashboard`. It holds only the `CREATE INDEX` statement that Prisma declares, so it needs no hand SQL. It touches no row.

## Enums and constants

No change. The counters and the cards read `TICKET_STATUS`, `TICKET_PRIORITY`, and `TICKET_CHANGE_TYPE` of `packages/shared/src/enums.ts` (S2, S5, S6).

## Normalization

S7 adds no table and no stored value. Every value of an answer is derived at the read:

| Value | Derived from | Why not stored |
|---|---|---|
| `my_tickets`, `worklist`, `assignment_queue` | a count of `tickets` with the filters of BR2, BR3, BR4 | A stored counter needs an atomic update at every status change of S2, S5, S6, and S10 (D08). `worklist` also changes with time alone, at `close_allowed_at` |
| status, priority, and category counts | a grouped count of `tickets` | the same as the counters |
| first assignment time | the `created_at` of the earliest `assigned` row of the ticket | S12 ADR 0020 decision 5 |
| waiting time per ticket | the pairs of `info_requested` and `answered` rows of the ticket | The `answered` row of S6 holds the time of each answer. `waiting_since` holds only the current wait and is cleared at T10 (`../work/data.md` → Data rules) |
| `average_minutes`, `ticket_count` | `resolved_at`, the first assignment, and the waiting time over 30 days | A snapshot goes stale and needs a job |

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| `tickets.resolved_at` (FRM-IT-03 §XIII; S6) | read, not written | S6 owns the column and its writers (`../work/data.md`). The S6 lock (a215e97) holds it |
| `tickets.close_allowed_at` (S6) | read, not written | The worklist counter compares it with `now` (BR3) |
| An index on `resolved_at` | added | The 30-day read filters a range of it (D02). The S6 lock declares none |
| A column for the total waiting time | not taken | The history rows hold every period. A column needs a writer in S6 T10 and a backfill. The read sums the pairs (flow.md → Reads) |
| `tickets.closed_at` | not taken | No S7 rule reads it. The average uses `resolved_at` (BR14) |
| `tickets.assigned_at` | not taken | S12 ADR 0020 decision 5 |
| An index `(requester_id, status)` | not taken | The Requester counter reads the rows of one requester through `(requester_id, updated_at, number)` and filters two statuses. One person holds few tickets. The plan confirms it with one `EXPLAIN` |
| An index on `priority` | not taken | The count cards read every ticket, so a scan is the plan. The table is small for a service desk (README weak point 7) |

L137 check: S7 adds no invariant (no CHECK, no trigger, no unique index), so no fixture or script can break. The new index changes no write.

## Delete strategy (D11)

S7 adds no data, so it has no delete strategy. The models it reads keep theirs: `Ticket` and `TicketChange` are never deleted (S2). A category is deactivated, not deleted (S8); a deactivated category with tickets still shows in the count (BR13).

## Data rules

- Every count reads the current rows with one `now` per request (flow.md → Time).
- A ticket in `resolved` always has `resolved_at` and `close_allowed_at` (S6 CHECK `tickets_resolved_status`, `tickets_resolved_pair`). The worklist counter can compare `close_allowed_at` with no null case.
- A ticket in `closed` may have no `resolved_at` (S10 T15). The average skips it (BR14).
- A ticket in `new` with no assignee has no priority (S5 CHECK `tickets_assignment_complete`). It counts under "Belum Ditetapkan" (BR12).
- A waiting period starts at an `info_requested` row and ends at the next `answered` row of the same ticket, by `version`. A ticket in the 30-day read is `resolved` or `closed` with `resolved_at`, so it has no open waiting period (S6: a resolve needs `in_progress`).
- Times are stored in UTC. The 30-day window is 720 hours back from `now`. Asia/Jakarta has no daylight saving time.
- Row bounds: the counter answer is one row. The status and priority answers have fixed rows. The category answer has one row per category. The average answer is one row (S22).
