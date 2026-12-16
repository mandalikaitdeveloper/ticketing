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
    PERSON ||--o{ TICKET_CHANGE : "acts (actor_id)"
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
| `Ticket` (`tickets`) | One ticket of a Requester with its status, version, and idempotency record (S2). Later slices add columns | `ticket` |
| `TicketChange` (`ticket_changes`) | Append-only history of a ticket (S2) | `ticket` |
| `TicketTargetDefault` (`ticket_target_defaults`) | Default resolution hours per priority; three seed rows 8, 24, 48 (S5). Never deleted | `ticket/target-default` |

This map lists the models of S1 and S2. The tables of later slices (replies, attachments, notifications,
holidays, target defaults, storage cleanup) have no row here yet [Certain: `schema.prisma` holds them].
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
| `TicketChangeType` | `created`, `edited`, `cancelled`, `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized`, and the values that other slices add |

`bun scripts/check-parity.ts --strict` fails when a Prisma enum and its `@ticketing/shared` list differ.

## Conventions

- Table and column names use `snake_case` (`@@map`).
- Ticketing has no account table. ERP owns the person (ADR 0007).
- Session rows and refresh token rows are deleted 30 days after the session ends or expires.
  A BullMQ Job Scheduler does this daily at 02:00 WIB.
- A new model starts in `schema.prisma` with a migration. Update this ERD in the same commit.
- The baseline migration applies to an empty database only.
