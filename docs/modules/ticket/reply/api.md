# Ticket reply and attachment — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/ticket/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). S2 endpoints: [../api.md](../api.md).

Base path: `/api/app/tickets`. The routes mount on the `ticket` feature route (`apps/api/src/modules/application/app.routes.ts`). Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The ticket is named by its `number` in every path (L048). A reply and a file are named by their `id` (UUID) under the ticket. Their ids never stand alone in a path (flow.md → Access).

## Gate of every endpoint

Every route below runs the chain of S2 (`../flow.md` → Access gate): `authenticate`, one key guard, `validate(...)`, the handler (status: implemented, rbac 2026-12-17). Keys: reads use `requireAnyPerm` of `ticket:read-own`, `ticket:read-assigned`, `ticket:read-all`; `POST /replies` uses `requireAnyPerm` of `ticket:reply-own`, `ticket:reply-assigned`, `ticket:reply-all`; deleting an own reply or file uses `ticket:reply-own` ([rbac api.md](../../rbac/api.md)). "The Requester gate" in the table below means the key of that row. The service scopes each read and write by the union of the key scopes (S05). A missing key answers 403 before any row read; a ticket outside the key scope answers 404 (rbac BR5). History: `requirePerm(ticketing:role:requester)` plus `requireRole("requester")`, replaced by these keys. The body limit changes per route (flow.md → Access).

## Endpoints

New endpoints and changed S1 or S2 endpoints. A changed row says `changed S2`.

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| POST | `/api/app/tickets` | **changed S2.** Create a ticket with up to 3 files, as `multipart/form-data` (ui.md → create ticket: Lampiran, Buat Tiket). A JSON body is no longer accepted. Writes the activity log `CREATE` on a first create | Requester gate | 201 first create, 200 replay | 401, 403, 409, 413, 422, 502 | AC15, AC16, AC22 to AC29, AC31, AC32 | planned |
| GET | `/api/app/tickets/:number` | **changed S2, additive.** The detail adds `attachments` (the files of the create request) and the `allowed_actions` values `reply` and `remove` (ui.md → ticket detail: page data, Lampiran, composer) | Requester gate | 200 | 401, 403, 404, 422 | AC28, AC43 to AC45, AC49 | planned |
| GET | `/api/app/tickets/:number/changes` | **changed S2, additive.** Same route and same answer. Three new change types appear in `type` (ui.md → ticket detail: Riwayat) | Requester gate | 200 | 401, 403, 404, 422 | AC19, AC46 | planned |
| GET | `/api/app/tickets/:number/replies` | The thread of one own ticket, paged, oldest first, with the files of each reply (ui.md → ticket detail: Balasan header, thread row, thread pager) | Requester gate | 200 | 401, 403, 404, 422 | AC12 to AC14, AC32, AC40, AC42 to AC44, AC51 | planned |
| POST | `/api/app/tickets/:number/replies` | Post a reply with up to 3 files, as `multipart/form-data` (ui.md → ticket detail: Balas). Writes the activity log `CREATE` on a first post | Requester gate | 201 first post, 200 replay | 401, 403, 404, 409, 413, 422, 502 | AC1 to AC11, AC15 to AC27, AC29, AC32, AC41 | planned |
| DELETE | `/api/app/tickets/:number/replies/:reply_id` | Delete an own reply and its files (ui.md → delete reply: Hapus). Writes the activity log `DELETE` when a row changed | Requester gate | 200 | 401, 403, 404, 409, 413, 422 | AC2, AC43, AC46 to AC51, AC53 | planned |
| DELETE | `/api/app/tickets/:number/attachments/:attachment_id` | Delete one own file, of a plain reply or of the create request (ui.md → delete attachment: Hapus). A file of an own explanation gives 409 `INVALID_STATUS_TRANSITION` (work BR17, AC41). Writes the activity log `DELETE` when a row changed | Requester gate | 200 | 401, 403, 404, 409, 413, 422 | AC44, AC45, AC48 to AC50, AC53 | planned |
| POST | `/api/app/tickets/:number/attachments/:attachment_id/links` | Issue a presigned link to view or download one live file (ui.md → ticket detail: Buka, Unduh). Records the issue. Writes the activity log `CREATE` | Requester gate | 201 | 401, 403, 404, 413, 422, 502 | AC33 to AC37, AC52, AC54 to AC59 | planned |

