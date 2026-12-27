# Ticket board — Flows

Owner: `ARC`. Rules: [README](README.md). Endpoints: [api.md](api.md). Data: [data.md](data.md).
Base flows: [`../flow.md`](../flow.md), [`../assignment/flow.md`](../assignment/flow.md) → Lock,
then read helpers.

The board has no status. Its write window follows the ticket (BR6). A board write never changes the
ticket, and a ticket action never changes the board (BR20).

## Placement

- Backend: `apps/api/src/modules/application/ticket/board/board.{schema,service,controller,route}.ts`,
  mounted on the ticket route like `work` and `reply`. The service imports the scope helpers of
  `../ticket.service.js` (`assertTicketNumber`, `requirePerson`, `ticketNotFound`, `TX_OPTIONS`)
  as `work` does; no other feature service.
- Contract: `packages/shared/src/ticket/board/board.schema.ts` (request, param, answer schemas,
  error code constants) and two new families in `packages/shared/src/rbac/scope.ts`.
- Frontend: `apps/web/src/features/ticket/board/` (service, queries, hooks, components); the tab
  joins `ticket-detail-page.tsx` and `ticket-section-nav.tsx`; the `Alert` joins `resolve-dialog.tsx`.

## Access families

`ticketScope(keys)` gains two families (pure, shared):

| Family | `all` | `team` (PIC or helper) | `own` |
|---|---|---|---|
| `board` (read) | `ticket:read-all` | `ticket:read-assigned` | never |
| `boardEdit` | `ticket:assign` | `ticket:work` | never |

`scopeCovers` decides each family on the locked ticket row and its helper ids (ADR 0025 decision 3).

## Read sequence (`GET /board`)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as Postgres
    C->>A: GET /tickets/:number/board
    A->>A: authenticate; requireAnyPerm(read-all, read-assigned) else 403
    A->>DB: ticket (number, status, assignee_id) + helper ids
    A->>A: board family covers? else 404 TICKET_NOT_FOUND
    A->>DB: board + columns + cards + persons (3 queries, no N+1)
    A->>A: can_edit = boardEdit covers AND window open; is_late, is_member, progress
    A-->>C: 200 { can_edit, board | null }
