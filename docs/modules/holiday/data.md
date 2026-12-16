# Holiday — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Decision record: `docs/architecture/0017-holiday-calendar-date.md`.

S8 adds one model (`Holiday`). The category part of S8 changes `Category` ([`../category/data.md`](../category/data.md)). Both changes go in one migration (below).

## Model

```mermaid
erDiagram
    HOLIDAY {
        date date PK "calendar date, Asia/Jakarta"
        string name "1 to 100 characters"
        datetime created_at
        datetime updated_at
    }
```

`HOLIDAY` has no relation. The target proposal reads its dates. A ticket stores its own target and never reads the holidays again (BR10).

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Holiday` (`holidays`) | New. One row for each holiday date (BR2) | PK `date` (PostgreSQL `date`, Prisma `@db.Date`). `name` is `VarChar(100)`. CHECK `holidays_name_not_blank`: `btrim(name) <> ''` (BR5, D13) | the PK. A range read by date and a count per year use it | planned |

The migration is one logical change (D01) for slice S8, named `ticket_holiday_category`. It is a `--create-only` migration because it holds hand SQL: the CHECK of `holidays` and the two category changes of [`../category/data.md`](../category/data.md). It seeds no holiday: the IT Admin enters them (Practice: the company list differs from the national one).

## Enums

None.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Holiday` (`holidays`) | `date` | `name` depends on the date only | BCNF |

Values that look derived, with their reason (`backend-database` → schema-design §1):

- A range of the add is not stored. Each date is one row (user Q2). A rename or a delete acts on one date. A stored range would need a split on each partial delete.
- The weekday is not stored. The service and the web read it from the date.
- `missing_years` and `years` of the list answer are computed at each read from today and two counts.

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `holidays` (`date` PK, `name`) | kept | BR2. `created_at` and `updated_at` are added as in every Ticketing table |
| FRM-IT-03 §XV `add_working_days` SQL function | not taken | S8 has no working-day count (user Q1). The proposal computes in TypeScript (ADR 0015). S10 decides its count |
| A surrogate `id` | not taken | The date is the natural key and the business key of every path. A second key would allow two rows for one date unless a unique index repeats the PK |
| A `repeat_yearly` flag | not taken | User Q2 (option 3 refused) |

L137 check: `scripts/`, `apps/api/prisma/`, `packages/shared/scripts/`, and the test code hold no `holiday` writer (grep run 2026-12-16 on this worktree at `7ef1571`). One writer must change: `resetDatabase()` in `apps/api/src/test/setup.ts` must clear `holidays`, because holiday tests add rows that the proposal tests of S5 would read.

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Holiday` | hard delete | none | User Q3. No row references a holiday. A stored target keeps its value (BR10). The activity log records the delete with the date and the name (BR14) |

## Data rules

- One date holds at most one holiday: the PK refuses a second row (D13). The service reads the taken dates first to name them in the 409. A parallel add that passes that read fails on the PK, and the service maps P2002 to the same 409 (AC8, flow.md → Add).
- The date has no time and no zone. The column type is `date`. The API and the service handle it as the string `YYYY-MM-DD` (ADR 0017 decision 2). Prisma reads a `date` column as a `Date` at 00:00 UTC; one helper maps it to and from the string with UTC parts only.
- The year window (BR6) is not a CHECK: it moves with today. The service checks it on add. A row that falls out of the window later stays and stays valid.
- Row bound: the table grows by about 26 rows a year (SKB 2027). A list read holds at most 366 rows (one year). The proposal read holds at most 401 rows (a window of 400 days, flow.md → Target proposal).
- Times `created_at` and `updated_at` are stored in UTC.
