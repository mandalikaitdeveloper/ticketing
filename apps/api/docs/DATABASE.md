# Database — Ticketing

The source of truth is `apps/api/prisma/schema.prisma` and the baseline migration in
`apps/api/prisma/migrations/`. This file is a short map. Details of the auth models are in
[`docs/modules/auth/data.md`](../../../docs/modules/auth/data.md).

Rules for the schema, the migrations, queries, and transactions: skill `backend-database`.

## Global ERD

```mermaid
erDiagram
    SSO_SESSION ||--o{ REFRESH_TOKEN : rotates
    INTEGRATION_CLIENT ||--o{ INTEGRATION_API_KEY : holds
    DEPARTMENT ||--o{ PERSON : "groups (department_id, nullable)"
    PERSON ||--o{ TICKET : "requests (requester_id)"
    PERSON ||--o{ TICKET : "is assigned (assignee_id, nullable, S5)"
    DEPARTMENT ||--o{ TICKET : "copied at creation (department_id, nullable)"
    CATEGORY ||--o{ TICKET : "classifies (category_id)"
    TICKET ||--|{ TICKET_CHANGE : "has history"
    PERSON |o--o{ TICKET_CHANGE : "acts (actor_id, null = Sistem, S10)"
    TICKET ||--o{ TICKET_REPLY : "has replies (ticket_number)"
    PERSON ||--o{ TICKET_REPLY : "sends (sender_id)"
    TICKET ||--o{ TICKET_ATTACHMENT : "holds files (ticket_number)"
    TICKET_REPLY |o--o{ TICKET_ATTACHMENT : "carries (reply_id, ticket_number; null on create)"
    TICKET_ATTACHMENT ||--o{ TICKET_ATTACHMENT_LINK : "issued links (attachment_id)"
    PERSON ||--o{ TICKET_ATTACHMENT_LINK : "gets (person_id)"
    TICKET_REPLY {
        uuid id PK
        int ticket_number FK
        string sender_id FK
        enum sender_role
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
        string name
        boolean is_system
        string department_id FK
        datetime last_login_at
    }
    CATEGORY {
        string id PK
        string name "unique without case"
        int sort_order
        boolean is_active
    }
    TICKET {
        int number PK "shown as TKT-number"
        string requester_id FK
        string department_id FK
        string category_id FK
        enum type
        string title
        string description
        enum status
        int version
        uuid idempotency_key "unique with requester_id"
        string request_hash "SHA-256 hex"
        string assignee_id FK "S5, with priority and target_at: all set or all empty"
        enum priority "S5"
        datetime target_at "S5"
        datetime created_at
        datetime updated_at
    }
    TICKET_TARGET_DEFAULT {
        enum priority PK "high, medium, low"
        int resolution_hours "1 to 720"
        datetime updated_at
    }
    TICKET_CHANGE {
        int id PK
        int ticket_number FK
        enum type
        int version "unique with ticket_number"
        string actor_id FK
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
    INTEGRATION_CLIENT {
        string id PK
        string code UK
        string name
        string_array scopes
        enum status
    }
    INTEGRATION_API_KEY {
        string id PK
        string client_id FK
        string key_prefix UK
        string key_hash UK
        datetime expires_at
        datetime revoked_at
    }
```

`LoggingActivity` has no foreign key. Its `email` column holds the ERP email of the actor.

## Models