```

The read runs in one read-only transaction with
`isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead` (Prisma `$transaction` option). Every query of the read (ticket, helpers, board, columns, cards) sees one
snapshot, taken at the first query. So the scope, the window, the membership marks, the columns, and
the cards always come from one state, and `progress` never mixes two states (DESIGN review r1 F3).
A helper removed after the snapshot still gets this one answer; the next request gives 404. The read
takes no row lock. It loads the columns and cards of one board in one query each, with the person
names joined (D09, no N+1). `is_late`, `is_member`, and `progress` are computed in the
service, not stored.

- `is_member` = `assignee_id` is the ticket's `assignee_id` or in its helper ids (BR16).
- `is_late` = `target_date` is set AND the card's column is not done AND `target_date` < today in
  Asia/Jakarta, where today = the date part of `businessNow()` in `Asia/Jakarta` (BR17). It uses
  `businessNow()`, so the test clock of the automation module moves it too.
- `progress` = `{ done: cards in the done column, total: all cards }` (BR18).

## Write sequence (every write)

One transaction (`TX_OPTIONS`), in this order:

1. Route: `authenticate`; `requireAnyPerm(ticket:work, ticket:assign)` → 403; `validate` param and
   body → 422.
2. `assertTicketNumber`; `requirePerson(sub)`.
3. Lock the ticket row: `SELECT number, status, assignee_id, requester_id FROM tickets WHERE number = $1 FOR SHARE`.
   Missing → 404 `TICKET_NOT_FOUND`.
4. Read the helper ids in a separate query (assignment flow.md → Lock, then read helpers).
5. `board` (read) covers → go on; else 404 `TICKET_NOT_FOUND` (BR3). Then `boardEdit` covers → go
   on; else 403 `BOARD_EDIT_FORBIDDEN` (BR5). An editor therefore always reads the board (AC44).
6. Window: `assignee_id` not null AND status in `new`, `in_progress`, `waiting_requester` → go on;
   else 409 `BOARD_READ_ONLY` (BR6).
7. Lock the board row: `SELECT ticket_number FROM ticket_boards WHERE ticket_number = $1 FOR UPDATE`.
   Missing → 404 `BOARD_NOT_FOUND` (create: missing is the normal case; it inserts instead and maps
   P2002 to 409 `BOARD_EXISTS`).
8. Entity checks of the endpoint (column or card by `id` AND `ticket_number` → 404; limits, name,
   done, empty, assignee → 409 or 422 per api.md → Error codes).
9. Write. Renumber positions when the order changed (below).
10. Read the board answer inside the transaction, then commit.
11. After the commit, in the controller: `logActivity` (R002, S02). No notification (BR24). No `ticket_changes` row.

### Lock order

`tickets` (`FOR SHARE`) → `ticket_helpers` (read, no lock) → `ticket_boards` (`FOR UPDATE`). Every
board write takes them in this order. No ticket writer locks a board row, so no cycle exists (L061,
D14).

`FOR SHARE` on the ticket lets parallel board writes on one ticket proceed to the board lock, where
they run one at a time. A ticket action (`FOR UPDATE`: resolve, reassign, helper change) waits for
the open board transactions of that ticket and the reverse. So a helper removed by a reassign that
commits first is refused at step 5, and a resolve that commits first closes the window at step 6
(AB9).

### Why one board lock with no version

The user chose last write wins (Q15). The board lock is not a version check: it only serializes the
writes of one board so that each one reads a current count and current positions. This keeps
BR2, BR8, BR9, BR10, BR13, and BR15 true under parallel requests (BR22, AB5–AB7). Two title edits
both succeed; the later commit is the stored value (AC39).

## Create (`POST /board`)

Inside the transaction after step 6: insert `ticket_boards`, then three columns `Belum mulai` (0),
`Dikerjakan` (1), `Selesai` (2, `is_done = true`). A parallel second create hits the PK: P2002 → 409
`BOARD_EXISTS` (AC3).

## Order

Positions are 0-based and contiguous after each write of one board. A requested `position` is the
index in the final list, after the moved item left its old place.

- Add a column: `position = count` (BR8 checked first).
- Add a card: `position = count of cards in the column` (bottom, A2).
- Move a column to `p`: read the ordered list, remove the column, clamp `p` to `0..length`, insert it
  at `p`. The final list sets `position = index` for every column.
- Move a card to `(column, p)`, same column: remove the card from the list, clamp `p`, insert; one
  final list. Other column: the source list without the card, and the target list with the card
  inserted at the clamped `p`; two final lists.
- Delete a column or a card: the final list is the rest of its list.

Write each final list with one tagged `UPDATE ... FROM (VALUES ...)` per list that sets `position`
(and `column_id` for the moved card); no `await` in a loop (D09); `Prisma.sql` + `Prisma.join`, no
`$queryRawUnsafe`. Raw SQL skips Prisma `@updatedAt`, so the moved card gets
`updated_at = statement_timestamp() AT TIME ZONE 'UTC'` and `updated_by_id = <actor>` in the same statement (BR21). The statement time, not `now()`, keeps the order of a write that waited for the board lock behind the write that finished first. A card or column
whose position changed only because another item moved keeps its `updated_at` and `updated_by_id`.
A column move sets `updated_at` on the moved column only. A list holds at most 10 columns or 200
cards, so each statement is bounded.

## Done mark (`POST /columns/:column_id/done`)

Inside the lock: when the target is already done, return the board (no change, no log row). Else
`UPDATE ... SET is_done = false WHERE ticket_number = $1 AND is_done`, then
`UPDATE ... SET is_done = true WHERE id = $2 AND ticket_number = $1`. The partial unique index
`ticket_board_columns_one_done` refuses any second done column (AB7).

## Card assignee check (BR15)

When the request sets `assignee_id` to a value other than the stored one: the value must be the
locked ticket's `assignee_id` or one of the helper ids read in step 4, else 422
`BOARD_CARD_ASSIGNEE_INVALID`. `null` clears it. A request that sends the stored value passes, even
when that person left the ticket (BR16).

## Assignment and lifecycle effects

- Reassign and helper changes (assignment BR40, BR41) do not touch cards. The read marks a card
  assignee who left (`is_member` false).
- Resolve, close, reject, cancel, close without response: the board becomes read only through step 6.
  A reopen ("Masih bermasalah", work BR8) makes the ticket `in_progress` again, so the board is
  editable again.
- The resolve dialog of the PIC reads `GET /board` and shows `progress.total - progress.done` when
  above 0 (BR19). The resolve endpoint (work) does not read the board.

## Requester isolation (BR4)

The Requester has neither `read-all` nor `read-assigned`, so the guard refuses every board route.
No ticket read (`GET /tickets`, `/:number`, `/changes`, the thread), no notification, and no
history row contains board data, and `tickets.updated_at` does not move on a board write (BR20,
AB10).
