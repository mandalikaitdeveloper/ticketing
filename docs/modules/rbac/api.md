# RBAC per-action and data-scope keys — API

This change adds no endpoint. It replaces the guard of every existing route and changes one response (`GET /api/app/me`).
After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/rbac/`) and the route files in
`apps/api/src/modules/application/`. This file lists the key of each route. It does not copy Zod fields.
Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`.
The "Replaces" column and every mention of a role key, `requireRole`, or `deriveRole` is history (replaced 2026-12-17).

Guard forms (`apps/api/src/middleware/permission.ts`):

- `requirePerm(key)` — one key.
- `requireAnyPerm(a, b, ...)` — one of the keys. The service then builds the data scope from the union of the keys that the person holds (flow.md → Data scope).
- `requireRole`, `holdsItStaffKey`, and `deriveRole` leave the code (README BR1).
- Both guards skip an `is_system` account only when no key of the call is an `actor` key (README BR8). Actor keys are in the registry data (data.md → Registry).

## Guard per route

Status of every row: implemented (plan [2026-12-17-rbac-per-action-keys](../../plans/2026-12-17-rbac-per-action-keys.md)). Base path `/api/app`. `A` = the guard is `requireAnyPerm`.

Behavior of the guard and the service (accepted by the orchestrator, 2026-12-17):

1. A missing key answers 403 before any row read.
2. A ticket outside the key scope answers 404 (README BR5).
3. A person with `ticket:work` who is not the assignee gets 404 on `POST /tickets/:number/start`.
4. The route-key table (`apps/api/src/test/`) holds 69 rows (58, plus the 11 board routes of [ticket/board](../ticket/board/api.md), 2026-12-28). It covers every route under `modules/application/` except `me/` (BR18, AC23). It also lists `activity-log`.

### Ticket (`ticket.route.ts`, `work.route.ts`, `reply.route.ts`, `summary.route.ts`)

