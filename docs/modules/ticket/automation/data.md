# Ticket waiting automation — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base models: [`../data.md`](../data.md) (S2), [`../assignment/data.md`](../assignment/data.md) (S5), `../work/data.md` (S6), `../../notification/data.md` (S9). Decision record: [ADR 0021](../../../architecture/0021-ticket-waiting-automation.md).

S10 adds no model. It changes three: `Ticket` gets three moments and one flag, `TicketChange` gets a nullable actor and two type values, and `NotificationType` gets three values.

## Model

```mermaid
erDiagram
    PERSON |o--o{ TICKET_CHANGE : "acts (actor_id, null = Sistem)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    TICKET ||--o{ NOTIFICATION : "has notices"
    TICKET {
        int number PK
        enum status
        enum priority
        datetime waiting_since "S6"
        datetime priority_reminder_at "new, next reminder"
        datetime next_priority_drop_at "new, next drop"
        datetime no_response_close_at "new, T15 allowed from"
        boolean wait_priority_dropped "new, a drop in this wait"
    }
    TICKET_CHANGE {
        int id PK
        string actor_id "now nullable"
        enum type "adds 2 values"
    }
    NOTIFICATION {
        int id PK
        enum type "adds 3 values"
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | New nullable columns `priority_reminder_at`, `next_priority_drop_at`, `no_response_close_at`. New column `wait_priority_dropped`, boolean, not null, default false | CHECK `tickets_wait_schedule_status`: `status = 'waiting_requester' OR (priority_reminder_at IS NULL AND next_priority_drop_at IS NULL AND no_response_close_at IS NULL AND NOT wait_priority_dropped)`. CHECK `tickets_drop_pair`: `(priority_reminder_at IS NULL) = (next_priority_drop_at IS NULL)`. CHECK `tickets_reminder_before_drop`: `priority_reminder_at IS NULL OR priority_reminder_at < next_priority_drop_at`. CHECK `tickets_drop_priority`: `next_priority_drop_at IS NULL OR priority IN ('high', 'medium')` (D13) | `(status, next_priority_drop_at)` for the drop step; `(status, priority_reminder_at)` for the reminder step (D02) | planned |
| `TicketChange` (`ticket_changes`) | `actor_id` becomes nullable. Two new values of `TicketChangeType` | CHECK `ticket_changes_system_actor`: `(actor_id IS NULL) = (type::text = 'priority_dropped')`. The relation to `Person` stays `onDelete: Restrict` | unchanged | planned |
| `Notification` (`notifications`) | Three new values of `NotificationType`. No new column | unchanged. The S9 CHECK `notifications_staff_by_type` holds: the new types have no `staff_id` | unchanged | planned |

The close moment has no CHECK that requires it while `waiting_requester`. A ticket that waits at the release has no moments until the first job run (BR21, flow.md → Release adoption). Every T9 after the release sets it.

The migration is one logical change (D01), named `ticket_waiting_automation`. It is a `--create-only` migration because it holds hand SQL: the five `ALTER TYPE ... ADD VALUE`, the new columns, the nullable actor, the five CHECKs, and the two indexes. It runs after the S6 migration `ticket_work_close`, because it names `waiting_requester` rows that S6 makes possible and sits beside `waiting_since`. The migration uses no new enum value as an enum literal in its own transaction (H06): the actor CHECK compares `type::text` with a text literal. The contract lock proves it with `test:migration`. No backfill in SQL: the moments of waiting tickets need the working-day count and the holiday list, which live in TypeScript (ADR 0016 decision 4). The job adopts those tickets (BR21).

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `TicketChangeType` | `TICKET_CHANGE_TYPE` in `packages/shared/src/enums.ts` | S2, S3, S5, S6 values; S10 adds `priority_dropped`, `closed_no_response` | planned |
| `NotificationType` | `NOTIFICATION_TYPE` in `packages/shared/src/enums.ts` | S9 values; S10 adds `priority_reminder`, `priority_dropped`, `ticket_closed_no_response` | planned |

`TICKET_ACTIONS` (not a Prisma enum) gains `close_without_response`. The stage values `local`, `test`, `production` are an `env.ts` choice list, not a contract.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Ticket` (`tickets`) | `number`; `(requester_id, idempotency_key)` | The three moments and the flag are facts of the current wait. No column depends on another non-key column | BCNF |
| `TicketChange` (`ticket_changes`) | `id`; `(ticket_number, version)` | A null actor means the system. It depends on the row | BCNF |

