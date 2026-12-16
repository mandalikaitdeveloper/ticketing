# Department — Data

Source of truth after migration: `apps/api/prisma/schema.prisma` and
`apps/api/prisma/migrations/`. This file shows the model and the decisions, not every column
type. Global ERD: `apps/api/docs/DATABASE.md`. Rules: [README](README.md). Flows: [flow.md](flow.md).

Three models are new: `Department`, `Person`, and `Category`. `Category` has data only in S1
(BR17, BR18). Slice S8 gives it a module.

## Model

```mermaid
erDiagram
    DEPARTMENT ||--o{ PERSON : "has (department_id, nullable)"
    DEPARTMENT {
        string id PK
        string slug UK
        string display_name "null until the IT Admin sets it"
        datetime created_at
        datetime updated_at
    }
    PERSON {
        string id PK
        string sub UK "ERP account id"
        string email
        string name
        boolean is_system
        string department_id FK "null without a division"
        string position "Jabatan slug"
        boolean holds_requester_key
        boolean holds_it_staff_key
        boolean holds_it_admin_key
        datetime last_login_at
        datetime created_at
        datetime updated_at
    }
    CATEGORY {
        string id PK
        string name UK
        int sort_order
        boolean is_active
        datetime created_at
        datetime updated_at
    }
```

## Models

| Prisma model (table) | Purpose | Key constraints | Indexes | Status |
|---|---|---|---|---|
| `Department` (`departments`) | One row for each ERP division slug (BR8). Holds the display name (BR9) | `slug` unique (`departments_slug_key`); CHECK `slug` is not blank; CHECK `display_name` is null or not blank | the unique index on `slug` | planned |
| `Person` (`persons`) | Local directory of the ERP accounts that hold a Ticketing key (BR4, BR5, BR6). Tickets point here in S2 and S5 | `sub` unique (`persons_sub_key`); FK `department_id` → `departments.id` `onDelete: Restrict`; CHECK `sub` and `name` are not blank. No CHECK on the email format: ERP owns the value | `@@index([department_id])` (FK) | planned |
| `Category` (`categories`) | The five initial categories (BR17). No endpoint in S1 (BR18). Tickets point here in S2 | unique case-insensitive index on `name` (`UNIQUE (lower(name))`, in the `--create-only` migration); CHECK `name` is not blank | the unique index | planned |

The migration inserts the five `Category` rows with `ON CONFLICT DO NOTHING` (BR17, AC26). It
creates no `Department` and no `Person` row.

## Enums

No new Prisma enum. The role is not stored: it comes from the three `holds_*` flags and
`is_system` through one pure function in `@ticketing/shared` (ADR 0012). A new enum would need
a parity entry (`bun run check:parity`) for a value that the code derives.

| Shared export (not a Prisma enum) | Values | Status |
|---|---|---|
| `TICKETING_ROLES` in `packages/shared/src/rbac/roles.ts` | `requester`, `it_staff`, `it_admin` | planned |

## Normalization

| Model (table) | Determinants | Check | Form |
|---|---|---|---|
| `Department` (`departments`) | `id`, `slug` | `display_name` depends on the department only. The division name is not stored: the ID token does not carry it (README → Codebase findings) | BCNF |
| `Person` (`persons`) | `id`, `sub` | Every column depends on the person. The department name stays in `departments` and the list reads it through the relation. `department_id` replaces a copy of the slug (3NF) | BCNF |
| `Category` (`categories`) | `id`, `name` | Every column depends on the category | BCNF |

Stored values that look derived, with their reason (`backend-database` → schema-design §1):

- `Person.holds_requester_key`, `holds_it_staff_key`, `holds_it_admin_key`. These are facts of the
  last ID token, not a derived role. They replace a `String[]` of keys (the pattern that
  schema-design §1 rule 1 refuses): BR7 filters by the IT Staff key, and A1 needs that flag
  apart from the role. The three flags are the only keys that a screen or a rule reads. The
  other keys stay in the session. The role is computed from the flags (flow.md → Role derivation).
- `Person.last_login_at` is the start time of the newest session that wrote the row. It guards
  against an older login that ends later (AB5). The IT Staff list shows it (BR7, Q12).
- `Person.is_system` is a snapshot of the ID token claim. The role function needs it (BR14).
- `Person.email`, `name`, `position` are snapshots of the last login. The person directory
  must show the name that tickets used (BR13). ERP can change them between logins.

## Reference check

