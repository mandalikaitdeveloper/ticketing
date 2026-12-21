# RBAC per-action and data-scope keys — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`. This file shows the model change and the
decisions. The registry itself is code data in `packages/shared/src/rbac/`, not a table. Global ERD: `apps/api/docs/DATABASE.md`.
Mentions of `holds_*_key`, `deriveRole`, and `roles.ts` describe the replaced design (history, replaced 2026-12-17).

## Model

The three flags of `persons` become one child table of key rows.

```mermaid
erDiagram
    PERSON ||--o{ PERSON_PERMISSION : holds
    PERSON {
        string id PK
        string sub UK
        boolean is_system
        datetime last_login_at
    }
    PERSON_PERMISSION {
        string person_id PK, FK
        string permission_key PK
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `PersonPermission` (`person_permissions`) | The registry keys that a person held at the last login. Read as "holders of a key" (README BR10) | `@@id([person_id, permission_key])`; FK `person_id` → `persons.id`, `onDelete: Cascade`; CHECK `person_permissions_key_prefix` (`permission_key LIKE 'ticketing:%'`) | `@@index([permission_key])` | implemented |
| `Person` (`persons`) | Drops `holds_requester_key`, `holds_it_staff_key`, `holds_it_admin_key`. Gains the relation `permissions PersonPermission[]` | unchanged | unchanged | implemented |

The migration is one file, `rbac_person_permissions` (name proposed; the orchestrator writes the SQL by the two phases of skill `orchestrator` O4).

## Registry data (code, not a table)

| File (`packages/shared/src/rbac/`) | Change | Status |
|---|---|---|
| `permissions.ts` | The catalog gets the 28 new leaves of README → Actors and permissions and loses the three `role*` leaves. Each leaf gains `actor: boolean` (default false). Groups: `Tiket: Pemohon`, `Tiket: Staf IT`, `Tiket: Admin IT`, `Umum`, `Pengaturan`, `Log Aktivitas`, `Integrasi` (a group is at most 50 characters) | implemented |
| `permission-levels.ts` | One level per new key (README table). The override block for `role:*` goes. The default rule stays: a key ending `read` is `view` | implemented |
| `permission-dependencies.ts` | One row per new key (README `Needs` column) | implemented |
| `permission-presets.ts` (new) | The three presets as arrays of keys: `PRESET_REQUESTER`, `PRESET_IT_STAFF`, `PRESET_IT_ADMIN`. Used by the preset test (BR6), the migration backfill description, and the ERP change document. No runtime code reads it | implemented |
| `roles.ts` | Deleted (`deriveRole`, `TicketingRole`, `TICKETING_ROLES`) | implemented (removed) |
| `scope.ts` (new) | `ticketScope(keys)`: the data scope of a key list, `{read, reply, close}` × `{all, own, assigned}` booleans, plus `scopeCovers(scope, personId, ticket)` (flow.md → Data scope). Pure functions, no import of `apps/` | implemented |
| `sso-manifest.ts` | Unchanged code. The generated `docs/integration/ticketing-permissions.json` changes | implemented |

`ticket-access.ts` (`packages/shared/src/ticket/`) takes the scope from `ticketScope`, not a role.

## Enums

None. `TicketingRole` was a TypeScript union, not a Prisma enum, so `bun run check:parity` has nothing to compare.

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `PersonPermission` (`person_permissions`) | (`person_id`, `permission_key`) | No other column. A key row depends on the whole pair | BCNF |
| `Person` (`persons`) | `id`, `sub` | The flags were derived values of the key list. They leave, so the table loses a stored derived value | BCNF |

Reason for a child table and not `String[]`: `schema-design.md` §1 says to move a list that a query filters on into a child table. Every query filters by key.

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| `SsoSession.permissions String[]` (`schema.prisma:93`) | kept | The session snapshot is read whole at each request and never filtered by key |
| `ApiKey.scopes String[]` (`schema.prisma:44`) | removed on 2026-12-21 | The table went with the integration API (plan `2026-12-21-remove-integration-api`) |

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `PersonPermission` | hard delete of the rows that the new login no longer lists; cascade with the person | none. The set is a snapshot of the last login | A history of key grants lives in ERP (activity log of the Jabatan save). Ticketing needs only the current snapshot |

## Data rules

- The login writes the set in the same transaction as the person row (ADR 0012 decision 1, unchanged): delete the rows not in the new set, insert the new rows with `ON CONFLICT DO NOTHING`.
  Only keys that exist in the registry are stored. An unknown key in the ID token is ignored (AB6).
- A person with no Ticketing key and no `is_system` flag still gets no `persons` row (department BR4, unchanged). An `is_system` account gets a row with no key rows.
- Backfill (README BR16). For each person the migration inserts the preset keys that match the old flags: `holds_requester_key` → `PRESET_REQUESTER`, `holds_it_staff_key` → `PRESET_IT_STAFF`,
  `holds_it_admin_key` → `PRESET_IT_ADMIN`. The statement uses a literal key list in the SQL, not an import (L096: read the current `schema.prisma` before copying an older data statement).
  A person with two flags gets the union. Foundation keys are not backfilled; the next login writes them.
- The backfill is a bridge. It is exact only for a person that holds a pure preset. Q4 (no production use) makes the bridge safe.
- The queries that read the snapshot:

| Reader | Today | After |
|---|---|---|
| Assignable IT Staff (`ticket.service.ts:617`, `it-calendar.service.ts:200`, S5 assign check) | `holds_it_staff_key` | holder of `ticket:work` |
| IT Admin recipients (`notification.service.ts:82`, `ticket-waiting.service.ts:72`, `target-missed.service.ts:25`) | `holds_it_admin_key` | holder of `ticket:assign` |
| Workload card (`dashboard.service.ts:72-78`) | `holds_it_staff_key` | holder of `ticket:work` |
| Person list filter `it_staff` (`person.service.ts:33`) | `holds_it_staff_key` | holder of `ticket:work` |
| Person list `role` field (`person.service.ts:64`) | `deriveRole(row)` | removed; the list shows no role (ui of `department` changes in the code wave) |

Each reader uses one shared helper that takes a key and returns the `EXISTS` condition, so the key name sits in one place per reader group (`persons-holding.ts` in `apps/api/src/lib/`, no import of `modules/`).
