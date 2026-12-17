# RBAC per-action and data-scope keys — Flows

The change adds no status and no job. It changes how a request is authorized. The ticket lifecycle stays in `docs/modules/ticket/flow.md`.

## Effective keys

One shared pure function, `effectiveKeys({ is_system, keys })` in `packages/shared/src/rbac/scope.ts`, gives the keys that a session counts as held (README BR8).

| Session | Effective keys |
|---|---|
| Normal account | the keys of the session |
| `is_system` account | the keys of the session, plus every registry key whose `actor` flag is false |

`requirePerm`, `requireAnyPerm`, the scope function, the grants function, and the web `usePermissions` all call it. The `is_system` rule exists once.
The bypass special case in `permission.ts:13-16` and in `lib/validator.ts:29` goes away.

Actor keys (`actor: true`): `ticket:create`, `ticket:read-own`, `ticket:read-assigned`, `ticket:update-own`, `ticket:cancel-own`, `ticket:reopen-own`,
`ticket:reply-own`, `ticket:reply-assigned`, `ticket:reply-all`, `ticket:work`. These keys mean "this person acts on its own or assigned tickets", so a bypass has no meaning.
`ticket:read-own` and `ticket:read-assigned` join the list of Q3 because the menu entries "Tiket saya" and "Antrean saya" must not show for an `is_system` account (department BR14, BR20). See ASSUMPTION A6.

## Guard flow

```mermaid
flowchart TD
  req["Request with access token"] --> auth["authenticate: token + live SSO session (30 s cache)"]
  auth -->|"no session"| e401["401"]
  auth --> eff["effectiveKeys(session)"]
  eff --> guard{"requirePerm / requireAnyPerm: key in effective keys?"}
  guard -->|"no"| e403["403 Permission required"]
  guard -->|"yes"| validate["validate(param, query, json)"]
  validate --> svc["service: scope from the held keys of the call"]
  svc -->|"row outside scope"| e404["404"]
  svc -->|"inside scope"| act["action runs; logActivity on a write"]
```

Order on a route (unchanged from `backend-dev-flow`): `requirePerm`, then `validate`, then the handler. The role check between the first two steps is gone.

## Data scope

Status: implemented (`packages/shared/src/rbac/scope.ts`, accepted at the contract lock).

`ticketScope(keys)` returns `{ read, reply, close }`. Each family is a row scope of three booleans, `{ all, own, assigned }`.
The `close` family has no `own` key, so its `own` is always false. `scopeCovers(scope, personId, ticket)` answers whether a row scope covers one ticket
(`all`, or `own` and the person is the Requester, or `assigned` and the person is the assignee). A service turns the scope into a Prisma `where` or a SQL fragment, or calls `scopeCovers` on a loaded row.
The rule (README BR4) is a union:

| Family | Keys | Row filter |
|---|---|---|
| read | `ticket:read-own`, `ticket:read-assigned`, `ticket:read-all` | `requester_id = me` OR `assignee_id = me` OR no filter |
| reply | `ticket:reply-own`, `ticket:reply-assigned`, `ticket:reply-all` | same shape |
| close | `ticket:close-assigned`, `ticket:close-all` | `assignee_id = me` OR no filter |

Rules:

1. Each family reads only its own keys. The reply scope never reads a read key (README BR3).
2. No key of the family gives the empty scope. The route guard has already refused that call, so a service never sees it. The function still returns "none" as a safe default (deny by default).
3. The scope function replaces `readerScope` (`ticket.service.ts:326`), the role branches of `lockForWork` (`work.service.ts:123-125`), `lockForReply`, the attachment scope (`reply.service.ts:57-59`, `:162`),
   and `ticketAccess` (`packages/shared/src/ticket/ticket-access.ts:9-15`).
4. A row outside the scope answers 404 for a read or an action by id (README BR5).

## Allowed actions

The validator table `TRANSITIONS` (`ticket.utils.ts:45-67`) keeps `from`, `assignment`, and `to`. Its column `actors: ActorKind[]` becomes `grants: Grant[]`. A `Grant` is a key and a relation:
`{ key, relation: "own" | "assigned" | "all" | "none" }`. `ActorKind`, `actorKindsOf`, `KINDS_OF_ROLE`, and `SessionActor` go.

