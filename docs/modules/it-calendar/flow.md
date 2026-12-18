# IT work calendar — Flows

Rules: [README](README.md). Endpoints: [api.md](api.md). Data sources: [data.md](data.md). Decision record: [ADR 0019](../../architecture/0019-it-work-calendar-read.md).

S11 has no status lifecycle and no job. It reads the ticket lifecycle of S2, S5, and S6 and maps it to a calendar label.

## Label map

```mermaid
stateDiagram-v2
    direction LR
    state "new, no assignee" as unassigned
    state "new, assigned → Dijadwalkan" as scheduled
    state "in_progress → Dikerjakan" as working
    state "waiting_requester → Menunggu Pemohon" as waiting
    state "resolved → Selesai" as done
    state "closed after resolve (T14) → Selesai" as closedDone
    state "not shown: rejected, cancelled, closed by T15" as hidden
    [*] --> unassigned
    unassigned --> scheduled: T6
    unassigned --> hidden: T4, T5
    scheduled --> working: T7
    working --> waiting: T9
    waiting --> working: T10
    working --> done: T12
    done --> working: T13
    done --> closedDone: T14
    waiting --> hidden: T15 (S10)
```

| Ticket state | Label | Bar start day | Bar end day | Status |
|---|---|---|---|---|
| `new`, no assignee | not shown | – | – | planned |
| `new`, assigned | `scheduled` (Dijadwalkan) | latest assignment (T6 or T8) | the target day; today when overdue | planned |
| `in_progress` | `in_progress` (Dikerjakan) | first start of process (T7) | the target day; today when overdue | planned |
| `waiting_requester` | `waiting_requester` (Menunggu Pemohon) | first start of process | the target day; today when overdue | planned |
| `resolved` | `done` (Selesai) | first start of process | the day of the last resolve (T12) | planned |
| `closed` after a resolve (T14) | `done` (Selesai) | first start of process | the day of the last resolve | planned |
| `closed` without a response (T15), `rejected`, `cancelled` | not shown | – | – | planned |

## Bar dates

One pure function in the module turns the facts of one ticket and `now` into a label and two calendar days, or into "not shown". It imports no Prisma, so a test passes `now` (ADR 0015 pattern).

1. Convert each time to its calendar day in Asia/Jakarta with the zone constant of `apps/api/src/lib/working-time.ts` (ADR 0015 decision 4). Never use the UTC date.
2. "Today" is the calendar day of `now` in Asia/Jakarta.
3. Overdue is the S6 rule at `now` (BR7): the status is in `TICKET_LATE_STATUSES` and `target_at` is earlier than `now`. A `waiting_requester` ticket is never overdue. When overdue, the end day is today. Otherwise it is the target day. A test proves that this rule and the S6 `targetMark` agree on the fixtures (the S12 pattern, ADR 0020 decision 3).
4. When the end day is before the start day (a target in the past that S6 does not mark overdue, for example during a wait), the end day is the start day. A bar always covers at least one day.
5. The bar touches the window when `start_day <= to` and `end_day >= from`. Otherwise the ticket is dropped.

Examples (Asia/Jakarta, now Wed 13 Jan 2027 10:00): README → Acceptance criteria, fixture table and AC6 to AC14.

## Viewer filter

The service builds each entry for the viewer. The shared response schema makes `detail` nullable, so the wire shape is the same for every viewer, and the value says what the viewer may see (BR9, ADR 0019 decision 2).

