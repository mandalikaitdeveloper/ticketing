# QA: ticket-kanban on staging

Date: 2026-12-28 · Branch: `docs/qa-ticket-kanban-staging` · Plan: [2026-12-25-ticket-kanban](../plans/2026-12-25-ticket-kanban.md)
Modules: [ticket/board](../modules/ticket/board/README.md)
Head commit: `9dba30ac` (`staging`), released from `dev` `52e04352` · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-28

This report is the black box run of issue 229 on the staging server, after the merge of PR 228. The local run and the white box review are in [2026-12-25-ticket-kanban](2026-12-25-ticket-kanban.md).

## Environment

- Web and API: `https://staging-ticket.mandalika.web.id`, login through the staging ERP. No request went to production.
- Release: the promote workflow pushed `9dba30ac`. The files that `staging` has are equal to `dev` `52e04352`; the release only leaves out tests, docs, and scripts. The first check found an older build on the server, so the run started after the deploy of 2026-12-28 14:41 WIB. The web bundle then held the board texts.
- Accounts per role (staging QA accounts, real ERP login; names and passwords are not in this report):
  - PIC and IT Staff off the ticket → one IT Staff account
  - Helper and IT Admin → one IT Admin account that also holds `ticket:work`
  - Read-only IT Admin → account with only `ticket:read-all`
  - Helper without `ticket:work` → account that lost the key in ERP after the assignment
  - Requester → Requester account; Requester with `ticket:assign` → separate account (N3)
- Tickets: TKT-17 to TKT-29, all with the title prefix `[QA-KANBAN]`. No other ticket changed.
- Tools: Playwright with Chromium 159; API calls with the access token of the browser session.
- Evidence: step logs and screenshots are in a scratch folder of QA, outside the repo. "step NN" names a log there.

## Preconditions set in the staging database

Three cases need a state that the web app or the ERP form cannot make in one day. QA set it in the staging database only, for QA tickets and QA sessions.

| ID | Case | Change | What the case still proves | What it does not prove |
|---|---|---|---|---|
| N1 | BB12 (`closed` part), BB42 | The times of TKT-20 moved back 14 days, so `close_allowed_at` passed. The status stayed `resolved` | The close in the app and the read-only board of a closed ticket | The wait of 5 working days itself |
| N2 | BB39 | A script held the board row of TKT-29 `FOR UPDATE` for 18 seconds. It wrote no data | The order of two waiting edits: the last commit wins | – |
| N3 | BB44 | One read key was removed from two live QA sessions (`sso_sessions.permissions`), then the app refreshed the token. The ERP form always adds the read key to `ticket:assign` and `ticket:work` | Ticketing refuses a session with these keys | That ERP can give these keys. It does not today |