| Action | Grants (key → relation) |
|---|---|
| create | `ticket:create` → none |
| edit | `ticket:update-own` → own |
| cancel | `ticket:cancel-own` → own |
| reply | `ticket:reply-own` → own; `ticket:reply-assigned` → assigned; `ticket:reply-all` → all |
| remove (own reply or attachment) | `ticket:reply-own` → own |
| assign, reassign, change_priority, change_target | `ticket:assign` → all |
| reject | `ticket:reject` → all |
| change_type | `ticket:reclassify` → all |
| start, request_info, resolve | `ticket:work` → assigned |
| reopen | `ticket:reopen-own` → own |
| close, close_without_response | `ticket:close-assigned` → assigned; `ticket:close-all` → all |

A grant holds when the effective keys hold the key and the relation holds for the person and the ticket: `own` = the person is the Requester; `assigned` = the person is the assignee; `all` and `none` need nothing more.
`grantsOf(effectiveKeys, personId, ticket)` returns the set of granted keys. `transition(action, state, grants)` accepts when one row grant is in the set (a last guard, as today). `allowedActions(state, grants)`
returns the actions whose grants hold and whose `from` holds. The values of `allowed_actions` stay as they are.

Result for the three presets (the preset test, README BR6, proves it):

| Person | `new`, unassigned, own | `in_progress`, assigned to me |
|---|---|---|
| Pemohon (owner) | edit, cancel, reply, remove | reply, remove |
| Staf IT (assignee) | - | reply, request_info, resolve |
| Admin IT | assign, reject, change_type, reply | reassign, change_priority, change_target, reply |

## Session and person snapshot

```mermaid
sequenceDiagram
    actor U as User
    participant E as ERP-FLAMBOYAN
    participant A as apps/api
    participant D as PostgreSQL
    U->>E: login (client ticketing)
    E-->>A: ID token with app_permissions (active keys only)
    A->>A: keep the keys that exist in the registry
    A->>D: one transaction: session, person row, replace person_permissions
    A-->>U: session; access token holds perms
    Note over E,A: a Jabatan change in ERP ends the sessions (ERP BR21); the next login brings the new keys
```

## Holders of a key (jobs and lists)

| Use | Key | Reader |
|---|---|---|
| Assignable staff, workload card, `it_staff` filter | `ticket:work` | `persons-holding.ts` in `apps/api/src/lib/` |
| IT Admin recipients of `ticket_created`, priority drop, target missed | `ticket:assign` | same helper |

The helper takes a key and a `Prisma.TransactionClient` and returns the person ids or an `EXISTS` condition. It lives in `lib/` and imports no module (A08).
The snapshot is the key set of the last login, so a person who loses a key stays in the set until the next login (ADR 0012 consequence, unchanged; AB9).

## Calendar filters

| Filter | Needs | Else |
|---|---|---|
| `type` (request type) | `ticket:read-assigned` or `ticket:read-all` | 403 `CALENDAR_FILTER_FORBIDDEN` |
| `mine` ("Tiket saya") | `ticket:read-own` | 403 `CALENDAR_FILTER_FORBIDDEN` |

The extended entry fields (`it-calendar.service.ts:134`) show when the person holds `ticket:read-all` or `ticket:read-assigned`, or the person is the Requester of the entry.
`is_system` holds `ticket:read-all` through the bypass.

## Release order (README BR15)

```mermaid
sequenceDiagram
    participant D as Developer
    participant A as ERP admin
    participant E as ERP-FLAMBOYAN
    participant T as Ticketing (deploy)
    D->>A: ticketing-rbac-erp-change.md and the new manifest file
    A->>E: upload manifest, check preview, apply
    A->>E: build the three Jabatan from the presets; remove the retired role keys
    E-->>A: sessions of changed Jabatan end
    A->>D: smoke check passed (a Jabatan test account reads /me)
    D->>T: deploy code and migration
    T-->>A: first login writes the key snapshot
```

If Ticketing deploys first, every person gets 403 until the grant (AB8). The ERP change document holds the smoke check and the rollback.
