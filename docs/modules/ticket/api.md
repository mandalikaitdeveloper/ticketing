# Ticket — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`,
`packages/shared/src/enums.ts`) and the route files in
`apps/api/src/modules/application/ticket/`. This file lists endpoints, permissions, and error
cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`.
Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md).

Base path: `/api/app/tickets`. The route of the `ticket` feature is mounted once in
`apps/api/src/modules/application/app.routes.ts`. Boundary names are `snake_case` and dates are
ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The ticket is named by its `number` in every path
(L048).

## Gate of every endpoint

Every route below runs the chain of flow.md → Access gate: `authenticate`, one key guard,
`validate(...)`, the handler. The key of each route is in the table of
[rbac api.md](../rbac/api.md) → Guard per route. "Requester gate" in the table below means the
per-action key of that row (status: implemented, rbac 2026-12-17):

| Route | Key |
|---|---|
| `GET /tickets` | `ticket:read-own` |
| `POST /tickets` | `ticket:create` |
| `GET /tickets/categories` | `category:read` |
| `GET /tickets/:number`, `/changes` | one of `ticket:read-own`, `ticket:read-assigned`, `ticket:read-all` |
| `PATCH /tickets/:number` | `ticket:update-own` |
| `POST /tickets/:number/cancel` | `ticket:cancel-own` |

A missing key answers 403 before any row read. A ticket outside the key scope answers 404 (rbac BR5).
The old gate `requirePerm(ticketing:role:requester)` plus `requireRole("requester")` is replaced by these keys (rbac, 2026-12-17).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets` | List own tickets, paged (ui.md → ticket list: Search, Status select, Jenis Permintaan select, Table toolbar, Pager) | Requester gate | 200 | 401, 403, 422 | AC13, AC17, AC20 to AC28, AC45 | planned |
| POST | `/api/app/tickets` | Create a ticket with an idempotency key, as `multipart/form-data` since S3 ([reply api.md](reply/api.md)) (ui.md → create ticket: Buat Tiket). Writes the activity log `CREATE` on a first create | Requester gate | 201 first create, 200 replay | 401, 403, 409, 413, 422 | AC1 to AC12, AC14 to AC18, AC40 to AC44, AC60, AC61, AC63 | planned |
| GET | `/api/app/tickets/categories` | The active categories for the form fields. It stays active-only. The edit dialog adds the current inactive category of the ticket from the detail answer (ui.md → create ticket: Kategori; edit ticket: four fields) | Requester gate | 200 | 401, 403 | AC11 | planned |
| GET | `/api/app/tickets/:number` | One own ticket with `allowed_actions` (ui.md → ticket detail: page data, title, header actions, key facts, Deskripsi; also the reload after a 409) | Requester gate | 200 | 401, 403, 404, 422 | AC13, AC16, AC17, AC19, AC22, AC30, AC31, AC34 | planned |
| GET | `/api/app/tickets/:number/changes` | The history of one own ticket, paged, oldest first (ui.md → ticket detail: Riwayat section) | Requester gate | 200 | 401, 403, 404, 422 | AC19, AC29 | planned |
| PATCH | `/api/app/tickets/:number` | Edit the four fields while the status is `new` (ui.md → edit ticket: Simpan). Writes the activity log `UPDATE` when a value changed. The category must be the current one of the ticket or an active one (A7). After an IT Admin reclassify, type and category stay as stored (BR33) | Requester gate | 200 | 401, 403, 404, 409, 413, 422 | AC46 to AC54, AC62, AC64, AC65 | planned |
| POST | `/api/app/tickets/:number/cancel` | Cancel an own `new` ticket (ui.md → cancel ticket: Batalkan Tiket). Writes the activity log `UPDATE` | Requester gate | 200 | 401, 403, 404, 409, 413, 422 | AC32 to AC37 | planned |

Not in S2: any delete route (BR11; a delete request gets 404 from the router, AC20), any
endpoint that sets the priority, the target, or the status (S5, S6), any approval endpoint (S1
Q11), and any read of a ticket by the IT Admin or the IT Staff (S5, S6). `GET /api/app/me` keeps
its S1 contract and gives the menu its key list.

