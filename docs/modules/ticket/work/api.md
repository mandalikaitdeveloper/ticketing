# Ticket work and close — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/ticket/`. This file lists endpoints, gates, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Base endpoints: [`../api.md`](../api.md) (S2), [`../reply/api.md`](../reply/api.md) (S3), [`../assignment/api.md`](../assignment/api.md) (S5). Decision record: [ADR 0016](../../../architecture/0016-ticket-work-and-close.md).

Base path: `/api/app/tickets`. The routes mount on the `ticket` feature route. Boundary names are `snake_case` and dates are ISO 8601 UTC. The ticket is named by its `number` in every path (L048). The literal path `worklist` is registered before `/:number`, as `assignments` and `categories` are.

## Gates

S6 adds no permission key (S1 BR11). Each endpoint runs one of these chains.

| Gate | Chain, in this order | Used by |
|---|---|---|
| Ticket reader gate (changed) | `authenticate`, `requireAnyPerm(ticket:read-own, ticket:read-assigned, ticket:read-all)`, `bodyLimit` (routes with a body), `validate(...)`, then the service. The service scopes by the union of the read keys (`ticketScope`): own tickets, tickets assigned to that person now, or any ticket. Out of scope gives 404 | the reads of a ticket, the thread post, and the file link |
| Worker gate (new) | `authenticate`, `requirePerm(ticket:work)`, `bodyLimit`, `validate(...)`, then the service. `ticket:work` is an actor key: the `is_system` bypass does not pass it (rbac BR8), so a missing key answers 403 before any row read. On a ticket the service then checks that the person is the assignee: a holder of `ticket:work` who is not the assignee gets 404 on start (rbac BR5) | worklist, start, request-info, resolve |
| Close gate (new) | `authenticate`, `requireAnyPerm(ticket:close-assigned, ticket:close-all)`, `bodyLimit`, `validate(...)`, then the service. `ticket:close-all` closes any ticket. `ticket:close-assigned` closes only as the assignee (404 otherwise) | close |
| Requester gate (S2) | `ticket:reopen-own` for reopen; `ticket:reply-own`, `ticket:update-own`, `ticket:cancel-own` for the S2 and S3 Requester writes | reopen; the S2 and S3 Requester writes |
| `ticketing:ticket:read-all` gate (S5) | unchanged | the S5 routes |

