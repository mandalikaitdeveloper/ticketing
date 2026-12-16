# Department — Flows

Rules: [README](README.md). Data: [data.md](data.md). Endpoints: [api.md](api.md). Decision
record for more than one module: `docs/architecture/0012-person-directory-and-roles.md`.

S1 has no status lifecycle: a person has a mark, not a state machine, and a department has none.
The flows are the login write, the back-channel mark, and the role derivation. The `auth` module
calls the directory in both write flows, so the cross-module call is written here, and the plan
adds one delta line to `docs/modules/auth/flow.md`.

## Person lifecycle (the mark)

```mermaid
stateDiagram-v2
    [*] --> active: first login with at least one key (BR4)
    active --> active: login (claims updated)
    active --> access_ended: back-channel logout of the newest session (BR13)
    access_ended --> active: next login clears the mark (BR13)
```

| Transition | Who | Guard | Side effects | Status |
|---|---|---|---|---|
| → active | SSO callback | the filtered key list is not empty | one `persons` row; one `departments` row when the slug is new | planned |
| active → active | SSO callback | the new login is not older than `last_login_at` (AB5) | name, email, `is_system`, department, position, flags, `last_login_at` updated; mark cleared | planned |
| active → access_ended | ERP back-channel logout | the ended session is the newest of the person (`last_login_at <= started_at`) | `access_ended_at` set in the transaction that ends the session | planned |
| access_ended → active | SSO callback | any login that applies (as above) | `access_ended_at` set to null | planned |

A person with no key at its first login has no row and no transition (AC32). A person with a row
whose keys are all removed stays in `persons` with all flags false (AC11).

## Login write

The SSO callback calls `startSession` (`apps/api/src/modules/auth/auth.service.ts`). One
`prisma.$transaction` holds the directory write and the session create (D03). The directory write
is one function call that takes plain values and the transaction client.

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
    alt keys not empty
        S->>L: recordLogin(tx, values)
        opt division is not null
            L->>DB: INSERT departments ON CONFLICT (slug) DO UPDATE slug RETURNING id
        end
        L->>DB: INSERT persons ON CONFLICT (sub) DO UPDATE WHERE last_login_at <= new
    else keys empty
        S->>S: write no person and no department (BR4, AC32)
    end
    S->>DB: INSERT sso_sessions and refresh_tokens
    S->>DB: COMMIT
    S-->>B: refresh cookie, 302 return_to
```

Steps and decisions:

1. The callback filters `app_permissions` with `isValidPermissionKey` (exists). `startSession`
   computes the three flags with the `PERMISSIONS.ticketing.role*` constants. It passes `sub`,
   `email`, `name`, `is_system`, `division`, `position`, the flags, and `started_at` (the `now` of
   the session) to `recordLogin`.
2. **Condition for a row:** at least one filtered key. The condition is "any Ticketing key" (BR4),
   not "a role key": a person with only `ticketing:activity-log:read` gets a row and no role
   (the person gets 403 on role endpoints). An `is_system` account without a key gets no row
   (default D2 pending; the account still gets the IT Admin role from the session, BR14).
3. **Department:** created in the same call, only when the person row is written and the division
   is not null. A person without a key creates no department, so a stray slug of a rejected
   account never becomes a department (default, see SOP decisions). `Person.department_id`
   always follows the slug of the last applied login (BR10).
4. **Out of order (AB5):** the `WHERE` of the upsert keeps the newer claims. The older login still
   creates its session. A skipped row update is not an error.
5. **Parallel (AB4, AB6):** `ON CONFLICT` on `persons.sub` and `departments.slug`. Neither request
   gets a 500. Two transactions that insert the same new row wait on the unique index; the second
   one runs the `DO UPDATE` branch.
6. **Failure:** an error in the directory write rolls back the session. The callback answers like
   any other database failure (the error handler answers 500). No session exists without its
   directory row when the person holds a key.
7. The existing `LOGIN` activity log stays. The directory write adds no log row.

## Back-channel logout mark

`endSessionsByLogoutToken` (`apps/api/src/modules/auth/sso/sso.service.ts`) ends the sessions of a
`sid` or `sub` in one transaction. The plan adds `sub` and `started_at` to its `select`, and one
more call in the same transaction.

```mermaid
sequenceDiagram
    participant E as ERP
    participant A as auth (sso.service)
    participant L as lib/person-directory
    participant DB as PostgreSQL
    E->>A: POST /api/auth/sso/backchannel-logout (logout token)
    A->>A: verify token, SET NX jti
    A->>DB: BEGIN
    A->>DB: UPDATE sso_sessions SET ended_at (RETURNING id, sub, started_at, email)
    A->>DB: UPDATE refresh_tokens SET revoked_at
    A->>L: markAccessEnded(tx, endedSessionIds, now)
    L->>DB: UPDATE persons FROM sso_sessions SET access_ended_at WHERE s.id IN (ids) AND p.sub = s.sub AND p.last_login_at <= s.started_at
    A->>DB: COMMIT
    A-->>E: 200
