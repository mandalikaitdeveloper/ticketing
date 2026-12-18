# Ticket summary — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Screens: [ui.md](ui.md). Base flows: [`../flow.md`](../flow.md) (S2), [`../assignment/flow.md`](../assignment/flow.md) (S5), [`../work/flow.md`](../work/flow.md) (S6). Decision records: `docs/architecture/0022-menu-counters-and-resolution-time.md`, and S12 ADR 0020 for the dashboard read model.

S7 adds five reads. It adds no status, no validator row, no write, no queue, no job, and no call to another feature's service.

## Status groups

S7 changes no status. It reads the statuses of S2, S5, and S6:

| Counter or card | Statuses | Extra condition | Rule |
|---|---|---|---|
| `my_tickets` | `waiting_requester`, `resolved` | `requester_id` = the viewer | BR2 |
| `worklist` | `new`, `in_progress` | `assignee_id` = the viewer | BR3 |
| `worklist` (add) | `resolved` | `assignee_id` = the viewer and `close_allowed_at <= now` | BR3; S6 BR21 (close allowed at `now >= close_allowed_at`) |
| `assignment_queue` | `new` | `assignee_id IS NULL` | BR4; S5 BR3 |
| status, priority, category counts | all 7 | none | BR11 to BR13 |
| resolution time | `resolved`, `closed` | `resolved_at` in `[now - 30 days, now]` | BR14 |

The status lists are named constants in the service, built from `TICKET_STATUS` values. They are not new shared constants: no client reads them (data.md → Enums and constants).

## Counter scope

The service derives each counter from the session snapshot (S1 BR2) and the person row. No request parameter takes part (BR7, AB2).

| Counter | Not null when | Helper |
|---|---|---|
| `my_tickets` | the session holds `ticket:read-own` | `ticketScope(session.keys).read.own` |
| `worklist` | the session holds `ticket:read-assigned` | `ticketScope(session.keys).read.assigned` |
| `assignment_queue` | the session holds `ticket:read-all` (an `is_system` account included) | `ticketScope(session.keys).read.all` |

Status: implemented (rbac, 2026-12-17). History: the helpers `deriveRole` and `holdsItStaffKey` are replaced.

These conditions are the entry rules of the menu (ui.md → Menu): "Tiket Saya" for `ticket:read-own` (S2), "Antrean Saya" for `ticket:read-assigned` (S6 BR31), "Penugasan Tiket" for `ticket:read-all` (S5). A counter that is null is not read from the database. The backend counter test and the web sidebar test check the same key table (`ui.md` → Permission matrix), so the counter and the entry cannot drift.

```mermaid
sequenceDiagram
    participant W as Web (sidebar)
    participant R as Route (counter gate)
    participant S as Summary service
    participant DB as PostgreSQL
    W->>R: GET /api/app/tickets/counters (page change, focus, every 60 s while visible)
    R->>R: authenticate, requireAnyPerm(3 read keys)
    alt no read key
        R-->>W: 403 (no read runs)
    end
    R->>R: validate(query, strict empty) → 422 on any parameter
    R->>S: session, now = server time
    S->>S: person by sub (403 when none); which counters apply (table above)
    S->>DB: one statement with count(*) FILTER per applying counter
    DB-->>S: counts
    S-->>R: DTO, null for each counter that does not apply, generated_at = now
    R-->>W: 200 sendSuccess
```

## Access to the cards

The four card endpoints run the dashboard gate `ticketing:dashboard:read` (api.md → Gates). The key check runs before any read (AB1). Scope: the holder of the key reads all tickets and all categories. No department, requester, or organization condition exists (S5 BR2, S09). The sequence is the S12 sequence (`../dashboard/flow.md` → Access, on the S12 branch).

## Time

- The controller takes `now` once per request and passes it to the service. The service uses it for every comparison and returns it as `generated_at`. Tests pass a fixed `now` (ADR 0015 consequence: no clock mock).
- The database never uses its own `now()` in these reads.
- Per-ticket resolution seconds `= max(0, (resolved_at - first assignment) - sum of waiting periods)` (BR15).
- A waiting period is `answered.created_at - info_requested.created_at` for each `info_requested` row and the first `answered` row after it by `version`. Both rows have `created_at <= resolved_at`. A `resolved` or `closed` ticket has no such row after its `resolved_at`, because a resolve needs `in_progress` (S6). The sum of a ticket with no waiting period is 0.
- `average_minutes = round_half_up(mean(seconds) / 60)`. The worked examples hold with this rule: AC24 (260, 240, 270), AC25 (180), AC26 (120), AC27 (300), AC30 (62).
- The web formats minutes into "hari", "jam", and "menit". It computes no time (BR16). It computes only the bar ratio `count / total`.

## Reads

All five reads are read-only statements outside a transaction. Each read is one SQL statement, so its numbers come from one snapshot. Raw SQL uses `Prisma.sql` tagged templates and `Prisma.join` for the status lists, never `$queryRawUnsafe` (rules.md). The plan runs one `EXPLAIN` per read on a seeded table and records it in the ledger (S22, D02).

### Counter read (BR2 to BR4)

| Step | Decision |
|---|---|
| Statement | one `SELECT` over `tickets` with one `count(*) FILTER (WHERE …)` per applying counter. The `WHERE` of the statement is the `OR` of the applying filters, so a Requester-only read touches only the rows of the requester |
| Filters | the table in Status groups |
| Index | `(requester_id, updated_at, number)` for `my_tickets`; `(assignee_id, status)` for `worklist`; `(status, number)` for `assignment_queue` |
| No applying counter | impossible. The gate needs one read key (`requireAnyPerm`); a person with none gets 403. `ticket:read-own` gives `my_tickets`. `ticket:read-assigned` gives `worklist`. `ticket:read-all` gives `assignment_queue` |

