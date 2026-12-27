# QA: ticket-kanban

Date: 2026-12-28 · Branch: `feature/ticket-kanban` · Plan: [2026-12-25-ticket-kanban](../plans/2026-12-25-ticket-kanban.md)
Modules: [ticket/board](../modules/ticket/board/README.md); the resolve dialog delta of [ticket/work](../modules/ticket/work/ui.md)
Head commit: `b59182a6`, the code head that this report checks. The report commit and the review records come after it · Team mode: team · QA holder: Mikael Aditya N
Result: PASS (QA final review r3 APPROVED; Q3 and Q4 wait for the user decision at the end stop) · Sign-off: pending (the user, at the end stop)

## Environment

- API: `127.0.0.1:4000` and worker (worktree `ticket-kanban`, dummy `S3_*` values, no upload in any case) · Web: `localhost:4001` (Vite from the same worktree at the code head) · Database: `ticketing_ticket_kanban` (the development database of this worktree; never production), Redis port 6380 DB 0
- Accounts per role (sessions minted with `startSession` in `/tmp/kanban-e2e/mint.ts`; no password, no ERP login):
  - PIC → `e2e-budi` (Budi PIC, IT Staff preset)
  - Helper → `e2e-sari` (Sari Pendamping, IT Staff preset); without `ticket:work` → session `sariNoWork` (only `ticket:read-assigned`)
  - IT Staff off the ticket → `e2e-dodi` (Dodi Luar Tiket, IT Staff preset)
  - IT Admin → `e2e-andi` (Andi IT Admin, IT Admin preset)
  - Read-only IT Admin → `e2e-viewer` (Vera Hanya Baca, only `ticket:read-all`)
  - Requester → `e2e-rina` (Rina Requester, Requester preset)
  - Requester with `ticket:assign` → `e2e-ana`; PIC without `ticket:read-assigned` → session `budiNoRead` (only `ticket:work`)
- Tickets: written by `/tmp/kanban-e2e/seed.ts` and `seed2.ts` with the API test fixtures (`insertTicket`, `addHelpers`): active, resolve, closed, new without PIC, `waiting_requester`, resolved, big, helper drop, own ticket of Ana, cancelled. Final run on tickets 31 to 46; the QA final review cases use tickets 66 to 76 from `seed3.ts` to `seed9.ts` (their status set with SQL as a precondition for AC12). AC42 sets ticket 32 to `closed` with SQL as its precondition, because a resolved ticket closes only after `close_allowed_at`
- Tools: Chrome 159 through Playwright core 1.67 (`/tmp/kanban-e2e/e2e.mjs`, `rerun.mjs`), `fetch` with a Bearer access token for the API cases, `psql` read queries for the database facts (orphan cards, notifications, activity log)
- Evidence folder: `/tmp/kanban-e2e/` (`e2e.log`, `results.json`, screenshots in `shots/`). Scratch, not committed
- Machine load: the load average was 23 to 29 (other sessions). One card create of the first runs answered 500 after 33 s (the 30 s transaction bound of `TX_OPTIONS`); see Q3

## Black box