Values that look derived, with their reason (`backend-database` → schema-design §1):

- The three moments are computed with the working-day count at the time they are set. They are stored because a later holiday list must not move a schedule made before it (FRM-IT-03 §VIII), as `close_allowed_at` of S6.
- `no_response_close_at` equals the first drop moment when the priority was `high` or `medium` at T9. It is stored apart, because a change to `low` clears the drop moment and keeps the close right (BR11, BR13).
- `wait_priority_dropped` repeats "a `priority_dropped` change exists after the latest `info_requested` change". A history read in the locked answer would be a second query, and the history time comes from the database clock while the wait uses the business clock (ADR 0021 decision 4).
- `close_reason` is not a column. The `closed_no_response` change row holds it, and the detail reads it, as S5 reads `reject_reason` (FRM §XIII `closed_reason`: changed).

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `priority_reminder_at`, `next_priority_drop_at` | kept | BR2, BR4, BR5 |
| FRM-IT-03 §XIII `closed_reason` | changed: the history row | The S5 reject pattern; one place for a reason (user Q6) |
| FRM-IT-03 §XIII `closed_at` | not taken | S6 did not take it. The change row holds the time |
| FRM-IT-03 §XIII `ticket_events.actor_id` "kosong berarti sistem" | kept as `ticket_changes.actor_id` null | BR19 |
| FRM-IT-03 §XIII index `(status, next_priority_drop_at)` | kept | The drop step selects by it |
| `no_response_close_at`, `wait_priority_dropped` | new (not in the FRM) | BR13 with BR11; BR12 (user Q5) |
| FRM-IT-03 §XV SQL `add_working_days` | not taken | The count lives in `working-time.ts` (ADR 0016). One rule, one place |

L137 check (2026-12-16, this worktree): `grep` of `scripts/`, `apps/api/prisma/seed-data/`, `packages/shared/scripts/`, and `apps/api/src/test/` finds no column of S10 and no writer of `ticket_changes.actor_id` outside the services. The new CHECKs bind only `waiting_requester` rows, which S6 fixtures create with `waiting_since` and no moment: they pass. `resetDatabase()` truncates `tickets` and `ticket_changes`.

## Delete strategy (D11)

| Model | Strategy | Reason |
|---|---|---|
| `Ticket` | never (S2) | Unchanged |
| `TicketChange` | never, no update path (S17) | Unchanged. A system row is never deleted either |
| `Notification` | S9 retention, 90 days | Unchanged |

## Data rules

- Each wait starts with T9 and ends with T10 or T15. The moments and the flag live only inside a wait (CHECK `tickets_wait_schedule_status`).
- The reminder and the drop moments are set or cleared as a pair (CHECK `tickets_drop_pair`). The reminder is always earlier (CHECK `tickets_reminder_before_drop`).
- A ticket with priority `low` has no drop moment (CHECK `tickets_drop_priority`).
- `Ticket.version` rises by 1 on a drop and on T15 (D08). The release adoption does not raise it: it adds a schedule, not a change of the ticket that a person made or sees in the history.
- Times are stored in UTC. The count uses Asia/Jakarta (ADR 0015).

### Writers of the S10 columns

| Writer | `priority` | `priority_reminder_at`, `next_priority_drop_at` | `no_response_close_at` | `wait_priority_dropped` | `version` |
|---|---|---|---|---|---|
| S6 T9 request info (changed by S10) | – | `high`, `medium`: now + 4 and now + 5 working days; `low`: null | now + 5 working days | false | +1 (S6) |
| S6 T10 answer (changed by S10) | – | null | null | false (read first, for BR12) | +1 (S6) |
| S10 drop (job) | one level down | to `medium`: old drop + 4 and + 5 working days; to `low`: null | kept | true | +1 |
| S10 T15 close without response | – | null | null | false | +1 |
| S10 release adoption (job) | – | `high`, `medium`: run time + 4 and + 5 working days; `low`: null | run time + 5 working days | kept (false) | – |
| S5 change priority or reassign with a priority, while `waiting_requester` (changed by S10) | new value | to `low`: null; from `low` to `high` or `medium`: now + 4 and + 5 working days; otherwise kept | kept | kept | +1 (S5) |
| S6 IT reply, S5 reassign without a priority, S3 deletes | – | kept | kept | kept | as before |
| `resetDatabase()` | truncate | truncate | truncate | truncate | truncate |