### Status, priority, and category reads (BR11 to BR13)

| Read | Statement |
|---|---|
| status | `SELECT status, count(*) FROM tickets GROUP BY status`. The service fills the 7 rows in the order of `TICKET_STATUS`, 0 for a missing status, and sums `total` |
| priority | `SELECT priority, count(*) FROM tickets GROUP BY priority`. The service fills `high`, `medium`, `low`, null, 0 for a missing value |
| category | `categories LEFT JOIN tickets` grouped by the category, kept when `is_active` or `count > 0`, ordered by `sort_order`, `name`, `id` (api.md → Order of rows) |

The three reads run apart, one per endpoint (S12 ADR 0020 decision 2). Between two reads a ticket can be created, so the three totals of one page load can differ by the tickets created in between. Each card shows its own `generated_at` (BR18).

### Resolution-time read (BR14 to BR16)

| Step | Decision |
|---|---|
| Tickets | `status IN ('resolved', 'closed')`, `resolved_at >= now - 30 days`, `resolved_at <= now` (the start is included, AC28) |
| First assignment | the earliest `created_at` of the `assigned` rows of the ticket (S12 ADR 0020 decision 5), through a lateral subquery on `ticket_number`. A ticket with no such row is not in the read |
| Waiting periods | the `info_requested` and `answered` rows of the ticket with `created_at <= resolved_at`. `LEAD(type)` and `LEAD(created_at) OVER (PARTITION BY ticket_number ORDER BY version)` run on the rows of these two types. The sum takes only the rows with `type = 'info_requested'` and a next type `answered`. A ticket with no pair sums to 0 (`COALESCE`) |
| Per ticket | the seconds of Time above; the `priority` of the ticket now (A3) |
| Aggregate | `count(*)` and `avg(seconds)` in total and `GROUP BY priority` in one statement (`GROUPING SETS ((), (priority))`). The service fills the three priority rows, with `ticket_count` 0 and `average_minutes` null for a missing one |
| Index | `tickets (resolved_at)` (data.md) and the unique `ticket_changes (ticket_number, version)` |

A resolved ticket always has a priority, because the S5 CHECK `tickets_assignment_complete` keeps it with the assignee. The plan states this in a test: no `by_priority` row with a null priority exists.

## Ownership with S12

S12 and S7 share the page "Dasbor IT" and the API prefix `/api/app/tickets/dashboard/`.

| Item | Owner | S7 action |
|---|---|---|
| route `/ticket/dashboard`, page component, menu entry "Dasbor IT", "Muat Ulang" | S12; S7 when S7 builds first (S12 plan N11) | add four card blocks above the S12 blocks (BR10) |
| `apps/api/src/modules/application/ticket/dashboard/` (S12 route, service, schema) | S12 | none. S7 has its own leaf `ticket/summary/` |
| `packages/shared/src/ticket/dashboard/` | S12 | none. S7 has `packages/shared/src/ticket/summary/` |
| the duration formatter of the web | S12 (`ui.md` → Build notes) | reuse; add the days step when S12 has none |
| the parent ticket route that mounts both leaves before `/:number` | the first ticket BE track | one mount line for `summary` |

## Contract lock check (S6 and S12 dependencies)

At its lock `ARC` checks, on the branch that the coordinator names:

1. `tickets.resolved_at` and `tickets.close_allowed_at` exist as nullable timestamps, with the S6 CHECKs that tie them to `resolved` (S6 lock a215e97: present).
2. `TICKET_CHANGE_TYPE` holds `assigned`, `info_requested`, and `answered`, and S6 writes `info_requested` at T9 and `answered` at T10 (S6 lock a215e97: present; `../work/flow.md` → History rows).
3. No index starts with `resolved_at` (S6 lock: none). The S7 migration adds it.
4. The S12 contract: whether it is locked on the named branch. When it is, S7 adds no file under `ticket/dashboard/` and checks that no S12 path equals an S7 path. When it is not, S7 locks first and the S12 tracks add their blocks to the S7 page (S12 plan N11).

When item 1 or 2 fails, `ARC` stops the lock and reopens the S7 design with the user. Items 3 and 4 change only the S7 task list.

Result at the lock (2026-12-16, `ARC`, rebased on `origin/feature/s11-integration` `3ed4b81`): 1 pass (`schema.prisma` `Ticket`: `resolved_at`, `close_allowed_at`; migration `20261216170000_ticket_work_close`: CHECKs `tickets_resolved_pair`, `tickets_resolved_status`). 2 pass (`packages/shared/src/enums.ts`: `assigned`, `info_requested`, `answered`). 3: no index on `resolved_at`, so the S7 migration adds it. 4: S12 is locked (`0834487`); its paths are `/dashboard/late`, `/workload`, `/first-response`, none equal to an S7 path. The four S7 cards reuse the S12 `QueryTicketDashboardSchema`.

## Jobs and cross-module calls

- No job, queue, or schedule. Nothing runs between requests (BR7).
- The summary service reads `tickets`, `ticket_changes`, `categories`, and `persons` (the viewer row) directly through Prisma. It imports no service of another feature (A02).
- The web counter hook lives in the ticket feature. The sidebar reads it, as the layout already reads `useMe` and `usePermissions` (`apps/web/src/components/layout/account-menu-items.tsx:5`, `use.navigation.ts:2`). `src/lib/` and `src/components/ui/` import no feature.
- S7 changes no S2, S5, S6, S9, or S12 answer.

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../../architecture/0025-ticket-helpers.md). The worker counter counts PIC and helper tickets for `new` and `in_progress`; the ready-to-close part stays with the PIC (BR42).
