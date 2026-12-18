# Department — API

After the contract lock, the source of truth is `@ticketing/shared`
(`packages/shared/src/department/`, `packages/shared/src/me/`, `packages/shared/src/rbac/`) and
the route files in `apps/api/src/modules/application/department/`. This file lists endpoints,
permissions, and error cases. It does not copy Zod fields. Error envelope and codes:
`apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md).

Backend layout: top-level feature `department/` with the department files and the sub-feature
folder `person/`. The two sub-features may import each other (`cross-module.md`, A02). The route
of `department/` mounts `/departments` and `/persons`. Boundary names are `snake_case` and dates
are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`).

## Endpoints

History: the keys `ticketing:role:*` of Q13 are replaced by one key per action (rbac, 2026-12-17). See
[rbac api.md](../rbac/api.md). The routes below use `department:read`, `department:manage`, and `person:read`.

| Method | Path | Purpose | Permission | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/me` | Session identity. Returns the key list and no `role` (replaced by the key list, rbac BR12, 2026-12-17). Consumer: the shell guard (Akses Ditolak), the menu (`ui.md` → Dashboard) | session only (authenticated-only exception of S01; S05 own session) | 200 | 401 | AC1-AC7, AC22, AC24 | implemented (changed by rbac) |
| GET | `/api/app/departments` | List departments, paged. Consumer: Department list (`ui.md` → Search, Table toolbar, Pager) | `ticketing:department:read` | 200 | 401, 403, 422 | AC12, AC13, AC18, AC25, AC30 | implemented |
| PATCH | `/api/app/departments/:slug` | Set the display name of one department. Consumer: Ubah Nama dialog (`ui.md` → Simpan). Writes the activity log (`UPDATE`) | `ticketing:department:manage` | 200 | 401, 403, 404, 422 | AC13, AC14, AC25, AC30 | implemented |
| GET | `/api/app/persons` | Person directory, paged. Filter `it_staff=true` gives the IT Staff list of BR7. No S1 screen: external consumer is the IT Staff picker of S5 and the S2 and S5 lookups; S1 tests use it as the API-only path (`ui.md` → No person list screen) (Q15) | `ticketing:person:read` | 200 | 401, 403, 422 | AC10, AC11, AC15, AC16, AC19, AC21, AC25, AB3 | implemented |

Not in S1: any endpoint for a category (BR18; AC26 reads the table in a migration test), any
create or delete of a department (BR8; ERP creates the row indirectly at login), any write of a
person (the login writes it, BR4), any approval endpoint (Q11). The login and the back-channel
logout change the directory, and their routes keep their contract (`docs/modules/auth/api.md`).

## Access of an `is_system` account

`requirePerm` lets an `is_system` account pass every non-actor key check (rbac BR8). So an `is_system` account, with or without keys, gets 200 on `GET /api/app/departments`, `PATCH /api/app/departments/:slug`, and `GET /api/app/persons` (user decision Q2, BR14). `GET /api/app/me` returns the key list only (rbac BR12). It never creates a ticket: `ticketing:ticket:create` is an actor key. Only an account without the key and without `is_system` gets 403 on these endpoints.

## `GET /api/app/me` change

| Item | Decision |
|---|---|
| History | S1 added a `role` field from `deriveRole`. Replaced: the field is removed and the web reads the key list (rbac BR12, 2026-12-17) |
| Why on `/me` | The shell needs the key list to choose the home page or the Akses Ditolak page. It reads one endpoint at start |
| Contract compatibility (H06, L034) | The response schema is `.strict()`. The key list replaces the removed field in one contract lock. The only client is `apps/web`: it casts the answer to the DTO and does not parse it at runtime (`apps/web/src/features/me/me.service.ts`). The change and the web update ship in the same branch. No deployed second client exists. The change is not breaking for a request, and the web typecheck is the guard |
| `perms` and `is_system` in the access token | Unchanged. The `role` claim of the token stays display text (`docs/modules/auth/api.md`) and carries no role |
| 403 for a person without a Ticketing key | `/me` does not answer 403: it answers 200 with an empty key list, so the shell can show the Akses Ditolak page. Every guarded endpoint answers 403 through `requirePerm` (AC6, AC30). A person with a session and no key gets 403 on `GET /api/app/departments` |

## List query

| Endpoint | Param | Values | Default |
|---|---|---|---|
| `GET /departments` | `search` | text, max 100; matches `slug` and `display_name` (case-insensitive, contains) | empty |
| `GET /departments` | `page`, `take` | page ≥ 1; take 1-100 (`zQueryNumber`) | 1, 20 |
| `GET /persons` | `search` | text, max 100; matches `name` and `email` | empty |
| `GET /persons` | `department` | a department `slug` (max 100) | none |
| `GET /persons` | `it_staff` | `zQueryBool`. `true`: persons that hold `ticket:work` at the last login (BR7, A1; replaced `holds_it_staff_key`, rbac 2026-12-17). No other hide rule (Q12) | `false` (all persons) |
| `GET /persons` | `page`, `take` | page ≥ 1; take 1-100 | 1, 20 |

- A query schema is strict. An unknown parameter gives 422.
- Fixed order, no `sortBy` (no screen sorts): departments by `slug` ascending, then `id`; persons by
  `name` ascending, then `id` (D10 stable tie-break, D05 has no dynamic sort).
- The page size 20 and the URL params `search`, `page`, `take` come from `ui.md` → List state in
  the URL. The response is `PaginatedResponse<T, Q>` (D10).
- Each department item names: `id`, `slug`, `display_name` (nullable), `created_at`.
- Each person item names: `id`, `name`, `email`, `position`, `department`
  (`slug` and `display_name`, or `null`), `last_login_at`, and `open_tickets`.
- `open_tickets` is the count of tickets with this person as assignee in an open status. It is
  derived and never stored. S5 added it ([assignment A7](../ticket/assignment/README.md)).
- A person item never names `sub`, a permission list, a `role` field, or a token (H04, BSEC004,
  rbac BR1).

## Error cases

| Status | `code` | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | no session, a token that no longer maps to an active session | planned |
| 403 | `FORBIDDEN` | the person is not `is_system` and lacks the key of the route (`department:read`, `department:manage`, or `person:read`), or has no key at all (AC6, AC25, AC30, AB2, AB3) | implemented |
| 404 | `NOT_FOUND` | `PATCH /departments/:slug` with an unknown slug | planned |
| 422 | `VALIDATION_ERROR` | blank or over-long `display_name` (AC14); a control character in `display_name` or the `slug` path (one-line field, L202); an unknown body or query key (AB1); a bad `page` or `take` | planned |

`PATCH` accepts a body with `display_name` only. A key list, a division, or a department
sent by a client is a 422, not an ignored field (AB1). The keys and the division come from the
session and the ID token only.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add `role` to the `/me` answer; add three role keys; add the department and person endpoints | no (additive; see above) | planned (no plan yet) |
