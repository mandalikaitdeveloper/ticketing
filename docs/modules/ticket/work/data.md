# Ticket work and close — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base models: [`../data.md`](../data.md) (S2), [`../reply/data.md`](../reply/data.md) (S3), [`../assignment/data.md`](../assignment/data.md) (S5). Decision record: [ADR 0016](../../../architecture/0016-ticket-work-and-close.md).

S6 adds no model. It changes three: `Ticket` gets four time columns, `TicketReply` gets a kind, and `TicketChange` gets six new type values.

## Model

```mermaid
erDiagram
    PERSON ||--o{ TICKET : "requests (requester_id)"
    PERSON |o--o{ TICKET : "works on (assignee_id)"
    TICKET ||--o{ TICKET_REPLY : "has thread"
    PERSON ||--o{ TICKET_REPLY : "sends (sender_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    TICKET {
        int number PK
        enum status
        datetime target_at "moves at the answer (T10)"
        datetime waiting_since "new, set only while waiting_requester"
        datetime resolved_at "new, set at T12, cleared at T13"
        datetime close_allowed_at "new, set with resolved_at"
        datetime first_responded_at "new, set once"
    }
    TICKET_REPLY {
        string id PK
        enum kind "new: reply question solution explanation"
        enum sender_role
    }
    TICKET_CHANGE {
        int id PK
        enum type "adds 6 values"
    }
```

## Models

| Prisma model (table) | Change | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | New nullable columns `waiting_since`, `resolved_at`, `close_allowed_at`, `first_responded_at` | CHECK `tickets_waiting_since_status`: `(status = 'waiting_requester') = (waiting_since IS NOT NULL)`. CHECK `tickets_resolved_pair`: `(resolved_at IS NULL) = (close_allowed_at IS NULL)`. CHECK `tickets_resolved_status`: `resolved` needs `resolved_at`; `new`, `in_progress`, `waiting_requester`, `rejected`, and `cancelled` need it null; `closed` allows both (T15 of S10 closes without a resolve). CHECK `tickets_close_after_resolve`: `close_allowed_at IS NULL OR close_allowed_at > resolved_at` (D13) | unchanged. The worklist reads by `(assignee_id, status)` (S5 index) | planned |
| `TicketReply` (`ticket_replies`) | New column `kind`, enum `TicketReplyKind`, not null, default `reply` | CHECK `ticket_replies_kind_sender`: `question` and `solution` need `sender_role` `it_staff` or `it_admin`; `explanation` needs `requester`; `reply` allows any `sender_role` value. CHECK `ticket_replies_delete_scope`: `deleted_at IS NULL OR (kind = 'reply' AND sender_role = 'requester')` (BR17, A5) | unchanged. The latest solution reads by `(ticket_number, version)` (S3 unique key) | planned |
| `TicketChange` (`ticket_changes`) | Six new values of `TicketChangeType` (below). No new column | unchanged | unchanged | planned |

The migration is one logical change (D01), named `ticket_work_close`. It is a `--create-only` migration because it holds hand SQL: the six `ALTER TYPE ... ADD VALUE`, the new enum, the new columns, and the six CHECKs. The migration uses no new enum value in its own transaction (H06). Every existing ticket has the status `new` with no data of S6, and every reply is a Requester reply, so each CHECK holds on the rows that exist. No backfill: the default `reply` fills `kind` on S3 rows.

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `TicketChangeType` | `TICKET_CHANGE_TYPE` in `packages/shared/src/enums.ts` | S2, S3, S5 values; S6 adds `started`, `info_requested`, `answered`, `resolved`, `reopened`, `closed` | planned |
| `TicketReplyKind` (new) | `TICKET_REPLY_KIND` in `packages/shared/src/enums.ts` | `reply`, `question`, `solution`, `explanation` | planned |

Two constants are new and are not Prisma enums, because no column stores them. They live in `packages/shared/src/ticket/ticket.schema.ts`, beside `TICKET_QUEUE_VIEWS`: `TICKET_TARGET_MARK` (`overdue`, `on_time`) and `TICKET_WORKLIST_TABS` (`active`, `to_close`, `history`). `bun run check:parity` compares only the Prisma enums.