ERP data did not change. A new login gets the full keys again.

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | PIC opens TKT-17, tab Papan, no board | empty text and "Buat papan" | both shown, 0 columns | PASS | `shots/bb1-belum-ada-papan.png` |
| BB2 | AC2 | main | PIC presses "Buat papan" | Belum mulai, Dikerjakan, Selesai (done) | 3 columns in order, one "Kolom selesai" icon | PASS | `shots/bb2-papan-dibuat.png` |
| BB3 | AC3 | race | PIC and Helper create a board at the same time; then create again | one 201, one 409; again 409 | 201 and 409; again 409 `BOARD_EXISTS`; 3 columns | PASS | step 02 |
| BB4 | AC4 | permission | PIC, Helper, and IT Admin off the ticket GET the board | 200 for each | 200 with the board for each; a pure Helper (TKT-18) gets 200 too | PASS | step 03 |
| BB5 | AC5 | permission | IT Staff off the ticket GETs TKT-18; GETs a missing ticket | the same 404 | 404 `TICKET_NOT_FOUND` for both | PASS | step 03 |
| BB6 | AC6 | permission | Requester opens the own ticket; reads detail, history, list, notifications; GETs the board | no tab, no board data; GET 403 | tabs Deskripsi, Balasan, Riwayat only; no board data; 403 `FORBIDDEN` | PASS | `shots/bb6-requester-detail.png`, `shots/bb6-requester-riwayat.png` |
| BB7 | AC7 | permission | IT Admin, not PIC or Helper, adds a card on TKT-19 | 201 | 201 | PASS | step 03 |
| BB8 | AC8 | permission | Read-only IT Admin (only `ticket:read-all`) sends 10 kinds of write on TKT-18 | 403, nothing changes | GET 200 with `can_edit` false; 403 on all 10; board unchanged; no edit control on screen | PASS | `shots/bb8-read-only-admin.png` |
| BB9 | AC9 | permission | IT Staff off the ticket adds a card | 404, nothing changes | 404 `TICKET_NOT_FOUND`; cards 0 before and after | PASS | step 03 |
| BB10 | AC10 | permission | Helper of TKT-18 loses `ticket:work` in ERP, logs in again, moves a card | 403 | 403 `FORBIDDEN`; 9 other writes 403; GET 200; board unchanged; no edit control | PASS | `shots/bb10-helper-tanpa-work.png` |
| BB11 | AC11 | state | PIC creates a board and a card on a `waiting_requester` ticket | 201 | 201 and 201 | PASS | step 05 |
| BB12 | AC12 | state | Writes on `rejected` (9), `resolved` (2), and `closed` (10 by PIC, 10 by IT Admin) tickets; create on `resolved`, `rejected`, `cancelled` | 409, nothing changes; read-only screen | 409 `BOARD_READ_ONLY` for every write; boards unchanged; Alert shown, no edit control. The `closed` part has the precondition of N1 | PASS | steps 05, 08, 17; `shots/bb12-readonly-ditolak.png`, `shots/bb12-readonly-selesai.png` |
| BB13 | AC13 | state | IT Admin creates a board on a new ticket without PIC | 409 | 409 `BOARD_READ_ONLY` | PASS | step 05 |
| BB14 | AC14 | negative | PIC adds a column "dikerjakan ", then "Uji coba" | 409, then 201 | 409 `BOARD_COLUMN_NAME_TAKEN`, then 201 | PASS | step 03; `shots/ui-kolom-duplikat.png` |
| BB15 | AC15 | boundary | Column name empty; 41 characters | 422 each | 422 and 422 | PASS | step 03 |
| BB16 | AC16 | race | At 9 columns, PIC and IT Admin add a column at the same time; add one more | one 201, one 409; 10 columns | 201 and 409; 11th 409 `BOARD_COLUMN_LIMIT`; 10 columns | PASS | step 06 |
| BB17 | AC17 | main | PIC moves the done mark to "Uji coba" | only that column is done | only "Uji coba" is done | PASS | step 03 |
| BB18 | AC18 | negative | PIC deletes the done column | 409, column stays | 409 `BOARD_DONE_COLUMN`; column stays | PASS | step 03 |
| BB19 | AC19 | race | PIC and Helper mark two columns done at the same time | both 200, one done column | 200 and 200; one done column | PASS | step 03 |
| BB20 | AC20 | state | PIC deletes a column with a card; moves the card; deletes again | 409, then 200 | 409 `BOARD_COLUMN_NOT_EMPTY`; move 200; delete 200 | PASS | step 03 |
| BB21 | AC21 | race | PIC deletes a column while Helper moves a card into it | the card always stays on the board | delete 409 `BOARD_COLUMN_NOT_EMPTY`, move 200; the card exists. Only this order occurred | PASS | step 03 |
| BB22 | AC22 | main | PIC moves column "Selesai" first | the new order is kept | Selesai, Belum mulai, Dikerjakan, Uji coba | PASS | step 03 |
| BB23 | AC23 | main | PIC adds a card with a title only | card at the end, other fields empty | card in Belum mulai; notes empty; target and assignee null | PASS | `shots/bb23-kartu-baru.png` |
| BB24 | AC24 | boundary | Title empty and 121 characters; notes 2001 and 2000 characters | 422, 422, 422, 200 | 422, 422, 422 (notes unchanged), 200 | PASS | step 03 |
| BB25 | AC25 | security | Card title with a script tag; reload | shown as text, no script runs | shown as text; 0 browser dialogs | PASS | `shots/bb25-xss-teks.png` |
| BB26 | AC26 | race | At 199 cards, PIC and IT Admin add a card at the same time; add one more | one 201, one 409; 200 cards | 201 and 409; next 409 `BOARD_CARD_LIMIT`; 200 cards | PASS | step 06 |
| BB27 | AC27 | main | PIC moves card C to the start of Dikerjakan | the order of both columns is correct | Dikerjakan C, D, E; Belum mulai A, B | PASS | step 04 |
| BB28 | AC28 | negative | PIC moves a card to a column of another ticket | 404, card stays | 404 `BOARD_COLUMN_NOT_FOUND`; card stays | PASS | step 04 |
| BB29 | AC29 | main | PIC sets the Helper as card assignee | saved, `is_member` true | saved, `is_member` true | PASS | step 04 |
| BB30 | AC30 | negative | PIC sets a person who is not on the ticket | 422, unchanged | 422 `BOARD_CARD_ASSIGNEE_INVALID`; unchanged | PASS | step 04 |
| BB31 | AC31 | state | The Helper with a card leaves the ticket; the title of that card changes | mark shown; edit 200 | `is_member` false, mark shown; 200; the former Helper gets 404 on the board | PASS | `shots/bb31-bukan-anggota.png` |
| BB32 | AC32 | boundary | Card targets: yesterday and today | mark only for yesterday | "Lewat target" for yesterday only | PASS | `shots/bb32-34-lewat-target-progres.png` |
| BB33 | AC33 | state | A card in the done column with target yesterday; read notifications and Dasbor IT | no mark; no card data there | no mark; both 200 without card data | PASS | step 07 |
| BB34 | AC34 | main | Board with 2 of 5 cards in the done column; empty board | 2 of 5; 0 of 0 | API and screen "2 dari 5 kartu selesai"; empty board 0 of 0 | PASS | `shots/bb32-34-lewat-target-progres.png` |
| BB35 | AC35 | main | PIC resolves TKT-20 with 3 open cards | warning with the count; resolve works | "3 kartu di papan belum selesai. Tiket tetap bisa ditandai selesai."; status `resolved` | PASS | `shots/bb35-peringatan.png` |
| BB36 | AC36 | main | Resolve dialog: all cards done; no board | no warning | 0 warnings in both | PASS | `shots/bb36-semua-selesai.png`, `shots/bb36-tanpa-papan.png` |
| BB37 | AC37 | state | Board writes on TKT-17; then resolve with the first `version` | version, `updated_at`, and history unchanged; 200 | version 3 and history 3 before and after; `updated_at` equal; resolve 200 | PASS | steps 04, 08 |
| BB38 | AC38 | audit | PIC deletes a card; IT Admin reads the activity log | `DELETE` row with email, ticket number, title | row "Papan TKT-17: hapus kartu …" with the email of the PIC. All 10 kinds of board action have rows; IT Staff without `activity-log:read` gets 403 | PASS | steps 04, 10 |
| BB39 | AC39 | race | The board row of TKT-29 is locked in the database (N2). PIC changes a title, then Helper changes the same title; the lock ends | both 200; the title of Helper stays | the database showed Helper waiting behind PIC; 200 and 200; title and last editor of Helper | PASS | step 20; lock output |
| BB40 | AC40 | main | PIC deletes a card: cancel, then confirm | card stays, then is gone | card stays; then gone with toast "Kartu dihapus." | PASS | `shots/bb40-konfirmasi.png` |
| BB41 | AC41 | main | PIC adds a card and sets an assignee; compare notifications of both people | no new notification | count, newest item, and unseen count equal for both | PASS | step 04 |
| BB42 | AC42 | state | PIC closes TKT-20 with "Tutup Tiket"; opens the board; adds a card | board read only with every card; 409 | close 200; GET 200, `can_edit` false, 5 cards shown, no edit control; 409 `BOARD_READ_ONLY`. Precondition: N1 | PASS | `shots/bb42-papan-closed.png` |
| BB43 | AC43 | load | IT Admin GETs a board of 10 columns and 200 cards | one ordered answer | 10 columns, 200 cards, positions in order, 99 ms | PASS | `shots/bb43-papan-penuh.png` |
| BB44 | AC44 | permission | Session keys as in N3. Requester with `ticket:assign` and PIC without `ticket:read-assigned` add a card, change a card, and create a board on TKT-27 and TKT-28 | 404 each, nothing changes | 404 `TICKET_NOT_FOUND` on all 6 writes; boards unchanged. Control with the same Requester before the key was removed: 201 | PASS | steps 19, 21 |
| BB45 | - | visual | IT Admin opens the full board at 390 px | columns scroll inside the tab | page stays 390 px wide; the columns scroll inside their container | PASS | `shots/bb45-390px.png` |
| BB46 | - | session | All 11 board routes without a token | 401 | 401 on all 11 | PASS | step 05 |

