# Ticket assignment — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`, `packages/shared/src/lib/boundary.ts`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/ticket/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Base endpoints of the Requester: [`../api.md`](../api.md) (slice S2).

Base paths: `/api/app/tickets` (the S2 prefix, the same route file) and `/api/app/target-defaults`. Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The ticket is named by its `number` in every path (L048). The route file mounts `/assignments`, `/categories`, and every static path before `/:number`.

## Gates

S5 adds no permission key (S1 BR11). Each endpoint runs one of three chains. The chain of S2 runs unchanged on the S2 write endpoints.

| Gate | Chain, in this order | Used by |
|---|---|---|
| IT Admin gate | `authenticate`, `requirePerm(ticketing:role:it-admin)`, `requireRole("it_admin")`, `bodyLimit` (routes with a body), `validate(...)`, then the service. The service finds the person row by the session `sub` (403 when none exists) | every endpoint that the table below marks "IT Admin gate" |
| Ticket reader gate (new name for two S2 gates) | `authenticate`, `requireAnyPerm(ticketing:role:requester, ticketing:role:it-admin)`, `requireRole("requester", "it_admin")`, `validate(...)`, then the service. The service scopes by role: the Requester reads own tickets only (404 for another); the IT Admin reads any ticket | the three S2 reads that the IT Admin now shares |
| Requester gate (S2) | unchanged: `requirePerm(ticketing:role:requester)`, `requireRole("requester")` | `GET /tickets`, `POST /tickets`, `PATCH /tickets/:number`, `POST /tickets/:number/cancel` |

`requireRole` takes one or more roles (S2 flow → Access gate gives it one). The role check runs before any ticket lookup (AB1). An `is_system` account passes `requirePerm` and `requireAnyPerm`. Its derived role is IT Admin when it holds no role key. So it passes the IT Admin gate and the reader gate, and it fails the Requester gate (BR1, user Q4, Q4c). `GET /api/app/persons` keeps its S1 gate.

