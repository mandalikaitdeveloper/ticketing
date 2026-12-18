# Ticket — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and
`apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column
type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md).
Endpoints: [api.md](api.md). Decision record for more than one slice:
`docs/architecture/0013-ticket-change-contract.md`.

Two models are new: `Ticket` and `TicketChange`. They read `Person`, `Department`, and `Category` of S1 (`docs/modules/department/data.md`). S2 changes none of those three models.

## Model

```mermaid
erDiagram
    PERSON ||--o{ TICKET : "requests (requester_id)"
    DEPARTMENT ||--o{ TICKET : "copied at creation (department_id, nullable)"
    CATEGORY ||--o{ TICKET : "classifies (category_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    PERSON ||--o{ TICKET_CHANGE : "acts (actor_id)"
    TICKET {
        int number PK "shown as TKT-number"
        string requester_id FK
        string department_id FK "null without a department"
        string category_id FK
        enum type "incident service access project"
        string title "120"
        string description "4000"
        enum status "7 values"
        enum priority "null until S5"
        datetime target_at "null until S5"
        int version "starts at 1"
        uuid idempotency_key "unique with requester_id"
        string request_hash "SHA-256 hex"
        datetime created_at
        datetime updated_at
    }
    TICKET_CHANGE {
        int id PK
        int ticket_number FK
        enum type "created edited cancelled"
        int version "ticket version after the change"
        string actor_id FK
        json before "null for created"
        json after
        datetime created_at
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Ticket` (`tickets`) | One ticket of a Requester (BR2, BR6). It holds the fields, the status, the version, and the idempotency record of its create request | PK `number` (identity sequence, starts at 1); `@@unique([requester_id, idempotency_key])`; FK `requester_id` → `persons.id`, `department_id` → `departments.id`, `category_id` → `categories.id`, all `onDelete: Restrict`; CHECK `title` and `description` are not blank; CHECK `version >= 1`; CHECK `request_hash` is 64 hex characters | `@@index([requester_id, updated_at, number])` (own list, D10 order); `@@index([department_id])`; `@@index([category_id])` | planned |
| `TicketChange` (`ticket_changes`) | One row for each change of a ticket: created, edited, cancelled (BR9, BR16, BR29). Append only (S17) | PK `id`; `@@unique([ticket_number, version])`; FK `ticket_number` → `tickets.number` and `actor_id` → `persons.id`, both `onDelete: Restrict`; CHECK `version >= 1` | the unique index (history read by ticket and version); `@@index([actor_id])` | planned |

The migration is one logical change (D01). It is a `--create-only` migration because it holds hand SQL: the named CHECKs, and the 64-hex check. It creates the four enums, the two tables, and the indexes. It inserts no row. `categories` keeps the five rows of S1.

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `TicketStatus` | `TICKET_STATUS` in `packages/shared/src/enums.ts` | `new`, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled` | planned |
| `TicketType` | `TICKET_TYPE` | `incident`, `service`, `access`, `project`; `procurement` added 2026-12-18 ([below](#software-request-types-and-categories-arc-2026-12-18)) | planned |
| `TicketPriority` | `TICKET_PRIORITY` | `high`, `medium`, `low` | planned |
| `TicketChangeType` | `TICKET_CHANGE_TYPE` | `created`, `edited`, `cancelled` | planned |

`bun run check:parity` fails when the two lists differ (D06).

Why all seven statuses now: AC35 needs one fixture for each value, and the vocabulary is fixed by `docs/product-context.md` → Ticket Statuses. A later `ALTER TYPE ... ADD VALUE` is possible. It costs one migration and one contract lock for each slice. The new value cannot be used in the same transaction (H06). S2 uses `new` and `cancelled` only. The validator holds the S2 actions only (flow.md → Validator).

Why `TicketChangeType` has three values: each slice adds the values of its own actions with its own tests. Nobody can write a value that no endpoint produces. The cost of one `ADD VALUE` per slice is small.

Why `TicketPriority` exists now: BR5, BR17, and AC13 name the priority as ticket data that is empty. The column and its enum exist, so S5 writes the value without a contract change (H06). No S2 endpoint writes it.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Ticket` (`tickets`) | `number`; `(requester_id, idempotency_key)` | Every column depends on the ticket. The requester name, the category name, and the department name are not stored: the read joins them (BR8, S1 A6) | BCNF |
| `TicketChange` (`ticket_changes`) | `id`; `(ticket_number, version)` | Every column depends on the change. The actor name is not stored: the read joins it | BCNF |

Stored values that look derived, with their reason (`backend-database` → schema-design §1):

- `Ticket.department_id` is a copy of `Person.department_id` at creation. It is a fact of that moment and does not follow the person later (BR8, user Q5). It is the "snapshot that must not change later" of schema-design §1.
- `Ticket.request_hash` is the SHA-256 of the four fields of the create request. The fields change at each edit, so nobody can compute the hash again later. S11 compares it on a replay. An edit never changes `idempotency_key` or `request_hash`. A replay after an edit compares with the hash of the create request, and answers 200 with the ticket as it is now.
- `Ticket.version` is a counter that rises by 1 at each change (BR23). The service raises it inside the locked transaction (D14), never by a read-modify-write outside it.
- `TicketChange.version` repeats the ticket version after the change. It makes the DB refuse two history rows for one version (D13). It also gives the read a stable order.
- `TicketChange.before` and `after` are `Json`. They are snapshots of changed values, never filtered by field (schema-design §1 rule 1 and the `Json` rule). A category in them holds `id` and `name` as it was shown then: a history row records what the user saw (S17).

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `tickets` columns `id`, `requester_id`, `department_id`, `type`, `category_id`, `title`, `description`, `status`, `priority`, `target_at`, `version`, `created_at`, `updated_at` | kept | BR2, BR5, BR8, BR17, BR23 use them. `id` becomes `number` (see Data rules) |
| `tickets` columns `assignee_id`, `assigned_at`, `started_at`, `first_responded_at`, `waiting_since`, `priority_reminder_at`, `next_priority_drop_at`, `resolved_at`, `closed_at`, `closed_reason` | not taken | No S2 rule reads or writes them. The slice that needs a column adds it with a nullable migration (S5, S6, S10) |
| `tickets` index list of §XIII (`requester_id, updated_at` and four more) | changed | Only `(requester_id, updated_at)` serves an S2 query. It adds `number` for the D10 tie-break. The other indexes come with the query that needs them (D02). `(status, updated_at)` was added on 2026-12-17 after a measurement (plan `2026-12-17-rev01-followups` T8, 50,000 tickets, median of 5 runs): the IT Admin "Sudah ditugaskan" page with `status = in_progress` went from 5.689 ms to 0.076 ms. The page without a status (15.1 ms) and the IT Staff history tab (0.3 ms) did not change, so no other index was added |
| `ticket_events` (`actor_id` empty means the system, `action`, `before` and `after`) | changed | The repo names a history table `<document>_changes` (S17, `audit-log.md`). S2 has no system actor: `actor_id` is required. `action` is `type`. It adds `version` |
| `ticket_comments`, `ticket_attachments`, `ticket_approvals`, `notifications` | not taken | S3, S9. Approval is void (S1 Q11) |
| `LoggingActivity` (`apps/api/prisma/schema.prisma:11-30`) | not taken as history | It is an operational log that a job can clean (S17). It still gets one row for each write (R002) |

L137 check: `scripts/`, the seed scripts, and the test fixtures hold no `tickets` column. One writer must change: `resetDatabase()` in `apps/api/src/test/setup.ts` deletes `persons`, and a ticket row now restricts its person. The reset must delete `ticket_changes`, then `tickets`, before `persons`, and restart the number sequence so that AC14 and A4 hold.

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Ticket` | never | Kept (A6). No route, job, or cascade deletes it | BR11. A cancelled ticket stays in the list. The FK `Restrict` also blocks the deletion of its person, category, and department |
| `TicketChange` | never, and no update path (S17) | Kept with its ticket | A history row is the record of what happened. A correction is a new row, never an edit |

The retention job of S1 (`docs/modules/department/data.md` → Delete strategy, open for S2) is **not** built in S2. Reason: ASSUMPTION A6 keeps every ticket and sets a retention rule for a later slice. The period needs the process owner: `TBD <!-- verify with the process owner -->`. Until then no job deletes a person who has a ticket, and the FK enforces it. The decision stays open for the plan of the slice that sets the retention period.

## Data rules

- `tickets.number` is `Int @id @default(autoincrement())`. It is unique and increases, and the first value is 1 (BR6, A4). A rolled-back insert leaves a gap and that is allowed. The screen shows `TKT-<number>`. The number is the business code of a ticket. It never changes and is never reused, also after a cancel (L048). The path of every ticket route uses the number (L048).
- `tickets` has no column for the Requester's name, the category name, or the department name. The detail reads the current names through the relations (BR8, BR16).
- The CHECK constraints use the pattern of S1: `title ~ '[^[:space:]]'`, the same for `description`, `version >= 1`, and `request_hash ~ '^[0-9a-f]{64}$'`. The names are `tickets_title_not_blank`, `tickets_description_not_blank`, `tickets_version_positive`, `tickets_request_hash_format`, and `ticket_changes_version_positive` (D13). The shared schema trims the text before the insert, so the CHECK is a second line of defence.
- `@@unique([requester_id, idempotency_key])` is the idempotency record (S11, BR26, D13). The insert of the ticket and the record is one statement. A parallel replay raises P2002 on this index, and the service reads the first ticket (flow.md → Idempotency).
- `idempotency_key` is `@db.Uuid`. The shared schema validates the UUID form. `request_hash` is `@db.VarChar(64)`.
- `title` is `@db.VarChar(120)` and `description` is `@db.VarChar(4000)`. The column counts code points and the Zod schema counts UTF-16 units. The column never overflows when the schema passes (A5).
- `ticket_changes` rows: `created` has `version` 1 and `before` null. An `edited` row holds only the changed fields in `before` and `after`, among `title`, `description`, `type`, and `category`. A `cancelled` row holds `status` in both. The shapes are in flow.md → History rows.
- Every FK has an index (D02). `requester_id` leads the list index. `ticket_number` leads the unique index. The three other FKs have their own index.
- `Ticket.updated_at` uses `@updatedAt`. Every write of a change goes through Prisma, so the list order (BR14) follows the last change.
- A row is never selected by free text without the `requester_id` filter. The search of the list runs after that filter, so it scans the tickets of one person only (api.md → List query, S22).
- Row bounds: one `Ticket` row for each request, and one `TicketChange` row for each change. The history read is paged (D3), so the size of an answer stays bounded (S22).

## Software request types and categories (ARC, 2026-12-18)

Rules: [README → Software request types and categories](README.md#software-request-types-and-categories) (BR35 to BR44). Plan: [`2026-12-18-ticket-software-types`](../../plans/2026-12-18-ticket-software-types.md).

Two migrations, each one logical change (D01): `20261218101352_ticket_type_procurement` adds the enum value in its own migration (backend-database → a new enum value). `20261218101400_category_software_list` holds the hand SQL of the category move. No new column, table, or index.

### Enum change

| Prisma enum | `@ticketing/shared` export | Values after the change | Status |
|---|---|---|---|
| `TicketType` | `TICKET_TYPE` | `incident`, `service`, `access`, `project`, `procurement` | planned |

- `ALTER TYPE "TicketType" ADD VALUE IF NOT EXISTS 'procurement';` is additive. No stored row changes (BR36).
- The design does not rely on how `prisma migrate deploy` groups the statements in transactions. PostgreSQL 12 and later accept `ADD VALUE` inside a transaction block, and the new value is usable only after the commit (H06). The enum migration holds only that statement, so it is safe with or without a transaction. T1 runs the deploy on the local PostgreSQL 18 and records the result. The migration test casts `'procurement'::"TicketType"` and inserts a `procurement` ticket after the deploy.
- `procurement` goes last in `TICKET_TYPE`. The order of the array is the order of the radio group and of every type select (AC67).
- `check-parity --strict` compares the two lists (D06).

### Category move (BR42 to BR44)

The migration `20261218101400_category_software_list` moves the category list once, in five statements. Every match uses `lower(name)`, the key of the unique index `categories_name_lower_key`. So a name that an IT Admin typed by hand in another case never fails the move (AC77).

| Step | Statement | Rule |
|---|---|---|
| 1 | Rename "Aplikasi" to "ERP", only when no row matches `lower(name) = 'erp'` | BR43, AC75 |
| 2 | When "Aplikasi" still exists (an "ERP" row was there first), point its tickets to the "ERP" row: `UPDATE tickets SET category_id = <erp id> WHERE category_id = <aplikasi id>` | BR43, AC75 |
| 3 | Insert ERP, POS, HRIS, DRP, Lainnya with `ON CONFLICT ((lower(name))) DO NOTHING`. A row that exists keeps its id | BR42, AC74, AC77 |
| 4 | On these five rows, set the name to its canonical spelling, `sort_order` 1 to 5, and `is_active = true` | BR42, AC74, AC76, AC77 |
| 5 | Set `is_active = false` and `sort_order` 6 to 9 on "Akun dan akses", "Jaringan", "Perangkat kerja" and a remaining "Aplikasi" | BR43, AC76 |

Result for every start state: exactly one active row of each name ERP, POS, HRIS, DRP, Lainnya, spelled as BR42 writes it. Every ticket that used "Aplikasi" shows "ERP".

- Only step 2 writes `tickets`, and only in the edge case below. No statement writes `ticket_changes`. A ticket keeps its `category_id` otherwise. So a "Jaringan" ticket shows "Jaringan", and an "Aplikasi" ticket shows "ERP" through the renamed row (BR44, AC75). A history row keeps the name of its time.
- A new deployment runs the S1 seed, then the move. It ends with the five active rows of BR42 and three inactive rows. The IT Admin can reactivate an inactive row (AC78, category BR7).
- Edge case: an IT Admin added "ERP" (any case) by hand and "Aplikasi" still exists. Step 1 cannot rename, because the name is taken. Step 2 moves the "Aplikasi" tickets to the "ERP" row. It changes neither `version` nor `updated_at` of the ticket and writes no history row: the move is a data migration, not an action of a person. Step 5 deactivates the empty "Aplikasi" row.
- Edge case: an IT Admin typed "pos" by hand. Step 3 keeps the row and its tickets. Step 4 renames it to "POS". Category BR3 compares names without case, so the rename never conflicts.
- Edge case: an IT Admin renamed or deactivated "Lainnya". Step 3 or step 4 brings an active "Lainnya" back, because BR42 names it.
- Other categories that an IT Admin added keep their name, number, and status. They may share a number with a row of the move (category BR4).
- The move ignores the cap of 100 rows (category BR8). The cap guards the add endpoint. With more than 96 rows before the move, the add endpoint refuses new rows until the IT Admin has fewer than 100.
- The move runs once, at deploy time, before the API starts. It does not take the set lock of category flow.md, because no category write runs in parallel.
- Run again, the move gives the same rows. The migration test runs it a second time on an old-state copy (AC75, AC77).

### Test reset

`resetDatabase()` (`apps/api/src/test/setup.ts`) keeps the five S1 names as the fixture of every API test. The fixture is not the migrated list. Reason: the built rules of category, S2 and S5 test against these names ([SA hand-off](README.md#sa-hand-off-for-software-request-types-and-categories-2026-12-18)). Only the migration tests read the migrated list. They run on a fresh database (`backend-migration` job of `.github/workflows/sop-gate.yml`).
