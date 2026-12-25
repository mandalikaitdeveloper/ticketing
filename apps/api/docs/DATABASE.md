# Database — Ticketing

The source of truth is `apps/api/prisma/schema.prisma` and the migrations in
`apps/api/prisma/migrations/`. This file is a short map. Details of the auth models are in
[`docs/modules/auth/data.md`](../../../docs/modules/auth/data.md).

Rules for the schema, the migrations, queries, and transactions: skill `backend-database`.

## Global ERD

```mermaid
erDiagram
    SSO_SESSION ||--o{ REFRESH_TOKEN : rotates
    DEPARTMENT ||--o{ PERSON : "groups (department_id, nullable)"
    PERSON ||--o{ PERSON_PERMISSION : "holds keys (person_id, cascade)"
    PERSON ||--o{ TICKET : "requests (requester_id)"
    PERSON ||--o{ TICKET : "is assigned (assignee_id, nullable)"
    PERSON ||--o{ TICKET_HELPER : "helps (person_id)"
    TICKET ||--o{ TICKET_HELPER : "has helpers (ticket_number)"
    DEPARTMENT ||--o{ TICKET : "copied at creation (department_id, nullable)"
    CATEGORY ||--o{ TICKET : "classifies (category_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    PERSON |o--o{ TICKET_CHANGE : "acts (actor_id, null = Sistem)"
    TICKET ||--o{ TICKET_REPLY : "has replies (ticket_number)"
    PERSON ||--o{ TICKET_REPLY : "sends (sender_id)"
    TICKET ||--o{ TICKET_ATTACHMENT : "holds files (ticket_number)"
    PERSON ||--o{ TICKET_ATTACHMENT : "uploads (uploader_id)"
    TICKET_REPLY |o--o{ TICKET_ATTACHMENT : "carries (reply_id, ticket_number; null on create)"
    TICKET_ATTACHMENT ||--o{ TICKET_ATTACHMENT_LINK : "issued links (attachment_id)"
    PERSON ||--o{ TICKET_ATTACHMENT_LINK : "gets (person_id)"
    PERSON ||--o{ NOTIFICATION : "receives (recipient_id)"
    PERSON |o--o{ NOTIFICATION : "is named (staff_id, nullable)"
    TICKET ||--o{ NOTIFICATION : "raises (ticket_number)"
    TICKET ||--o| TICKET_BOARD : "has a board (ticket_number, 0..1)"
    PERSON ||--o{ TICKET_BOARD : "creates (created_by_id)"
    TICKET_BOARD ||--|{ TICKET_BOARD_COLUMN : "has columns (ticket_number, 1..10)"
    TICKET_BOARD_COLUMN ||--o{ TICKET_BOARD_CARD : "holds (column_id, ticket_number)"
    PERSON |o--o{ TICKET_BOARD_CARD : "is card assignee (assignee_id, nullable)"
    PERSON ||--o{ TICKET_BOARD_CARD : "creates and changes (created_by_id, updated_by_id)"
    TICKET_TARGET_DEFAULT {
        enum priority PK "high, medium, low"
        int resolution_hours "1 to 720"
        datetime updated_at
    }
    HOLIDAY {
        date date PK "no surrogate id, no FK"
        string name "not blank"
        datetime created_at
        datetime updated_at
    }
    PERSON_PERMISSION {
        string person_id PK, FK
        string permission_key PK "prefix ticketing:"
    }
    TICKET_HELPER {
        int ticket_number PK, FK
        string person_id PK, FK "never the PIC"
        datetime created_at
    }
    TICKET_BOARD {
        int ticket_number PK, FK "one board per ticket"
        string created_by_id FK
        datetime created_at
    }
    TICKET_BOARD_COLUMN {
        string id PK "uuid"
        int ticket_number FK "with id: target of the card FK"
        string name "1 to 40, unique per board without case"
        int position "0 to 9"
        boolean is_done "at most one per board"
    }
    TICKET_BOARD_CARD {
        string id PK "uuid"
        int ticket_number FK "with column_id: composite FK to the column"
        string column_id FK
        string title "1 to 120, not blank"
        string notes "0 to 2000"
        date target_date "nullable, no time zone"
        string assignee_id FK "nullable"
        int position "0 to 199"
        string created_by_id FK
        string updated_by_id FK
    }
    NOTIFICATION {
        int id PK "identity, order key"
        string recipient_id FK
        int ticket_number FK
        enum type
        enum audience
        string staff_id FK "only for assigned and reassigned"
        enum priority "only for priority_dropped"
        string dedupe_key "unique with recipient_id"
        datetime created_at
        datetime seen_at
        datetime read_at "needs seen_at"
    }
    TICKET_REPLY {
        uuid id PK
        int ticket_number FK
        string sender_id FK
        enum sender_role
        enum kind "reply, question, solution, explanation"
        string body "null after delete"
        int version "unique with ticket_number"
        uuid idempotency_key "unique with sender_id"
        string request_hash "SHA-256 hex"
        datetime created_at
        datetime deleted_at
    }
    TICKET_ATTACHMENT {
        uuid id PK
        int ticket_number FK
        uuid reply_id FK "null for a create file"
        int position "1 to 3"
        string object_key UK
        enum kind
        string original_name "null after delete"
        int size_bytes
        string uploader_id FK
        datetime created_at
        datetime deleted_at
    }
    TICKET_ATTACHMENT_LINK {
        uuid id PK
        uuid attachment_id FK
        string person_id FK
        datetime expires_at
        datetime created_at
    }
    STORAGE_CLEANUP {
        uuid id PK
        string object_key UK "no FK"
        enum reason
        int attempts
        string last_error
        datetime created_at
    }
    DEPARTMENT {
        string id PK
        string slug UK
        string display_name
    }
    PERSON {
        string id PK
        string sub UK
        string email
        string name
        boolean is_system
        string department_id FK
        string position
        datetime last_login_at
    }
    CATEGORY {
        string id PK
        string name "unique without case"
        int sort_order "1 to 999"
        boolean is_active
    }
    TICKET {
        int number PK "shown as TKT-number"
        string requester_id FK
        string department_id FK
        string category_id FK
        string assignee_id FK "with priority and target_at: all set or all empty"
        enum type
        string title
        string description
        enum status
        enum priority "assignment"
        datetime target_at "assignment"
        datetime planned_start_at "needs assignee; before target_at while new"
        datetime waiting_since "S6, waiting_requester only"
        datetime resolved_at "S6"
        datetime close_allowed_at "S6"
        datetime first_responded_at "S6"
        datetime priority_reminder_at "S10, wait schedule"
        datetime next_priority_drop_at "S10, wait schedule"
        datetime no_response_close_at "S10, wait schedule"
        boolean wait_priority_dropped "S10, default false"
        int version
        uuid idempotency_key "unique with requester_id"
        string request_hash "SHA-256 hex"
        datetime created_at
        datetime updated_at
    }
    TICKET_CHANGE {
        int id PK
        int ticket_number FK
        enum type
        int version "unique with ticket_number"
        string actor_id FK "null = system"
        json before
        json after
        datetime created_at
    }
    LOGGING_ACTIVITY {
        int id PK
        string email
        enum activity
        string description
        datetime created_at
    }
    SSO_SESSION {
        string id PK
        string sub
        string sid
        string email
        boolean is_system
        string_array permissions
        datetime expires_at
        datetime ended_at
    }
    REFRESH_TOKEN {
        string id PK
        string jti UK
        string session_id FK
        datetime expires_at
        datetime revoked_at
    }
```

