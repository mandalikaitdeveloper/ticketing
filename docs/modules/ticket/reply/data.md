# Ticket reply and attachment — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md). Endpoints: [api.md](api.md). S2 data: [../data.md](../data.md). Decision records: `docs/architecture/0013-ticket-change-contract.md` and `docs/architecture/0014-attachment-storage-and-delivery.md`.

Four models are new: `TicketReply`, `TicketAttachment`, `TicketAttachmentLink`, and `StorageCleanup`. S3 adds no column to `Ticket`, `TicketChange`, or any S1 model. It adds three values to the enum `TicketChangeType` and two new enums.

## Model

```mermaid
erDiagram
    TICKET ||--o{ TICKET_REPLY : "has replies (ticket_number)"
    PERSON ||--o{ TICKET_REPLY : "sends (sender_id)"
    TICKET ||--o{ TICKET_ATTACHMENT : "holds files (ticket_number)"
    TICKET_REPLY |o--o{ TICKET_ATTACHMENT : "carries (reply_id, null on create)"
    TICKET_ATTACHMENT ||--o{ TICKET_ATTACHMENT_LINK : "issued links"
    PERSON ||--o{ TICKET_ATTACHMENT_LINK : "gets (person_id)"
    TICKET_REPLY {
        uuid id PK
        int ticket_number FK
        string sender_id FK
        enum sender_role "requester it_staff it_admin"
        string body "2000, null after delete"
        int version "ticket version after the post"
        uuid idempotency_key "unique with sender_id"
        string request_hash "SHA-256 hex"
        datetime created_at
        datetime deleted_at "null while live"
    }
    TICKET_ATTACHMENT {
        uuid id PK
        int ticket_number FK
        uuid reply_id FK "null for a file of the create request"
        int position "1 to 3"
        string object_key "unique, random"
        enum kind "pdf jpg png txt"
        string original_name "255, null after delete"
        int size_bytes "1 to 5242880"
        datetime created_at
        datetime deleted_at "null while live"
    }
    TICKET_ATTACHMENT_LINK {
        uuid id PK
        uuid attachment_id FK
        string person_id FK
        datetime expires_at
        datetime created_at
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `TicketReply` (`ticket_replies`) | One reply of a ticket (BR3, BR6). It holds the text, the sender, the role label at that time, the ticket version of the post, and the idempotency record | PK `id`; `@@unique([ticket_number, version])`; `@@unique([sender_id, idempotency_key])`; `@@unique([id, ticket_number])` (target of the composite FK of `TicketAttachment`); FK `ticket_number` → `tickets.number` and `sender_id` → `persons.id`, both `onDelete: Restrict`; CHECK `version >= 2`; CHECK `body` is not blank when set; CHECK `(deleted_at IS NULL) = (body IS NOT NULL)`; CHECK `request_hash` is 64 hex characters | The two unique indexes lead with `ticket_number` and `sender_id`, so they serve the thread read and the FK check. No other index | planned |
| `TicketAttachment` (`ticket_attachments`) | One file of a ticket (BR13 to BR17). It holds the storage key, the detected kind, the safe name, and the size. `reply_id` is null for a file of the create request | PK `id`; `object_key` unique; FK `ticket_number` → `tickets.number` and `reply_id` → `ticket_replies.id`, both `onDelete: Restrict`; `@@unique([reply_id, position])`; partial unique `(ticket_number, position) WHERE reply_id IS NULL`; CHECK `position BETWEEN 1 AND 3`; CHECK `size_bytes BETWEEN 1 AND 5242880`; CHECK `(deleted_at IS NULL) = (original_name IS NOT NULL)`; CHECK `original_name` is not blank when set | `@@index([ticket_number])`; the two unique indexes serve the thread read and the create read | planned |
| `StorageCleanup` (`storage_cleanup`) | The inventory of objects that must still leave the storage: an object whose delete failed after a lost or failed write (`orphan_upload`), or after an item delete (`deleted_item`). It holds a key only, no name, no text, and no link. A key alone grants no access, because the bucket is private | PK `id`; `object_key` unique; CHECK `attempts >= 0`; no FK, because an orphan has no other row | `@@index([attempts, created_at])` serves the cleanup job | planned |
| `TicketAttachmentLink` (`ticket_attachment_links`) | One row for each link that the API issued (BR30). Append only (S17) | PK `id`; FK `attachment_id` → `ticket_attachments.id` and `person_id` → `persons.id`, both `onDelete: Restrict` | `@@index([attachment_id, created_at])`; `@@index([person_id])` | planned |

The composite FK `(reply_id, ticket_number)` → `ticket_replies (id, ticket_number)` makes the database refuse a file that names a reply of another ticket (D13). A null `reply_id` skips the check, so a file of the create request passes. `[Guessing]` Prisma 7 accepts a composite relation with one optional field. The contract-lock task runs `prisma validate`. If it refuses, the fallback is a single-column FK on `reply_id` and a same-ticket check in the posting transaction (D14).

`StorageCleanup` is a work queue in a table. A row is deleted when the storage confirms the object is gone, so it is not a record of history and S17 does not apply. The sweep of the cleanup job (flow.md) may insert a row for an object that has no row anywhere else.

The migration is one logical change (D01). It is a `--create-only` migration because it holds hand SQL: the named CHECKs and the partial unique index `ticket_attachments_create_position_key` on `(ticket_number, position) WHERE reply_id IS NULL`. If the Prisma schema cannot express that index, the migration holds it as hand SQL, and the plan runs the `migrate diff` drift check of S2 (N6) so that Prisma does not drop it. If the schema declares it with `where: raw(...)` and `map:` (the `partialIndexes` preview of D13), no drift exists. It adds the values `replied`, `reply_deleted`, and `attachment_deleted` to `TicketChangeType`, and creates three enums and four tables. The new enum values are not used in the same migration (H06). It inserts no row.

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `TicketChangeType` (S2, three values added) | `TICKET_CHANGE_TYPE` in `packages/shared/src/enums.ts` | `created`, `edited`, `cancelled`, and the new `replied`, `reply_deleted`, `attachment_deleted` | planned |
| `TicketAttachmentKind` (new) | `TICKET_ATTACHMENT_KIND` | `pdf`, `jpg`, `png`, `txt` | planned |
| `TicketSenderRole` (new) | `TICKET_SENDER_ROLE` | `requester`, `it_staff`, `it_admin` | planned |
| `StorageCleanupReason` (new) | none (internal, not on the wire) | `orphan_upload`, `deleted_item` | planned |

`bun run check:parity` fails when a pair differs (D06).

Why `TicketSenderRole` has all three values now: the vocabulary is fixed (`TICKETING_ROLES` in `packages/shared/src/rbac/roles.ts`). S6 writes `it_staff` and `it_admin` without a migration. The same reason holds as for the seven statuses of S2. The column is a label of the moment, not an authorization source. S1 says that a role is derived and never stored. The role of the sender can change later, and the thread must show the label that was true when the person posted (README A8). Nobody reads this column to decide access.

Why `TicketAttachmentKind` is an enum: one map from kind to response type and disposition lives in the shared contract. A kind that the map does not name cannot be stored or served (BR13, BR19).

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `TicketReply` (`ticket_replies`) | `id`; `(ticket_number, version)`; `(sender_id, idempotency_key)` | Every column depends on the reply. The sender name is not stored: the read joins it (S1 A6). The role is a snapshot (see Enums) | BCNF |
| `TicketAttachment` (`ticket_attachments`) | `id`; `object_key`; `(reply_id, position)` | Every column depends on the file. `ticket_number` repeats the ticket of the reply when `reply_id` is set. The composite FK ties the two. `uploader_id` stores the person who sent the post (BR31). It equals the sender of the reply, or the requester of the ticket when `reply_id` is null; the writers set it in the same transaction | 3NF (accepted copy: user decision 2026-12-17) |
| `TicketAttachmentLink` (`ticket_attachment_links`) | `id` | Every column depends on the issue | BCNF |

Stored values that look derived, with their reason (`backend-database` → schema-design §1):

- `TicketReply.version` is the ticket version after the post. It is a fact of that moment. It gives the thread an exact order under the ticket lock. `created_at` cannot do it, because the database sets `now()` at the start of the transaction, before the lock wait.
- `TicketReply.request_hash` is the SHA-256 of the ticket number of the URL, the body, and the file set (name, size, and SHA-256 of the content of each file). It cannot be computed again after the files are gone. S11 compares it on a replay.
- `TicketAttachment.ticket_number` is a copy of the ticket of the reply. It lets the create files and the reply files share one scope check, with no join through the reply.
- `TicketAttachment.kind` and `size_bytes` come from the bytes at upload. They stay after the delete: they hold no personal content and they explain the stored key.

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| FRM-IT-03 §XIII `ticket_comments`: `ticket_id`, `author_id`, `body varchar(2000)`, `created_at` | kept as `ticket_replies` with `ticket_number`, `sender_id`, `body`, `created_at` | The product term is "reply" (README A15). The name of the sender is read, not stored (BR6) |
| `ticket_comments.kind` (`reply`, `info_request`, `solution`, `reopen`) | not taken | S3 has the plain reply only. S6 adds the column with its kinds and tests |
| `ticket_attachments`: `ticket_id`, `comment_id` (may be empty), `uploader_id`, `file_name`, `mime_type`, `size_bytes`, `storage_key` | changed | `comment_id` is `reply_id`. `uploader_id` is stored (BR31, decision 2026-12-17). `mime_type` becomes the detected `kind`. `file_name` is `original_name`, cleaned and cut to 255 characters (BR17). `storage_key` is `object_key` |
| `ticket_events` (history) | kept as `ticket_changes` of S2 | Three change types are added. No history table is new |
| `LoggingActivity` (`apps/api/prisma/schema.prisma:20-31`) | not taken as the link record | It is operational and can be pruned (S17). It still gets one row for each write (R002). It never holds text of a reply or a link |
| The `file-upload` skill columns: `slug`, `title`, `uploaded_by`, `delete_reason`, `deleted_by`, `delete_idempotency_key`, `expected_version` | not taken | The Requester gives no title or reason (README weak point 6). The actor of a delete is in the history row. A repeated delete is a no-op (A12), so it needs no key. The ticket version is the version check |

L137 check: `scripts/`, the seed scripts, and the test fixtures hold no `ticket_replies`, `ticket_attachments`, or `ticket_attachment_links` column. One writer must change: `resetDatabase()` in `apps/api/src/test/setup.ts` runs `TRUNCATE ticket_changes, tickets RESTART IDENTITY` (line 18). The three new tables restrict the ticket and the person. The statement must name `ticket_attachment_links`, `ticket_attachments`, and `ticket_replies` first, in that order, in the same `TRUNCATE`. It must also name `storage_cleanup` (no FK, any position). A test that checks the inventory needs it empty at the start.

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `TicketReply` | never delete the row; the content is erased (a tombstone) | The row stays as the mark with the ticket (A5). No job deletes it | BR26. A delete sets `deleted_at` and sets `body` to null. The row is the visible mark "Balasan dihapus". It is not trash: no restore and no trash view exist, and a normal read shows the row. So rules 2 to 7 of D11 for a soft-delete table do not apply |
| `TicketAttachment` | never delete the row; the content is erased (a tombstone) | The row stays as the mark with the ticket (A5) | BR26. A delete sets `deleted_at` and sets `original_name` to null. The object leaves the storage after the commit, and a failed object delete leaves a `storage_cleanup` row (flow.md → Delete) |
| `TicketAttachmentLink` | never, and no update path (S17) | Rows stay as long as the ticket. Tickets are never deleted (S2 A6), so S3 builds no purge job. A future retention rule purges the rows together with the ticket (A5) | The record that a link was issued must outlast the link |

The FK `Restrict` blocks the deletion of a person or a ticket that a row references. The retention job of S1 stays unbuilt (S2 data.md → Delete strategy).

## Data rules

- The id of a reply, a file, and a link is a UUID (`@default(uuid())`). The ticket number stays the business code in every path (L048). The reply and the file have no business code: the path names them by id and scopes them by the ticket (flow.md → Access).
- `body` is `@db.VarChar(2000)`. The column counts code points and the Zod schema counts UTF-16 units, so the column never overflows when the schema passes (S2 A5). The shared schema trims the text before the insert. The CHECK is a second line of defence.
- `object_key` is `ticket-attachments/<UUID>.<extension of the kind>`. It is unique and never derived from the original name (BR17).
- `original_name` is cleaned before it is stored. The cleaning removes every path part (all text up to the last `/` or `\`). It removes control characters (CR, LF, NUL, and others) and the spaces at both ends. It cuts the result to 255 characters. The cut shortens the text before the last dot, so the extension stays (BR17). Then the extension check reads the cut name (BR13, AC67). An empty result or a name with no matching extension is refused with 422, so the upload path never stores `lampiran`. The text shows as plain text (BR22).
- `position` is the order of the files in one post, from 1 to 3. Two indexes and one CHECK bound the files of a post in the database (BR14, D13). `UNIQUE (reply_id, position)` bounds the files of a reply. It does not bound the create files, because `reply_id` is null and a null never conflicts. So the partial unique index `UNIQUE (ticket_number, position) WHERE reply_id IS NULL` bounds the files of the create request. With `CHECK position BETWEEN 1 AND 3`, each create and each reply holds at most 3 rows.
- The unique index stays `(sender_id, idempotency_key)`. A key names one request of one person (S11). A key reused on another ticket is a client error and gives 409, and the replay also requires the stored `ticket_number` to match. An index with `ticket_number` would let one key act on two tickets silently.
- A reply raises the ticket `version` by 1 and takes that value in `TicketReply.version`. A delete raises the version too, but it writes no new reply. So the reply versions of one ticket are unique and rise, with gaps.
- The thread reads replies by `(ticket_number)` ordered by `version` ascending, 20 rows a page, and reads the files of the page in one more query (D09, D10). The create files are read by `ticket_number` with `reply_id IS NULL`, at most 3 rows.
- A failed object delete inserts one `storage_cleanup` row with the key, in its own short write. The cleanup job deletes the object and then the row (flow.md → Cleanup job). A row exists only while the object may still exist.
- Uploader: `uploader_id` (FK to `persons`, required) stores it since 2026-12-17 (BR31, user decision on FRM §XIII). Earlier the uploader was derived from the reply sender or the ticket requester; the migration backfills each old row with that derived value. A file delete compares `uploader_id` with the caller. Another person's item gives 404 (flow.md → Order of checks).
- A row is never read without the ticket scope of the caller (S05, flow.md → Access).
- Row bounds: one reply for each post, at most 3 files for each post, and one link row for each issue. The thread read is paged, so an answer stays bounded (S22).
