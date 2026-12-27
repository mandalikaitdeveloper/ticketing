# Ticket board

Status: implemented (contract `00cad07e`, [plan](../../../plans/2026-12-25-ticket-kanban.md); BE merged `a4807d7a`, FE in PR #227 `7acf0642` on branch `feature/ticket-kanban`; QA pending in issue #226)
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Base path: `/api/app/tickets/:number/board` (web: tab `papan` of `/ticket/$number`). Files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md)
Plans: none yet

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A reference to another
feature says its folder, for example "assignment BR37" or "work BR7".

## Purpose

An IT team that works on a big ticket, for example a `project` ticket, has no place to split the
work into steps and to track them. This feature gives each ticket an optional kanban board: free
columns, cards with an optional target date and an optional card assignee. Only the IT side sees
the board.

## Problem and impact

- **Problem.** A ticket has one status and one target time. Work with many steps (a new
  feature, a procurement with several deliveries) has no record of its steps, their order, or their
  dates. The IT team tracks them outside Ticketing (user request 2026-12-25: "1 ticket itu bisa ada
  canbannya didalam tersebut sehingga bisa dibuat project tracking atau milestones").
- **Who has it.** The PIC and the helpers of a ticket plan and do the steps. The IT Admin
  monitors the progress of the work. The Requester is not a user of the board (Q3).
- **Outcome.**
  1. An editor creates a board on a ticket of any request type. The board starts with three
     columns: Belum mulai, Dikerjakan, Selesai (Q2, Q10).
  2. Editors add, rename, reorder, and delete columns. One column is the done column (Q6, Q7).
  3. Editors add, edit, move, and delete cards. A card has a title, notes, a target date, and a
     card assignee (Q8, Q13, Q14).
  4. Readers on the IT side see the board, the progress (done cards of all cards), and the
     "Lewat target" mark on late cards.
  5. The resolve dialog of the PIC warns when cards are still open (Q4).
- **Success signal.** The ACs of this file pass as automated tests (BE) and as QA black-box cases.
  A Requester session shows no trace of a board in any screen or answer (AC5, AC6, AB1, AB10).
- **Non-goals.** A board for the Requester. Notifications for board events (A3). Board data in
  Antrean Saya, the IT work calendar, the Dasbor IT, or the menu counters (A6). Working days,
  hours, or the ticket target for card dates (Q8). A board history screen (Q11). A version check on
  cards and columns (Q15). Card files, comments, labels, or checklists. Templates of boards. A
  board across several tickets. Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New board data on a ticket (board, column, card). The ticket
  detail screen (a board area for IT readers) and the resolve dialog of the PIC (open-card count).
  The `@ticketing/shared` ticket contract grows. `docs/product-context.md` changes: the board is a
  working note of the IT team, and "internal IT notes" in the out-of-scope list must be narrowed
  (Q3). The activity log gets board actions. No new permission key (Q12). Assignment (reassign,
  helper removal) does not change cards (BR16).

## Codebase findings

CodeGraph: this worktree has no `.codegraph/` index (`codegraph init` not run; indexing is the
user's choice). The findings come from file reads of `origin/dev` 882d610f. [Certain]

### Exists

- Ticket keys: `ticket:read-all`, `ticket:read-assigned`, `ticket:work`, `ticket:assign`
  (`packages/shared/src/rbac/permissions.ts:14-22`). The detail route allows any of
  `read-own`, `read-assigned`, `read-all` and the service scopes the row
  (`apps/api/src/modules/application/ticket/ticket.route.ts:57-63`).
- PIC = `tickets.assignee_id`; helpers = `ticket_helpers` (`apps/api/prisma/schema.prisma:262-330`).
  A helper reads, replies, and never changes the status (assignment BR37, BR38). The IT Admin
  adds or removes helpers while the status is `new`, `in_progress`, or `waiting_requester`
  (assignment BR40).
- Every ticket change writes a `ticket_changes` row with a unique `(ticket_number, version)` and
  raises `tickets.version` (`apps/api/prisma/schema.prisma:332-350`; ticket BR23). The ticket
  history is shown to every reader, the Requester included (ticket BR16).
- The Requester list orders by `updated_at` (ticket BR14; index `requester_id, updated_at, number`).
- Resolve (T12) needs the status `in_progress` and a solution text (work BR7).
- The ticket target uses working days and hours (work BR22, BR23); the lateness mark is
  `targetMark` in `apps/api/src/modules/application/ticket/ticket.utils.ts:187`.
- `@dnd-kit/core` 6.3 and `@dnd-kit/sortable` 10 are already dependencies of `apps/web`
  (`apps/web/package.json:24-25`), used by the DataTable column order
  (`apps/web/src/components/ui/table/column-order.ts`).
- The activity log stores actor, action, and a text of 255 characters (`apps/api/prisma/schema.prisma:11-30`).

### Reuse

- The ticket reader gate and the PIC/helper check of assignment; `requirePerm`/`requireAnyPerm`;
  `logActivity`; `sendSuccess`; the `AppError` classes; `ConfirmDialog`; dnd-kit sortable.

### Affected

- New: board, column, and card data; the contract; the board routes; the board area on the detail.
- Changed: the resolve dialog (open-card count); `docs/product-context.md` (Q3); the test reset
  order in `apps/api/src/test/setup.ts` for new RESTRICT foreign keys (L144).

### Not found

- Any board, column, card, milestone, or kanban code or doc. No lesson matches "kanban".
- Any IT-only data on a ticket: every ticket field and history row is visible to the Requester.

### Practice

- Practice: Notion boards group cards into columns by a status property. The status property has
  three fixed categories, To-do, In progress, Complete, with free options under them. Source:
  Notion Help, "Board view", <https://www.notion.com/help/boards>, and "The status property gives
  you clarity on task progress", <https://www.notion.com/help/guides/status-property-gives-clarity-on-tasks>
  (search results read 2026-12-25). The done column of BR9 is the "Complete" category reduced to
  one column. [Likely]
- Practice: Notion shows a board with "Hide empty groups" and a per-column menu. Source: same
  "Board view" page. Input for `ui.md` only. [Likely]
- Practice: the Kanban Guide defines a workflow as states from started to finished and a WIP
  control. Source: <https://kanbanguides.org/english/> (search result, 2020 edition). This feature
  sets no WIP limit (out of scope; not asked). [Likely]
- Practice: Jira Service Management keeps subtasks of a request on the agent side only, not on the
  customer portal. Source: Atlassian Community answer,
  <https://community.atlassian.com/t5/Jira-Service-Management/How-can-I-allow-customers-to-see-sub-tasks-of-a-Service-request/qaq-p/598848>
  (search result; community report, not official). It matches Q3 (IT only). [Guessing]
- Practice: dnd-kit has a keyboard sensor and screen-reader announcements; sortable position
  announcements need custom text. Source: <https://docs.dndkit.com/guides/accessibility>
  (search result, 2026-12-25). `ui.md` must give a keyboard path (DESIGN a11y). [Likely]
- Practice: object-level authorization on every request; a guessable id needs the 404 rule.
  OWASP API1:2023, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization>
  (as ticket README). [Certain]

### Recommendation

1. Keep board data out of the ticket row, the ticket history, and `tickets.version` (BR20).
2. Gate reads with the existing ticket reader keys minus `read-own`, and edits with `ticket:work`
   (PIC or helper) or `ticket:assign` (BR3, BR5). No ERP change.
3. Back the board invariants with constraints and one board lock (BR22).

### Weak points of the request

1. **Out of product scope.** FRM-IT-03 and `docs/product-context.md` have no kanban, milestone, or
   project tracking. This branch extends the product. The SA updates `docs/product-context.md`
   (vocabulary and scope) in this branch, and the start bundle shows it. [Certain]
2. **IT-only data contradicts "internal IT notes" out of scope.** The user chose IT only (Q3).
   `docs/product-context.md` → Implementation Status lists "internal IT notes" as out of scope.
   The SA narrows that line: the board is in scope; notes in the thread stay out. [Certain]
3. **No version check (Q15).** Two editors who change one card at the same moment: the last write
   wins and the first change is lost without a sign. The user accepted it. The invariants of BR22
   still hold. [Certain]
4. **Card assignee outlives the membership (Q13).** A card can name a person who left the ticket;
   the mark of BR16 shows it. No automatic clean-up. [Certain]
5. **Card dates do not follow the ticket rules (Q8).** A card date after the ticket target is
   allowed, and the ticket target does not move. [Certain]
6. **Permission granularity (Q12).** Every holder of `ticket:assign` edits every board. An ERP
   Jabatan cannot get board edit alone. Accepted to avoid an ERP registry change. [Certain]

## Actors and permissions

No new key (Q12). Scope follows S05.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| PIC or helper of the ticket | Read the board; create it; change columns and cards (BR5, BR6) | `ticket:read-assigned` (read); `ticket:work` (edit) | tickets where the person is PIC or helper | implemented |
| IT Admin | Read any board | `ticket:read-all` | all tickets | implemented |
| IT Admin | Create and change any board (BR5, BR6) | `ticket:assign` | all tickets | implemented |
| Requester (only `ticket:read-own` for the ticket) | Nothing: no board, no count, no mark (BR4) | none | none | implemented |
| IT Staff not on the ticket, without `ticket:read-all` | Nothing: 404 as for a missing ticket (BR3) | none | none | implemented |
| `is_system` account | Passes the non-actor keys `ticket:read-all` and `ticket:assign`, so it reads and edits every board (rbac BR8) | none (bypass) | all tickets | implemented |

An `is_system` account passes every non-actor key (`scope.ts:5-8`). Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- One optional board per ticket of any request type, created with three columns (Q2, Q10).
- Columns: add, rename, reorder, delete when empty, move the done mark (Q5, Q6, Q7).
- Cards: add, edit title, notes, target date, and card assignee; move to any column and position;
  delete permanently with a confirmation (Q13, Q14).
- Progress and the "Lewat target" mark on cards (Q6, Q8).
- The open-card warning in the resolve dialog of the PIC (Q4).
- The `docs/product-context.md` update (Q3).

Out of scope: see Non-goals.

## Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | A ticket has zero or one board. Any request type can have a board. A ticket has no board until an editor creates it. | user Q2 | DB constraint + service | implemented |
| BR2 | "Buat papan" creates the board with three columns in this order: Belum mulai, Dikerjakan, Selesai. Selesai is the done column. A second create on the same ticket makes no second board and refuses with 409. | user Q10; D13 | service transaction + DB constraint | implemented |
| BR3 | A person reads the board of a ticket when the person holds `ticket:read-all`, or holds `ticket:read-assigned` and is the PIC or a helper of the ticket. A person who holds neither `ticket:read-all` nor `ticket:read-assigned` gets 403 before any row read. Any other person gets 404, the same answer as a missing ticket. | user Q3, Q12; work BR3; assignment BR38; OWASP API1 | guard + service | implemented |
| BR4 | A person who reads the ticket only as its Requester (`ticket:read-own`) never receives board data: no board, card, column, count, progress, or mark in any ticket screen, ticket answer, history row, or notification. Exception: the activity log is an admin audit screen (`activity-log:read`), not a ticket screen; its board rows hold the ticket number and, on a card delete, the card title (Q17). | user Q3, Q11, Q17 | service + web | implemented |
| BR5 | A person edits the board of a ticket when the person reads the board (BR3) and holds `ticket:assign`, or holds `ticket:work` and is the PIC or a helper of the ticket. A person who holds neither `ticket:work` nor `ticket:assign` gets 403 before any row read. A person who cannot read the board gets 404, the same answer as a missing ticket. A board reader who is not an editor gets 403. | user Q5, Q12; assignment BR37; DESIGN review r1 F1 | guard + service | implemented |
| BR6 | A board changes only while the ticket has a PIC and the status `new`, `in_progress`, or `waiting_requester`. On any other ticket the board is read only, and a change refuses with 409. Create (BR2) follows the same window. | user Q9; assignment BR40 | service | implemented |
| BR7 | A column name is 1 to 40 characters after trim and plain text. Two columns of one board cannot have the same name, compared without case (A1). | A1; ticket BR10 | shared schema + DB constraint | implemented |
| BR8 | A board has 1 to 10 columns. An eleventh column refuses with 409. | user Q16 ("option 1") | service + lock | implemented |
| BR9 | A board has exactly one done column at all times. An editor moves the done mark to another column of the same board in one change. The done column cannot be deleted. | user Q6 | DB constraint + service | implemented |
| BR10 | A column that holds a card cannot be deleted: 409. An empty column, not the done column, is deleted permanently. | user Q7; D11 | service + lock + FK RESTRICT | implemented |
| BR11 | An editor puts the columns in any order. The done column can stand at any place. | user Q1, Q6 | service | implemented |
| BR12 | A card has a title (1 to 120 characters after trim), notes (0 to 2000 characters), an optional target date (a calendar date, no time), and an optional card assignee. Title and notes are plain text. | user Q16 ("option 1"); ticket BR2, BR10; work BR30 | shared schema | implemented |
| BR13 | A board holds at most 200 cards. A card beyond that refuses with 409. | user Q16 ("option 1") | service + lock | implemented |
| BR14 | A new card goes to the bottom of the column that the editor picks (A2). An editor moves a card to any column of the same board, at any position. The cards of a column keep the order that the editors set. | user Q1; A2; Notion "Board view" | service | implemented |
| BR15 | A card assignee, when set, is the PIC or a helper of the ticket at the moment of the change. Another person refuses with 422. A change that keeps the stored card assignee passes, even when that person left the ticket. | user Q13 | service | implemented |
| BR16 | A reassign or a helper removal does not change a card. A card whose assignee is no longer the PIC or a helper shows the mark "Bukan anggota tiket lagi". | user Q13; assignment BR41 | service + web | implemented |
| BR17 | A card shows "Lewat target" when it has a target date, it is not in the done column, and the current date in Asia/Jakarta is after the target date. Working days, holidays, and hours play no part. The mark is not in the Dasbor IT, a notification, or the ticket target mark. | user Q8; ticket BR18 | service + web | implemented |
| BR18 | The progress of a board is the count of cards in the done column and the count of all cards. A board without cards shows 0 of 0. Every board reader sees it (A5). | user Q6; A5 | service | implemented |
| BR19 | The resolve dialog of the PIC shows the count of cards outside the done column when it is above 0 and the PIC reads the board (BR3). The server never refuses a resolve because of open cards. Resolve keeps the rules of work BR7. | user Q4; DESIGN review r1 F4 | web + service (count) | implemented |
| BR20 | A board change writes no ticket history row and changes neither `tickets.version` nor `tickets.updated_at`. A ticket action never changes a card. | user Q11; ticket BR14, BR16, BR23 | service | implemented |
| BR21 | Each board change writes an activity log row with the actor, the ticket number, and the change, after the change commits, as every other ticket action does. A card delete row holds the ticket number and the card title. The write is best effort: a failed insert keeps the change and writes the same data to the server log (user Q18). Each card keeps who created it, who changed it last, and when. | user Q11, Q14, Q18; R002, S02 | controller + service | implemented |
| BR22 | Board changes have no version check: the last write wins for card fields, card moves, column names, and column order (Q15). Parallel changes still keep BR2, BR8, BR9, BR10, BR13, and BR15: one board lock per change, plus constraints. | user Q15; D13, D14 | DB constraint + lock | implemented |
| BR23 | A card delete is permanent and needs a confirmation in the screen. | user Q14; D11; DESIGN DS-O | web + service | implemented |
| BR24 | No board change sends a notification (A3). | A3 | service | implemented |
| BR25 | A board stays as long as its ticket stays. No action deletes a board (A4). | A4; ticket BR11 | service | implemented |
| BR26 | The board loads whole, with all columns and cards, in one answer. It has no paging; BR8 and BR13 bound its size. | user Q16 ("dimuat utuh tanpa paging"); `AGENTS.md` → Open decisions (list mode) | service | implemented |

## Acceptance criteria

Fixtures: ticket TKT-1 with PIC Budi (IT Staff), helper Sari (IT Staff), Requester Rina; IT Admin
Andi (`ticket:read-all`, `ticket:assign`); IT Staff Dodi not on TKT-1. Today is 2026-12-25 in
Asia/Jakarta unless a row says otherwise.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given TKT-1 of type `incident` without a board, when Budi opens the detail, then the board area offers "Buat papan" and shows no columns. | ticket detail | QA black box |
| AC2 | BR2 | Given TKT-1 without a board, when Budi creates the board, then it has the columns Belum mulai, Dikerjakan, Selesai in that order, and Selesai is the done column. | ticket detail | BE test + QA |
| AC3 | BR2 | Given TKT-1 already has a board, when Sari sends create again (also two creates in parallel), then one board exists and the other request gets 409. | - | BE test |
| AC4 | BR3 | Given TKT-1 has a board, when Andi (read-all), Budi, or Sari opens it, then each one gets the board. | ticket detail | BE test |
| AC5 | BR3 | Given TKT-1 has a board, when Dodi (`ticket:read-assigned`, not on TKT-1) requests it, then Dodi gets 404 as for a missing ticket. | - | BE test |
| AC6 | BR4 | Given TKT-1 has a board with 3 cards, when Rina opens the ticket detail, the history, the list, and the notifications of Rina, then no answer and no screen holds a board field, a card title, a count, or a mark; a direct board request gets 403 (Rina holds neither IT read key). | ticket detail | BE test + QA |
| AC7 | BR5 | Given Andi holds `ticket:read-all` and `ticket:assign`, when Andi adds a card to TKT-1 without being PIC or helper, then the card is created. | ticket detail | BE test |
| AC8 | BR5 | Given a person with only `ticket:read-all` (no `ticket:assign`, no `ticket:work`), when the person adds a card, then 403 and nothing changes. | - | BE test |
| AC9 | BR5 | Given Dodi holds `ticket:work` and is not on TKT-1, when Dodi adds a card, then 404 and nothing changes. | - | BE test |
| AC10 | BR5 | Given Sari holds `ticket:read-assigned` but lost `ticket:work`, when Sari moves a card, then 403. | - | BE test |
| AC11 | BR6 | Given TKT-1 has the status `waiting_requester`, when Budi adds a card, then the card is created. | ticket detail | BE test |
| AC12 | BR6 | Given TKT-1 has the status `resolved` (also `closed` or `rejected`), when Budi or Andi changes a card or a column, or creates a board, then 409 and nothing changes; the screen shows the board read only. Given ticket TKT-3 is `cancelled` (it never had a PIC), when Andi creates a board, then 409. | ticket detail | BE test + QA |
| AC13 | BR6 | Given ticket TKT-2 has the status `new` and no PIC, when Andi creates a board, then 409. | - | BE test |
| AC14 | BR7 | Given the board has the column "Dikerjakan", when Budi adds a column "dikerjakan " , then 409 (same name without case after trim); "Uji coba" is accepted. | ticket detail | BE test |
| AC15 | BR7 | Given Budi adds a column with a blank name or a name of 41 characters, then 422. | - | BE test |
| AC16 | BR8 | Given the board has 10 columns, when Budi adds an eleventh (also two adds in parallel at 9 columns), then the board ends with at most 10 columns and the refused request gets 409. | - | BE test |
| AC17 | BR9 | Given Selesai is the done column, when Budi moves the done mark to "Uji coba", then "Uji coba" is the only done column and Selesai is a normal column. | ticket detail | BE test |
| AC18 | BR9 | Given Selesai is the done column, when Budi deletes Selesai, then 409 and the column stays. | - | BE test |
| AC19 | BR9 | Given two editors move the done mark to two different columns at the same moment, then the board ends with exactly one done column. | - | BE test |
| AC20 | BR10 | Given "Dikerjakan" holds 1 card, when Budi deletes it, then 409; after Budi moves the card away, the delete succeeds and the column is gone. | ticket detail | BE test |
| AC21 | BR10 | Given an empty column "Uji coba", when Budi deletes it while Sari moves a card into it at the same moment, then either the delete fails with 409 and the card is in "Uji coba", or the delete succeeds and the move fails; no card is left without a column. | - | BE test |
| AC22 | BR11 | Given the order Belum mulai, Dikerjakan, Selesai, when Budi puts Selesai first, then the board returns Selesai, Belum mulai, Dikerjakan, and Selesai stays the done column. | ticket detail | BE test |
| AC23 | BR12 | Given Budi adds a card with the title "Siapkan server staging" in "Belum mulai", then the card is created with empty notes, no target date, and no card assignee. | ticket detail | BE test |
| AC24 | BR12 | Given Budi adds a card with a blank title or a title of 121 characters, then 422 and nothing changes. Given Budi changes the notes of card A to 2001 characters, then 422 and A keeps its notes; 2000 characters are accepted. | - | BE test |
| AC25 | BR12 | Given Budi adds a card with the title `<script>alert(1)</script>`, then the board shows the text as typed and no script runs. | ticket detail | FE test + QA |
| AC26 | BR13 | Given the board holds 200 cards, when Sari adds one more (also two adds in parallel at 199), then the board holds at most 200 cards and the refused request gets 409. | - | BE test |
| AC27 | BR14 | Given "Belum mulai" holds cards A, B and "Dikerjakan" holds D, E, when Budi adds card C to "Belum mulai", then its order is A, B, C. When Budi moves C to the first place of "Dikerjakan" (`position` 0), then "Dikerjakan" is C, D, E and "Belum mulai" is A, B. | ticket detail | BE test |
| AC28 | BR14 | Given card A is on the board of TKT-1, when Budi moves A to a column of the board of TKT-2, then 404 and A stays. | - | BE test |
| AC29 | BR15 | Given Budi sets the card assignee of card A to Sari (a helper), then A shows Sari. | ticket detail | BE test |
| AC30 | BR15 | Given Budi sets the card assignee of card A to Dodi (not on TKT-1), then 422 and A keeps its assignee. | - | BE test |
| AC31 | BR16 | Given card A has the assignee Sari, when Andi removes Sari as helper, then A still names Sari with the mark "Bukan anggota tiket lagi"; an edit of A's title that keeps Sari passes. | ticket detail | BE test + QA |
| AC32 | BR17 | Given card A has the target date 2026-12-24 and is in "Dikerjakan", then A shows "Lewat target". Given card B has the target date 2026-12-25, then B shows no mark. | ticket detail | BE test + QA |
| AC33 | BR17 | Given card A has the target date 2026-12-24 and is in the done column, then A shows no mark; the Dasbor IT and the bell show nothing for A. | ticket detail | BE test |
| AC34 | BR18 | Given the board holds 5 cards and 2 are in the done column, then the progress reads 2 of 5. A board with no cards reads 0 of 0. | ticket detail | BE test + visual |
| AC35 | BR19 | Given TKT-1 is `in_progress` and 3 cards are outside the done column, when Budi opens "Tandai selesai", then the dialog says 3 cards are open, and the resolve with a solution succeeds. | resolve dialog | FE test + QA |
| AC36 | BR19 | Given all cards are in the done column (or there is no board), when Budi opens "Tandai selesai", then the dialog shows no warning. | resolve dialog | FE test |
| AC37 | BR20 | Given TKT-1 has version 4 and `updated_at` T, when Budi adds, moves, and deletes cards, then TKT-1 still has version 4, `updated_at` T, and no new history row; a resolve with version 4 succeeds. | - | BE test |
| AC38 | BR21 | Given Budi deletes card "Siapkan server staging", then the activity log has a `DELETE` row with the email of Budi and a text that holds TKT-1 and the title. A new card holds Budi as creator; after Sari edits it, it holds Sari as last editor. | - | BE test |
| AC39 | BR22 | Given Budi and Sari change the title of card A, and the change of Sari commits after the change of Budi (the test holds the board lock to set the order), then both requests succeed and A holds the title of Sari. | - | BE test |
| AC40 | BR23 | Given Budi presses delete on card A, then a confirmation shows; cancel keeps A, confirm deletes it for good. | ticket detail | FE test + QA |
| AC41 | BR24 | Given Budi adds a card and then sets Sari as its card assignee, then no notification is created for anyone. | - | BE test |
| AC42 | BR25 | Given TKT-1 is `closed`, then its board still loads read only, with every card. | ticket detail | BE test |
| AC44 | BR5 | Given a person holds `ticket:read-own` and `ticket:assign` but neither IT read key, when the person adds a card to an own ticket, then 404 and nothing changes. Given Budi (PIC) holds `ticket:work` but not `ticket:read-assigned`, when Budi adds a card, then 404. | - | BE test |
| AC43 | BR26 | Given the board holds 10 columns and 200 cards, when Andi opens it, then one answer holds all columns and all cards in order. | - | BE test |

QA scope: report needed: black box AC1–AC44, white box BR1–BR26 (QA report in `docs/qa/`, by the
`QA` holder after the FE track).

## Abuse cases

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Requester reads the board | Rina calls the board endpoint of the ticket that Rina created | 403 (neither IT read key); no board field in the detail answer of Rina | BR3, BR4 | `board.route.test.ts` | implemented |
| AB2 | IT Staff reads a foreign board | Dodi calls the board of TKT-1 by number | 404, same as a missing ticket | BR3 | `board-read.service.test.ts`, `board.route.test.ts` | implemented |
| AB3 | Card moved across boards | Budi sends a column id of another ticket's board | 404; nothing changes | BR14 | `board-write.service.test.ts`, `migration/ticket-board.migration.test.ts` | implemented |
| AB4 | Tampered card assignee | Budi sends the id of a person outside TKT-1 | 422; nothing changes | BR15 | `board-write.service.test.ts`, `board.route.test.ts` | implemented |
| AB5 | Cap race | 20 parallel card creates at 199 cards | At most 200 cards; the others get 409 | BR13, BR22 | `board-race.service.test.ts` | implemented |
| AB6 | Delete-and-move race | Column delete and a move into that column in parallel | No card without a column (FK RESTRICT + board lock) | BR10, BR22 | `board-race.service.test.ts`, `board-write.service.test.ts` | implemented |
| AB7 | Two done columns | Two parallel done-mark moves | Exactly one done column (partial unique index) | BR9, BR22 | `board-race.service.test.ts`, `migration/ticket-board.migration.test.ts` | implemented |
| AB8 | Stored XSS | Card title or column name with HTML | Shown as text | BR7, BR12 | `board.route.test.ts`; web `board-tab.test.tsx` | implemented |
| AB9 | Edit after close | Budi changes a card on a `closed` ticket | 409; nothing changes | BR6 | `board-write.service.test.ts`, `board.route.test.ts` | implemented |
| AB10 | Leak through ticket data | Requester reads detail, list, history, notifications | No board data; `tickets.updated_at` unchanged by board edits | BR4, BR20 | `board.route.test.ts` | implemented |
| AB11 | Server fields from the client | Body carries `created_by`, `is_done` on a card, or a `board_id` | 422 (strict schema); the server sets them | BR21 | `board.route.test.ts` | implemented |
| AB12 | Read-only IT Admin edits | Holder of `ticket:read-all` only adds a card | 403 | BR5 | `board-write.service.test.ts`, `board.route.test.ts` | implemented |

## SOP decisions

| Rule | Decision | Reason |
|---|---|---|
| D11 | Cards and empty columns: hard delete. Board: never deleted | Q14, A4; a card is a working note, not a posted record |
| D12 | No version check on board changes (user Q15) | The user accepted lost updates; board changes are not ticket status transitions |
| D13, D14 | Constraints and one board lock for BR2, BR8, BR9, BR10, BR13, BR15 | Invariants must hold under parallel requests (BR22) |
| S05 | Scope = ticket reader gate without `read-own` | Q3 |
| S11 | No idempotency key on board writes. A repeated create gets 409 `BOARD_EXISTS`; a repeated card create makes a second card that the editor deletes | Board writes are working notes with no money, stock, or external effect; the inline add needs no key per open (design D2) |
| D13 | Exception recorded by ARC: "at least one done column" and the caps (10 columns, 200 cards) hold in the service under the board lock only. The DB holds "at most one done" (partial unique), the value range of `position`, the unique name, and the FKs. No trigger | A cross-row count or an "exactly one" needs a trigger; every writer of the three tables is the board service, and it takes the board lock first (flow.md → Lock order). DESIGN review r1 F7 |
| D09 | Renumbering uses one `UPDATE ... FROM (VALUES ...)` per list | No await in a loop; lists are bounded (10, 200) |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | user request 2026-12-25; Problem and impact |
| C2 | Actors, permissions, scope | Clear | user Q3, Q5, Q12; `permissions.ts:14-22` |
| C3 | Scope and non-goals | Clear | user Q1–Q16; A3, A6 |
| C4 | Rules and examples | Clear | BR1–BR26, AC1–AC44 |
| C5 | Data, lifecycle, delete strategy | Clear | user Q11, Q14; A4 |
| C6 | States and transitions | Clear | user Q9; the board has no status of its own; ticket statuses unchanged (BR19, BR20) |
| C7 | UX flow and list mode | Partial | board loads whole (BR26); screens and keyboard path go to `ui.md` (SA, `feature-design`) |
| C8 | Edge, failure, abuse | Clear | BR22; AB1–AB12 |
| C9 | Integrations and background work | N/A | no queue, no S3, no outside system (BR24) |
| C10 | Non-functional, privacy, compliance | Clear | caps BR8, BR13, BR26; audit BR21; personal data: card assignee is an existing person record |
| C11 | Impact on modules and the contract | Clear | Affected; `docs/product-context.md` change (Q3) |
| C12 | Terminology | Clear | new terms Papan (board), Kolom, Kartu, Kolom selesai, Pelaksana kartu (card assignee): approved by the user at the Ready stop 2026-12-25; added to `docs/product-context.md` in design |
| C13 | Completion signal | Clear | AC1–AC44 |

## Clarifications

### Session 2026-12-25

- Q1: Bentuk fitur? → A: Kanban with free columns per ticket (user). The cheaper milestone list and fixed columns were offered and not chosen.
- Q2: Jenis tiket? → A: every request type, optional (user).
- Q3: Siapa melihat? → A: IT only; the Requester does not see the board (user). `docs/product-context.md` changes (weak point 2).
- Q4: Resolve with open cards? → A: allowed, with a warning in the dialog (user).
- Q5: Siapa mengubah? → A: PIC, helpers, IT Admin (user).
- Q6: Kolom selesai? → A: exactly one column carries the done mark; editors move it (user).
- Q7: Hapus kolom berisi kartu? → A: refused until empty, 409 (user).
- Q8: Target kartu? → A: calendar date with a "Lewat target" mark on open cards; no Dasbor, notification, or ticket target (user).
- Q9: Status ubah? → A: ticket with a PIC and status `new`, `in_progress`, `waiting_requester`; read only otherwise (user).
- Q10: Kolom awal? → A: three default columns Belum mulai, Dikerjakan, Selesai (done) (user).
- Q11: Riwayat? → A: activity log only; cards keep creator and last editor; no ticket history, no ticket version (user).
- Q12: Key? → A: existing keys: read `ticket:read-all` or `ticket:read-assigned` as PIC/helper; edit `ticket:work` as PIC/helper or `ticket:assign` (user).
- Q13: Pelaksana kartu? → A: optional, one PIC or helper; kept with a mark after the person leaves (user).
- Q14: Hapus kartu? → A: permanent, with a confirmation; the activity log keeps the title (user).
- Q15: Bentrok? → A: last write wins, no version check (user). Board invariants still use constraints and a lock (BR22, told to the user).
- Q17: Isi log saat kartu dihapus, given the activity log has no ticket scope? → A: ticket number and card title; BR4 names the activity log as an admin audit exception (user, after DESIGN review r1 F2).
- Q18: Audit when the activity log insert fails after the commit? → A: accept the repo pattern; the board change stays and the server log keeps the row data; BR21 says "best effort" (user, after DESIGN review r3 F6).
- Q16: Batas? → A: "1, intinya konsep bisa anda pelajari dari notion" (user): 10 columns, 200 cards, title 120, notes 2000; the board loads whole; Notion is the reference for the concept (Practice lines).
- ASSUMPTION A1: column name 1 to 40 characters after trim, unique per board without case → BR7.
- ASSUMPTION A2: a new card goes to the bottom of its column → BR14.
- ASSUMPTION A3: no notification for board events → BR24.
- ASSUMPTION A4: no action deletes a board → BR25.
- ASSUMPTION A5: progress shows on the board to every board reader; nowhere else → BR18.
- ASSUMPTION A6: Antrean Saya, the IT work calendar, the Dasbor IT, and the menu counters show no board data.
- ASSUMPTION A7: a card target date in the past is accepted (it shows "Lewat target" at once).

### Design session 2026-12-25

- D1: Lokasi papan? → A: a fourth tab "Papan" on the ticket detail, IT readers only; columns scroll sideways inside the tab (user). Floorplan stays object page (DS-F03).
- D2: Tambah kartu? → A: "+ Kartu" at the bottom of a column, title inline, Enter saves; the other fields through the Ubah kartu dialog (user).
- Design default (no question; `DESIGN.md` rules decide): card edit is a dialog (4 fields, DS-F04); the keyboard and phone path of a move is "Pindahkan ke…" and "Geser ke kiri/kanan" (DESIGN → Accessibility); every board action is secondary (DS-B01); no confirm for a move or a done-mark change (DS-M03).
- ARC decisions (no user question; technical): two new `ticketScope` families `board` and `boardEdit` on existing keys; lock order tickets `FOR SHARE` → helpers → `ticket_boards` `FOR UPDATE`; every write answers the whole board; positions 0-based and renumbered under the lock (flow.md).

## Ready

Ready: 2026-12-25, user (SA Mikael) — the Definition of Ready holds (`feature-discovery` step 7). The user approved the terms of C12 and the `docs/product-context.md` change at the Ready stop. Next: `SA` writes the `ui.md` requirements (`feature-design` step 6 part A).

### SA hand-off (2026-12-25, `SA` Mikael, `feature-design` step 6 part A)

- Files: README.md (discovery, design clarifications D1, D2) and ui.md (Screen flow, Elements, Permission matrix), commit `ddfa646b`; `docs/product-context.md` terms and scope line.
- Self-review result: PASS. Every user answer Q1–Q16, D1, D2 is in the docs. Every BR has an AC; every rejecting BR (BR2, BR3, BR5–BR10, BR12, BR13, BR15) has a negative AC. Every `Elements` row names its data and endpoint. No permission matrix cell is empty. Assumptions are rows A1–A7.
- Open questions for `ARC`: none. ARC decides the lock order, the `ticketScope` families, and the error codes (api.md, flow.md).
- Next: `ARC` (Mikael).

## Open questions

None.
