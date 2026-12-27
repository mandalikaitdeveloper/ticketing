# Ticket board — Data

Owner: `ARC`. Source of truth after migration: `apps/api/prisma/schema.prisma` and
`apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column type.
Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). Base models:
[`../data.md`](../data.md), [`../assignment/data.md`](../assignment/data.md).

Three new models. No existing model gets a column; `Ticket` and `Person` get back-relations only.
The ticket row, `ticket_changes`, and `tickets.version` stay untouched by every board write (BR20).

## Model

```mermaid
erDiagram
    TICKET ||--o| TICKET_BOARD : "has (0..1)"
    TICKET_BOARD ||--|{ TICKET_BOARD_COLUMN : "has 1..10"
    TICKET_BOARD_COLUMN ||--o{ TICKET_BOARD_CARD : "holds"
    PERSON |o--o{ TICKET_BOARD_CARD : "card assignee"
    PERSON ||--o{ TICKET_BOARD_CARD : "created_by / updated_by"
    PERSON ||--o{ TICKET_BOARD : "created_by"
    TICKET_BOARD {
        int ticket_number PK "FK tickets, RESTRICT"
        string created_by_id
        datetime created_at
    }
    TICKET_BOARD_COLUMN {
        uuid id PK
        int ticket_number "FK ticket_boards, RESTRICT"
        varchar40 name
        int position
        bool is_done
    }
    TICKET_BOARD_CARD {
        uuid id PK
        int ticket_number "with column_id: FK to the column"
        uuid column_id
        varchar120 title
        varchar2000 notes
        date target_date "nullable"
        string assignee_id "nullable"
        int position
        string created_by_id
        string updated_by_id
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `TicketBoard` (`ticket_boards`) | One board per ticket (BR1) | PK `ticket_number` (one board per ticket, D13, BR2); FK `ticket_number` → `tickets.number` RESTRICT; FK `created_by_id` → `persons.id` RESTRICT | PK; `(created_by_id)` (D02) | implemented |
| `TicketBoardColumn` (`ticket_board_columns`) | Free columns (BR7–BR11) | FK `ticket_number` → `ticket_boards.ticket_number` RESTRICT; `@@unique([id, ticket_number])` (target of the card FK); partial unique `@@unique([ticket_number], where: raw("is_done"), map: "ticket_board_columns_one_done")` in `schema.prisma` (the `partialIndexes` preview is on, `schema.prisma:4`; precedent `schema.prisma:450`) (at most one done column, BR9, AB7); unique index `ticket_board_columns_name_ci` on `(ticket_number, lower(name))` (BR7); CHECK `ticket_board_columns_name_not_blank` `name ~ '[^[:space:]]'` (L131); CHECK `ticket_board_columns_position_range` `position BETWEEN 0 AND 9` (bounds the value only; positions may repeat) | `(ticket_number, position)` | implemented |
| `TicketBoardCard` (`ticket_board_cards`) | Cards (BR12–BR17) | Composite FK `(column_id, ticket_number)` → `ticket_board_columns(id, ticket_number)` RESTRICT (a card cannot point to a column of another board, AB3; a column with a card cannot be deleted, BR10, AB6); FK `assignee_id`, `created_by_id`, `updated_by_id` → `persons.id` RESTRICT; CHECK `ticket_board_cards_title_not_blank` `title ~ '[^[:space:]]'`; CHECK `ticket_board_cards_position_range` `position BETWEEN 0 AND 199` (bounds the value only) | `(column_id, position)`; `(ticket_number)` (card count, BR13); `(assignee_id)`; `(created_by_id)`; `(updated_by_id)` (FK indexes, D02) | implemented |

Hand SQL in the migration (Prisma cannot express it; documented with `///` on the model, L014):
the expression unique `ticket_board_columns_name_ci` on `(ticket_number, lower(name))` and the four
CHECKs. Every other index, the partial unique, and the composite FK are in `schema.prisma`.

Field notes:
- `notes` is `varchar(2000)`, not null, default `''` (BR12).
- `target_date` is `@db.Date` (a calendar date, no time zone, BR17). The wire value is the string
  `YYYY-MM-DD` (api.md); the service maps it to and from the column without a time zone step.
- `position` is a 0-based integer. It is not unique: reorders renumber the rows of one column (or
  the columns of one board) to `0..n-1` inside the board lock (flow.md → Order). The read orders by
  `position, created_at, id`, so a stale gap never breaks the order.
- `updated_at` on the column and the card uses `@updatedAt`. Card `updated_by_id` is set by every
  card write, including a move (BR21).

## Enums

None. `is_done` is a boolean; the board has no status of its own (README C6).

## Invariants and where they hold

| Invariant | DB | Service (inside the board lock) |
|---|---|---|
| One board per ticket (BR1, BR2) | PK `ticket_number` | P2002 → 409 `BOARD_EXISTS` |
| At most one done column (BR9) | partial unique `ticket_board_columns_one_done` | move the mark: clear, then set, in one transaction |
| At least one done column (BR9) | none (a cross-row "exactly one" needs a trigger) — D13 exception, README SOP decisions | create sets it; delete refuses the done column; the mark moves in one transaction |
| 1 to 10 columns (BR8) | none (the position CHECK bounds values only; positions may repeat) — D13 exception, README SOP decisions | count under the board lock → 409 `BOARD_COLUMN_LIMIT` |
| Column name unique without case (BR7) | unique `ticket_board_columns_name_ci` | pre-check → 409; P2002 on that index → 409 `BOARD_COLUMN_NAME_TAKEN` |
| No delete of a column with cards (BR10) | composite FK RESTRICT | count under the board lock → 409 `BOARD_COLUMN_NOT_EMPTY` |
| Card and column on the same board (AB3) | composite FK `(column_id, ticket_number)` | lookup by `id` AND `ticket_number` → 404 |
| At most 200 cards (BR13) | none — D13 exception, README SOP decisions | count by `ticket_number` under the board lock → 409 `BOARD_CARD_LIMIT` |
| Card assignee is a member at the change (BR15) | FK to `persons` only (membership changes over time, BR16) | read PIC and helpers after the ticket lock |

## Delete strategy (D11)

| Table | Strategy | Reason |
|---|---|---|
| `ticket_boards` | never | BR25, A4; tickets are never deleted (ticket BR11) |
| `ticket_board_columns` | hard delete, only when empty and not done | BR10, Q7 |
| `ticket_board_cards` | hard delete | BR23, Q14; the activity log keeps the title |

No soft delete, so no active-row partial index and no retention job (D11). The partial unique on
`is_done` is a business invariant, not a soft-delete index.

## Test reset

The three tables join `resetDatabase` in `apps/api/src/test/setup.ts` before `tickets` and
`persons`, children first: cards, columns, boards (L144).

## Migration

One logical change named `ticket_board`, written with `--create-only` or `migrate diff` (L085)
because of the hand SQL. New tables only, so no backfill and no lock on existing rows.
