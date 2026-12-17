# Ticket dashboard cards — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screen: [ui.md](ui.md). Base flows: [`../flow.md`](../flow.md) (S2) and [`../assignment/flow.md`](../assignment/flow.md) (S5). Decision record: `docs/architecture/0020-dashboard-read-model-and-late-predicate.md`.

S12 adds three reads. It adds no status, no validator row, no write, no queue, no job, and no call to another feature's service.

## Status lifecycle

S12 changes no status. It reads the statuses of S2 to S6 and groups them:

| Group | Statuses | Constant | Used by |
|---|---|---|---|
| open | `new`, `in_progress`, `waiting_requester` | `TICKET_OPEN_STATUSES` (S5) | workload `open_count`; S5 `open_tickets` |
| late candidate | `new`, `in_progress` | `TICKET_LATE_STATUSES` (new) | late read; workload `late_count`; the S6 late flag |
| never late | `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled` | – | – |

A ticket in the late-candidate group is late when `target_at < now` (BR3). `waiting_requester` is open but never late: the target stops while the ticket waits, and T10 of S6 moves the target forward when the Requester replies (FRM-IT-03 §VIII point 8, §XV "Geser target_at").

## Access

```mermaid
sequenceDiagram
    participant W as Web (Dasbor IT)
    participant R as Route (IT Admin gate)
    participant S as Dashboard service
    participant DB as PostgreSQL
    W->>R: GET /api/app/tickets/dashboard/late (also /workload, /first-response, in parallel)
    R->>R: authenticate, requirePerm(dashboard:read)
    alt key missing
        R-->>W: 403 (no read runs)
    end
    R->>R: validate(query, strict empty) → 422 on any parameter
    R->>S: now = server time
    S->>DB: one read (see Reads)
    DB-->>S: rows
    S-->>R: DTO with generated_at = now
    R-->>W: 200 sendSuccess
```

Scope: the IT Admin reads all tickets and all persons. No department, requester, or organization condition exists (S5 BR2, S09).

## Time

- The controller takes `now` once per request and passes it to the service. The service uses it for every comparison and returns it as `generated_at`. Tests pass a fixed `now` (ADR 0015 consequence: no clock mock).
- The database never uses its own `now()` in these reads. One clock source keeps the late count and `late_minutes` consistent with `generated_at`.
- `late_minutes = floor((now - target_at) / 60 s)`.
- Per-ticket first-response seconds `= max(0, first_responded_at - first assignment time)` (BR8, Q9). `average_minutes = round_half_up(mean(seconds) / 60)`. The worked examples of README AC13 (195), AC14 (120), and AC26 (30) hold with this rule.
- The web formats minutes into "hari", "jam", and "menit". It computes no time (BR10).

## Reads

All three reads are read-only statements outside a transaction. Each read is one SQL statement, so its count and its rows come from one snapshot. Raw SQL uses `Prisma.sql` tagged templates and `Prisma.join` for the status lists, never `$queryRawUnsafe` (rules.md). The plan runs one `EXPLAIN` per read on a seeded table and records the plan in the ledger (S22, D02).

### Late read (BR3, BR4, BR14, BR15)

| Step | Decision |
|---|---|
| Filter | `status IN TICKET_LATE_STATUSES` and `target_at < now` |
| Order and limit | `target_at ASC, number ASC`, `LIMIT 5` |
| Count | `count(*) OVER ()` in the same statement. With no row the count is 0 |
| Join | the assignee `id` and current `name` from `persons` (S1 A6) |
| Index | `tickets (status, target_at)` (added by the S9 migration `ticket_notification`, data.md) |
| Assignee key | not read. A former IT Staff's late ticket counts like any other (BR14) |

### Workload read (BR6, BR7)