An `is_system` account without a Requester role gets 403 from `requireRole("requester")` on every Requester endpoint: `GET /tickets`, `POST /tickets`, `PATCH /tickets/:number`, and `POST /tickets/:number/cancel`. The 403 comes before any scope check (Q4c, AC68).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/assignments` | The IT Admin queue, paged, with two views (ui.md → queue: View tabs, Search, Status select, Jenis Permintaan select, Prioritas select, Staf IT select, Table toolbar, Pager) | IT Admin gate | 200 | 401, 403, 422 | AC1 to AC9, AC66 | planned |
| GET | `/api/app/tickets/:number` | One ticket with `allowed_actions` for the viewer. Changed: the IT Admin may read any ticket, and the answer gains `assignee` and `reject_reason` (ui.md → ticket detail: Page data) | ticket reader gate (was Requester gate) | 200 | 401, 403, 404, 422 | AC14, AC59, AC60, AC61, AC64 | planned (changed) |
| GET | `/api/app/tickets/:number/changes` | The history of a ticket, paged. Changed: the IT Admin reads any ticket, and the item types grow (ui.md → ticket detail: Riwayat section) | ticket reader gate (was Requester gate) | 200 | 401, 403, 404, 422 | AC51, AC53, AC63, AC69 | planned (changed) |
| GET | `/api/app/tickets/categories` | The active categories. Changed: the IT Admin reads them too (ui.md → change type dialog: Kategori) | ticket reader gate (was Requester gate) | 200 | 401, 403 | AC44, AC46 | planned (changed) |
| GET | `/api/app/tickets/:number/target-suggestion` | The proposed target for a priority (ui.md → assign dialog: Prioritas; reassign dialog: Prioritas; edit priority dialog: Prioritas) | IT Admin gate | 200 | 401, 403, 404, 422 | AC20 to AC26, AC28 | planned |
| POST | `/api/app/tickets/:number/assign` | Assign a `new` ticket with an IT Staff, a priority, and a target (T6) (ui.md → assign dialog: Tugaskan). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC10 to AC13, AC15 to AC19, AC22, AC47, AC50 to AC52, AC70 | planned |
| POST | `/api/app/tickets/:number/reassign` | Move an assigned ticket to another IT Staff (T8) (ui.md → reassign dialog: Alihkan). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC35 to AC39, AC48 | planned |
| POST | `/api/app/tickets/:number/reject` | Reject a `new` ticket with a reason (T5) (ui.md → reject dialog: Tolak Tiket). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC30 to AC34, AC63, AC67, AC69 | planned |
| POST | `/api/app/tickets/:number/change-type` | Change the type and the category of a `new` ticket with no assignee (F-13) (ui.md → change type dialog: Simpan). Writes the activity log `UPDATE` when a value changed | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC44 to AC46 | planned |
| POST | `/api/app/tickets/:number/change-priority` | Change the priority, the target, or both of an assigned ticket (F-14) (ui.md → edit priority dialog: Simpan). Writes the activity log `UPDATE` when a value changed | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC40 to AC43 | planned |
| GET | `/api/app/target-defaults` | The default hours per priority (ui.md → settings: Page data) | IT Admin gate | 200 | 401, 403 | AC27 | planned |
| PUT | `/api/app/target-defaults` | Replace the three default hours (ui.md → settings: Simpan). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 413, 422 | AC28, AC29 | planned |
| GET | `/api/app/persons` | The IT Staff options and the staff filter, with `it_staff=true&take=100`. Changed: each item gains `open_tickets` (ui.md → assign dialog: Staf IT; reassign dialog: Staf IT; queue: Staf IT select) | `ticketing:role:it-admin` (S1 gate) | 200 | 401, 403, 422 | AC15, AC16, AC70 | planned (changed, S1) |

`allowed_actions` lists `change_type` only when the status is `new` AND the ticket has no assignee (A3).

Not in S5: any endpoint that removes an assignee or deletes a ticket (BR19). The router answers 404 (AC62). Also not in S5: a reply (S3, S6), a start, resolve, or close action (S6), a counter (S7), a holiday (S8), and an endpoint for the IT Staff.

Why one endpoint for each action and no `PATCH /tickets/:number`: each action has its own validator row, its own history type, and its own required fields. The write stays on the ticket resource that owns the invariant (D12 to D14, S10). The queue and the proposal are reads for one screen each.

Why the detail is shared: the FRM says every role uses the same screen (§XVII). One read with a viewer-aware `allowed_actions` keeps one answer shape and one web query. The reader gate and the service scope stop a Requester from reading another ticket (S05, AB1).

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /tickets/assignments` | query `view`, `search`, `status`, `type`, `priority`, `assignee_id`, `page`, `take` | `PaginatedResponse` (D10). An item names `number`, `title`, `status`, `type`, `priority`, `target_at`, `assignee` (`id`, `name`) or null, `requester` (`name`), `department` (`slug`, `display_name`) or null, `version`, `allowed_actions`, `created_at`, `updated_at` |
| `GET /tickets/:number` | param `number` | the S2 detail, plus `assignee` (`id`, `name`) or null, and `reject_reason` (text, or null unless the status is `rejected`). `allowed_actions` holds the actions of the viewer |
| `GET /tickets/:number/changes` | param `number`; query `page`, `take` | `PaginatedResponse`. The item shape of S2. The `before` and `after` values may hold `assignee` with `id` and the current `name` |
| `GET /tickets/:number/target-suggestion` | param `number`; query `priority` | `priority`, `hours`, and `suggested_at` (null for a `project` ticket) |
| `POST /tickets/:number/assign` | `assignee_id`, `priority`, `target_at`, `version` | the detail of the ticket |
| `POST /tickets/:number/reassign` | `assignee_id`, `version`; optional `priority`, `target_at` | the detail of the ticket |
| `POST /tickets/:number/reject` | `reason`, `version` | the detail of the ticket |
| `POST /tickets/:number/change-type` | `type`, `category_id`, `version` | the detail of the ticket |
| `POST /tickets/:number/change-priority` | optional `priority`, optional `target_at` (at least one), `version` | the detail of the ticket |
| `GET /target-defaults` | none | `high_hours`, `medium_hours`, `low_hours` |
| `PUT /target-defaults` | `high_hours`, `medium_hours`, `low_hours` (all three) | the same three values |
| `GET /persons` | the S1 query | the S1 item plus `open_tickets` (whole number, 0 or more) |

- Every request schema is strict. A key that the schema does not name gives 422 (AB2). `version` is required on each ticket write (BR15). The S5 writes carry no `idempotency_key`: the version is the guard (flow.md → Idempotency).
- `target_at` in a request is a full timestamp with an offset or `Z`. A date without a time, or a time without an offset, gives 422 (BR7, AC19). The schema uses a new boundary helper `zDateTime` in `packages/shared/src/lib/boundary.ts`, because `zDate` accepts a date-only value and reads it as 00:00 UTC.
- `reason` is 1 to 1000 characters after trim (A4). `*_hours` is a whole number from 1 to 720 (A12).
- Every answer is a DTO mapped from rows (H04). It never names `sub`, a key flag, or a permission list. The person item names no more than S1 gave plus `open_tickets`.
- The authority fields are server values: the status, the version, the actor, and the times (S10). The target is a business input of the IT Admin. The server checks it and stores it. It never computes it (BR8).
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## List query (queue)