Final run: `e2e.mjs` on tickets 31 to 46, then `rerun.mjs` for AC26 and AC42. QA final review r1 added `rerun2.mjs` (tickets 66 to 71: AC6, AC12, AC32 to AC34, AC44, 401) and `rerun3.mjs` (ticket 72: AC39); QA final review r2 added `rerun4.mjs` (ticket 76: AC39 with the lock chain; ticket 68: AC6 and AC33 answer status; 401 on 11 routes). Every case ran against the running app, not against the test suite.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | Budi opens the ticket, tab Papan, no board | "Belum ada papan untuk tiket ini." and "Buat papan"; no column | text and button shown; 0 column menus | PASS | `shots/ac1-no-board.png` |
| BB2 | AC2 | main | Budi presses "Buat papan" | Belum mulai, Dikerjakan, Selesai; Selesai is the done column | answer `Belum mulai,Dikerjakan,Selesai*`; one check icon "Kolom selesai" | PASS | `shots/ac2-created.png` |
| BB3 | AC3 | race | Budi and Sari create in parallel; Sari repeats | one 201, one 409; 1 board | `201,409`; repeat 409 `BOARD_EXISTS`; `ticket_boards` count 1 | PASS | `e2e.log` AC3 |
| BB4 | AC4 | permission | GET board as Andi, Budi, Sari | 200 with the board for each | 200 board ×3 | PASS | `e2e.log` AC4 |
| BB5 | AC5 | permission | GET board as Dodi; GET of ticket 999999 | 404, the same code as a missing ticket | 404 `TICKET_NOT_FOUND` for both | PASS | `e2e.log` AC5 |
| BB6 | AC6 | permission | Board of ticket 68 with 5 cards (2 done, 1 late). Rina opens the ticket in the browser; reads the detail, history, list, and notifications through the API; GETs the board | no Papan tab; no board field, card title, count, or mark in any answer or on screen; 403 | 0 Papan tabs; the four answers are 200 with a `data` field (the detail is ticket 68, the list holds ticket 68; for the history and the notifications only the field is checked); the pattern `"board"`, `"cards"`, `"can_edit"`, `"progress"`, `"is_late"`, "Kartu A"–"Kartu E", "kartu selesai", "Lewat target", "dari 5" matches none of them and not the screen; direct GET 403 `FORBIDDEN`. First run on ticket 31: same result | PASS | `rerun4c.log` AC6 answers; `rerun2.log` AC6; `shots/ac6-requester-fixture.png`, `shots/ac6-requester.png` |
| BB7 | AC7 | permission | Andi (read-all + assign, not on the ticket) adds a card | 201 | 201 | PASS | `e2e.log` AC7 |
| BB8 | AC8 | permission | Vera (read-all only) adds a card | 403, count unchanged | 403 (guard), cards 7→7 | PASS | `e2e.log` AC8 |
| BB9 | AC9 | permission | Dodi (work, off the ticket) adds a card | 404, count unchanged | 404 `TICKET_NOT_FOUND`, cards 7→7 | PASS | `e2e.log` AC9 |
| BB10 | AC10 | permission | Sari without `ticket:work` moves a card | 403 | 403 (guard) | PASS | `e2e.log` AC10 |
| BB11 | AC11 | main | Budi creates a board and adds a card on a `waiting_requester` ticket | both succeed | 201, 201 | PASS | `e2e.log` AC11 |
| BB12 | AC12 | state | (1) Rejected ticket 66 and closed ticket 67, each with a board of 3 cards made while the ticket was active, then the status set with SQL (precondition): Budi adds, edits, moves, deletes a card; Andi renames, adds, moves, deletes a column; Budi opens the board. (2) Resolved ticket 31 (`e2e.mjs`): Budi adds a card, Andi renames a column; Budi opens the board. (3) Create on resolved, closed, cancelled (`e2e.mjs`) and rejected ticket 71 (Budi and Andi), without a board | 409 `BOARD_READ_ONLY` each; nothing changes; read-only Alert, no edit controls | (1) 8 of 8 writes 409 `BOARD_READ_ONLY` on each ticket; the API answer (column names, positions, card fields, `updated_at`) and the card rows in the database are the same before and after; `can_edit` false; Alert 1; 0 "+ Kartu", 0 column menus, 0 add-column buttons. (2) 2 of 2 writes 409; the card count stays 3 (the count only; the full before-and-after check is (1)); Alert shown; 0 "+ Kartu". (3) 409 `BOARD_READ_ONLY` each; boards on ticket 71 0→0 | PASS | `rerun2.log` AC12; `shots/ac12-rejected.png`, `shots/ac12-closed.png`, `shots/ac12-read-only.png`; `e2e.log` AC12 |
| BB13 | AC13 | state | Andi creates a board on a `new` ticket without PIC | 409 | 409 `BOARD_READ_ONLY` | PASS | `e2e.log` AC13 |
| BB14 | AC14 | negative | Add column "dikerjakan " then "Uji coba" | 409, then 201 | 409 `BOARD_COLUMN_NAME_TAKEN`; 201 | PASS | `e2e.log` AC14 |
| BB15 | AC15 | boundary | Add column "   " and a 41-character name | 422 both | 422, 422 | PASS | `e2e.log` AC15 |
| BB16 | AC16 | race, boundary | Fill to 9 columns; two parallel adds; an eleventh | one 201, one 409; 10 columns; 409 | `201, 409`; eleventh 409 `BOARD_COLUMN_LIMIT`; 10 columns | PASS | `e2e.log` AC16 |
| BB17 | AC17 | main | Move the done mark to "Uji coba" | only "Uji coba" is done | `["Uji coba"]` | PASS | `e2e.log` AC17 |
| BB18 | AC18 | negative | Delete the done column Selesai | 409, column stays | 409 `BOARD_DONE_COLUMN`; stays | PASS | `e2e.log` AC18 |
| BB19 | AC19 | race | Budi and Sari move the done mark to two columns in parallel | exactly one done column | 200, 200; 1 done column | PASS | `e2e.log` AC19 |
| BB20 | AC20 | negative | Delete a column with one card; move the card; delete again | 409, then 200 and gone | 409 `BOARD_COLUMN_NOT_EMPTY`; 200; gone | PASS | `e2e.log` AC20 |
| BB21 | AC21 | race | Budi deletes an empty column while Sari moves a card into it | one side fails; no card without a column | delete 200, move 404 `BOARD_COLUMN_NOT_FOUND`; orphan cards 0 (an earlier run took the other order: 409 and 200) | PASS | `e2e.log` AC21 |
| BB22 | AC22 | main | Put Selesai first | Selesai, Belum mulai, Dikerjakan; Selesai stays done | `Selesai*,Belum mulai,Dikerjakan,Uji coba` | PASS | `e2e.log` AC22 |
| BB23 | AC23 | main | Budi adds "Siapkan server staging" with "+ Kartu" in the browser | empty notes, no target, no assignee | in Belum mulai, notes "", target null, assignee null | PASS | `e2e.log` AC23 |
| BB24 | AC24 | boundary | Blank title, 121-character title, notes 2001 then 2000 | 422, 422, 422 (notes kept), 200 | 422, 422, 422 (kept), 200; card count unchanged | PASS | `e2e.log` AC24 |
| BB25 | AC25 | abuse | Budi adds `<script>alert(1)</script>` in the browser and reloads | shown as text, no script runs | text shown after reload; 0 browser dialogs | PASS | `shots/ac25-xss.png` |
| BB26 | AC26 | race, boundary | 199 cards (each create checked 201); two parallel adds; one more | one 201, one 409; 200 cards; 409 | start 199; `201, 409`; one more 409 `BOARD_CARD_LIMIT`; 200 cards | PASS | `rerun.mjs` AC26 |
| BB27 | AC27 | main | A, B in Belum mulai, D, E in Dikerjakan; add C; move C to Dikerjakan position 0 | A,B,C; then C,D,E and A,B | `A,B,C`; `C,D,E`, `A,B` | PASS | `e2e.log` AC27 |
| BB28 | AC28 | abuse | Move card A to a column of another ticket's board | 404, A stays | 404 `BOARD_COLUMN_NOT_FOUND`; A stays | PASS | `e2e.log` AC28 |
| BB29 | AC29 | main | Set the card assignee of A to Sari | A shows Sari | 200; "Sari Pendamping" | PASS | `e2e.log` AC29 |
| BB30 | AC30 | negative | Set the card assignee of A to Dodi | 422, A keeps Sari | 422 `BOARD_CARD_ASSIGNEE_INVALID`; keeps Sari | PASS | `e2e.log` AC30 |
| BB31 | AC31 | state | Andi removes Sari as helper (`change-priority`, `helper_ids: []`); Budi opens the board; title edit keeping Sari | card keeps Sari with "Bukan anggota tiket lagi"; edit passes | 200; `is_member` false; mark on screen; edit 200 | PASS | `shots/ac31-not-member.png` |
| BB32 | AC32 | boundary | Ticket 68, run date 2026-12-28 (Asia/Jakarta). The AC dates (24 and 25 December against the day of 25 December) move to the run date with the same offsets: card A in "Dikerjakan" with target 2026-12-27 (yesterday), card B in "Dikerjakan" with target 2026-12-28 (today) | A late, B not | A: `is_late` true and "Lewat target" inside its card; B: `is_late` false and no mark | PASS | `rerun2.log` AC32; `shots/ac32-ac34-fixture.png` |
| BB33 | AC33 | state | Ticket 68: card C in the done column with target 2026-12-27 (yesterday); bell of Budi; Dasbor IT late list of Andi | no mark on screen; nothing in the bell or the dashboard | C: `is_late` false and no mark inside its card (1 mark on the whole board, the mark of A); `/notifications` 200 and `/tickets/dashboard/late` 200 with a `data` field, neither holds "Kartu C" (the dashboard list shape is not compared before and after) | PASS | `rerun2.log` AC33; `rerun4.log` AC33 answers; `shots/ac32-ac34-fixture.png` |
| BB34 | AC34 | main, boundary | The AC fixture on ticket 68: 5 cards, 2 in the done column; then a new board without cards (ticket of `e2e.mjs`) | "2 dari 5 kartu selesai"; 0 of 0 | API progress 2 of 5 and "2 dari 5 kartu selesai" on screen; new board 0 of 0 | PASS | `rerun2.log` AC34; `shots/ac32-ac34-fixture.png`; `e2e.log` AC34 |
| BB35 | AC35 | main | 3 cards outside the done column; Budi opens "Tandai Selesai", writes a solution, submits | warning with 3; resolve succeeds | "3 kartu di papan belum selesai. Tiket tetap bisa ditandai selesai."; status `resolved` | PASS | `shots/ac35-resolve-warning.png` |
| BB36 | AC36 | main | "Tandai Selesai" on a ticket without a board, and on a ticket with all cards done | no warning | 0 warnings in both | PASS | `shots/ac36-no-warning.png` |
| BB37 | AC37 | integrity | Version, `updated_at`, and history rows of the active ticket before and after all board writes; resolve with the first version | unchanged; resolve 200 | version 4→4; `updated_at` same; history rows 1→1; resolve with version 4 → 200 | PASS | `e2e.log` AC37 |
| BB38 | AC38 | audit | Budi deletes "Siapkan server staging"; read `logging_activities` | `DELETE` row with the email of Budi, the ticket number, and the title; creator and last editor kept | `budi@e2e.invalid` · `DELETE` · `Papan TKT-31: hapus kartu "Siapkan server staging"`; creator Budi, last editor Sari (BB39) | PASS | `e2e.log` AC38, AC39 |
| BB39 | AC39 | race | Ticket 76: `psql` holds the board row `FOR UPDATE`; Budi sends a title change; then Sari sends one; `psql` commits | Budi waits on the holder, Sari waits behind Budi; both 200; A holds the title of Sari | `pg_blocking_pids`: Budi (pid 54933) blocked by the holder (55084); Sari (54931) blocked by Budi; both wait on `SELECT ticket_number FROM ticket_boards WHERE ticket_number = $1 FOR UPDATE`; after the release Budi 200, Sari 200; title "Judul Sari", last editor Sari. Same order as `board-race.service.test.ts` `raceInOrder` | PASS | `rerun4d.log` AC39 |
| BB40 | AC40 | main | Budi opens Hapus on a card, presses Batal, then Hapus again and confirms | cancel keeps it; confirm deletes it | kept; deleted; toast "Kartu dihapus." | PASS | `shots/ac40-confirm.png` |
| BB41 | AC41 | integrity | Count `notifications` before and after a card add and an assignee change | unchanged | 2→2 | PASS | `e2e.log` AC41 |
| BB42 | AC42 | state | Closed ticket with a board: GET, add a card, open in the browser | board loads read only with every card; write 409 | 200, `can_edit` false, 3 cards; add 409 `BOARD_READ_ONLY`; Alert and all 3 cards on screen | PASS | `rerun.mjs` AC42; `shots/ac42-closed.png` |
| BB43 | AC43 | load | Andi GETs the board with 10 columns and 200 cards | one ordered answer | 10 columns, 200 cards, positions in order, 14 ms | PASS | `e2e.log` AC43 |
| BB44 | AC44 | permission | Ana (read-own + assign) creates a board and adds a card on her own ticket 70; Budi with only `ticket:work` adds a card on ticket 68 | 404 each; nothing changes | 404 `TICKET_NOT_FOUND` ×3; boards on ticket 70 0→0; the card rows of ticket 68 are the same before and after | PASS | `rerun2.log` AC44 |
| BB45 | - | visual | Andi opens the full board at 390 px | columns scroll inside the tab | board of 10 columns and 200 cards shown | PASS | `shots/visual-390-big.png` |
| BB46 | - | session | All 11 board routes of the running API (`board.route.ts`) without a token | 401 | 401 on all 11, `POST /board/columns/:column_id/done` included | PASS | `rerun4.log` 401 |