Why `answered` and not `replied` for T10: the change moves the status and the target. A reader of the history finds the answer by its type. The thread entry is a plain `reply` (ADR 0016 decision 3).

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Ticket` (`tickets`) | `number`; `(requester_id, idempotency_key)` | The four new columns are facts of the ticket state or snapshots with a reason (below). No column depends on another non-key column | BCNF |
| `TicketReply` (`ticket_replies`) | `id`; `(ticket_number, version)`; `(sender_id, idempotency_key)` | `kind` depends on the entry. `sender_role` depends on the entry (the label at the post, not a role) | BCNF |

Values that look derived, with their reason (`backend-database` → schema-design §1):

- `waiting_since` repeats the time of the latest `info_requested` change. It is a state fact the answer needs under the row lock, and the CHECK ties it to the status. A read of the history in the locked write would be a second query on every answer. S10 reads it for the priority drop.
- `resolved_at` repeats the time of the latest `resolved` change. The mark, the grace period, and the S7 and S12 numbers read it on lists. A join to the history per row would cost one subquery per row.
- `close_allowed_at` is computed from `resolved_at` and the working-day rule at the time of the resolve. It is stored because a later holiday list must not move a schedule made before it (FRM-IT-03 §VIII: "Perubahan daftar libur berlaku untuk jadwal yang dibuat setelahnya").
- `first_responded_at` can be computed from the thread and the history. It is stored once, because S12 takes the mean over all tickets, and the rule has three sources (an IT reply, an IT question, a resolve) (FRM-IT-03 §XIII).
- The lateness mark is not stored. It depends on the clock (flow.md → Lateness mark).
- The solution is not a column of `tickets`. The latest entry of kind `solution` is the one source (S5 data.md asked to revisit; decided).

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `waiting_since`, `resolved_at`, `first_responded_at` | kept | BR13, BR21, BR18 read them |
| `closed_at` | not taken | No S6 rule reads it. The `closed` change row holds the time. S7 or S12 adds it with the query that needs it |
| `assigned_at`, `started_at` | not taken | No S6 rule reads them. The history holds both times. S11 (calendar) adds `started_at` when it needs it |
| `priority_reminder_at`, `next_priority_drop_at` | not taken | S10 |
| `closed_reason` | not taken | The S5 reject reason lives in the history. T15 is S10 |
| `ticket_comments.kind` (`reply`, `info_request`, `solution`, `reopen`) | changed | Kept as `ticket_replies.kind` with the values `reply`, `question`, `solution`, `explanation`. The words follow the UI terms ("Pertanyaan", "Solusi", "Penjelasan") |
| `close_allowed_at` | new (not in the FRM) | The grace period of Q1 needs a moment to compare. Stored for the reason above |
| Index `(status, target_at)` of §XIII | not taken | The worklist sorts the rows of one assignee. The plan runs one `EXPLAIN` on a seeded table (D02) |

L137 check: `scripts/`, `prisma/seed-data/`, `packages/shared/scripts/`, and the test fixtures hold none of the new columns and no `kind` (grep run 2026-12-16 on this worktree). `resetDatabase()` in `apps/api/src/test/setup.ts` truncates `tickets` and `ticket_replies`, so the new values go with the rows. A test fixture that writes a ticket in `waiting_requester` must set `waiting_since`, and one in `resolved` must set `resolved_at` and `close_allowed_at`, or the CHECK refuses the row. The fixtures of S2, S3, and S5 that set these statuses (S2 AC35, S3 AC8 and AC49, S5 AC13, AC33, AC38, AC41) must change. The plan lists them (L121).

## Delete strategy (D11)

| Model | Strategy | Reason |
|---|---|---|
| `Ticket` | never (S2) | Unchanged |
| `TicketReply` | soft delete only for a Requester `reply` (S3). Never for `question`, `solution`, `explanation`, or an IT `reply` | BR17, A5. The CHECK `ticket_replies_delete_scope` holds it |
| `TicketChange` | never, no update path (S17) | Unchanged |

## Data rules

- `waiting_since` is set at T9 and cleared at T10 in the same statement as the status (CHECK). A reassign or a priority change keeps it (BR14). Any later writer that moves a ticket out of `waiting_requester` must clear it in the same `UPDATE`. S10 T15 (close without a response, `waiting_requester` to `closed`) is such a writer (FRM-IT-03 §XV: "T14, T15 Tutup: Kosongkan waiting_since"). Without the clear, `tickets_waiting_since_status` refuses the write.
- `resolved_at` and `close_allowed_at` are set together at T12 and cleared together at T13. T14 keeps both, so the mark of a closed ticket stays (BR24).
- `first_responded_at` is written only while null (`WHERE first_responded_at IS NULL` inside the locked write, or a `COALESCE`). No path clears it.
- `target_at` gets one more writer: the answer (T10). It moves the value later. It never sets null, so `tickets_assignment_complete` of S5 holds.
- `Ticket.version` rises by 1 in each S6 write (D08).
- Times are stored in UTC. The working-day count and the weekend move use Asia/Jakarta (ADR 0015).

### Writers of the new columns and of `target_at`

| Writer | `status` | `waiting_since` | `resolved_at`, `close_allowed_at` | `first_responded_at` | `target_at` |
|---|---|---|---|---|---|
| S6 start | `in_progress` | – | – | – | – |
| S6 request-info | `waiting_requester` | now | – | now if null | – |
| S6 answer (Requester reply on `waiting_requester`) | `in_progress` | null | – | – | moved later |
| S6 IT reply | – | – | – | now if null | – |
| S6 resolve | `resolved` | – | now, and now + 5 working days | now if null | – |
| S6 reopen | `in_progress` | – | null, null | – | – |
| S6 close | `closed` | – | kept | – | – |
| S2 create, edit, cancel; S3 Requester reply on `new` or `in_progress`; S3 deletes | as before | – | – | – | – |
| S5 assign, reassign, change priority | – | kept | – | – | as S5 |
| S5 reject | `rejected` | – (only `new`) | – | – | – |
| `resetDatabase()` | truncate | truncate | truncate | truncate | truncate |
| S10 T15 (later slice, bound by this table) | `closed` | null (same `UPDATE`) | kept null | – | – |