| Param | Values | Default |
|---|---|---|
| `view` | `unassigned` or `assigned` | `unassigned` |
| `search` | text, max 100 after trim. Matches the title (contains, case-insensitive) and the number. `TKT-12`, `tkt-12`, and `12` find number 12. `%`, `_`, and quotes are plain text | empty |
| `status` | one of the seven statuses. In the view `unassigned`, only `new`, `rejected`, and `cancelled` are valid (else 422) | `new` in `unassigned`, all in `assigned` |
| `type` | one of the four types | all |
| `priority` | `high`, `medium`, `low`. Valid only with the view `assigned` (else 422) | all |
| `assignee_id` | a person id. Valid only with the view `assigned` (else 422) | all |
| `page`, `take` | page ≥ 1; take 1 to 100 (`zQueryNumber`) | 1, 20 |

- A query schema is strict. An unknown parameter gives 422 (AC8).
- The view `unassigned` holds the tickets with no assignee. Its `status` defaults to `new`, and a given `status` replaces the default. So the default shows only `new` tickets (AC6), and the filter `cancelled` shows a cancelled ticket with no assignee (AC7, A6). The view `assigned` holds the tickets with an assignee, in any status (BR3).
- Fixed order, no `sortBy`. The view `unassigned`: `number` ascending, so the oldest ticket is first (A5). The view `assigned`: `updated_at` descending, then `number` descending. The option 2 of D3 puts open tickets first by `target_at` ascending, then the others by `updated_at` descending (D10 tie-break, D05 has no dynamic sort).
- The read has no scope other than the role (BR2). The department is never a condition.
- The search runs on all tickets. No trigram index exists in S5. The table is small for a service desk. `pg_trgm` is not in the baseline. The status and the assignee filter narrow most reads. The plan measures one `EXPLAIN` on a seeded table and decides (S22, D02; [data.md](data.md) → Data rules).

## Target proposal

| Item | Decision |
|---|---|
| Input | `priority` (required) and the ticket `number` |
| Calculation | The default hours of the priority from the table of defaults, added to the time of the request in calendar hours. A result on Saturday or Sunday in Asia/Jakarta moves to the next working day at the same time of day (BR8, BR9, `docs/architecture/0015-working-time-and-assignment-validator.md`) |
| `project` ticket | `suggested_at` is null (AC21). The answer still names `hours` |
| State | The read needs the ticket to exist (404 otherwise). It ignores the status. The write endpoints check the status |
| Authority | The value is a proposal. The write endpoints store the target that the IT Admin sends and never recompute it (BR8) |

## Default hours

`PUT /target-defaults` replaces all three values in one transaction. The last write wins: two IT Admins who save at the same moment leave the value of the later commit. This is a setting of three numbers, and the activity log records each change with the actor (flow.md → Default hours). The change affects the next proposal only (BR10, AC28).

## Error codes

S5 adds no code. The codes of S2 apply ([`../api.md`](../api.md) → Error codes): 401, 403, 404 `TICKET_NOT_FOUND`, 409 `STALE_VERSION`, 409 `INVALID_STATUS_TRANSITION`, 413 `PAYLOAD_TOO_LARGE`, 422 `VALIDATION_ERROR`, and 429. Four rules fix their use in S5:

- A 404 means no ticket with this number for the IT Admin, and another person's ticket for the Requester (S05).
- `STALE_VERSION` wins over `INVALID_STATUS_TRANSITION` (flow.md → Order of checks).
- A field rule that fails after both checks gives 422 and names the field: `assignee_id`, `target_at`, or `category_id`. The same staff on a reassign is a 422 too.
- A body over 32 KiB on a POST or PUT of S5 gives 413 (S06).

## Rate limit

No S5 route skips the global limiter (S15, S2 BR31). The proposal read and the queue read use it too. A queue read costs one page of at most 100 rows (S22).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 9 endpoints: queue, proposal, assign, reassign, reject, change-type, change-priority, and the two `target-defaults` routes. Add `zDateTime`, the request and answer schemas of those endpoints, and 5 values of `TICKET_CHANGE_TYPE` | no (additive) | planned (no plan yet) |
| 2026-12-16 | S2 reads `GET /tickets/:number`, `GET /tickets/:number/changes`, and `GET /tickets/categories` change their gate from the Requester gate to the ticket reader gate. A Requester sees no difference | no (a gate that admits one more role) | planned (no plan yet) |
| 2026-12-16 | S2 answer `ResponseTicketSchema` (`.strict()`) gains `assignee` and `reject_reason`. `TICKET_ACTIONS` gains `assign`, `reassign`, `reject`, `change_type`, `change_priority`, `change_target`. The edit and cancel rules gain the guard "no assignee" | no in effect: the S2 web casts the answer without a runtime parse, and no release exists before S7 (`docs/prd/README.md` → Delivery slices). Ships with the web change in the same slice (L034) | planned (no plan yet) |
| 2026-12-16 | `GET /api/app/persons`: owner is the S1 contract (`ARC`). The S1 `.strict()` answer `ResponsePersonSchema` gains the field `open_tickets` (A7) in the contract lock of S5. Additive | no in effect, for the same reason. The S1 web has no person list screen | planned (no plan yet) |