All gates are key guards (rbac, 2026-12-17, implemented; [rbac api.md](../../rbac/api.md)). The key check runs before any ticket lookup (AB4). An `is_system` account passes the non-actor keys (`ticket:read-all`, `ticket:close-all`) and gets 403 on actor keys such as `ticket:work` (rbac BR8). A person who holds Requester keys and IT Staff keys (Eka) gets the union (rbac BR7): reads cover own and assigned tickets, and each route needs its own key. History: the S6 gates used `ticketing:role:*` keys with `requireRole(...)` and `holdsItStaffKey`; replaced by the keys above.

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/worklist` | "Antrean Saya", paged, three tabs (ui.md → Antrean Saya: View tabs, Search, Status select, Prioritas select, Table toolbar, Pager, rows) | worker gate | 200 | 401, 403, 422 | AC1 to AC6 | planned |
| POST | `/api/app/tickets/:number/start` | Start a `new` assigned ticket (T7) (ui.md → start confirm: Mulai Proses). Writes the activity log `UPDATE` | worker gate | 200 | 401, 403, 404, 409, 413, 422 | AC10 to AC15 | planned |
| POST | `/api/app/tickets/:number/request-info` | Ask the Requester a question with up to 3 files, as `multipart/form-data` (T9) (ui.md → request info dialog: Kirim Pertanyaan). Writes the activity log `UPDATE` on a first post | worker gate | 200 | 401, 403, 404, 409, 413, 422, 502 | AC16 to AC18, AC43 | planned |
| POST | `/api/app/tickets/:number/resolve` | Resolve with a solution and up to 3 files, multipart (T12) (ui.md → resolve dialog: Tandai Selesai). Writes the activity log `UPDATE` on a first post | worker gate | 200 | 401, 403, 404, 409, 413, 422, 502 | AC19, AC20, AC24, AC44, AC66 | planned |
| POST | `/api/app/tickets/:number/reopen` | "Masih Bermasalah" with an explanation and up to 3 files, multipart (T13) (ui.md → still broken dialog: Kirim). Writes the activity log `UPDATE` on a first post | Requester gate | 200 | 401, 403, 404, 409, 413, 422, 502 | AC21 to AC23, AC25 | planned |
| POST | `/api/app/tickets/:number/close` | Close a `resolved` ticket after the grace period (T14) (ui.md → close confirm: Tutup Tiket). Writes the activity log `UPDATE` | close gate | 200 | 401, 403, 404, 409, 413, 422 | AC47 to AC55 | planned |
| GET | `/api/app/tickets/:number` | **changed.** The reader gate admits the IT Staff (scope: assignee). The answer gains `target_mark`, `first_responded_at`, `resolved_at`, `close_allowed_at`, and `solution`. `allowed_actions` gains `start`, `request_info`, `resolve`, `reopen`, `close` (ui.md → ticket detail: Page data, header actions, Key facts, Solusi) | ticket reader gate | 200 | 401, 403, 404, 422 | AC7 to AC9, AC39, AC46, AC51, AC56 to AC60 | planned (changed) |
| GET | `/api/app/tickets/:number/changes` | **changed.** The reader gate admits the IT Staff. Six new change types (ui.md → ticket detail: Riwayat) | ticket reader gate | 200 | 401, 403, 404, 422 | AC7, AC65 | planned (changed) |
| GET | `/api/app/tickets/:number/replies` | **changed S3.** The gate becomes the reader gate. An item gains `kind` (ui.md → ticket detail: Thread row) | ticket reader gate | 200 | 401, 403, 404, 422 | AC7, AC26, AC37, AC38 | planned (changed) |
| POST | `/api/app/tickets/:number/replies` | **changed S3.** The gate becomes the reader gate. The worker and the IT Admin post IT replies. The Requester posts in `new`, `in_progress`, and `waiting_requester`. A Requester post on `waiting_requester` is the answer (T10): the status becomes `in_progress` and the target moves (ui.md → ticket detail: Composer) | ticket reader gate | 201 first post, 200 replay | 401, 403, 404, 409, 413, 422, 502 | AC26 to AC36, AC42, AC67 | planned (changed) |
| POST | `/api/app/tickets/:number/attachments/:attachment_id/links` | **changed S3.** The gate becomes the reader gate, so the holders of IT keys open files (ui.md → ticket detail: Buka, Unduh) | ticket reader gate | 201 | 401, 403, 404, 413, 422, 502 | AC7, AC24 to AC26 | planned (changed) |
| GET | `/api/app/tickets` | **changed S2.** Order: `waiting_requester` first, then the S2 order. An item gains `target_mark` (ui.md → Tiket Saya) | `ticketing:ticket:read-own` | 200 | 401, 403, 422 | AC59, AC68 | planned (changed) |
| GET | `/api/app/tickets/assignments` | **changed S5.** An item gains `target_mark` and `close_allowed_at`; `allowed_actions` may hold `close` (ui.md → Penugasan Tiket) | `ticketing:ticket:read-all` | 200 | 401, 403, 422 | AC48, AC55, AC57 | planned (changed) |

Unchanged: `GET /tickets/categories` keeps its gate `ticketing:category:read` (rbac BR13). The S3 delete routes keep `ticketing:ticket:reply-own`, so a person without that key gets 403 on a delete (BR17).

Not in S6: a close without a response (T15), a priority drop (T11), an assignment time column, and any route that deletes an IT entry. Why separate routes for the three text transitions and not a `kind` on the reply post: each action has its own gate, validator row, history type, and actor. A reply post stays a reply, and the answer (T10) is a reply by its nature (FRM-IT-03 T10 "Balas").

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /tickets/worklist` | query `tab`, `search`, `status`, `priority`, `page`, `take` | `PaginatedResponse` (D10). An item names `number`, `title`, `status`, `priority`, `target_at`, `target_mark`, `requester` (`name`), `department` (`slug`, `display_name`) or null, `version`, `allowed_actions`, `close_allowed_at`, `created_at`, `updated_at` |
| `POST /tickets/:number/start` | JSON `version` | the detail of the ticket |
| `POST /tickets/:number/request-info` | parts `body`, `version`, `idempotency_key`, and `files` (0 to 3) | the detail of the ticket plus `replayed` |
| `POST /tickets/:number/resolve` | the same parts | the detail of the ticket plus `replayed` |
| `POST /tickets/:number/reopen` | the same parts | the detail of the ticket plus `replayed` |
| `POST /tickets/:number/close` | JSON `version` | the detail of the ticket |
| `GET /tickets/:number` | param `number` | the S5 detail, plus `target_mark` (`overdue`, `on_time`, or null), `first_responded_at` (or null), `resolved_at` (or null), `close_allowed_at` (or null), and `solution` (`body`, `sender` (`name`), `created_at`) or null |
| `GET /tickets/:number/replies` | as S3 | as S3, and each item names `kind` (`reply`, `question`, `solution`, `explanation`) |
| `POST /tickets/:number/replies` | as S3 | as S3, with `kind` |
| `GET /tickets` | as S2 | as S2, and each item names `target_mark` |
| `GET /tickets/assignments` | as S5 | as S5, and each item names `target_mark` and `close_allowed_at` |