`LoggingActivity` has no foreign key. Its `email` column holds the ERP email of the actor.
`Holiday`, `TicketTargetDefault`, and `StorageCleanup` have no foreign key.

## Models

| Prisma model (table) | Purpose and constraints | Module |
|---|---|---|
| `SsoSession` (`sso_sessions`) | One Ticketing session per SSO login, with a snapshot of the ID token claims | `auth` |
| `RefreshToken` (`refresh_tokens`) | One row per issued refresh token; rotation by session | `auth` |
| `LoggingActivity` (`logging_activities`) | Activity log of the app | `activity-log` |
| `Department` (`departments`) | Department of the ERP, written at login. CHECKs `departments_slug_not_blank`, `departments_display_name_not_blank` | `department` |
| `Person` (`persons`) | Person directory, written at login. Holds `email`, `name`, `is_system`, `department_id`, `position`, `last_login_at`. No role-key flag: the registry keys are rows of `person_permissions` (rbac). CHECKs `persons_sub_not_blank`, `persons_name_not_blank` | `department`, `me` |
| `PersonPermission` (`person_permissions`) | The Ticketing registry keys that a person held at the last login. A snapshot: the login deletes the rows it no longer lists. PK `(person_id, permission_key)`. Hard delete, cascade with the person. CHECK `person_permissions_key_prefix` (`permission_key LIKE 'ticketing:%'`) | `me`, `auth` |
| `Category` (`categories`) | Ticket categories. Seed rows (migration `20261218101400_category_software_list`): ERP, POS, HRIS, DRP, Lainnya, in this order. Old rows become inactive. `sort_order` defaults to 1. CHECKs `categories_name_not_blank`, `categories_sort_order_range` (1 to 999). Unique index `categories_name_lower_key` on `lower(name)`. The IT Admin adds, renames, orders, and deactivates categories | `category`, `ticket` |
| `Ticket` (`tickets`) | One ticket of a Requester with its status, version, and idempotency record. See the column list below | `ticket`, `ticket/work`, `ticket/summary`, `ticket/dashboard` |
| `TicketHelper` (`ticket_helpers`) | One helper IT staff member of a ticket, next to the PIC. PK `(ticket_number, person_id)`. Hard delete. Two deferred constraint triggers: `ticket_helpers_need_pic` and `tickets_pic_not_helper`. Migration `20261218160000_ticket_helpers_live_row` makes the first trigger skip a helper row that the same transaction deleted: only a live row must obey the PIC rule | `ticket` (assign, reassign, change priority) |
| `TicketBoard` (`ticket_boards`) | The optional kanban board of one ticket. PK `ticket_number`, so a ticket has at most one board. FKs to `tickets` and `persons` (`created_by_id`), both `RESTRICT`. Never deleted. Migration `20261225071743_ticket_board`. A board write never changes the ticket row, `ticket_changes`, or `tickets.version` | `ticket/board` |
| `TicketBoardColumn` (`ticket_board_columns`) | One column of a board. Hard delete, only when empty and not done. FK to `ticket_boards` `RESTRICT`. Unique `(id, ticket_number)` (target of the card FK). Partial unique `ticket_board_columns_one_done` (at most one done column). Unique index `ticket_board_columns_name_ci` on `(ticket_number, lower(name))`. CHECKs `ticket_board_columns_name_not_blank`, `ticket_board_columns_position_range` (0 to 9). The limits of 10 columns and "at least one done column" hold in the service under the board lock only (no trigger) | `ticket/board` |
| `TicketBoardCard` (`ticket_board_cards`) | One card. Hard delete. Composite FK `(column_id, ticket_number)` to the column `RESTRICT`, so a card cannot point to a column of another board. FKs `assignee_id`, `created_by_id`, `updated_by_id` to `persons` `RESTRICT`. CHECKs `ticket_board_cards_title_not_blank`, `ticket_board_cards_position_range` (0 to 199). `target_date` is a `date`. The limit of 200 cards holds in the service under the board lock only | `ticket/board` |
| `TicketChange` (`ticket_changes`) | Append-only history of a ticket. `actor_id` is null for the system. CHECKs `ticket_changes_version_positive`, `ticket_changes_system_actor` (null actor only for the type `priority_dropped`). Unique `(ticket_number, version)` | `ticket` |
| `TicketReply` (`ticket_replies`) | One entry of the ticket thread. The text is erased on delete and the row stays as a mark. `kind` defaults to `reply`. CHECKs `ticket_replies_version_min`, `ticket_replies_body_not_blank`, `ticket_replies_body_deleted_pair`, `ticket_replies_request_hash_format`, `ticket_replies_kind_sender`, `ticket_replies_delete_scope` | `ticket/reply`, `ticket/work` |
| `TicketAttachment` (`ticket_attachments`) | One file of a ticket: the storage key, the detected kind, the cleaned name, the size, and the `uploader_id`. CHECKs `ticket_attachments_position_range`, `ticket_attachments_size_range`, `ticket_attachments_name_deleted_pair`, `ticket_attachments_name_not_blank`. Partial unique index `ticket_attachments_create_position_key` for files without a reply | `ticket/reply` |
| `TicketAttachmentLink` (`ticket_attachment_links`) | One row for each presigned link that the API issued; append only | `ticket/reply` |
| `StorageCleanup` (`storage_cleanup`) | Work queue of storage objects that must still be deleted; a key only, no FK. CHECK `storage_cleanup_attempts_nonneg` | `ticket/attachment-cleanup` |
| `TicketTargetDefault` (`ticket_target_defaults`) | Default resolution hours per priority. Three seed rows: high 8, medium 24, low 48. CHECK `ticket_target_defaults_hours_range` (1 to 720). Never deleted | `ticket/target-default` |
| `Holiday` (`holidays`) | One row per holiday date. The PK is the `date` column (type `date`); no surrogate id. CHECK `holidays_name_not_blank`. No FK | `holiday`, `ticket` (reads the dates) |
| `Notification` (`notifications`) | One bell notification for each recipient of each ticket event. PK `id` is an `Int` identity and the order key. Unique `(recipient_id, dedupe_key)`. Three FKs (`recipient_id`, `staff_id` to `persons`, `ticket_number` to `tickets`), all `RESTRICT`. CHECKs `notifications_staff_by_type`, `notifications_read_after_seen`, `notifications_priority_by_type` | `ticket/notification` |