| Step | Decision |
|---|---|
| Rows | persons that hold `ticket:work` (`holdersOf`), plus persons who are the assignee of a ticket with `status IN TICKET_OPEN_STATUSES` |
| Counts | per person, `open_count` = tickets with `status IN TICKET_OPEN_STATUSES`; `late_count` = those with `status IN TICKET_LATE_STATUSES` and `target_at < now`. One grouped statement with `count(*) FILTER (WHERE …)` |
| `is_it_staff` | the person holds `ticket:work` (replaced `holds_it_staff_key`, rbac 2026-12-17). It is the same predicate as the IT Staff list of S1 (`it_staff=true`) and the S5 picker. One test checks that a person in the S5 picker list is a row with `is_it_staff` true |
| Order | `open_count DESC, late_count DESC, name ASC, id ASC` |
| Index | `tickets (assignee_id, status)` of S5 for the grouped count |
| A person without the key and without an open ticket | no row (BR6, AC11) |

### First-response read (BR8, BR9)

| Step | Decision |
|---|---|
| Tickets | `first_responded_at >= now - 30 days` and `first_responded_at <= now` (the start is included, AC15) |
| First assignment | the earliest `created_at` of the `ticket_changes` rows of the ticket with `type = 'assigned'`, through a lateral subquery on `ticket_number`. A ticket with no such row is not in the result (BR8) |
| Per ticket | `max(0, first_responded_at - first assignment)` in seconds (Q9) |
| Answer | `ticket_count` = the number of tickets; `average_minutes` = the rounded mean, or null when the count is 0 |
| Index | `tickets (first_responded_at)` (data.md) and the unique `ticket_changes (ticket_number, version)` |
| A ticket without a first response | not in the read (AC17) |

## Shared predicate with S6

The late rule exists once (ADR 0020 decision 3):

- The status list is `TICKET_LATE_STATUSES` in `@ticketing/shared`.
- The comparison is "`target_at` earlier than `now`" with one `now` per request.
- For a single ticket, the S6 function `targetMark(ticket, now)` in `ticket.utils.ts` states the rule: `overdue` for `new` with an assignee or `in_progress` when `now > target_at` (`../work/flow.md` → Lateness mark). A `new` ticket without an assignee has no target (S5 CHECK), so the two rules agree. S12 writes no second function.
- The SQL of the late read and the workload read uses the constant. One test proves that `targetMark(...) === "overdue"` holds exactly for the open tickets that the constant and the comparison select. The late-read test also runs the AC5 and AC6 fixtures through `targetMark` and compares the sets.

## Contract lock check (S6 dependency, BR9, A5)

S12 locks after S6 (user Q1). At its lock `ARC` checks the S6 contract on the branch that the coordinator names:

1. `tickets.first_responded_at` exists, is a nullable timestamp, and its writer sets it once at the first IT reply or question, and at a resolve when it is still empty (FRM-IT-03 §XV).
2. T10 of S6 moves `target_at` forward and keeps it in the same column (FRM-IT-03 §XV "Geser target_at").
3. S6 declares or does not declare an index that starts with `first_responded_at`. The S12 migration adds it only when it is missing.
4. S6 defines `isTicketLate` or a function with the same rule, or neither. (Pre-lock wording; superseded by the result below: S6 defines `targetMark`.)

Result at the lock (2026-12-16, `ARC`, rebased on `feature/s6-integration` 44a5e5d, S6 contract a215e97): 1 pass (`../work/data.md` → Data rules: written once with `COALESCE` at the first IT reply, question, or resolve; no path clears it). 2 pass (`../work/flow.md` → T10: `target_at = shiftTarget(target_at, wait)` in the same column). 3: S6 declares no index on `first_responded_at`, so the S12 migration adds it; `(status, target_at)` already exists from the S9 migration `ticket_notification`. 4: S6 defines `targetMark` with the same rule, so S12 reuses it.

When item 1 or 2 fails, `ARC` stops the lock and reopens the S12 design with the user. Items 3 and 4 change only the S12 task list.

## Jobs and cross-module calls

- No job, queue, or schedule. Nothing runs between requests (BR10).
- The dashboard service reads `persons` directly through Prisma. It imports no service of the `department` module (A02 no cross-feature service import). S5 reads `persons` the same way for its picker.
- The dashboard route lives under the ticket module (`apps/api/src/modules/application/ticket/dashboard/`), mounted before the ticket route `/:number`.
- The web reads the S5 queue only through a link with `view=assigned` and `assignee_id`. No S5 contract changes (Q4).
- S7 adds its cards as new endpoints under `/api/app/tickets/dashboard/` and new blocks on the same page (BR2). It changes no S12 answer.