- Every request schema is strict. A part or a key that the schema does not name gives 422 (AB8). `version` is required on each write. The three text transitions carry `idempotency_key`, as the S3 reply does, because they post files to the storage (S11, ADR 0014). Start and close carry no key: the version is the guard (S5 rule).
- `body` is 1 to 2000 characters after trim (BR6 to BR8). `files` follow S3: at most 3, 1 byte to 5,242,880 bytes, the kind from the bytes (BR9). The shared schema of the three text transitions is the S3 reply shape under one more name each (`ticketTextRequest(label)`), so the limits live in one place. Each schema names its dialog field in the 422 messages on `body`: request info "Pertanyaan", resolve "Solusi", reopen "Penjelasan", reply "Isi balasan" (for example "Pertanyaan wajib diisi", "Solusi maksimal 2000 karakter").
- `target_mark` is computed at the read (flow.md → Lateness mark). It is never a request field.
- `solution` is the latest entry of kind `solution` of the ticket. It is null unless the status is `resolved` or `closed` and the ticket holds a time of resolve. A ticket closed without a response has none (BR16, A4, C4).
- `close_allowed_at` is null unless the ticket has a time of resolve. The web disables "Tutup Tiket" before it. The server decides (BR21).
- Every answer is a DTO mapped from rows (H04). It never names `waiting_since`, `sender_id`, `request_hash`, or `idempotency_key`. `waiting_since` is internal: the detail text for `waiting_requester` needs no time in V1 (A6).
- The authority fields are server values: status, version, actor, sender label, kind, the four times, and the mark (S10, AB8).

## List query (worklist)

| Param | Values | Default |
|---|---|---|
| `tab` | `active`, `to_close`, or `history` | `active` |
| `search` | text, max 100 after trim. Matches the title (contains, case-insensitive) and the number, as S5 | empty |
| `status` | `active`: `new`, `in_progress`, `waiting_requester`. `to_close`: none (422 when sent). `history`: `closed`, `rejected`, `cancelled`. Another status gives 422 | all statuses of the tab |
| `priority` | `high`, `medium`, `low` | all |
| `page`, `take` | page ≥ 1; take 1 to 100 (`zQueryNumber`) | 1, 20 |