`PATCH /api/app/tickets/:number` keeps its S2 contract: JSON only. A multipart body gives 422 (AC30). `[Likely]`: the JSON validator finds no JSON body and the strict schema refuses it. The route test proves it.

Not in S3:

- Any edit route for a reply. A `PATCH` gets 404 from the router (BR7, AC11).
- Any read of a reply by a holder of IT keys (S5, S6; history: replaced by the read keys of rbac, 2026-12-17).
- Any endpoint that serves file bytes. The link replaces it (ADR 0014).
- Any route that lists files apart from their ticket or reply.

The link route is a `POST` and not a `GET`, for three reasons. It creates a record (the link row). The answer holds a bearer token that no cache may keep. A prefetch must never issue a link. FRM-IT-03 §XIV names `GET /api/attachments/{id}`. The user chose the link path (README → Deviations), so this is a second deviation in the same row.

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `POST /tickets` | parts `title`, `type`, `category_id`, `description`, `idempotency_key`, and `files` (0 to 3) | the detail of the new ticket plus `replayed`. The detail now names `attachments` |
| `GET /tickets/:number` | param `number` | the S2 fields, plus `attachments` (at most 3 items). The `allowed_actions` list may hold `reply` and `remove` |
| `GET /tickets/:number/replies` | param `number`; query `page`, `take` | `PaginatedResponse`. A reply item names `id`, `sender` (`name`), `sender_role`, `body` (null when deleted), `created_at`, `deleted_at` (null while live), `removable`, `attachments` |
| `POST /tickets/:number/replies` | param `number`; parts `body`, `version`, `idempotency_key`, and `files` (0 to 3) | one reply item plus `replayed` |
| `DELETE /tickets/:number/replies/:reply_id` | params `number`, `reply_id`; JSON `version` | the reply item in its deleted state |
| `DELETE /tickets/:number/attachments/:attachment_id` | params `number`, `attachment_id`; JSON `version` | the attachment item in its deleted state |
| `POST /tickets/:number/attachments/:attachment_id/links` | params `number`, `attachment_id`; no body | `url` and `expires_at` |

- An attachment item names `id`, `kind`, `original_name` (null when deleted), `size_bytes`, `created_at`, `deleted_at` (null while live), and `removable`.
- Every request schema is strict. A text part that the schema does not name gives 422 (BR6, AB9). A text part that repeats gives 422. `version` arrives as a string in multipart and passes `zQueryNumber` (the `file-upload` skill §2). The delete routes take JSON.
- `version` and `idempotency_key` are required where the table names them (BR10, BR11). A delete takes no key: a repeated delete is a no-op (A12).
- The part `files` holds at most 3 files (BR14). The size limit of one file is 5,242,880 bytes (BR15). The service checks it after the parse (flow.md → Post step 4). Both limits are constants in `@ticketing/shared`, and the web imports them (FT02).
- Every answer is a DTO mapped from rows (H04). It never names `object_key`, `request_hash`, `idempotency_key`, `sender_id`, or `ticket_number` of a row, and it never names a link record.
- The link answer carries `Cache-Control: no-store`. The link itself forces the S3 response headers `response-content-type`, `response-content-disposition`, and `response-cache-control` (`private, no-store`). Source: AWS, GetObject, <https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html>.
- A file name in an answer is the cleaned name (BR17). The web shows it as text.
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## Query

| Endpoint | Param | Values | Default |
|---|---|---|---|
| `GET /tickets/:number/replies` | `page`, `take` | page ≥ 1; take 1–100 (`zQueryNumber`) | 1, 20 |