| Reference element | Decision | Reason |
|---|---|---|
| `SsoSession` columns `sub`, `email`, `name`, `is_system`, `division`, `position`, `permissions` (`apps/api/prisma/schema.prisma:78-105`) | changed | The session row is deleted 30 days after it ends (`docs/modules/auth/data.md`), so it cannot be a directory. `Person` keeps the identity columns, replaces `division` with a `department_id` FK, and replaces `permissions` with three flags |
| FRM-IT-03 §XIII `users` with `erp_user_id` unique | kept (the idea) | `Person.sub` is the unique key. No role column and no `department` text column: Ticketing derives both |
| FRM-IT-03 §XIII `departments` with head and backup approver | not taken | Void by Q11. BR12: a department has a slug and a display name only |
| FRM-IT-03 §XIII `categories` with `is_active` | kept | BR17 and S8 need the active flag |

## Delete strategy (D11)

| Model | Strategy | Archive / retention | Reason |
|---|---|---|---|
| `Department` | never | Kept for ever | A ticket points to its department in S2. A department stays after its last person moves or ERP hides the division (A3). No route deletes it |
| `Person` | never in S1 (no `deleted_at`, no mark, no status) | Kept while a ticket points to the person (BR13). A job that deletes a person with no ticket is open: see below | Old tickets keep the name (AC20). A person who lost every key stays as a row. No soft delete, so the D11 partial index and archive job do not apply |
| `Category` | status: `is_active` (a screen in S8) | Kept for ever | A ticket points to its category. S1 has no change path (BR18) |

Open (follow-up, not an S1 task): UU 27/2022 Pasal 16 ayat (2) and Pasal 43 (via a secondary
source, see README → Codebase findings) ask to delete personal data when the purpose ends. S1
has no ticket table, so no person can be deleted safely yet. The plan of the first slice that
adds a ticket FK (S2) must decide the retention period and the delete job for a person with no
ticket and no key, or for a person who never logs in again. The period is `TBD <!-- verify with the process owner -->`.

## Person row and later ticket tables (AC20, BR13)

S1 has no ticket table, so S1 cannot show a ticket. S1 sets the rule that makes the promise "old
tickets keep the name" possible:

- A `Person` row is never deleted in S1. No route, job, or cascade deletes it.
- A later ticket table (S2) points to `persons.id` by FK with `onDelete: Restrict`. The database
  then refuses to delete a person that a ticket references.
- A ticket shows the current name of the person. The name is updated at each login. The ticket
  stores no copy of the name (ASSUMPTION A6 in the README: the current name, not the name at ticket creation). A later ERP rename shows on old tickets. A person who loses every key stays as a row, so the name stays.
- S2 owns the ticket side: the FK, the name shown, AC20 as an S2 test, and any retention job for
  a person with no ticket (see Delete strategy). AC20 is not an S1 QA case.

## Data rules

- `persons.sub` is unique. The login upsert uses `INSERT ... ON CONFLICT (sub) DO UPDATE ... WHERE
  persons.last_login_at <= EXCLUDED.last_login_at`. Two parallel first logins give one row
  (BR5, AB4). An older login that ends late changes nothing (AB5). Raw SQL uses tagged templates (D04).
- `departments.slug` is unique. The creation uses `INSERT ... ON CONFLICT (slug) DO UPDATE SET
  slug = EXCLUDED.slug RETURNING id`. Two parallel first logins with one new slug give one row
  (BR8, AB6). The no-op update returns the id in one statement.
- `departments.display_name` is null until the IT Admin sets it. An update cannot set it back to
  null or to blank text: the shared schema trims the value and the CHECK refuses blank text (BR9, D13,
  L131).
- `persons.department_id` is null when the ID token has no `erp_division` (BR10). It always points
  to the department of the slug of the last login (BR10). It is set only when the person row is written.
- `persons` has no row for a non-system account without any catalog key at its first login (BR4, AC32).
  An `is_system` account always gets a row, also without a key (Q14, superseded 2026-12-16; AC22).
- `holds_*` flags come from the catalog keys of the ID token after the registry filter
  (`isValidPermissionKey`). They are never read from a request body or a header (AB1).
- Email and name are not unique: ERP can reuse an email, and the identity is `sub` (BR5, AC9).
  The columns match the `SsoSession` widths: `email` `VarChar(100)`, `name` `VarChar(200)`, `sub`
  `VarChar(64)`, `position` `VarChar(100)`, `slug` `VarChar(100)`.
- Every FK has an index (D02). `Person.department_id` uses `onDelete: Restrict`.
- Row bounds: one `Department` for each ERP division and one `Person` for each ERP account with a
  Ticketing key. Both stay small. The search on these two tables has no trigram index (README → SOP
  decisions, S22 exception).
- The test database reset (`apps/api/src/test/setup.ts`, `resetDatabase()`) must delete `persons`, then
  `departments`. The plan decides how `categories` come back after a reset, because the migration seeds them.