- The scope is `assignee_id` = the person of the session. No other scope exists (BR1).
- Fixed order, no `sortBy`. `active`: `target_at` ascending, then `number` ascending (user Q3). `to_close` and `history`: `updated_at` descending, then `number` descending.
- Tab statuses: `active` = `new`, `in_progress`, `waiting_requester`; `to_close` = `resolved`; `history` = `closed`, `rejected`, `cancelled` (BR1).

## Error codes

S6 adds one code: 409 `GRACE_PERIOD_ACTIVE`, for a close before `close_allowed_at`. The other codes of S2, S3, and S5 apply. Rules for their use in S6:

- A 404 means: no ticket with this number, a ticket of another person for the Requester, or a ticket not assigned to the person for the IT Staff (S05).
- 403 means a missing key (before any row read). A non-assignee with `ticket:work` gets 404 on start (rbac BR5).
- Which 409 wins: `STALE_VERSION`, then `INVALID_STATUS_TRANSITION`, then `GRACE_PERIOD_ACTIVE` (flow.md → Order of checks).
- A replay with the same key and another body or another kind gives 409 `IDEMPOTENCY_CONFLICT` (S3).
- A body over 32 KiB on a JSON route gives 413. The multipart routes use the limit of the S3 reply post (S06).

## Rate limit

No S6 route skips the global limiter (S15, S2 BR31). A worklist read costs one page of at most 100 rows (S22).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 6 endpoints: worklist, start, request-info, resolve, reopen, close. Add their request and answer schemas, the worklist query, `TICKET_WORKLIST_TABS`, `TICKET_TARGET_MARK`, `TICKET_REPLY_KIND`, 6 values of `TICKET_CHANGE_TYPE`, and the error code `GRACE_PERIOD_ACTIVE` | no (additive) | planned (`docs/plans/2026-12-16-ticket-work-close.md`) |
| 2026-12-16 | `TICKET_ACTIONS` gains `start`, `request_info`, `resolve`, `reopen`, `close` | no in effect: a member of a union. The plan greps the web narrowings (L115) | planned (`docs/plans/2026-12-16-ticket-work-close.md`) |
| 2026-12-16 | `.strict()` answers gain fields: `ResponseTicketSchema` (`target_mark`, `first_responded_at`, `resolved_at`, `close_allowed_at`, `solution`), `ResponseTicketItemSchema` (`target_mark`), `ResponseTicketAssignmentItemSchema` (`target_mark`, `close_allowed_at`), the S3 reply answers (`kind`) | no in effect: no release exists before S7, and the web of each slice changes in the same slice (L034, as S5) | planned (`docs/plans/2026-12-16-ticket-work-close.md`) |
| 2026-12-16 | Gates change: the S2 reads and the S3 thread read, thread post, and file link move to the reader gate with `ticketing:ticket:read-assigned`. A holder of `ticketing:ticket:read-own` sees no difference | no (a gate that admits one more key, with a scope) | planned (`docs/plans/2026-12-16-ticket-work-close.md`) |
| 2026-12-16 | Behavior changes: the S2 list order (BR29); the S3 reply on `in_progress` and `waiting_requester` (BR11), and its effect on `waiting_requester` (BR12) | no shape change. The S2 and S3 tests that fix the old behavior change in the same slice | planned (`docs/plans/2026-12-16-ticket-work-close.md`) |
| 2026-12-17 | The three text transitions name their dialog field in the 422 messages on `body` (Pertanyaan, Solusi, Penjelasan). Every request schema of `@ticketing/shared` gives an Indonesian message (`zChoice`, `queryPage`, `queryTake`, `querySearch`) | no: a message text change, not a shape change. `RequestTicketRequestInfoSchema`, `RequestTicketResolveSchema`, and `RequestTicketReopenSchema` stay strict with the same keys and limits | planned (`docs/plans/2026-12-17-schema-messages-id.md`) |