## White box

Code at `b59182a6`. Service: `apps/api/src/modules/application/ticket/board/board.service.ts` (`svc`). Tests: `apps/api/src/test/ticket/board/` and `apps/web/src/test/ticket/`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `svc:99` `getBoard`, `svc:272` `createBoard` | no board → `board: null`; create once | `board-read.service.test.ts` → "AC1: a ticket without a board answers `board` null…" | PASS | |
| WB2 | BR2 | `svc:272` | three default columns; second create → 409 `BOARD_EXISTS` | `board-write.service.test.ts` → "AC2…", "AC3: a second create gets 409 BOARD_EXISTS…"; `board-race.service.test.ts` (parallel create) | PASS | |
| WB3 | BR3 | `svc:99`–`107`, `packages/shared/src/rbac/scope.ts:45` (`board` family) | `board` family covers → read; else 404 as a missing ticket | `board-read.service.test.ts` → "AC5, AB2…"; `board.route.test.ts` → "GET /board (AC1, AC4, AC12, AC42, AC43)" | PASS | |
| WB4 | BR4 | `board.route.ts:30` guard without `read-own`; no board field in ticket answers | Requester → 403; no trace in detail, history, list, bell | `board.route.test.ts` → "AC6, AB1…", "the Requester sees no trace of the board (AC6, AB1, AB10, BR4, BR20, AC33)" | PASS | |
| WB5 | BR5 | `svc:155` `lockBoard`, `svc:162` | read family first (404), then `boardEdit` (403 `BOARD_EDIT_FORBIDDEN`) | `board-write.service.test.ts` → "access of a write (BR3, BR5, AC7 to AC10, AC44, AB12)" | PASS | |
| WB6 | BR6 | `svc:31` `windowOpen`, checked at `svc:45` (read) and `svc:163` (write) | PIC and status `new`, `in_progress`, `waiting_requester` → open; else 409 `BOARD_READ_ONLY` | `board-read.service.test.ts` → "AC11…", "AC12, AC42: the status %s loads the board…"; `board-write.service.test.ts` → "AC12: a cancelled ticket…" | PASS | |
| WB7 | BR7 | `svc:291` `addColumn`, `svc:311` `renameColumn`; index `ticket_board_columns_name_ci` | same name without case → 409; length and control characters → 422 | `board-write.service.test.ts` → "AC14…"; `board.route.test.ts` → "AC15…"; migration → "ticket_board_columns_name_ci (BR7)" | PASS | |
| WB8 | BR8 | `svc:297` | 10 columns → 409 `BOARD_COLUMN_LIMIT` under the board lock | `board-write.service.test.ts` → "AC16…"; `board-race.service.test.ts` (parallel adds) | PASS | |
| WB9 | BR9 | `svc:335`–`371`, `svc:378`; index `ticket_board_columns_one_done` | done mark moves in one change; done column delete → 409 | `board-write.service.test.ts` → "AC18…"; `board-race.service.test.ts` → "AC19, AB7…"; migration → "ticket_board_columns_one_done (BR9, AB7)" | PASS | |
| WB10 | BR10 | `svc:379` | column with a card → 409 `BOARD_COLUMN_NOT_EMPTY`; empty → delete | `board-write.service.test.ts` → "AC20…"; `board-race.service.test.ts` → "AC21, AB6…"; migration → "RESTRICT keys (BR10, BR25)" | PASS | |
| WB11 | BR11 | `svc:335` `moveColumn` | any position, clamped; done column anywhere | `board-write.service.test.ts` → "AC22…" | PASS | |
| WB12 | BR12 | `svc:390` `addCard`, `svc:415` `updateCard`; `board.schema.ts` limits | title 1–120, notes 0–2000, calendar date | `board-write.service.test.ts` → "AC23…"; `board.route.test.ts` → "AC24…" | PASS | |
| WB13 | BR13 | `svc:397` | 200 cards → 409 `BOARD_CARD_LIMIT` | `board-write.service.test.ts` → "AC26…"; `board-race.service.test.ts` (AB5) | PASS | |
| WB14 | BR14 | `svc:390`, `svc:452` `moveCard` | new card last; move to any column of the same board; foreign column → 404 | `board-write.service.test.ts` → "AC27…", "AC28, AB3…"; migration → "composite foreign key of a card (AB3)" | PASS | |
| WB15 | BR15 | `svc:431` | new assignee not PIC or helper → 422; the stored one may stay | `board-write.service.test.ts` → "AC29…", "AC30, AB4…" | PASS | |
| WB16 | BR16 | `svc:44` `readBoardAnswer` (`is_member`); `apps/web/src/features/ticket/board/components/board-card.tsx:44` (mark) | ticket change never edits a card; mark when not a member | `board-write.service.test.ts` → "AC31 write part…"; web `board-tab.test.tsx` (mark) | PASS | |
| WB17 | BR17 | `svc:74` | late only with a date, outside the done column, before today in Asia/Jakarta | `board-read.service.test.ts` → "AC32: a card dated 2026-12-24 in Dikerjakan is late…" | PASS | |
| WB18 | BR18 | `svc:88` | done count and total; 0 of 0 | `board-read.service.test.ts` → "AC34: 5 cards with 2 in the done column read 2 of 5…" | PASS | |
| WB19 | BR19 | `apps/web/src/features/ticket/work/components/resolve-dialog.tsx:13`–`19`; `use.board.ts` `readFailed` | count only from a GET of this opening; no block | web `resolve-dialog-board.test.tsx` → "shows the count above the solution field and still resolves (AC35)", "shows no Alert after a failed read…" | PASS | |
| WB20 | BR20 | `svc` writes touch only `ticket_board*` tables (`svc:155` lock reads the ticket `FOR SHARE`) | no history row, no version or `updated_at` change | `board-write.service.test.ts` → "a board write never touches the ticket (BR20, BR24, AC37, AC41)" | PASS | |
| WB21 | BR21 | `board.controller.ts:31`–`100` `logActivity` after commit (card delete at 100); `svc` `updated_by_id` | log with actor, ticket number, title; creator and last editor | `board-write.service.test.ts` → "AC38: a card keeps its creator…"; `board.route.test.ts:835` "AC38: a card delete row…", `:875` "Q18: a failed log insert…" | PASS | Log is best effort (Q18) |
| WB22 | BR22 | `svc:415`, `svc:452` (no version field); web `use.board.ts` queue scope `board-<number>` | last write wins; caps hold under races | `board-race.service.test.ts` → "AC39…"; web `use.board-queue.test.tsx` | PASS | |
| WB23 | BR23 | `svc:477` `deleteCard`; web `delete-dialog.tsx` | permanent delete after a confirmation | web `board-tab.test.tsx` → "cancels a card delete, then confirms it and the card is gone" | PASS | |
| WB24 | BR24 | no notification call in `svc` | no notification on any board write | `board-write.service.test.ts` → "AC41: adding a card and setting a card assignee create no notification for anyone" | PASS | |
| WB25 | BR25 | no delete route for a board; FK RESTRICT | a board cannot be deleted | migration → "RESTRICT keys (BR10, BR25)"; `route-keys` table (11 routes, no board DELETE) | PASS | |
| WB26 | BR26 | `svc:44` one read per table, grouped in memory | whole board in one answer, no paging | `board-read.service.test.ts` → "getBoard: order and load (BR14, BR26, AC43)" | PASS | |
| WB27 | AB1–AB12 | `docs/modules/ticket/board/README.md` → Abuse cases (Test column) | each abuse case | the named test files; BB6, BB8–BB10, BB25, BB28, BB30, BB44 | PASS | |
| WB28 | CODE branch fixes | `use.board.ts` `onError` (edit refused → cancel GET, `can_edit` false, keep `readFailed`); `board.errors.ts` 404 texts | refused write turns editing off until a GET; stale GET dropped | web `use.board.test.tsx` → "turns editing off after %s…", "drops a GET that started before a refused write…", "keeps the fact of a failed GET…" | PASS | each test fails without its fix |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-25-ticket-kanban-be-security.md` | 0 | PASS |
| fe | `docs/reviews/2026-12-25-ticket-kanban-fe-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6.2-sol` (medium). Tracks: be r4 APPROVED, fe r4 APPROVED. Branch: r1 BLOCKED (2 slices, 2 medium, 7 low), r2 REVISE (2 medium, 4 low), r3 APPROVED (3 low). Records `docs/reviews/2026-12-25-ticket-kanban-code-branch-r1.md` to `-r3.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | T21 full gate | `route-keys.scope.route.test.ts` sent `{ version: 3 }` to the strict board writes (422 before the scope), and the TX guard refused the RepeatableRead read. The be track ran only the board tests | BE | fixed in `32206381`, guard narrowed in `61a26c0c` |
| Q2 | medium | CODE branch r1 S1-F1, r2 F2 | After 409 `BOARD_READ_ONLY` or 403 `BOARD_EDIT_FORBIDDEN` and a failed reload, the board kept its edit controls; a stale GET could bring them back | FE | fixed in `fc239482`, `f70a88fe` |
| Q3 | low | BB26 first runs | Under a load average of 29, one card create answered 500 after 33 s: the 30 s `TX_OPTIONS` bound of the ticket module ended the transaction. No data broke; the cap held. Environment, not a board defect | BE | proposed accepted risk (machine load); user decision at the end stop |
| Q4 | low | CODE branch r3 F1 | A GET that answers `can_edit` false clears the refused code, so an open dialog after a lost edit right on an active ticket reads "Tiket tidak aktif lagi." | FE | proposed accepted risk (the GET does not carry the reason; a fix is a contract change); user decision at the end stop |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: pending the user end stop (QA final review r3 APPROVED, `docs/reviews/2026-12-25-ticket-kanban-qa-final-r3.md`).
