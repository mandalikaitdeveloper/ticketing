# Auth (SSO session) — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and the baseline migration in
`apps/api/prisma/migrations/`.

## Model

```mermaid
erDiagram
    SSO_SESSION ||--o{ REFRESH_TOKEN : rotates
    SSO_SESSION {
        string id PK
        string sub
        string sid
        string email
        string name
        boolean is_system
        string division
        string position
        string_array permissions
        string id_token
        datetime started_at
        datetime expires_at
        datetime ended_at
        enum end_reason
    }
    REFRESH_TOKEN {
        string id PK
        string jti UK
        string session_id FK
        datetime expires_at
        datetime revoked_at
        string replaced_by_id
        string user_agent
        string ip
        datetime created_at
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `SsoSession` (`sso_sessions`) | One Ticketing session per SSO login; holds the ID token claims for the whole session | `expires_at` = `started_at` + `SSO_SESSION_MAX_AGE_SEC` (default 43,200) | `@@index([sid])`, `@@index([sub])`, `@@index([expires_at])` | implemented |
| `RefreshToken` (`refresh_tokens`) | One row per issued refresh token; rotation by session (the session is the family) | `jti` unique; FK `session_id` → `sso_sessions.id` `onDelete: Cascade`; `expires_at` ≤ session `expires_at` | `@@index([session_id])`, `@@index([expires_at])` | implemented (reworked) |

Kept models outside this module: `LoggingActivity` (actor `email`, no foreign key). `IntegrationClient`
and `IntegrationApiKey` were removed on 2026-12-21 (plan `2026-12-21-remove-integration-api`). Every
other model of the ERP schema is not in the baseline (ADR 0007).

## Enums

| Prisma enum | `@ticketing/shared` export | Values | Status |
|---|---|---|---|
| `SsoSessionEndReason` | `SSO_SESSION_END_REASON` in `packages/shared/src/enums.ts` | `LOGOUT`, `BACKCHANNEL`, `REUSE` | implemented |
| `LogActivities` | existing | `CREATE`, `UPDATE`, `DELETE`, `CLEAN`, `LOGIN`, `LOGOUT` | kept |

`bun run check:parity` fails when the two lists differ.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `SsoSession` (`sso_sessions`) | `id` | The identity columns are a snapshot of one ID token, fixed for the session; they do not depend on `sub` across sessions, because ERP can change them between logins. No `Account` table: ERP owns the person (plan BR4) | BCNF |
| `RefreshToken` (`refresh_tokens`) | `id`, `jti` | Every column depends on the token; the session owns the identity | BCNF |

Stored derived value: `SsoSession.expires_at`, so the refresh check and the cleanup job use one
indexed column.

## Short-lived state in Redis

| Key | Value | TTL | Use |
|---|---|---|---|
| `sso:login:<login id>` | `state`, PKCE verifier, `nonce`, `return_to` | 600 s | the login id comes from the `TICKETING-SSO-LOGIN` cookie; the callback reads and deletes it in one step (`GETDEL`) and compares `state` in constant time; a second use fails |
| `sso:logout-jti:<jti>` | `1` | until the logout token `exp` | `SET NX`; a replayed logout token fails |

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `SsoSession` | hard delete by the cleanup job | 30 days (`REFRESH_TOKEN_RETENTION_DAYS`) after `ended_at` or `expires_at` | session rows hold personal data (UU 27/2022); no screen reads old sessions |
| `RefreshToken` | cascade with its session; the job also deletes rows 30 days after `expires_at` | as above | the table grows on every rotation |

## Data rules

- `refresh_tokens.session_id` is a foreign key with cascade delete.
- `sso_sessions.id_token` is kept only for `id_token_hint` at logout; no endpoint returns it.
- A session with `ended_at` set or `expires_at` in the past issues no access token.
