# Backend security evidence — ticket-kanban, track be

Skill: backend-security-review
Scope: apps/api (`git diff 1abcf863..HEAD`: `modules/application/ticket/board/` schema re-export, service, controller, route; the mount in `ticket.route.ts`; 14 files, tests and `apps/api/docs/DATABASE.md` included), with the contract it imports (`packages/shared/src/ticket/board/board.schema.ts`, `packages/shared/src/rbac/scope.ts`).
Reviewer: claude:sonnet (BE self-review, `backend-security-review`, T11). Launch ends at `Outcome: checkpoint`. No finding is fixed in this launch.

Findings: 1 high (F1), 1 low (F2). Both fixed. Details below.
Remediation: F1 fixed in the contract by ARC (`90533b73`) and tested by BE (`d56ec536`). F2 fixed by BE (`031f3eb4`).
Re-review: 2026-12-25, commits `90533b73`, `d56ec536`, `031f3eb4`; CODE r1 fixes `faace39b`, `13102f9c`, `b116d4db`, `29ac8e34` (race timing of moves, duplicate-name check in SQL, test gaps); records `docs/reviews/2026-12-25-ticket-kanban-code-be-r1-{B,C1,C2}.md`; CODE r2 fixes: race holder chain count, N6 status and code, Requester snapshot before the board, shared column name schema, abuse table wording (`docs/reviews/2026-12-25-ticket-kanban-code-be-r2-{S,T}.md`). NUL, LF, and U+202E in a column name (create, rename) and a card title (create, PATCH) give 422 and change nothing; NUL and U+202E in notes give 422; LF and tab in notes are accepted. Mutation run: without the title check the three card-title tests fail. `grep Unsafe` in `src/test/ticket/board/` finds nothing. Board tests, route-key test, migration tests, gate, shared tests, web typecheck, and parity pass (see the ledger of the launch).
Status: PASS

Routes reviewed: 11 (`GET /:number/board`; `POST /:number/board`; `POST /:number/board/columns`; `PATCH`, `DELETE`, `POST …/move`, `POST …/done` on `/:number/board/columns/:column_id`; `POST /:number/board/cards`; `PATCH`, `DELETE`, `POST …/move` on `/:number/board/cards/:card_id`). Sibling routes of the ticket module: no change.

## Findings

### F1 (high, fixed) — Control characters and NUL pass the board text schemas (S26, E04, H02, A10, API3; L201, L202, L139)

Where: `packages/shared/src/ticket/board/board.schema.ts` — `ColumnNameSchema`, `CardTitleSchema`, `CardNotesSchema`. None has the check of `packages/shared/src/lib/text.ts` (`noControlCharacters`, `noControlCharactersMultiline`). Every other free-text body of the ticket contract has it (for example `ticketTextRequest` in `reply.schema.ts:12-17`).

Evidence (probe through the route with a `ticket:work` token, run on 2026-12-25 in a scratch test that was deleted after the run):

| Field | Value | Result |
|---|---|---|
| card title (`POST /cards`) | `a\u0000b` | 500 `INTERNAL_SERVER_ERROR` |
| card notes (`PATCH /cards/:id`) | `a\u0000b` | 500 |
| column name (`POST /columns`) | `a\u0000b` | 500 |
| card title | `a\nb` | 201, stored with the newline |
| column name | `a\u202eb` (bidi override) | 201, stored |

Risk: any editor makes the API answer 500 with one request (Postgres refuses a NUL byte in a text column). A line feed, a C1 control, or a bidi control in a title or a column name is stored and shown to every IT reader: the text can hide or reverse the display order of what follows it. The log row is safe: `board.controller.ts` strips control characters from the whole log text (S26, L139), and the delete row is the only row that holds a user value.

Proposed fix (owner: ARC for the contract, then BE for the tests):
1. In `board.schema.ts`, add `.check(noControlCharacters("Nama kolom"))` after `.max(...)` of `ColumnNameSchema`, `.check(noControlCharacters("Judul kartu"))` to `CardTitleSchema`, and `.check(noControlCharactersMultiline("Catatan"))` to `CardNotesSchema` (the notes are a `<textarea>`).
2. Add the boundary cases to `packages/shared/src/ticket/board/board.schema.test.ts`: NUL, LF in a title or a name, a bidi control; LF and tab in notes pass.
3. BE: add a route test per field in `apps/api/src/test/ticket/board/board.route.test.ts`: NUL gives 422 `VALIDATION_ERROR` with a `karakter kontrol` message on the field, and no row is written (as `ticket.text-nul.route.test.ts`).
4. The S26 log test (`control characters in a card title never reach the log row`) keeps its fixture through Prisma, so it stays valid after the fix.

Disposition: fixed. Contract: `90533b73` (ARC). BE route tests: `d56ec536`.

### F2 (low, fixed) — A test helper uses `$executeRawUnsafe` (D04, BSEC003 scope note)