The route file mounts `/categories` before `/:number`. The `:number` param is a positive integer
(`validate("param", ...)`), so a word never reaches the ticket lookup.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /tickets` | query `search`, `status`, `type`, `page`, `take` | `PaginatedResponse` (D10). An item names `number`, `title`, `status`, `type`, `priority`, `target_at`, `updated_at` |
| `POST /tickets` | `title`, `type`, `category_id`, `description`, `idempotency_key` | the detail of the new ticket plus `replayed` (boolean) |
| `GET /tickets/categories` | none | `items` of `id` and `name`, ordered by `sort_order`, then `name`. At most 100 rows |
| `GET /tickets/:number` | param `number` | `number`, `title`, `description`, `status`, `type`, `category` (`id`, `name`, `is_active`), `department` (`slug`, `display_name`) or null, `requester` (`id`, `name`), `priority`, `target_at`, `version`, `allowed_actions`, `created_at`, `updated_at` |
| `GET /tickets/:number/changes` | param `number`; query `page`, `take` | `PaginatedResponse`. An item names `type`, `version`, `actor` (`name`), `before`, `after`, `created_at` |
| `PATCH /tickets/:number` | `title`, `type`, `category_id`, `description`, `version` | the detail of the ticket |
| `POST /tickets/:number/cancel` | `version` | the detail of the ticket |

- Every request schema is strict. A key that the schema does not name gives 422 (BR5, BR28, AB1). `version` and `idempotency_key` are required where the table names them (BR23, BR26).
- A control character gives 422 on that field, never 500 (L201, L202, [CONVENTIONS](../../../apps/api/docs/CONVENTIONS.md)). The set is C0, DEL, C1, and the bidi controls U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069.
  `title` is one line: it refuses the whole set (`noControlCharacters`). `description`, a reply `body`, and a `reason` are multi-line: they refuse the set except tab, LF, and CR (`noControlCharactersMultiline`).
- Every answer is a DTO mapped from rows (H04). It never names `idempotency_key`, `request_hash`, `requester_id`, `category_id` of the row, or `sub`.
- `priority` and `target_at` are always null in S2 (BR17). S5 fills them without a contract change.
- The detail and the create answer share one schema. The create answer adds `replayed`.
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## List query

| Endpoint | Param | Values | Default |
|---|---|---|---|
| `GET /tickets` | `search` | text, max 100 after trim. Matches the title (contains, case-insensitive) and the number. `TKT-12`, `tkt-12`, and `12` find number 12. `%`, `_`, and quotes are plain text (A3, AC28) | empty |
| `GET /tickets` | `status` | one of the seven statuses | all |
| `GET /tickets` | `type` | one of the four types | all |
| `GET /tickets` | `page`, `take` | page ≥ 1; take 1–100 (`zQueryNumber`) | 1, 20 |
| `GET /tickets/:number/changes` | `page`, `take` | page ≥ 1; take 1–100 (`zQueryNumber`) | 1, 20 |

- A query schema is strict. An unknown parameter gives 422 (AC28).
- Fixed order, no `sortBy`: tickets by `updated_at` descending, then `number` descending. Changes by `version` ascending (D10 tie-break; D05 has no dynamic sort).
- The list reads only rows with `requester_id` of the caller. The search runs on that set (S22, data.md).
- The category list is a bounded options read with a hard limit of 100 rows and no `page`. This is a deliberate D10 exception, in README → SOP decisions.

## Error codes

Codes for the whole module. The envelope is `ApiResponse` (`apps/api/src/types/index.ts`).

| Status | `code` | When | Status |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | no session, or a token that no longer maps to an active session | planned |
| 403 | `FORBIDDEN` | missing key, or no person row for the session (flow.md → Access gate) | planned |
| 404 | `TICKET_NOT_FOUND` | no ticket with this number for this person. The same answer for a ticket of another person (BR12, AB10) | planned |
| 409 | `STALE_VERSION` | the request `version` differs from the stored version | planned |
| 409 | `INVALID_STATUS_TRANSITION` | the validator refuses the action from the stored status | planned |
| 409 | `TYPE_CATEGORY_LOCKED` | `PATCH /tickets/:number` names another type or category after an IT Admin reclassified the ticket (BR33, AC64) | implemented |
| 409 | `IDEMPOTENCY_CONFLICT` | the same key with another body (A2) | planned |
| 413 | `PAYLOAD_TOO_LARGE` | a body over 32 KiB on `PATCH /tickets/:number` or `POST /tickets/:number/cancel` (S06), or over 16 MiB on the multipart `POST /tickets` (S3, [reply api.md](reply/api.md)) | implemented |
| 422 | `VALIDATION_ERROR` | a field fails the schema, an unknown key, a missing `version` or key, or an inactive or unknown category (the detail names `category_id`) | planned |
| 429 | `TOO_MANY_REQUESTS` | the global limiter (BR31) | implemented |

When two 409 causes hold at once, `STALE_VERSION` wins (flow.md → Order of checks).

## Rate limit (open item 7)

No ticket route skips the global limiter. `app.use("*", rateLimiter(...))` runs before the
route mount (`apps/api/src/app.ts:78-90`). It skips only `/health` and a verified integration API
key. That skip needs the path prefix `/api/integration/` (`apps/api/src/middleware/integration-auth.ts:10` and `:36-37`), and a
ticket route lives under `/api/app`, which accepts a PASETO token only (S20). The limiter
identity is the account or the IP. In production the limit is 100 requests in 15 seconds, with a
block of 300 seconds. Under `NODE_ENV=test` the limiter returns at once (`apps/api/src/middleware/rate.limit.ts:119`), so AC56 needs no new test (BR31, user Q9).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add seven ticket endpoints, four enums, and the ticket schemas. No change to an existing endpoint or schema | no (additive) | planned (no plan yet) |

### Software request types and categories (ARC, 2026-12-18)

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-18 | `TICKET_TYPE` gets the value `procurement`. Every field that carries `type` accepts it: the create and edit request, the change type request, the list, queue and calendar filters, and every answer. No endpoint, field or error code changes | no (additive enum value). A client built before the change shows an unknown key for a `procurement` ticket; the web app ships in the same release | [`2026-12-18-ticket-software-types`](../../plans/2026-12-18-ticket-software-types.md) |

- A label or an unknown key as `type` answers 422 `VALIDATION_ERROR` on `type` with "Jenis permintaan tidak valid" (AB17, AC68).
- `GET /tickets/categories` keeps its shape. After the move it answers ERP, POS, HRIS, DRP, Lainnya and the active categories an IT Admin added (AC74).
- `GET /tickets/:number/target-suggestion` answers `suggested_at: null` for `project` and `procurement` ([assignment api.md](assignment/api.md), BR40, AC71). The assign request still requires `target_at` for every type.
- The calendar type filter keeps its gate: a Requester gets 403 `CALENDAR_FILTER_FORBIDDEN` for any type, `procurement` included (AB18).
