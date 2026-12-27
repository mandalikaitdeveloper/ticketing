# Ticket board — API

Owner: `ARC`. After the contract lock, the source of truth is `@ticketing/shared`
(`packages/shared/src/ticket/board/board.schema.ts`, `packages/shared/src/rbac/scope.ts`) and the
route file `apps/api/src/modules/application/ticket/board/board.route.ts`. This file lists the
endpoints, the gate, and the error codes. It does not copy Zod fields. Error envelope:
`apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows:
[flow.md](flow.md). Data: [data.md](data.md).

Base path: `/api/app/tickets/:number/board`. The board route mounts on the ticket route like
`work` and `reply` (`ticketRoute.route("/", boardRoute)`). The ticket is named by its `number`;
columns and cards by their UUID `id`. Names are `snake_case`; times are ISO 8601 UTC; a card
`target_date` is a calendar date string `YYYY-MM-DD` in both directions: the request uses
`zCalendarDate` (`packages/shared/src/lib/boundary.ts:73`, as the holiday module), which refuses a
timestamp; the answer writes the stored `@db.Date` back as the same string, with no time zone step (A7).

## Gate of every endpoint

| Route group | Key guard (403 before any row read) | Row scope (404 outside it) |
|---|---|---|
| `GET /board` | `requireAnyPerm(ticket:read-all, ticket:read-assigned)` | `board` read family: all with `read-all`; PIC or helper with `read-assigned` (BR3) |
| Every write | `requireAnyPerm(ticket:work, ticket:assign)` | First the `board` read family (BR3): not covered → 404 `TICKET_NOT_FOUND`. Then the `boardEdit` family: all with `assign`; PIC or helper with `work` (BR5): not covered → 403 `BOARD_EDIT_FORBIDDEN`. So an editor always reads the board, and the write answer never reaches a person outside BR3 (AC44) |

The two families are new members of `ticketScope` in `packages/shared/src/rbac/scope.ts`. They
reuse existing keys only (Q12): no new permission key and no ERP manifest change. The `is_system`
bypass gives `read-all` and `assign` (both non-actor keys), so it reads and edits every board.

The Requester keys (`read-own`) never reach a board: a Requester without an IT key gets 403 from
the guard (AB1). No existing ticket response gains a board field (L034, BR4).

## Endpoints

| Method | Path | Purpose (consumer) | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/:number/board` | The board answer: `can_edit` and the board or `null` (ui.md → Tab Papan; Resolve dialog Alert) | 200 | 401, 403, 404, 422 | AC1, AC4–AC6, AC12, AC17, AC31–AC34, AC42, AC43 | implemented |
| POST | `/api/app/tickets/:number/board` | Create the board with the three default columns (ui.md → Buat papan). Activity log `CREATE` | 201 | 401, 403, 404, 409, 422 | AC2, AC3, AC13 | implemented |
| POST | `/api/app/tickets/:number/board/columns` | Add a column at the end (Dialog kolom → Tambah). Activity log `CREATE` | 201 | 401, 403, 404, 409, 422 | AC14–AC16 | implemented |
| PATCH | `/api/app/tickets/:number/board/columns/:column_id` | Rename a column (Dialog kolom → Simpan). Activity log `UPDATE` | 200 | 401, 403, 404, 409, 422 | AC14 | implemented |
| POST | `/api/app/tickets/:number/board/columns/:column_id/move` | Put a column at `position` (0-based) (drag; Geser ke kiri/kanan). Activity log `UPDATE` | 200 | 401, 403, 404, 409, 422 | AC22 | implemented |
| POST | `/api/app/tickets/:number/board/columns/:column_id/done` | Move the done mark to this column (Jadikan kolom selesai). Activity log `UPDATE` | 200 | 401, 403, 404, 409, 422 | AC17, AC19 | implemented |
| DELETE | `/api/app/tickets/:number/board/columns/:column_id` | Delete an empty, not-done column (ConfirmDialog hapus kolom). Activity log `DELETE` | 200 | 401, 403, 404, 409, 422 | AC18, AC20, AC21 | implemented |
| POST | `/api/app/tickets/:number/board/cards` | Add a card at the bottom of `column_id` (+ Kartu). Activity log `CREATE` | 201 | 401, 403, 404, 409, 422 | AC23–AC27 | implemented |
| PATCH | `/api/app/tickets/:number/board/cards/:card_id` | Change title, notes, target date, card assignee (Dialog Ubah kartu). Activity log `UPDATE` | 200 | 401, 403, 404, 409, 422 | AC29–AC31, AC38, AC39 | implemented |
| POST | `/api/app/tickets/:number/board/cards/:card_id/move` | Put a card in `column_id` at `position` (0-based) (drag; Dialog Pindahkan kartu). Activity log `UPDATE` | 200 | 401, 403, 404, 409, 422 | AC27, AC28 | implemented |
| DELETE | `/api/app/tickets/:number/board/cards/:card_id` | Delete a card permanently (ConfirmDialog hapus kartu). Activity log `DELETE` with the ticket number and the card title | 200 | 401, 403, 404, 409, 422 | AC38, AC40 | implemented |

Every write answers the whole board answer (same shape as `GET`), so the client replaces its cache
with one object and sees the last-write-wins result of other editors (BR22). No write takes a
`version` (Q15). No endpoint deletes a board (BR25). No write has an idempotency key: a repeated
create gets 409 `BOARD_EXISTS`; a repeated card create makes a second card (accepted: the user can
delete it; no business harm; SOP decisions S11).

