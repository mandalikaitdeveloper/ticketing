# Holiday — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Decision records: `docs/architecture/0015-working-time-and-assignment-validator.md` (working time) and `docs/architecture/0017-holiday-calendar-date.md` (calendar date, predicate, today).

A holiday has no status and no transition. S8 adds three writes on one table, one read, and a change of the predicate in the S5 target proposal. It adds no queue, no job, and no call to another feature's service.

## Access gate and scope

| Step | Check | Fail |
|---|---|---|
| 1 | `authenticate`: a valid access token and a live SSO session | 401 |
| 2 | `requirePerm(holiday:read)` for the list, `requirePerm(holiday:manage)` for a write; `is_system` passes | 403 |
| 3 | (removed) The role check `requireRole("it_admin")` is replaced by step 2 (rbac, 2026-12-17) | - |
| 4 | `bodyLimit` 32 KiB on POST and PATCH | 413 |
| 5 | `validate(...)` with the strict shared schema | 422 |

Scope: one holiday list for the deployment. No row belongs to a person, a department, or an organization (S09). The activity log reads the actor from the session.

## Add

```mermaid
sequenceDiagram
    participant W as Web (add dialog)
    participant A as API
    participant D as Postgres
    W->>A: POST /holidays {start_date, end_date?, name}
    A->>A: gate, schema (range ≤ 14, end ≥ start, name)
    A->>A: today in Asia/Jakarta; every date inside the year window?
    A->>D: transaction: SELECT date FROM holidays WHERE date IN (dates)
    alt one or more dates taken
        A-->>W: 409 HOLIDAY_DATE_TAKEN {dates}
    else none taken
        A->>D: INSERT one row per date (createMany)
        alt P2002 (a parallel add won)
            A->>D: rollback; read the taken dates again
            A-->>W: 409 HOLIDAY_DATE_TAKEN {dates}
        else commit
            A->>A: activity log CREATE (dates, name)
            A-->>W: 201 {items}
        end
    end
```

| Step | Detail |
|---|---|
| 1 | The shared schema expands nothing. The service builds the list of dates from `start_date` to `end_date` (or the one date) with calendar arithmetic on the string, not with a zone (ADR 0017 decision 2) |
| 2 | The window check uses today of the server clock in Asia/Jakarta (ADR 0017 decision 5). A date outside it gives 422 on `start_date` or `end_date` |
| 3 | The read of taken dates and the insert run in one `prisma.$transaction`. The PK is the guard of a parallel add (D13). The read only names the dates in the answer; it is not the guard (D14 is met by the PK and the P2002 catch, as S2 does for its idempotency key) |
| 4 | `createMany` without `skipDuplicates`. All rows or none (BR4) |
| 5 | The activity log row is written after the commit, with the dates and the name (BR14, R002) |

## Rename

| Step | Detail |
|---|---|
| 1 | The param `date` is parsed with `zCalendarDate` |
| 2 | One `update` by the PK with the new `name`. P2025 maps to 404 `HOLIDAY_NOT_FOUND` (`src/lib/prisma-errors.ts`) |
| 3 | The same name after trim answers 200 and writes no activity log row (S5 "No-op change") |
| 4 | Activity log `UPDATE` after the write, with the date, the old name, and the new name |

One write, so no transaction (D03). The last write wins between two renames of one date: a name carries no invariant, and the activity log keeps each change.

## Delete

| Step | Detail |
|---|---|
| 1 | The param `date` is parsed with `zCalendarDate` |
| 2 | One `delete` by the PK. P2025 maps to 404 `HOLIDAY_NOT_FOUND` |
| 3 | Activity log `DELETE` after the write, with the date and the name of the deleted row |

## List

| Step | Detail |
|---|---|
| 1 | Today in Asia/Jakarta gives the current year `y` and `years` = `y-1` to `y+2` |
| 2 | Without `year`, the read uses `y`. A `year` outside `years` gives 422 |
| 3 | One read of the holidays from `<year>-01-01` to `<year>-12-31`, ordered by `date` ascending |
| 4 | One grouped count of holidays in `y` and in `y+1`. `missing_years` holds `y` when its count is 0, and `y+1` when its count is 0 and today is on or after `<y>-10-01` (BR13) |

The two reads are independent; they may run in parallel without a transaction (a read of settings needs no snapshot).

## Target proposal

The S5 steps (`docs/modules/ticket/assignment/flow.md` → Target proposal) stay. S8 changes step 4:

| Step | Detail |
|---|---|
| 4a | The proposal service reads the holiday dates `>=` today in Asia/Jakarta and `<` today + 400 days, `select: { date: true }`. 400 days cover the 720 hours of the largest default (30 days) and the 366 steps of the guard of ADR 0015 decision 2 |
| 4b | It maps them to a set of `YYYY-MM-DD` strings and builds the predicate with `workingDayPredicate(holidays)` of `src/lib/working-time.ts` (ADR 0017 decision 3) |
| 4c | It calls `proposeTarget(now, hours, predicate)`. A result on Saturday, Sunday, or a holiday moves by 24 hours until a working day, at the same time of day (BR11) |
| 4d | When the guard stops the search, the service answers `suggested_at: null` and logs a warning with the time of the request (ADR 0017 decision 4) |

The proposal reads the list at each call. No cache exists, so a change shows at once on the next proposal (BR10, AC19). A stored target never changes (BR10, AC14).

The proposal service is in the ticket module. It reads the `holidays` table through Prisma, as it reads the default hours. It imports no holiday service (A02).

## Web flow

| Step | Detail |
|---|---|
| List | The query key holds `year`. A change of the Tahun select changes the URL `year` and the key |
| Add, rename, delete | Each success invalidates the holiday list query. The toast confirms |
| 409 on add | The dialog stays open and shows the dates at Tanggal Mulai (AC7) |
| Dates | The web sends and shows `YYYY-MM-DD` strings. The weekday label comes from the string with a zone-free formatter (AB6) |

## Jobs and cross-module calls

| Call | Where | Detail | Status |
|---|---|---|---|
| Working time | `src/lib/working-time.ts` | Gains `workingDayPredicate(holidays)` and `jakartaToday(now)`. Pure, no Prisma, no module import (A08) | planned |
| Calendar date mapping | `src/lib/calendar-date.ts` | `toCalendarDate(date)` and `fromCalendarDate(text)`: map a Prisma `date` value and the wire string with UTC parts only. Two users: the holiday service and the ticket proposal service | planned |
| Holiday table read | `ticket` module, proposal service | A table read, not a service import (A02) | planned |
| Activity log | controller | `logActivity` after each write (R002) | planned |

No BullMQ job. S10 later reads the same table and the same predicate for its working-day count.
