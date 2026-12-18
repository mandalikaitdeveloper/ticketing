# Department — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Decision
record for more than one module: `docs/architecture/0012-person-directory-and-roles.md` (history: its role decision 6 is replaced by ADR 0023).

S1 has no status lifecycle: a person row is written at login and is never marked or deleted. A
department has no state. The flows are the login write and the use of the keys. The `auth` module
calls the directory at login, so the cross-module call is written here, and the plan adds one delta
line to `docs/modules/auth/flow.md`. The back-channel logout does not touch the directory (Q12).

## Person rows

| Event | Effect on `persons` | Status |
|---|---|---|
| First login with at least one key (BR4) | one row is inserted; one department row when the slug is new | planned |
| Later login, not older than `last_login_at` (AB5) | name, email, `is_system`, department, position, the key rows of `person_permissions`, and `last_login_at` are updated | planned |
| Login without any key, first time, not `is_system` (AC32) | no row | planned |
| Login of an `is_system` account without any key, first time (AC22) | one row is inserted with `is_system` true and no key row; one department row when the slug is new (Q14, superseded) | planned |
| Login without any key, row exists | the row is updated, the key rows are deleted (BR4, AC11); the person leaves the IT Staff list | planned |
| ERP back-channel logout, user logout, refresh reuse, 12 h expiry | nothing. The person stays in the IT Staff list with the old `last_login_at` (BR7, Q12) | planned |

## Login write

The SSO callback calls `completeLogin`, which calls `startSession`
(`apps/api/src/modules/auth/auth.service.ts`). Today `startSession` makes one DB write: a nested
`ssoSession.create` that also creates the first `RefreshToken` row (one atomic statement group).
The plan wraps it in one `prisma.$transaction(async (tx) => …)` and passes `tx` to every call (D03, R011).

Transaction boundary and order:

| Step | Inside the transaction | What |
|---|---|---|
| 1 | yes | `recordLogin(tx, values)`: department upsert (only when the division is not null), then person upsert. Only when the key list is not empty |
| 2 | yes | `tx.ssoSession.create` with the nested first `RefreshToken` |
| 3 | no (after commit) | `issueTokens`: the PASETO access and refresh tokens. No DB write |
| 4 | no (callback controller) | the refresh cookie, the `LOGIN` activity log (`logActivityFor`, fail-safe: it swallows its error), the redirect to `return_to` |

The directory rows, the session, and the refresh token commit or roll back together. The login
record in Redis is already consumed by `GETDEL`, and the login cookie is already cleared. No
cookie is set and no `LOGIN` row is written before the commit.

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as auth callback (sso.service)
    participant S as startSession (auth.service)
    participant L as lib/person-directory
    participant DB as PostgreSQL
    B->>C: GET /api/auth/sso/callback
    C->>C: verify ID token, filter keys with isValidPermissionKey
    C->>S: startSession(identity, device)
    S->>DB: BEGIN
    alt keys not empty or is_system
        S->>L: recordLogin(tx, values)
        opt division is not null
            L->>DB: INSERT departments ON CONFLICT (slug) DO UPDATE slug RETURNING id
        end
        L->>DB: INSERT persons ON CONFLICT (sub) DO UPDATE WHERE last_login_at <= new
    else no key and not is_system
        S->>S: write no person and no department (BR4, AC32)
    end
    S->>DB: INSERT sso_sessions and refresh_tokens
    S->>DB: COMMIT
    S-->>B: refresh cookie, 302 return_to