- The query schema is strict. An unknown parameter gives 422.
- The order is fixed: `version` ascending, which is the order of posting (data.md → Data rules). No `sortBy` exists (D05). The page of a thread never moves when a later reply arrives.
- The thread reads only replies of a ticket that belongs to the caller. The files of the page come in one more query (D09).

## Error codes

New or reused codes for S3. The envelope is `ApiResponse` (`apps/api/src/types/index.ts`). The S2 codes stay (`../api.md` → Error codes).

| Status | `code` | When | Status |
|---|---|---|---|
| 404 | `TICKET_NOT_FOUND` | no own ticket with this number, on the routes that name the ticket only (create is not one) | planned |
| 404 | `REPLY_NOT_FOUND` | on a route that names a reply: the ticket is missing or not the caller's, or the reply is missing or of another ticket. One body for every cause (flow.md → Access) | planned |
| 404 | `ATTACHMENT_NOT_FOUND` | the same, for a route that names a file. Also a deleted file on the link route (BR29) | planned |
| 409 | `STALE_VERSION`, `INVALID_STATUS_TRANSITION`, `IDEMPOTENCY_CONFLICT` | as in S2. They apply to the reply, the two deletes, and the create | planned |
| 413 | `PAYLOAD_TOO_LARGE` | a body over the route limit (refused while it streams), or one file over 5,242,880 bytes (BR15; read inside the 16 MiB bound, refused after the parse and before any storage put) | planned |
| 422 | `VALIDATION_ERROR` | a text part fails the schema, an unknown or repeated part, a missing `version` or key, more than 3 files, an empty file, or a file of a kind that is not allowed. A file issue names `files` and its index in `details` | planned |
| 502 | `STORAGE_ERROR` | the storage refuses a put. No row exists (BR12). The code exists in `src/lib/errors.ts` | planned |

When two 409 causes hold at once, `STALE_VERSION` wins (flow.md → Order of checks).

## Limits

| Route | Body limit | Reason |
|---|---|---|
| `POST /tickets`, `POST /tickets/:number/replies` | 16,777,216 bytes (16 MiB) | 3 × 5,242,880 = 15,728,640 bytes of files, and 1,048,576 bytes for the text and the multipart framing (S06, S22) |
| the two `DELETE` routes | 32 KiB | `version` only |
| the link route | 1 KiB | no body |

The request timeout of the API is 60 seconds (`apps/api/src/app.ts:75`). A post of 15,728,640 bytes needs at least 262,144 bytes a second, about 2.1 Mbit/s, to finish in time. A slower line fails with the cut-line message of [ui.md](ui.md) and the form keeps its content (BR12, AB13). The user chose to keep 60 seconds for every route (D4).

## Rate limit

No S3 route skips the global limiter (S2 BR31, README A3). `app.use("*", rateLimiter(...))` runs before the route mount (`apps/api/src/app.ts:78-90`), and a route under `/api/app` accepts a PASETO token only (S20). The limit counts requests and not bytes. The byte cost of one identity in 15 seconds is accepted (README weak point 7, AB14).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | `POST /api/app/tickets` changes from JSON to `multipart/form-data`, with a body limit of 16 MiB. The request gains the part `files`. The S2 BE and FE callers, and their tests, change in the S3 plan | **yes.** The only caller is the web app of the same repository, and the S3 plan updates it in the same slice | planned (no plan yet) |
| 2026-12-16 | `GET /api/app/tickets/:number` adds `attachments`. The enum of `allowed_actions` adds `reply` and `remove`. The enum of change types adds `replied`, `reply_deleted`, and `attachment_deleted` | no (additive) | planned (no plan yet) |
| 2026-12-16 | Add the endpoints `GET` and `POST /tickets/:number/replies`, `DELETE /tickets/:number/replies/:reply_id`, `DELETE /tickets/:number/attachments/:attachment_id`, and `POST /tickets/:number/attachments/:attachment_id/links`, the enums `TICKET_ATTACHMENT_KIND` and `TICKET_SENDER_ROLE`, and the reply and attachment schemas | no (additive) | planned (no plan yet) |