| Viewer | `detail` (number, priority, overdue or late mark) | `can_open` |
|---|---|---|
| Requester, own ticket (`requester_id` = the viewer's person id) | filled | true |
| Requester, another person's ticket | null | false |
| IT Staff | filled | the S6 detail rule (A1) |
| IT Admin, `is_system` | filled | true |

`can_open` comes from the shared ticket detail predicate (ADR 0019 decision 4). The ticket detail endpoint uses the same predicate, so the link never shows for a ticket that answers 404 or 403 (AB4).

## Main flow

```mermaid
sequenceDiagram
    actor U as User
    participant W as apps/web
    participant A as apps/api (it-calendar)
    participant D as Postgres
    U->>W: open /it-calendar?view=month&date=2027-01-13
    W->>W: window = 28 Dec 2026 to 31 Jan 2027 (35 days)
    par
        W->>A: GET /it-calendar/entries?from&to&filters
    and
        W->>A: GET /it-calendar/it-staff (cached 5 min)
    end
    A->>A: gate, strict query, window rule, key filter rule
    A->>D: candidate tickets with assignee, department, latest assignment
    A->>D: holidays of the window (S8)
    A->>A: bar dates, viewer filter, cap check
    A-->>W: 200 entries and holidays
    W->>U: grid with bars, holidays shaded
```

## Order of checks

| # | Check | Result |
|---|---|---|
| 1 | Session (`authenticate`) | 401 |
| 2 | `requirePerm(ticketing:calendar:read)` (history: it replaced the three role keys and `requireRole`, rbac 2026-12-17) | 403 `FORBIDDEN` |
| 3 | Strict query, real dates, `to` not before `from`, at most 62 days | 422 `VALIDATION_ERROR` |
| 4 | The person row of the session `sub` | 403 `FORBIDDEN` |
| 5 | The filter belongs to a held key (`type`: `ticket:read-assigned` or `ticket:read-all`; `mine=true`: `ticket:read-own`; rbac BR14) | 403 `CALENDAR_FILTER_FORBIDDEN` |
| 6 | Read at most 2 001 candidates; 2 001 rows read | 422 `CALENDAR_TOO_MANY_ENTRIES` |
| 7 | Read the holidays, compute the bars | – |
| 8 | Answer | 200 |

The read writes no activity log: it is a GET, and S02 applies to mutating handlers only.

## Jobs and cross-module calls

| Name | Kind | Detail | Status |
|---|---|---|---|
| Ticket detail predicate | shared pure function | `packages/shared/src/ticket/` (ADR 0019 decision 4). Called by the ticket detail scope and by the calendar viewer filter | planned |
| Zone constant and day conversion | `src/lib/working-time.ts` | ADR 0015 decision 4. S11 adds a pure "calendar day in Asia/Jakarta" helper next to it if none exists at the rebase | planned |
| S6 overdue and late marks | read of S6 data or an S6 pure function | data.md → Facts read from other slices | waits for S6 |
| S8 holidays | read of the S8 table | data.md → Facts read from other slices | waits for S8 |

No BullMQ job. No call to ERP.

## Planned start and finish

Status: implemented (`docs/plans/2026-12-18-ticket-target-start.md`, branch `feature/ticket-target-start`, QA pending). Rules: [assignment BR29, BR34, BR35](../ticket/assignment/README.md#planned-start-and-finish). Decision record: [ADR 0024](../../architecture/0024-ticket-planned-start.md) decision 6.

Bar start per label (changes the scheduled row only):

| Label | Start instant | Change |
|---|---|---|
| `scheduled` (`new` with an assignee) | `planned_start_at`, else the latest `assigned` or `reassigned` time | new: the planned start comes first (AC84, AC91) |
| `in_progress`, `waiting_requester` | the earliest `started` time, else the latest assignment time | none: an early start moves the bar to the actual day (AC85, BR35) |
| `done` | the earliest `started` time, else the latest assignment time | none |

- The end day keeps the existing rules (target day, or today when overdue). The planned start precedes the target while the ticket is `new` (assignment flow.md → step 4b-4), so the scheduled bar never starts after its end. Rule 4 of Bar dates still clamps it.
- The answer shape does not change. The entry still has no time field, so the exact planned time stays in the ticket detail (AB21, BR9).
- `candidateQuery` and `calendarBar` both use the new start. One test proves that they agree for a planned start inside and outside the window.

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../ticket/assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../architecture/0025-ticket-helpers.md). The staff filter matches the PIC or a helper; each entry carries `helpers`; the bar stays one per ticket under the PIC (BR45, AC103).