| Prisma model (table) | Purpose | Module |
|---|---|---|
| `SsoSession` (`sso_sessions`) | One Ticketing session per SSO login, with a snapshot of the ID token claims | `auth` |
| `RefreshToken` (`refresh_tokens`) | One row per issued refresh token; rotation by session | `auth` |
| `LoggingActivity` (`logging_activities`) | Activity log of the app | `activity-log` |
| `IntegrationClient` (`integration_clients`) | Server-to-server client | `integration-client` |
| `IntegrationApiKey` (`integration_api_keys`) | API key of a client; only the SHA-256 hash is stored | `integration-client` |
| `Department` (`departments`) | Department of the ERP, written at login (S1) | `department` |
| `Person` (`persons`) | Person directory, written at login; holds the three role-key flags (S1) | `department`, `me` |
| `Category` (`categories`) | Ticket categories; five seed rows (S1) | `department`, `ticket` |
| `Ticket` (`tickets`) | One ticket of a Requester with its status, version, and idempotency record (S2). S6 adds four nullable columns: `waiting_since`, `resolved_at`, `close_allowed_at`, `first_responded_at`. Four CHECKs tie them to the status: `tickets_waiting_since_status`, `tickets_resolved_pair`, `tickets_resolved_status`, `tickets_close_after_resolve`. S7 adds the index `(resolved_at)` (`tickets_resolved_at_idx`) for the 30-day resolution-time read. S12 reads the table for the dashboard cards and adds the index `tickets_first_responded_at_idx` on `(first_responded_at)` for the 30-day first-response read. The late read uses the index `(status, target_at)` of S9. S10 adds three nullable moments, `priority_reminder_at`, `next_priority_drop_at`, `no_response_close_at`, and the flag `wait_priority_dropped` (default false). Four CHECKs bind them: `tickets_wait_schedule_status` (only `waiting_requester` holds a moment or the flag), `tickets_drop_pair` (the reminder and the drop are set or cleared together), `tickets_reminder_before_drop`, `tickets_drop_priority` (no drop moment with priority `low`). Two indexes serve the waiting job: `(status, next_priority_drop_at)` and `(status, priority_reminder_at)` | `ticket`, `ticket/work`, `ticket/summary`, `ticket/dashboard` |
| `TicketChange` (`ticket_changes`) | Append-only history of a ticket (S2). S10 makes `actor_id` nullable: null means the system. The CHECK `ticket_changes_system_actor` allows null only for the type `priority_dropped` and requires an actor for every other type | `ticket` |
| `TicketReply` (`ticket_replies`) | One entry of the ticket thread; the text is erased on delete and the row stays as a mark (S3). S6 adds `kind` (`TicketReplyKind`, default `reply`) and two CHECKs: `ticket_replies_kind_sender`, `ticket_replies_delete_scope` | `ticket/reply`, `ticket/work` |
| `TicketAttachment` (`ticket_attachments`) | One file of a ticket: the storage key, the detected kind, the cleaned name, the size (S3) | `ticket/reply` |
| `TicketAttachmentLink` (`ticket_attachment_links`) | One row for each presigned link that the API issued; append only (S3) | `ticket/reply` |
| `StorageCleanup` (`storage_cleanup`) | Work queue of storage objects that must still be deleted; a key only, no FK (S3) | `ticket/attachment-cleanup` |
| `TicketTargetDefault` (`ticket_target_defaults`) | Default resolution hours per priority; three seed rows 8, 24, 48 (S5). Never deleted | `ticket/target-default` |
| `Holiday` (`holidays`) | One row per holiday date. The PK is the `date` column (type `date`); no surrogate id. CHECK `holidays_name_not_blank` (`btrim(name) <> ''`). No FK (S8) | `holiday`, `ticket` (reads the dates) |

`Category` (S1, changed by S8): `sort_order` defaults to 1 and has the CHECK `categories_sort_order_range`
(`sort_order BETWEEN 1 AND 999`). The IT Admin adds, renames, orders, and deactivates categories (S8, `category`).

| `Notification` (`notifications`) | One bell notification for each recipient of each ticket event (S9). PK `id` is an `Int` identity and the order key. Unique `(recipient_id, dedupe_key)`. Three FKs (`recipient_id`, `staff_id` to `persons`, `ticket_number` to `tickets`), all `RESTRICT`. CHECKs `notifications_staff_by_type` and `notifications_read_after_seen`. S9 also adds the index `tickets (status, target_at)` | `ticket/notification` |

This map lists the models of S1, S2, S3, S5, S8, and S9. The tables of later slices
have no row here yet [Certain: `schema.prisma` holds them].
`docs/modules/ticket/data.md` describes the ticket models.

## Enums

| Prisma enum | Values |
|---|---|
| `LogActivities` | `CREATE`, `UPDATE`, `DELETE`, `CLEAN`, `LOGIN`, `LOGOUT` |
| `IntegrationClientStatus` | `ACTIVE`, `SUSPENDED` |
| `SsoSessionEndReason` | `LOGOUT`, `BACKCHANNEL`, `REUSE` |
| `TicketStatus` | `new`, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, `cancelled` |
| `TicketType` | `incident`, `service`, `access`, `project` |
| `TicketPriority` | `high`, `medium`, `low` |
| `TicketChangeType` | `created`, `edited`, `cancelled`, `replied`, `reply_deleted`, `attachment_deleted`, `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized`, `started`, `info_requested`, `answered`, `resolved`, `reopened`, `closed` (S6), and the values that later slices add |
| `NotificationType` | `ticket_created`, `ticket_cancelled`, `ticket_rejected`, `ticket_assigned`, `ticket_reassigned`, `work_started`, `info_requested`, `requester_replied`, `it_replied`, `target_missed`, `ticket_resolved`, `ticket_reopened`, `ticket_closed` (S9), and the values that later slices add |
| `NotificationAudience` | `requester`, `assignee`, `previous_assignee`, `it_admin` |
| `TicketReplyKind` | `reply`, `question`, `solution`, `explanation` (S6) |
| `TicketAttachmentKind` | `pdf`, `jpg`, `png`, `txt` |
| `TicketSenderRole` | `requester`, `it_staff`, `it_admin` |
| `StorageCleanupReason` | `orphan_upload`, `deleted_item` (internal, not on the wire) |

`bun scripts/check-parity.ts --strict` fails when a Prisma enum and its `@ticketing/shared` list differ.

## Conventions

- Table and column names use `snake_case` (`@@map`).
- Ticketing has no account table. ERP owns the person (ADR 0007).
- Session rows and refresh token rows are deleted 30 days after the session ends or expires.
  A BullMQ Job Scheduler does this daily at 02:00 WIB.
- A new model starts in `schema.prisma` with a migration. Update this ERD in the same commit.
- The baseline migration applies to an empty database only.