The `:number` param is a positive integer within the Postgres `int` range (`assertTicketNumber`);
`:column_id` and `:card_id` are UUIDs (`validate("param", ...)`).

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /board` | param `number` | `can_edit` (boolean: `boardEdit` covers the viewer AND the window of BR6 is open), `board`: `null` or `{ created_at, progress: { done, total }, columns: [ { id, name, position, is_done, cards: [ { id, title, notes, target_date, is_late, position, assignee: { id, name, is_member } or null, created_by: { id, name }, updated_by: { id, name }, created_at, updated_at } ] } ] }`. Columns by `position`; cards by `position` |
| `POST /board` | none (strict empty object) | the board answer |
| `POST /board/columns` | `name` | the board answer |
| `PATCH /board/columns/:column_id` | `name` | the board answer |
| `POST /board/columns/:column_id/move` | `position` (int 0..9; a value past the end puts the column last) | the board answer |
| `POST /board/columns/:column_id/done` | none (strict empty object) | the board answer |
| `DELETE /board/columns/:column_id` | none | the board answer |
| `POST /board/cards` | `column_id`, `title` | the board answer |
| `PATCH /board/cards/:card_id` | at least one of `title`, `notes`, `target_date` (nullable), `assignee_id` (nullable) | the board answer |
| `POST /board/cards/:card_id/move` | `column_id`, `position` (int 0..199; past the end = last) | the board answer |
| `DELETE /board/cards/:card_id` | none | the board answer |

Every request schema is `.strict()`: a server field (`created_by_id`, `is_done` on a card,
`ticket_number`, `id`) gives 422 (AB11). Text fields trim before the length check; `notes` may be
empty.

## Error codes

| HTTP | Code | When | Rule |
|---|---|---|---|
| 403 | (guard) | No key of the route group | BR3, BR5 |
| 403 | `BOARD_EDIT_FORBIDDEN` | The person reads the board but is not an editor | BR5 |
| 404 | `TICKET_NOT_FOUND` | Ticket missing or out of the read scope (same answer, OWASP API1) | BR3 |
| 404 | `BOARD_NOT_FOUND` | A write other than create on a ticket without a board | BR1 |
| 404 | `BOARD_COLUMN_NOT_FOUND` | `:column_id` or `column_id` not on this board | BR14, AB3 |
| 404 | `BOARD_CARD_NOT_FOUND` | `:card_id` not on this board | AB3 |
| 409 | `BOARD_EXISTS` | Create on a ticket that has a board | BR2 |
| 409 | `BOARD_READ_ONLY` | The ticket has no PIC, or its status is not `new`, `in_progress`, `waiting_requester` | BR6 |
| 409 | `BOARD_COLUMN_LIMIT` | An eleventh column | BR8 |
| 409 | `BOARD_COLUMN_NAME_TAKEN` | Another column of the board has the same name without case | BR7 |
| 409 | `BOARD_COLUMN_NOT_EMPTY` | Delete of a column that holds a card | BR10 |
| 409 | `BOARD_DONE_COLUMN` | Delete of the done column | BR9 |
| 409 | `BOARD_CARD_LIMIT` | A card beyond 200 | BR13 |
| 422 | `VALIDATION_ERROR` | Schema failure | BR7, BR12 |
| 422 | `BOARD_CARD_ASSIGNEE_INVALID` | `assignee_id` is set to a person who is not the PIC or a helper now, and differs from the stored one | BR15 |

When two codes apply, the first in this order wins (flow.md → Write sequence): 403 guard → 404
`TICKET_NOT_FOUND` → 403 `BOARD_EDIT_FORBIDDEN` → 409 `BOARD_READ_ONLY` → 404 `BOARD_NOT_FOUND` or
409 `BOARD_EXISTS` → 404 column or card → 409 `BOARD_DONE_COLUMN` → 409 `BOARD_COLUMN_NOT_EMPTY` →
409 `BOARD_COLUMN_LIMIT` or `BOARD_CARD_LIMIT` → 409 `BOARD_COLUMN_NAME_TAKEN` → 422
`BOARD_CARD_ASSIGNEE_INVALID`. Examples: a create on a `resolved` ticket with a board gives
`BOARD_READ_ONLY`; a delete of the done column that holds cards gives `BOARD_DONE_COLUMN`; an eleventh column with a
name already in use gives `BOARD_COLUMN_LIMIT`. The
schema 422 comes from `validate` before the service. The plan holds the per-endpoint
error table and the test list (L062).

## Activity log

Every write calls `logActivity` after the service succeeds (R002, S02), as every other ticket
handler does (`ticket.controller.ts:60-135`): action `CREATE`, `UPDATE`, or
`DELETE`; text `Papan TKT-<n>: <change>`, for example `Papan TKT-12: hapus kartu "Siapkan server"`,
cut to 255 characters. The row stores the actor email (`LoggingActivity.email`). The log is the only
audit of the board (BR21, Q11). It is an admin audit screen behind `activity-log:read` with no ticket
scope; the card title in a delete row is the user's choice (Q17, BR4 exception).

## Compatibility (H06)

Additive only: new routes, new shared schemas, two new `ticketScope` families. No existing request
or response schema changes; the ticket detail and list answers stay as they are (L034).