### `Ticket` columns and constraints

- Request columns: `number`, `requester_id`, `department_id`, `category_id`, `type`, `title`, `description`, `status`, `version`, `idempotency_key`, `request_hash`, `created_at`, `updated_at`.
  CHECKs: `tickets_title_not_blank`, `tickets_description_not_blank`, `tickets_version_positive`, `tickets_request_hash_format`.
- Assignment columns: `assignee_id`, `priority`, `target_at`. CHECK `tickets_assignment_complete`: all three are set or all three are empty.
- Start column: `planned_start_at` (#183). CHECKs `tickets_planned_start_assigned` (needs an assignee) and `tickets_planned_start_order` (a `new` ticket needs `target_at` after it).
- Work columns (S6): `waiting_since`, `resolved_at`, `close_allowed_at`, `first_responded_at`.
  CHECKs: `tickets_waiting_since_status`, `tickets_resolved_pair`, `tickets_resolved_status`, `tickets_close_after_resolve`.
- Wait schedule columns (S10): `priority_reminder_at`, `next_priority_drop_at`, `no_response_close_at`, `wait_priority_dropped` (default false).
  CHECKs: `tickets_wait_schedule_status` (only `waiting_requester` holds a moment or the flag), `tickets_drop_pair`, `tickets_reminder_before_drop`, `tickets_drop_priority` (no drop moment with priority `low`).
- Unique `(requester_id, idempotency_key)`.
- Indexes: `(requester_id, updated_at, number)`, `(department_id)`, `(category_id)`, `(assignee_id, status)`, `(status, number)`, `(status, updated_at)`, `(status, target_at)`, `(status, next_priority_drop_at)`, `(status, priority_reminder_at)`, `(first_responded_at)`, `(resolved_at)`.

`docs/modules/ticket/data.md` describes the ticket models.

## Enums

| Prisma enum | Values |
|---|---|
| `LogActivities` | `CREATE`, `UPDATE`, `DELETE`, `CLEAN`, `LOGIN`, `LOGOUT` |
| `SsoSessionEndReason` | `LOGOUT`, `BACKCHANNEL`, `REUSE` |
| `TicketStatus` | `new`, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled` |
| `TicketType` | `incident`, `service`, `access`, `project`, `procurement` |
| `TicketPriority` | `high`, `medium`, `low` |
| `TicketChangeType` | `created`, `edited`, `cancelled`, `replied`, `reply_deleted`, `attachment_deleted`, `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized`, `started`, `info_requested`, `answered`, `resolved`, `reopened`, `closed`, `priority_dropped`, `closed_no_response` |
| `TicketAttachmentKind` | `pdf`, `jpg`, `png`, `txt` |
| `TicketSenderRole` | `requester`, `it_staff`, `it_admin` |
| `TicketReplyKind` | `reply`, `question`, `solution`, `explanation` |
| `StorageCleanupReason` | `orphan_upload`, `deleted_item` |
| `NotificationType` | `ticket_created`, `ticket_cancelled`, `ticket_rejected`, `ticket_assigned`, `ticket_reassigned`, `work_started`, `info_requested`, `requester_replied`, `it_replied`, `target_missed`, `ticket_resolved`, `ticket_reopened`, `ticket_closed`, `priority_reminder`, `priority_dropped`, `ticket_closed_no_response`, `ticket_helper_added`, `ticket_helper_removed` |
| `NotificationAudience` | `requester`, `assignee`, `previous_assignee`, `it_admin`, `helper` |

`StorageCleanupReason` is internal and not on the wire.
`bun scripts/check-parity.ts --strict` fails when a Prisma enum and its `@ticketing/shared` list differ.

## Conventions

- Table and column names use `snake_case` (`@@map`).
- Ticketing has no account table. ERP owns the person (ADR 0007).
- Session rows and refresh token rows are deleted 30 days after the session ends or expires.
  A BullMQ Job Scheduler does this daily at 02:00 WIB.
- A new model starts in `schema.prisma` with a migration. Update this ERD in the same commit.
- The baseline migration applies to an empty database only.