| Method | Path | Key | Scope the service applies | Errors | Replaces |
|---|---|---|---|---|---|
| GET | `/tickets` | `ticket:read-own` | own rows | 401, 403, 422 | `role:requester` + role |
| POST | `/tickets` | `ticket:create` | - | 401, 403, 409, 413, 422 | `role:requester` + role |
| GET | `/tickets/assignments` | `ticket:read-all` | all rows | 401, 403, 422 | `role:it-admin` + role |
| GET | `/tickets/assignees` | `ticket:assign` | eligible IT staff | 401, 403 | role |
| GET | `/tickets/categories` | `category:read` | - | 401, 403 | `role:requester` or `role:it-admin` + role |
| GET | `/tickets/worklist` | `ticket:read-assigned` | assigned rows | 401, 403, 422 | `role:it-staff` + role |
| GET | `/tickets/counters` | A: `ticket:read-own`, `ticket:read-assigned`, `ticket:read-all` | a counter is null when its key is missing (ADR 0022 decision 2) | 401, 403 | any role key + role |
| GET | `/tickets/:number` | A: the three `read-*` keys | union of the read keys | 401, 403, 404 | any role key + role |
| GET | `/tickets/:number/changes` | A: the three `read-*` keys | union | 401, 403, 404 | any role key + role |
| GET | `/tickets/:number/target-suggestion` | `ticket:assign` | all rows | 401, 403, 404 | `role:it-admin` + role |
| PATCH | `/tickets/:number` | `ticket:update-own` | own rows | 401, 403, 404, 409, 422 | `role:requester` + role |
| POST | `/tickets/:number/cancel` | `ticket:cancel-own` | own rows | 401, 403, 404, 409 | `role:requester` + role |
| POST | `/tickets/:number/assign` | `ticket:assign` | all rows | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/tickets/:number/reassign` | `ticket:assign` | all rows | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/tickets/:number/change-priority` | `ticket:assign` | all rows | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/tickets/:number/reject` | `ticket:reject` | all rows | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/tickets/:number/change-type` | `ticket:reclassify` | all rows | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/tickets/:number/start` | `ticket:work` | assigned rows | 401, 403, 404, 409 | `role:it-staff` + role |
| POST | `/tickets/:number/request-info` | `ticket:work` | assigned rows | 401, 403, 404, 409, 422 | `role:it-staff` + role |
| POST | `/tickets/:number/resolve` | `ticket:work` | assigned rows | 401, 403, 404, 409, 422 | `role:it-staff` + role |
| POST | `/tickets/:number/reopen` | `ticket:reopen-own` | own rows | 401, 403, 404, 409, 422 | `role:requester` + role |
| POST | `/tickets/:number/close` | A: `ticket:close-assigned`, `ticket:close-all` | assigned or all | 401, 403, 404, 409 | `role:it-staff` or `role:it-admin` + role |
| POST | `/tickets/:number/close-without-response` | A: `ticket:close-assigned`, `ticket:close-all` | assigned or all | 401, 403, 404, 409 | same |
| GET | `/tickets/:number/replies` | A: the three `read-*` keys | union | 401, 403, 404 | any role key + role |
| POST | `/tickets/:number/replies` | A: `ticket:reply-own`, `ticket:reply-assigned`, `ticket:reply-all` | union of the reply keys | 401, 403, 404, 409, 413, 422 | any role key + role |
| DELETE | `/tickets/:number/replies/:reply_id` | `ticket:reply-own` | own reply of an own ticket | 401, 403, 404, 409 | `role:requester` + role |
| DELETE | `/tickets/:number/attachments/:attachment_id` | `ticket:reply-own` | own attachment | 401, 403, 404, 409 | `role:requester` + role |
| POST | `/tickets/:number/attachments/:attachment_id/links` | A: the three `read-*` keys | union | 401, 403, 404 | any role key + role |

The reply `POST` and the three `close` and `read` forms refuse a call whose key does not cover the ticket with 404 (README BR5), not 403.

### Ticket board (`board.route.ts`)

Status: implemented (plan [2026-12-25-ticket-kanban](../../plans/2026-12-25-ticket-kanban.md)). No new key: the board reuses the ticket keys ([ticket/board api.md](../ticket/board/api.md) → Gate). Base path `/tickets/:number/board`.

| Method | Path | Key | Scope the service applies | Errors | Replaces |
|---|---|---|---|---|---|
| GET | `/tickets/:number/board` | A: `ticket:read-all`, `ticket:read-assigned` | `board` family: all rows, or PIC and helper rows | 401, 403, 404, 422 | - (new) |
| POST | `/tickets/:number/board`, `/board/columns`, `/board/cards` | A: `ticket:work`, `ticket:assign` | `board` family (404 outside), then `boardEdit` family: all rows with `assign`, PIC and helper rows with `work` (403 `BOARD_EDIT_FORBIDDEN` outside) | 401, 403, 404, 409, 422 | - (new) |
| PATCH | `/board/columns/:column_id`, `/board/cards/:card_id` | A: `ticket:work`, `ticket:assign` | same | 401, 403, 404, 409, 422 | - (new) |
| POST | `/board/columns/:column_id/move`, `/board/columns/:column_id/done`, `/board/cards/:card_id/move` | A: `ticket:work`, `ticket:assign` | same | 401, 403, 404, 409, 422 | - (new) |
| DELETE | `/board/columns/:column_id`, `/board/cards/:card_id` | A: `ticket:work`, `ticket:assign` | same | 401, 403, 404, 409, 422 | - (new) |

A Requester with only `ticket:read-own` gets 403 from the guard. An IT Admin with `ticket:read-all` but no write key reads every board and gets 403 on a write.

### Dashboard cards (`summary.route.ts`, `dashboard.route.ts`)

| Method | Path | Key | Errors | Replaces |
|---|---|---|---|---|
| GET | `/tickets/dashboard/status-counts`, `/priority-counts`, `/category-counts`, `/resolution-time` | `dashboard:read` | 401, 403 | `role:it-admin` + role |
| GET | `/tickets/dashboard/late`, `/workload`, `/first-response` | `dashboard:read` | 401, 403 | `role:it-admin` + role |
| GET | `/tickets/dashboard` (404 stub) | `dashboard:read` | 401, 403, 404 | `role:it-admin` + role |

### Other modules

| Method | Path | Key | Errors | Replaces |
|---|---|---|---|---|
| GET | `/notifications` | `notification:read` | 401, 403, 422 | any role key |
| POST | `/notifications/seen`, `/notifications/:id/read` | `notification:read` | 401, 403, 404, 422 | any role key |
| GET | `/it-calendar/entries` | `calendar:read` | 401, 403, 422 | any role key + role |
| GET | `/it-calendar/it-staff` | `calendar:read` | 401, 403 | any role key + role |
| GET | `/target-defaults` | `target-default:read` | 401, 403 | `role:it-admin` + role |
| PUT | `/target-defaults` | `target-default:manage` | 401, 403, 422 | `role:it-admin` + role |
| GET | `/holidays` | `holiday:read` | 401, 403, 422 | `role:it-admin` + role |
| POST, PATCH, DELETE | `/holidays`, `/holidays/:date` | `holiday:manage` | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| GET | `/categories` | `category:manage` (the settings list also shows inactive rows) | 401, 403 | `role:it-admin` + role |
| POST, PATCH | `/categories`, `/categories/:id` | `category:manage` | 401, 403, 404, 409, 422 | `role:it-admin` + role |
| POST | `/categories/:id/deactivate`, `/activate` | `category:manage` | 401, 403, 404, 409 | `role:it-admin` + role |
| GET | `/departments` | `department:read` | 401, 403, 422 | `role:it-admin` |
| PATCH | `/departments/:slug` | `department:manage` | 401, 403, 404, 422 | `role:it-admin` |
| GET | `/persons` | `person:read` | 401, 403, 422 | `role:it-admin` |
| GET, POST | `/activity-logs` and clean routes | unchanged (`activity-log:read`, `activity-log:clean`) | 401, 403 | unchanged |
| GET | `/me` | none (self-service, own session only; S01, S05) | 401 | unchanged guard |

The mount paths follow `apps/api/src/modules/application/app.routes.ts` at `a781edf`. The plan task re-reads each route file before the edit, because they can move.

## Changed response: `GET /api/app/me`

| Field | Today | After | Breaking (H06) |
|---|---|---|---|
| `role` | `requester`, `it_staff`, `it_admin`, or `null` | removed | yes. The only client is `apps/web`, which reads no role |
| `permissions` | key list of the session | unchanged shape; holds the new keys | no |

The schema stays `.strict()`. `apps/web` chooses its home page from `permissions` (ui.md → Home page by keys).

## Changed response: `GET /api/app/persons`

| Field | Today | After | Breaking (H06) |
|---|---|---|---|
| `role` of each item | derived from the three flags | removed | yes. The web person list does not exist yet |
| query `it_staff` | persons that hold the IT Staff key | persons that hold `ticket:work` (name kept) | no |

## Changed response: `allowed_actions` and the calendar entry

The values of `allowed_actions` do not change. Their source changes: keys + relation + status instead of role (flow.md → Allowed actions).
The calendar fields `can_open` and the extended fields follow the same function.

## Error cases

| Status | `code` | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | No session | unchanged |
| 403 | `FORBIDDEN` | The person holds none of the keys of the route. The message names the key: `Permission required: <key>` or `One permission required: <keys>` (as today) | unchanged shape |
| 403 | `CALENDAR_FILTER_FORBIDDEN` | The filter needs a key that the person lacks (README BR14) | unchanged code; the message loses the word "peran" |
| 404 | `NOT_FOUND` | The ticket exists but is outside the key scope | unchanged |

The 403 for a missing role (`Role required: ...`) disappears. A person with several keys never gets it.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-17 | Remove `role` from the `/me` response and from each `/persons` item; remove the three `ticketing:role:*` keys from the registry and the manifest; add 28 keys | yes (`role` field and three keys) | [plan](../../plans/2026-12-17-rbac-per-action-keys.md) |