Where: `apps/api/src/test/ticket/board/board.fixture.ts` → `withFailingLogInsert`. A DDL statement (`CREATE TRIGGER … WHEN (NEW.email LIKE '<prefix>%')`) cannot take a bound parameter, so the helper builds it from the test prefix after it removes every character outside `[a-z0-9-]`.

Risk: low. The helper is test code on the `_test` database, the only caller passes the constant `tbo-`, and `check:security` scans production source only. A later caller could pass a value from outside.

Proposed fix: replace the prefix parameter with the constant `tbo-` in a tagged `$executeRaw` template (`WHEN (NEW.email LIKE 'tbo-%')`), so the file has no Unsafe call. Disposition: fixed in `031f3eb4`: the helper hard-codes `tbo-` and uses a tagged `$executeRaw`.

## Checked, no issue

- Authorization (S01, S05, S10, T02): 11 of 11 registrations start with `requireAnyPerm(...)` and name `PERMISSIONS.ticketing.<leaf>` themselves (BSEC001; the arch test `rbac-keys.arch.test.ts` matches the 11 rows of `ticket-route-keys.table.ts`). The read guard is `ticketReadAll` or `ticketReadAssigned`; every write guard is `ticketWork` or `ticketAssign`. 401 for every route (`route-keys.route.test.ts` and `board.route.test.ts`), 403 with a token that has `is_system: false` (Rina on the read; the read-all-only token on all ten writes). The actor is `sessionSub(c)` and `sessionActor(c)`; `created_by_id` and `updated_by_id` come from the session person, never the body (S10).
- Scope and IDOR (S05, AB2, AB3, AC5, AC9, AC44): the service decides the `board` family (404 `TICKET_NOT_FOUND`, the same body as a missing ticket) before the `boardEdit` family (403 `BOARD_EDIT_FORBIDDEN`), then the window (409), then the board row. Every column and card lookup uses `id` AND `ticket_number`; the later `update` and `delete` run on an id that this lookup returned, under the board lock. A column or a card of another board gives 404 on all ten write routes (tests).
- SQL (D04, D05, D09, BSEC003): every raw statement is a tagged template or `Prisma.sql` with `Prisma.join`; the only dynamic fragments are `Prisma.sql` values built from bound parameters. No `$queryRawUnsafe` in `src/`. The order statements write a whole list with one `UPDATE … FROM (VALUES …)`; no `await` in a loop over rows; the board answer is three queries with the persons joined.
- Input (H02, H03, S06): every body goes through `validate("json", …)` with a strict schema (AB11 tests: `created_by_id`, `is_done`, `ticket_number`, `board_id`, `id` give 422); params through `validate("param", …)`; `limitDeleteBody` (32 KiB) on every write, 413 tested. Title, name, notes, and positions have maximum values in the shared schema. A timestamp `target_date` and `0000-01-01` give 422; `9999-12-31` is accepted and stored.
- Data exposure (H04, E04, S03): the answer is a mapped DTO. It holds person `id` and `name` of the card assignee, the creator, and the last editor, for IT readers only; no email, no `sub`, no ticket number (test). The Requester sees nothing (AC6, AB1, AB10 tests through the list, the detail, the history, the thread, and the notifications). No existing ticket response gains a board field (L034).
- Logging (S02, S26, L139, A09): every changing write calls `logActivity` after the service succeeds (R002 passes); the done mark on the done column writes no row (tested); the log text is `Papan TKT-<n>: <change>` and holds a user value only on a card delete (Q17); `stripControlCharacters` runs on the whole text. A failed log insert keeps the change and writes the description to the server log (Q18, tested with a database trigger, because a `spyOn` on `prisma.loggingActivity.create` does not reach the Prisma delegate).
- Fraud and integrity (S10–S19, D12–D14): invariants have constraints (`ticket_board_columns_one_done`, `ticket_board_columns_name_ci`, four CHECKs, composite FK, RESTRICT keys; migration test) and the service checks them under one lock order: `tickets` `FOR SHARE` → helper read → `ticket_boards` `FOR UPDATE`. L061: no other code writes the three board tables, and no ticket writer locks a board row, so no cycle exists. Race tests hold the board lock with a separate `pg` client and removing the `FOR UPDATE` makes 9 of 11 race tests fail (mutation run). No idempotency key on board writes is the recorded SOP decision S11 (working notes, no money, stock, or external effect).
- Resource consumption (S22, D10, API4): at most 10 columns, 200 cards, and one answer of at most 200 cards (BR26); body 32 KiB; the transaction timeout is 30 s, below the 60 s request timeout. The `GET` takes no lock.
- Configuration, jobs, outbound calls, organization scope (S04, S07, S08, J04, S21, S09): n/a. The change adds no variable, dependency, queue, outbound call, or organization boundary.

## Business rule test map (checklist 0)