```

- One `UPDATE ... FROM` statement, no loop (D09).
- The guard `last_login_at <= started_at` marks a person only when the ended session is the newest
  one of that person. A second open session on another device that started later keeps the person
  unmarked (it still has access). A login that wins the race with the logout also keeps the person
  unmarked.
- A logout token that ends no session changes no person.
- A user logout (`LOGOUT`), a refresh reuse (`REUSE`), and the 12 h expiry do not mark. Only the
  back-channel ends a mark-able session (BR13).
- **Known limit (default D3 pending):** ERP also sends the back-channel token when the account
  logs out of ERP (ERP BR13), not only on suspend or a Jabatan key change. The token has no
  reason claim, so Ticketing cannot tell the cases apart. A person who logs out of ERP gets the mark
  until the next Ticketing login. The IT Staff list hides that person meanwhile.

## Role derivation

One pure function, `deriveRole`, in `packages/shared/src/rbac/roles.ts`. The function takes
`is_system` and the key list (the session) or the three flags (a person row). It has no IO.

```mermaid
flowchart TD
  A["input: is_system, role keys"] --> B{"holds IT Admin key?"}
  B -->|yes| R3["it_admin"]
  B -->|no| C{"holds IT Staff key?"}
  C -->|yes| R2["it_staff"]
  C -->|no| D{"holds Requester key?"}
  D -->|yes| R1["requester"]
  D -->|no| E{"is_system?"}
  E -->|yes| R3
  E -->|no| N["null: no role, 403 (BR3)"]
```

| Caller | Input | Use |
|---|---|---|
| `me.service` (`apps/api`) | the session row (`is_system`, `permissions`) | `role` of `GET /api/app/me` (BR1, BR2, BR14) |
| person list mapper (`department/person`) | a person row (`is_system`, three flags) | `role` of each person item |
| `apps/web` shell and Dashboard | the `/me` answer | the role line, the Akses Ditolak page, the menu. The menu entries still use `<Can>` with the key (BR21 stays on the server) |

The IT Admin key wins over the other two (BR2). With `is_system` and a role key, the key order
decides. With `is_system` and no role key, the role is `it_admin` (BR14, AC22). The role is never
stored (ADR 0012). The ERP division is never an input (BR15, AC24).

`requirePerm` is unchanged. An `is_system` account passes every key check, so BR14 needs no extra
guard in S1. The block on ticket creation for `is_system` is a task of S2 (README → Items for ARC 6).

## Cross-module calls

| Caller | Callee | Where the code lives | Rule | Status |
|---|---|---|---|---|
| `auth` (`startSession`) | directory write at login | `apps/api/src/lib/person-directory.ts` → `recordLogin(tx, values)` | A02, A08, `cross-module.md` row 1 | planned |
| `auth` (`endSessionsByLogoutToken`) | the mark | `apps/api/src/lib/person-directory.ts` → `markAccessEnded(tx, ids, now)` | A02, A08 | planned |
| `me` (`getSessionIdentity`) | role | `@ticketing/shared` → `deriveRole` | A02 (shared contract) | planned |
| `department/person` (read) | `Department` through the Prisma relation | the same top-level feature | A02 | planned |
| S2, S5 (later) | person lookups | `persons` read by Prisma in their own service with an owner comment, or a `lib` reader when a second feature needs the same read | A02, `cross-module.md` row 3 | later slices |

Why `lib` and not a module import. `auth` is a top-level folder outside `modules/application/`.
A direct import of `department/person` from `auth` is not caught by arch test S1 (it scans
services under `modules/application/`), but it breaks the text of A02 ("share through
`src/lib/` or `@ticketing/shared`"), and it would make `auth` depend on a feature that also needs
the session data. The documented mechanism is a function in `src/lib/` that takes plain values
and a `Prisma.TransactionClient` (`cross-module.md`). `person-directory.ts` imports
`config/prisma` for its default `db` argument, as `session-cache.ts` does. It imports nothing from
`src/modules/` (B1 stays green). It has no `*.service.ts` name (N2 allows files in `lib`).
Whether "business-agnostic" (A08) covers a file that writes `persons` is a review point: the
plan must list it as a deliberate use of the `cross-module.md` row. The file carries no rule of
the product: it writes the values it receives.

Lock order: the login transaction takes no explicit lock. It writes `departments` (conflict row
lock) before `persons`. `markAccessEnded` takes row locks on `persons` only. No other code path
writes both tables, so no cycle exists. The list of locks lives in the header comment of
`person-directory.ts`.

## Jobs

None. S1 adds no queue, no worker, and no cron work (README → Coverage C9). The 30-day session
cleanup is unchanged and does not touch `persons`.
