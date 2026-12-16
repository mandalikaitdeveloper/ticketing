# IT work calendar — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Decision record: [ADR 0019](../../architecture/0019-it-work-calendar-read.md).

## Model

S11 adds no model, no column, no enum in Prisma, and no migration (user Q1, ADR 0019 decision 1). The calendar is a read of the tickets of S2, the assignment of S5, the work facts of S6, and the holidays of S8. Each bar is derived at read time and never stored.

```mermaid
erDiagram
    TICKET ||--o{ TICKET_CHANGE : "history (S2, S5, S6)"
    PERSON ||--o{ TICKET : "requester, assignee"
    DEPARTMENT ||--o{ TICKET : "department"
    TICKET {
        int number PK
        string status
        string assignee_id
        datetime target_at
        string title
    }
    HOLIDAY {
        date date "S8"
        string name "S8"
    }
```

## Facts read from other slices

The bar rules need these facts (BR3 to BR7, BR10, BR13). Each row names the source on the S5 base `7ef1571` and the source that the S6 and S8 contracts must give. At the lock, `ARC` maps each row to the locked S6 and S8 contracts. A fact that neither source gives is a blocker of the lock (README weak point 1, flow §5).

| Fact | Used by | Source on the S5 base | Expected from S6 or S8 | Status |
|---|---|---|---|---|
| Status | BR3 | `tickets.status` | unchanged | exists |
| Has an assignee | BR3 | `tickets.assignee_id` not null | unchanged | exists |
| Latest assignment time | BR4 | `created_at` of the latest `ticket_changes` row of type `assigned` or `reassigned` | the same row, or an `assigned_at` column if S6 or S7 adds one and updates it at T8 | exists (history) |
| First start of process (T7) | BR5, BR6 | none | S6: a time that T13 does not overwrite (FRM §XIII proposes `started_at`), or the first S6 history row of T7 | waits for S6 |
| Last resolve (T12) | BR6 | none | S6: the time of the latest resolve (FRM §XIII proposes `resolved_at`) | waits for S6 |
| Closed after a resolve (T14) or without a response (T15) | BR3 | none | S6 and S10: a close kind, or a resolve time on the closed ticket | waits for S6 |
| Overdue mark of an open ticket | BR4, BR5, BR7 | none | S6: the "Lewat target" rule, as a pure function or a stored mark, evaluated at "now" | waits for S6 |
| Late mark of a resolved ticket | BR9, A3 | none | S6: the on-time or late result of a resolve | waits for S6 |
| Target time | BR4, BR5 | `tickets.target_at` | unchanged (S6 moves it after a wait) | exists |
| IT Staff detail rule | BR10, A1 | none (S5 AB18: 403 for the IT Staff) | S6: which tickets an IT Staff opens | waits for S6 |
| Holiday dates and names | BR13 | none | S8: the holiday list, readable for a date range | waits for S8 |
| IT Staff list | BR11 | `persons.holds_it_staff_key` (S1 BR7) | unchanged | exists |
| Current name of the assignee | BR23 | `persons.name` | unchanged | exists |

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII columns `assigned_at`, `started_at`, `resolved_at` | not taken by S11 | S6 owns the work columns (Q1). S5 decided that a later slice adds `assigned_at` when it needs it (`docs/modules/ticket/assignment/data.md:79`). The calendar reads the S5 history for the assignment time, so S11 needs no column |
| FRM-IT-03 §XIV `GET /api/calendar?from=&to=` | changed | Path `/api/app/it-calendar/entries` (module name, ADR 0019 decision 1). Same window rule |

## Delete strategy (D11)

N/A: S11 owns no model. A cancelled or rejected ticket leaves the calendar by BR3; no row is deleted.

## Data rules

- The read is one query for the candidate tickets of the window, with their assignee, department, and latest assignment row, then one query for the holidays. No query runs per ticket (D09).
- Candidate filter in SQL (both days in Asia/Jakarta, converted to UTC bounds):
  - An open shown ticket (`new` with an assignee, `in_progress`, `waiting_requester`) is a candidate when its bar start is before the end of `to`, and its target is on or after the start of `from` or today is on or after `from`. An overdue bar ends today, so it can touch only a window that holds a day on or before today.
  - A "Selesai" ticket is a candidate when its last resolve is on or after the start of `from` and its first start is before the end of `to`.
  - The service computes the exact day range and drops a candidate that does not touch the window, because "today" and the overdue mark depend on "now" (flow.md → Bar dates).
- Candidate cap (OWASP API4:2023): the candidate query reads at most 2 001 rows, ordered by bar start and ticket number. When it reads 2 001 rows, the service refuses the read with 422 `CALENDAR_TOO_MANY_ENTRIES` before it computes any bar (BR21, A2). The candidate set is a superset of the entries, so a window close to the cap can be refused with slightly fewer than 2 001 entries. At under 300 tickets per month this does not occur (user Q8).
- The query runs without a transaction and without a row lock. It is a snapshot read; a ticket that changes during the read shows its state at the next read (D12 is not needed for a read).
- Index (D02): the existing `tickets (status, number)` index serves the status filter, and the `ticket_changes (ticket_number, version)` unique index serves the latest assignment row. The plan runs `EXPLAIN (ANALYZE)` on a seeded table of 10 000 tickets with the S6 columns, for the candidate query and the latest assignment row. A new index on the S6 resolve or start column, or on `ticket_changes (ticket_number, type)`, is added only when the plan shows a sequential scan over the threshold. Such an index would be an S11 migration through `ARC` and changes this file.
- Volume: under 300 tickets per month (user Q8). A 62-day window holds at most about 600 new bars plus the open tickets, far under the cap of 2 000 (BR21).