| Rules | Test |
|---|---|
| BR1–BR3, BR5, BR6 | `board-read.service.test.ts`, `board-write.service.test.ts`, `board.route.test.ts` (AC1–AC13, AC44) |
| BR7–BR11 | write and route tests (AC14–AC22) plus the migration test |
| BR12–BR16 | write and route tests (AC23–AC31) |
| BR17, BR18, BR26 | read tests (AC32–AC34, AC43) |
| BR20, BR24, BR25 | AC37, AC41, AC42 |
| BR21 | route test (AC38, Q17, Q18) |
| BR22 | `board-race.service.test.ts` (AC3, AC16, AC19, AC21, AC39, AB5) |
| BR4 | route test (AC6, AB1, AB10) |
| BR19, BR23 | FE track (resolve dialog, confirmation); the server never refuses a resolve for open cards (AC37 resolves after board writes) |

## Coverage (owasp.md)

- Idempotency: n/a. Board writes carry no idempotency key (SOP S11 decision in the README: working notes, no money, stock, or external effect). A repeated create gets 409 `BOARD_EXISTS`; a repeated card create makes a second card that the editor deletes.
- Race conditions: not found. One board lock per write, constraints behind it, held-lock race tests for AC3, AC16, AC19, AC21, AC39, and AB5 (20 parallel creates at 199 cards end at 200). Mutation run: without the `FOR UPDATE`, 9 of 11 race tests fail. CODE r1 added: two races behind a ticket writer (a helper removal and a resolve commit while a board write waits: 404 `TICKET_NOT_FOUND` and 409 `BOARD_READ_ONLY`; without the `FOR SHARE` both fail), and moves time `updated_at` with `statement_timestamp()` (with `NOW()` both move tests fail).
- N+1: not found. Hand review (T09: no statement-count helper exists, so "T09 helper missing"): no `await` in a loop; the answer takes three queries; each order write is one statement per list.
- A01 Access control / API1 / API5 / API7: not found. Guards, scope families, 404 for hidden boards, 403 for readers who cannot edit; tests listed above. Tenant isolation: n/a (S09). No outbound request (API7 n/a).
- A02 Misconfiguration / API8: not found. Body limit on every write; no CORS, header, or debug route change.
- A03 Supply chain: n/a. No dependency changed; `bun audit` not needed.
- A04 Cryptography: n/a. No token, key, or secret code changed.
- A05 Injection: not found after the re-review. F1 (control characters in stored text) was fixed in the contract (`90533b73`) and is tested through the routes (`d56ec536`); the log text is stripped. SQL: not found (tagged templates only; the duplicate-name check is a tagged query with `lower()`; F2 was test code, fixed in `031f3eb4`).
- A06 Insecure design / API6: not found. Abuse-case walk below; invariants have constraints; the server computes creator, last editor, positions, and marks.
- A07 Authentication / API2: n/a. No authentication or session code changed; the routes sit behind `authenticate`.
- A08 Data integrity: not found. Activity log on every changing write (best effort by decision Q18); board writes never touch the ticket row, its version, or its history (AC37).
- A09 Logging and alerting: not found. Controlled log text; no secret in a log row; alerting has no rule (as `owasp.md`).
- A10 Exceptional conditions: not found after the re-review. A NUL byte now gives 422 (F1 fixed); the original 500 stays in Findings as history. The mapped business errors are `AppError` subclasses with Indonesian messages. An unmapped Prisma error (not P2002 on the paths that map it) is rethrown to the global error handler, which answers 500 without Prisma text.
- API3 Object properties: not found. Strict request schemas; a mapped response DTO; the server sets creator, last editor, and marks. F1 touches the text values only.
- API4 Resource consumption: not found. Caps in the schema and under the lock; body 32 KiB; no new unbounded query.
- API9 Inventory: n/a for this launch. The 11 routes are in `docs/modules/ticket/board/api.md`; the Postman collection and `docs/modules/rbac/api.md` rows belong to the ARC records task (T19).
- API10 Third-party APIs: n/a. No third-party call.

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| `POST /board` | ok (strict body, AB11) | ok (409 `BOARD_EXISTS`, race test) | ok (403, 404) | ok (404) | n/a | ok (409 `BOARD_READ_ONLY` on a closed ticket) | n/a |
| `POST /board/columns`, `PATCH`, `…/move`, `…/done`, `DELETE` | ok (strict body) | ok (name taken 409; done mark on the done column no change) | ok | ok (column of another board 404) | ok (position 0..9, 10 columns) | ok (409 read only) | ok (F1 fixed, `d56ec536`: NUL, LF, and U+202E in a column name or a card title, and NUL and U+202E in notes, give 422; LF and tab in notes are accepted and stored) |
| `POST /board/cards`, `PATCH`, `…/move`, `DELETE` | ok (strict body; creator and editor from the session) | ok (a repeated create makes a second card by SOP S11) | ok | ok (card or column of another board 404, AB3) | ok (position 0..199, 200 cards, title 120, notes 2000) | ok (409 read only) | ok (F1 fixed, `d56ec536`: NUL, LF, and U+202E in a column name or a card title, and NUL and U+202E in notes, give 422; LF and tab in notes are accepted and stored) |
| `GET /board` | n/a | n/a | ok (Rina 403, Dodi 404) | ok | n/a | ok (loads read only) | n/a |
