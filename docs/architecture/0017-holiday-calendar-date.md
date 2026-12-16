# 0017 Holiday calendar date and the holiday-aware working day

Status: Proposed (2026-12-16, design of slice S8 `ticket-holiday-category`). Becomes Accepted at the start bundle of `docs/plans/2026-12-16-ticket-holiday-category.md`.

## Context

Slice S8 adds a holiday list that the IT Admin keeps (`docs/modules/holiday/README.md`). A holiday is a calendar date in Asia/Jakarta. The S5 target proposal must skip holidays as it skips Saturday and Sunday (ADR 0015 decision 3). Slice S10 will count working days on the same list, and slice S11 will show it on a calendar.

Three facts make the date easy to break:

- The boundary helper `zDate` turns `2026-12-25` into a `Date` at 00:00 UTC (`packages/shared/src/lib/boundary.ts:19-51`). That instant is 07:00 in Asia/Jakarta and 24 Dec in any zone west of UTC.
- Prisma reads a PostgreSQL `date` column as a `Date` at 00:00 UTC. Code that formats it with a local zone can show another day.
- The year window, the default year, and the warning depend on "today". A browser clock and a server clock can disagree, and the web must not copy a date rule (FA01).

ADR 0015 decision 1 also forbids a function without a consumer. S8 has one consumer of holidays: the target proposal (user Q1).

## Decision

1. **One row per calendar date.** The table `holidays` has the PostgreSQL `date` column as its primary key and a name. A range of the add becomes one row per date. No surrogate id. The date is the business key in every path (`/holidays/:date`).
2. **A calendar date stays a string outside the database.** The wire format is `YYYY-MM-DD`. A new boundary helper `zCalendarDate` in `packages/shared/src/lib/boundary.ts` accepts only that form for a real calendar date and outputs the string. It never outputs a `Date`. The API maps a Prisma `date` value to the string and back with UTC parts only, in one helper `apps/api/src/lib/calendar-date.ts`. Range arithmetic (start to end) works on the calendar date, not on instants in a zone.
3. **A holiday-aware predicate for ADR 0015.** `apps/api/src/lib/working-time.ts` gains `workingDayPredicate(holidays: ReadonlySet<string>)`. It returns the predicate of ADR 0015 decision 3: true for Monday to Friday when the date string of the day is not in the set. The S5 proposal service loads the holiday dates of a 400-day window from today in one read, builds the set, and passes the predicate to `proposeTarget`. No new count function: `addWorkingDays` waits for S10, which reuses this predicate.
4. **No working day in the guard means no proposal.** When the guard of ADR 0015 decision 2 stops the search (366 days with no working day), the proposal answers `suggested_at: null` and logs a warning. The S5 answer already allows null, and the dialog treats null as "no proposal". A data state (every weekday of a year marked as a holiday) never gives a server error on a read.
5. **The server decides "today".** `working-time.ts` gains `jakartaToday(now)`: the calendar date of an instant in Asia/Jakarta, with the zone constant of ADR 0015 decision 4. The holiday service uses it for the year window of an add, the default year, the Year options, and the warning years. The list answer carries `year`, `years`, and `missing_years`. The web shows them and computes none.
6. **One list for the deployment.** A holiday belongs to no person, department, or organization. The open decision on organization isolation (S09) stays open; this list does not claim isolation.

Worked examples of the proposal (Asia/Jakarta; default hours 8, 24, 48; holidays as named):

| From | Priority (hours) | Holidays | Raw result | Proposal |
|---|---|---|---|---|
| Wed 23 Dec 2026 10:00 | low (48) | 24, 25 Dec 2026 | Fri 25 Dec 10:00 | Mon 28 Dec 10:00 |
| Thu 24 Dec 2026 10:00 | high (8) | 24, 25 Dec 2026 | Thu 24 Dec 18:00 | Mon 28 Dec 18:00 |
| Thu 31 Dec 2026 10:00 | medium (24) | 1 Jan 2027 | Fri 1 Jan 10:00 | Mon 4 Jan 10:00 |
| Fri 15 Jan 2027 20:00 | high (8) | 18 Jan 2027 | Sat 16 Jan 04:00 | Tue 19 Jan 04:00 |
| Fri 15 Jan 2027 10:00 | medium (24) | 16 Jan 2027 (Saturday) | Sat 16 Jan 10:00 | Mon 18 Jan 10:00 |

## Consequences

- The function `proposeTarget` of ADR 0015 does not change. S8 adds two pure functions and one mapping helper. Each has a consumer in S8.
- A date shows as the same day on every layer, in any server or browser zone. A test runs the mapping with the process zone set to a zone west of UTC.
- `zDate` keeps its meaning for responses and date-only queries of other modules. A holiday never uses it.
- The proposal costs one more bounded read (at most 401 rows). The table grows by about 26 rows a year.
- A change of the list moves no stored target (ADR 0015 decision 5). The holiday screen says so.
- S10 reuses `workingDayPredicate` and `jakartaToday`. Its count must load a window that covers its own horizon.
- S11 reads the same table for a date range. It needs its own read gate for every role.

## Revisit when

- The company works on some Saturdays, or one holiday applies only to some staff. Then a date needs a kind or a scope, and the predicate changes.
- A deployment needs a zone other than Asia/Jakarta (ADR 0015 → Revisit when). Then "today" and the weekday move together.
- The S10 count or the S11 calendar needs a window larger than one bounded read. Then the predicate takes a cache (ADR 0015 → Revisit when).
- A second date-only field appears in another module. Then `zCalendarDate` and the mapping helper are already shared; reuse them.