```

Steps and decisions:

1. The callback filters `app_permissions` with `isValidPermissionKey` (exists). `startSession`
   passes the filtered key list to `recordLogin`. It also passes `sub`,
   `email`, `name`, `is_system`, `division`, `position`, and `started_at` (the `now` of
   the session). History: S1 computed three flags with the `PERMISSIONS.ticketing.role*` constants.
2. **Condition for a row:** at least one filtered key. The condition is "any Ticketing key" (BR4):
   a person with only `ticketing:activity-log:read` gets a row and holds no ticket key
   (the person gets 403 on the department and person endpoints). An `is_system` account always gets a row,
   also without a key (Q14, superseded 2026-12-16; S5 needs a history actor). The account passes the non-actor keys (BR14)
   and is not in the IT Staff list. A non-system login without a key gets no row (Q8).
3. **Department:** created in the same call, only when the person row is written and the division
   is not null. A person without a key and without `is_system` creates no department, so a stray slug of a rejected
   account never becomes a department (see SOP decisions). `Person.department_id`
   always follows the slug of the last applied login (BR10).
4. **Out of order (AB5):** the `WHERE` of the upsert keeps the newer claims. The older login still
   creates its session. A skipped row update is not an error.
5. **Parallel (AB4, AB6):** `ON CONFLICT` on `persons.sub` and `departments.slug`. Neither request
   gets a 500. Two transactions that insert the same new row wait on the unique index; the second
   one runs the `DO UPDATE` branch.
6. **Failure:** an error in step 1 or step 2 rolls back the whole transaction: no department, no
   person, no session, no refresh token. The error is not an `SsoLoginFailure`, so the callback
   handler rethrows it and the error handler answers 500 (the existing behavior for any database
   failure during login). No refresh cookie is set, so the user has no partial login. The user
   starts a new login. A plan task may map this error to a redirect to the SSO error page; that
   change is outside S1 unless the plan adds it. No session exists without its directory row
   when the person holds a key (BR4).
7. The existing `LOGIN` activity log stays. The directory write adds no log row.

## Known limit: stale IT Staff rows

Ticketing hides no person automatically (Q12). An IT Staff who left the company, or whose ERP
account is suspended, keeps the key `ticket:work` in `person_permissions` (replaced `holds_it_staff_key`, rbac 2026-12-17) until the person logs in again without the key.
After a suspend the person never logs in. The row stays in the IT Staff list with an old
`last_login_at`, and the IT Admin judges from that date. ERP sends the back-channel logout on a
normal ERP logout too, and the token has only `sid` and `sub` (ERP `sso-session.service.ts:374`),
so Ticketing cannot tell a suspend from a normal logout. Later and outside S1: ERP adds a logout
reason claim. Source of this limit: the user choice Q12.

## Use of the keys (replaced the role derivation)

History: S1 derived a role with `deriveRole` (`packages/shared/src/rbac/roles.ts`). The function and the file
are removed (rbac, 2026-12-17). Ticketing has no role in code or contract. See [rbac flow.md](../rbac/flow.md).

| Caller | Input | Use now |
|---|---|---|
| `me.service` (`apps/api`) | the session row (`is_system`, `permissions`) | the key list of `GET /api/app/me` (rbac BR12) |
| person list mapper (`department/person`) | a person row | a person item has no key or `role` field |
| `apps/web` shell and Dashboard | the `/me` answer | the Akses Ditolak page, the home page, and the menu come from the keys. The menu entries use `<Can>` with the key (BR21 stays on the server) |

A person who holds several keys gets the union of their rights (rbac BR7). With `is_system`, a non-actor key
passes without a grant (rbac BR8, BR14, AC22). The ERP division is never an input (BR15, AC24).

`requirePerm` skips an `is_system` account for every non-actor key. The actor keys, such as `ticketing:ticket:create`,
never pass by `is_system` alone, so an `is_system` account does not create a ticket.

## Cross-module calls

| Caller | Callee | Where the code lives | Rule | Status |
|---|---|---|---|---|
| `auth` (`startSession`) | directory write at login | `apps/api/src/lib/person-directory.ts` → `recordLogin(tx, values)` | A02, A08, `cross-module.md` row 1 | planned |
| `me` (`getSessionIdentity`) | key list | the session row; the key list only (rbac BR12) | A02 (shared contract) | implemented |
| `department/person` (read) | `Department` through the Prisma relation | the same top-level feature | A02 | planned |
| S2, S5 (later) | person lookups | `persons` read by Prisma in their own service with an owner comment, or a `lib` reader when a second feature needs the same read | A02, `cross-module.md` row 3 | later slices |

Why `lib` and not a module import. `auth` is a top-level folder outside `modules/application/`.
A direct import of `department/person` from `auth` is not caught by arch test S1 (it scans
services under `modules/application/`), but it breaks the text of A02 ("share through
`src/lib/` or `@ticketing/shared`"), and it would make `auth` depend on a feature that also needs
the session data. The documented mechanism is a function in `src/lib/` that takes plain values
and a `Prisma.TransactionClient` (`cross-module.md`). `person-directory.ts` holds one write function. It imports
`config/prisma` for its default `db` argument, as `session-cache.ts` does. It imports nothing from
`src/modules/` (B1 stays green). It has no `*.service.ts` name (N2 allows files in `lib`).
Whether "business-agnostic" (A08) covers a file that writes `persons` is a review point: the
plan must list it as a deliberate use of the `cross-module.md` row. The file carries no rule of
the product: it writes the values it receives.

Lock order: the login transaction takes no explicit lock. It writes `departments` (conflict row
lock) before `persons`. No other code path writes these tables, so no cycle exists. The list of locks lives in the header comment of
`person-directory.ts`.

## Jobs

None. S1 adds no queue, no worker, and no cron work (README → Coverage C9). The 30-day session
cleanup is unchanged and does not touch `persons`.

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../ticket/assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../architecture/0025-ticket-helpers.md). `open_tickets` of `GET /api/app/persons` counts PIC and helper tickets as distinct pairs (BR46, AC104).