### Extra checks

| Check | Actual | Result |
|---|---|---|
| Requester on all 11 board routes | 403 on all 11 | PASS |
| Strict bodies (AB11): `is_done`, `created_by_id`, ticket number "abc" | 422 each | PASS |
| Columns on screen: add, rename, move, done mark, duplicate name | saved in order; the duplicate error shows at the field; no "Hapus kolom" on the done column | PASS |
| Cards on screen: edit, move dialog, mouse drag | saved; the progress text follows | PASS |
| Browser events of the run | no page error; no 5xx answer from the API | PASS |

## White box

Not repeated. The runtime files of `staging` `9dba30ac` are equal to `dev` `52e04352`. The white box rows WB1 to WB28 are in [2026-12-25-ticket-kanban](2026-12-25-ticket-kanban.md).

## Security review

Not repeated. The evidence files are named in [2026-12-25-ticket-kanban](2026-12-25-ticket-kanban.md). The access cases of this run are BB4 to BB10, BB25, BB28, BB30, BB44, BB46, and the extra checks.

## Findings

No new finding. Q3 and Q4 of [2026-12-25-ticket-kanban](2026-12-25-ticket-kanban.md) stay accepted risks. This run did not test Q3, because it needs heavy load.

## Sign-off

- [x] Every BB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-28, for `staging` `9dba30ac`.
