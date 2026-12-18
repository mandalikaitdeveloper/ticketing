# QA: ticket-request (S2), backend only

Date: 2026-12-17 · Branch: none (BE track merged to `main` in PR #108; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-request](../plans/2026-12-16-ticket-request.md)
Modules: [ticket](../modules/ticket/README.md)
Head commit: `e05950a` (`origin/main`, merge PR #160) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS on `e05950a` and again in the regression on `b533e56`. WB19 (migration) is PASS through the CI migration run on `b533e56`. Three rows stay UNVERIFIED with a reason and a covering proof (BB47 → WB5, WB11; BB48 → WB16; BB49 → WB8). The UI-only rows are N/A (BB50, WB20). No high or medium finding.

> Scope: backend only, by the QA holder's decision of 2026-12-17. The FE track is on `main` since PR #162. The screen parts are covered by `docs/qa/2026-12-17-ticket-fe-takeover.md`.
> `docs/qa/README.md` names one report per branch. This file is a BE-only report on `main`; the name suffix `-be` is the user's choice, not a repo rule.
> `main` holds S3 to S12 on top of S2. The answers therefore carry fields of later slices (for example `allowed_actions` holds `reply` and `remove` from S3), and the create is multipart since S3 (N2). QA tests the S2 rules on that code.

## Environment

- Same environment as `docs/qa/2026-12-17-ticket-roles-department-be.md` → Environment: API `127.0.0.1:4110` (`NODE_ENV=development`, worktree of `e05950a`), worker running, database `ticketing_qa_bb_test` and Redis `REDIS_DB` 4 in the disposable containers `ticketing-qa-pg` (`127.0.0.1:55433`) and `ticketing-qa-redis` (`127.0.0.1:56380`). No container of another project was used.
- Provider: the scratch OpenID Connect stub on `127.0.0.1:3910` (not ERP-FLAMBOYAN). Every account logs in through the real API flow.
- Accounts (stub claims, no password exists): Rina, Dani, Ana, Bob, Cia, Hana (Requester preset, `gudang-t5`, display name "Gudang"), Gita (Requester, no division), A1 (IT Admin preset), S1 (IT Staff preset), Z (`is_system`, no key), Eka (Requester + IT Staff).
- Fixtures in the disposable database, as the AC rows allow ("set by a test"): two inactive categories and one category set inactive after use (`INSERT`/`UPDATE categories`); one ticket moved to an inactive category (`UPDATE tickets SET category_id`); one resolved ticket with `resolved_at` and `close_allowed_at` moved into the past, inside the CHECK `tickets_close_after_resolve`. Every other state comes from the real S5 and S6 endpoints.
- Run: `t5` (clean, 47 checks) plus `c1` (the `closed` state, BB29b). The note under BB20b names one check from run `t2`.

### Gate and automated tests (`e05950a`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions "0 error, 0 warn"; arch 22 pass; `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on 14 ticket files (`ticket.create.service`, `ticket.create.files.service`, `ticket.list.service`, `ticket.read.service`, `ticket.edit-locked.service`, `ticket.route`, `route-keys.route`, `ticket.utils`, `ticket.text-control.route`, `ticket.text-nul.route`, `ticket.validation-messages.route`, `ticket.suggestion.service`, `clock-default`, `clock-default.offset`) plus the S1 files | 0 | 752 pass, 51 skip, 0 fail. The skips are `clock-default.offset.test.ts:34`, run inside the child process of `clock-default.test.ts` |
| `NODE_ENV=test bun test --serial src/test/ticket/ticket.change.service.test.ts src/test/middleware` | 0 | 113 pass, 0 fail (7 files) |
| `bun test src/ticket src/lib/text.test.ts …` (in `packages/shared`) | 0 | 536 pass, 0 fail |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database |

### Regression on `b533e56` (2026-12-18)

`origin/main` moved after the run above. PR #168 to PR #173 merged: the Issue #148 fixes (PR #169, PR #170), the BE gap tests (PR #171), and docs. QA moved the test worktree to `b533e56` (CI "SOP Gate" success, `ci-ok` green). QA restarted the API and the worker from that commit and reset the black box database and Redis db 4 to empty. The containers `ticketing-qa-pg` and `ticketing-qa-redis`, the OpenID Connect stub, and the S3-type fake were reused. Port 5432 was not touched.

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | Bun 1.4.5 matches the pin |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch 22 pass, `tsc --noEmit` clean |
| `bun run --cwd packages/shared gate` | 0 | `tsc --noEmit` clean; 724 pass, 0 fail (36 files) |
| `bun run --cwd apps/api test` (full suite, `ticketing_qa_test`) | 0 | 2,883 pass, 0 fail, 0 skip (170 files) |
| `bun scripts/check-parity.ts --strict` | 0 | 0 error, 0 warn |
| `bun run --cwd apps/api test:migration` | not run locally | The script accepts only a local `:5432` database, and port 5432 belongs to another project. CI ran it on `b533e56`: run `50147767269`, job `backend-migration`, 170 pass, 0 fail (14 files) |
| black box driver of this report, run `g2` on `b533e56` | 0 | `s2`: 47 checks, 47 PASS; the `closed` state (BB29b): 1 check, 1 PASS |

- Production code changed since `e05950a` that this slice uses: `ticket.utils.ts` → `transition` (Issue #148 G07: a guard replaces `state!`); `ticket.service.ts` (A02: `waitSchedulePatch` reads holidays through `tx`, not on the S2 path); the integer range of `:number` (PR #166, L205). BB10, BB24, and BB26 to BB30 ran again on that code.
- Issue #148 items for this slice: G07 and A02 are verified by a code read (`ticket.utils.ts:127-130`, `ticket.service.ts:707`) and pass in the full suite.
- Limits: `test:migration` ran in CI only. BB47 (forced failure), BB48 (production limits), and BB49 (held lock) stay UNVERIFIED. The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/ticket/README.md`. Real HTTP against `127.0.0.1:4110`. The evidence is the status line or the response excerpt that the driver printed. No token, cookie, or code appears.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, AC13, BR1–BR3, BR5, BR7, BR17 | main | Rina `POST /api/app/tickets` (multipart: title "Printer lantai 2 mati", `incident`, "Perangkat kerja", description, new key); `GET` detail; `GET` list | 201; `new`; requester Rina; version 1; priority and target null in detail and list; department "Gudang"; `replayed: false` | 201; `new`; Rina; v1; null/null in both; "Gudang"; `false`; 1 row added | PASS | response excerpt. "Belum ditetapkan" text: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB2 | api.md answer, H04 | main | Keys of the create answer | no `idempotency_key`, `request_hash`, `requester_id`, `sub` | none of them present | PASS | key list |
| BB3 | api.md POST (activity log) | main | Row check of `logging_activities` after BB1 | 1 `CREATE` row "Tiket TKT-<n>" | 1 | PASS | row count |
| BB4 | AC30 (data), AC31 (data), BR16, BR18 | main | Detail `allowed_actions` and `created_at` | holds `edit` and `cancel`; `created_at` ISO UTC with `Z` | `["edit","cancel","reply","remove"]`; `…T16:15:31.340Z` | PASS | response excerpt. "Menunggu ditinjau tim IT." and the WIB display: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB5 | AC2, AC3, AC4, BR1 | permission | A1, S1, Z `POST /tickets`; no token `POST /tickets` | 403, 403, 403, 401; no row | 403, 403, 403, 401; +0 rows | PASS | status lines, row count |
| BB6 | AC2 (Eka), rbac AC9, rbac BR7 | permission | Eka (Requester + IT Staff) `POST /tickets` | ticket README AC2 says 403; rbac AC9 (the later decision, union rule) says 201 | 201 | PASS | status line. QA follows rbac AC9; see Q1 |
| BB7 | AC5, AC8, BR2 | boundary | Title 120 + description 4000; title 120 + 2 trailing spaces | 201, 201; stored title length 120 | 201, 201; 120 | PASS | status lines |
| BB8 | AC6, AC7, BR2 | negative | Title 121; description 4001; a form with only the key; a title of spaces | 422 with a message on each field; no row | 422 "Judul maksimal…"; 422 "Deskripsi maksimal…"; 422 with `title`, `type`, `category_id`, `description` in `details` ("… wajib diisi/dipilih"); 422; +0 rows | PASS | `details` excerpt |
| BB9 | L201, L202, BR2 | negative | Create with: title NUL, tab, LF, U+0085, U+202E, DEL; description NUL, BEL, U+202E, U+2066, U+009B; description with tab, LF, CR | 422 for each control character, never 500; 201 for tab/LF/CR in the description | 422 ×11; 201 | PASS | status per case |
| BB10 | AC9, BR3 | main | One ticket of each type | 4 × 201, all `new` | 4 × 201/`new` | PASS | status lines |
| BB11 | AC10, AC11, AC12, BR3–BR5, AB1, AB14 | negative | Type `other`; inactive category; unknown category; category `abc`; category = a person id; extra `priority`, `status`, `requester_id`, `department_id`, `number`, `version`; then "Jaringan" | 422 ×11 (the inactive one names `category_id`); no row; "Jaringan" 201 | 422 ×11; names `category_id`; +0 rows; 201 | PASS | status lines, row count |
| BB12 | AC14, AC15, BR6 | main | Two creates one after the other; Rina and Dani at the same moment | second number larger; both parallel 201 with different numbers; integer number | 153 < 154; 201/201, 155/156 | PASS | response excerpt. "TKT-" display: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB13 | AC16, BR8, S1 AC20 | main | Dani (department "Gudang") creates; ERP moves him to `finance` and renames him; he logs in and opens the ticket | department stays "Gudang"; requester shows the new name | "Gudang"/`gudang-t5`; "Dani Baru t5" | PASS | response excerpt. Closes S1 AC20 |
| BB14 | AC17, BR8, BR27 | main | Gita (no division) creates and lists | 201; `department: null`; list 200 with the ticket | 201; null; 200, total 1 | PASS | response excerpt. "Tanpa departemen": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB15 | AC19, BR10, AB9 | main | Create with title `<script>alert(1)</script>` and an `<img onerror>` description; `GET` detail | stored and returned as typed, JSON content type | as typed; `application/json` | PASS | response excerpt. "No script runs" in the list and detail: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB16 | AC20, AC32, BR11, BR19, BR20 | main | Rina cancels with `{version:1}` only; `DELETE /tickets/<n>`; list `status=cancelled` | 200 `cancelled` v2; DELETE 404; still listed | 200 `cancelled` v2; 404; listed | PASS | status lines |
| BB17 | AC32, BR20 | main | `GET /changes` of that ticket | a `cancelled` row by Rina, no reason | `created`/Rina, `cancelled`/Rina | PASS | response excerpt |
| BB18 | AC21, AC24, BR12, BR14 | main | Ana has 25 tickets, Bob 3; Ana pages 1 and 2 (default `take`); Bob lists | 20 + 5, total 25; Bob total 3 | 20/25, 5; 3 | PASS | response excerpt |
| BB19 | AC26 (part), AC46 (order), BR14 | main | Ana edits her third ticket; `GET ?take=3` | the edited ticket first | first = the edited number | PASS | response excerpt. The `waiting_requester` first part is S6 BR29 (out of S2) |
| BB20 | AC27, BR15 | main | Cia has "Akses folder Gudang" (`access`) and "Printer mati" (`incident`): `type=access`; `search=PRINTER`; `search=TKT-<n>`, `tkt-<n>`, `<n>` of the first | only the first; only the second; only the first (three forms) | as expected; 1/1/1 | PASS | response excerpt |
| BB20b | AC27 (edge), A3 | boundary | A number search when another own ticket has the digits in its title | README A3 and AC27 do not say | run `t2`: `search=TKT-19` gave #19 and #38 ("Ana 19"). Run `t5` (no digit overlap): only the number | PASS (observed) | response excerpt. See Q2 |
| BB21 | AC25, AC28, BR14, BR15, AB11 | boundary | `take=101`, `page=0`, `owner=dani`, search 101 chars, `%`, `'; --`, `status=bogus`, `take=10000`, `status=cancelled` | 422, 422, 422, 422, 200, 200, 422, 422, 200; `%` matches nothing | as expected; `%` total 0 | PASS | status per case |
| BB22 | AC22, BR12, AB2, AB10 | permission | Bob `GET` Ana's ticket, a missing number, and Ana's `/changes` | 404 `TICKET_NOT_FOUND`, the same body (without `requestId`) for foreign and missing | as expected; same body | PASS | body compare |
| BB23 | AB10 | abuse | Bob tries two numbers of Ana and one missing number | 404 each, same body | 404 ×3, same body | PASS | status lines |
| BB24 | api.md `:number` param | boundary | `GET /tickets/abc`, `/0`, `/-1`, `/1.5`, a 20-digit number | 422 each, never 500 | 422 ×5 | PASS | status lines |
| BB25 | AC23, AC49, AC33 (Dani), BR12, BR13, BR19, AB3, AB4 | permission | On a `new` ticket of Rina: A1, S1, Z list / edit / cancel; A1, Z open; S1 (not assignee) opens; Dani edits and cancels; no token edit, cancel, list | 403 ×9; 200, 200; 404; 404, 404; 401 ×3; ticket unchanged | as expected; `new\|1` | PASS | status lines, row check |
| BB26 | AC36, AC51, BR23, AB6 | main | Edit v1; cancel v1; cancel without version; cancel with `"2"` (string); cancel v2 | 200 v2; 409 `STALE_VERSION`; 422; 422; `new\|2` in between; 200 `cancelled` v3 | as expected | PASS | status lines, row check |
| BB27 | AC34, AC50, BR21, BR22, AB5 | negative | Second cancel and an edit of the cancelled ticket with the current version; detail | 409 `INVALID_STATUS_TRANSITION` ×2; no change; no `edit`/`cancel` in `allowed_actions` | as expected; `cancelled\|3`; `[]` | PASS | status lines. The hidden buttons: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB28 | AC29, BR16 | main | `GET /changes` of the BB26 ticket | 3 rows, oldest first: `created`, `edited`, `cancelled`, actor Rina, each with a time | as expected | PASS | response excerpt |
| BB29 | AC33, AC35, AC50, BR19, BR22, AB5, S5 AC54/AC55 | negative | Tickets brought by the real S5/S6 endpoints to: `new` with an assignee, `in_progress`, `waiting_requester`, `resolved`, `rejected`. Rina edits and cancels each with the current version | 409 on both; no change; no `edit`/`cancel` offered | 409 `INVALID_STATUS_TRANSITION` ×10; unchanged; not offered | PASS | status lines, row check. The `closed` part of this run did not reach `closed` (fixture refused by a CHECK); BB29b covers it |
| BB29b | AC35 (closed), BR21, BR22 | negative | Resolved ticket; `resolved_at` and `close_allowed_at` moved into the past (CHECK kept); S1 closes; Rina edits and cancels | close 200 → `closed`; 409 ×2; no change | as expected; `closed\|5` | PASS | status lines (run `c1`) |
| BB30 | AC37, BR24, AB7 | abuse | Two cancels with version 1 at the same moment; an edit and a cancel with version 1 at the same moment | one 200 and one 409 each time; 1 `cancelled` row | 200/409 (`STALE_VERSION`); 1 row; 200/409 | PASS | status lines, row count |
| BB31 | AC40, BR26, AB8 | main | The same create (key K1) twice | 201, then 200 `replayed: true`, same number; 1 row for K1 | as expected | PASS | status lines, row count |
| BB32 | AC41, BR26, AB8 | abuse | The same create (key K2) twice at the same moment | one ticket; both answers hold it | 201/200, same number; 1 row | PASS | status lines, row count |
| BB33 | AC42, BR26, AB15 | negative | Key K1 with another title | 409 `IDEMPOTENCY_CONFLICT`; still 1 row | as expected | PASS | status line |
| BB34 | AC43, BR26 | negative | Create without a key; key `not-a-uuid` | 422 ×2; no row | as expected | PASS | status lines |
| BB35 | AC44, BR26, AB15 | main | Dani sends Rina's key K1 with his own body | 201, his own ticket | 201; another number; requester Dani | PASS | response excerpt |
| BB36 | AC60, BR26, L185 | main | Rina edits the title of the K1 ticket, then replays the first body | 200 `replayed: true`, the edited title, version 2 | as expected | PASS | response excerpt |
| BB37 | AC63, BR26, BR4 | main | Create on category C (key K3); C set inactive; replay K3 | 201, then 200 `replayed: true`, same number | as expected | PASS | status lines |
| BB38 | AC45, BR27, AB16 | permission | Hana creates 2 tickets; ERP removes all her keys; she logs in again; list, open, cancel | 403 ×3; both tickets unchanged | 403 ×3; 2 rows unchanged | PASS | status lines, row count |
| BB39 | AC46, AC47, BR28, BR29 | main | Rina edits title, type `access`, category "Akun dan akses", description with v1; `GET /changes` | 200; new values; `new`; v2; the `edited` row holds old and new of each changed field | as expected | PASS | response excerpt |
| BB40 | AC48, AC52, BR2, BR4, BR5, BR28, AB1, L202 | negative | Edit with: title 121, description 4001, type `other`, inactive category, extra `status`, `priority`, `requester_id`, `department_id`, no version, version 0, title NUL, description U+202E | 422 ×12; ticket unchanged | 422 ×12; `new\|2` | PASS | status lines |
| BB41 | AC54, BR29 | main | Edit with the stored values and v2 | 200; v2; no new history row | 200 v2; 2 rows | PASS | row count |
| BB42 | AB11, S06 | boundary | `PATCH` with a 40 KB JSON body | 413 `PAYLOAD_TOO_LARGE` | as expected | PASS | status line |
| BB43 | AC62, BR4, BR28, AB14 | main | Ticket on an inactive category (fixture): edit keeping it; then edit to another inactive category | 200; then 422 naming `category_id`, no change | 200; 422; `new\|2` | PASS | status lines |
| BB44 | AC64, AC65, BR33 | main | A1 `POST /change-type` (`service`, "Jaringan"); Rina edits with another type, then another category; then with the stored type and category | before: `type_category_locked` false; 409 `TYPE_CATEGORY_LOCKED` ×2, no row, version kept; then 200, the `edited` row holds only title and description, locked true | as expected | PASS | response excerpt, row count |
| BB45 | BR5, api.md create (multipart since S3) | negative | Create as JSON; multipart with a repeated `title` part; multipart with an unknown part | 422 ×3; no row | as expected | PASS | status lines |
| BB46 | AC11 (list), api.md categories | main | Rina `GET /tickets/categories`; without token | 200, active only (no QA inactive rows); 401 | 200, 5 items; 401 | PASS | response excerpt |
| BB47 | AC18, AC53, BR9, BR29 | negative | A failed history write during create or edit | – | not run: needs a forced database failure inside the transaction | UNVERIFIED | covered by WB5, WB11 |
| BB48 | AC56, BR31, AB12 | abuse | More than 100 requests in 15 s with production limits | – | not run: the black box API runs with development limits (10 000 / 300 s) | UNVERIFIED | the limiter tests in WB16 |
| BB49 | AC61, BR26 | abuse | An edit that lands between the first insert and the replay | – | not run: needs a held lock inside the request | UNVERIFIED | covered by WB8 |
| BB50 | AC38, AC39, AC55, AC57, AC58, AC59, AC66 (screen only); BR25, BR30, BR32, BR34; AB13 | – | Draft loss, logout confirm, password warning, discard dialog, calendar hint | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## White box

Code at `e05950a`. Each named test file was opened before the row was written (L184).

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR13, BR27 | `apps/api/src/modules/application/ticket/ticket.route.ts:40-42`, `:54-66`, `:74-89`; `apps/api/src/middleware/permission.ts:15-29` | per-action key before `validate`; `ticket:create` is an actor key, so `is_system` without it gets 403 | `apps/api/src/test/ticket/ticket.route.test.ts` → "AC4, AC3: 401 without a token on each endpoint", "AB1: the role check runs before the ticket lookup: …", "AC45: a Requester key with no person row gives 403 on each Requester and reader endpoint" | PASS | |
| WB2 | BR2, BR3, BR5, BR10, L202 | `packages/shared/src/ticket/ticket.schema.ts:26-51` | trim; 1–120 / 1–4000; `noControlCharacters` (title), `noControlCharactersMultiline` (description); strict object | `packages/shared/src/ticket/ticket.schema.test.ts`; `apps/api/src/test/ticket/ticket.text-control.route.test.ts`; `ticket.text-nul.route.test.ts`; `ticket.create.service.test.ts` → "AC5: a title of 120 and a description of 4000 characters are stored", "AC8: the trimmed text is stored …" | PASS | |
| WB3 | BR4 | `apps/api/src/modules/application/ticket/ticket.service.ts:962-963` (create), `:568-572` (edit) | create: active only; edit: the current category may stay inactive, another must be active | `ticket.create.service.test.ts` → "AC11 and AB14: an inactive category and an unknown id give 422 on category_id and create nothing"; `ticket.change.service.test.ts` → "AC62 (A7): the current category may stay inactive; another inactive category gives 422" | PASS | Security evidence F2: the check before the insert is not locked (accepted, low) |
| WB4 | BR6 | `apps/api/prisma/schema.prisma:303` (`@default(autoincrement())`) | sequence; gaps allowed | `ticket.create.service.test.ts` → "AC14: two tickets one after the other give a larger second number", "AC15: two parallel creates of two persons give two different numbers" | PASS | |
| WB5 | BR7, BR8, BR9 | `ticket.service.ts:947`, `:969-994` | requester and department from the person row; ticket, history, notification in one transaction | `ticket.create.service.test.ts` → "AC16: the department stays as it was at creation; …", "AC17: a person with no department creates a ticket with no department", "AC18: a failed history insert leaves no ticket (N10)", "a session sub with no person row gives 403 and creates nothing (flow step 6)" | PASS | |
| WB6 | BR11 | `ticket.route.ts` (no DELETE registration) | router 404 | `ticket.route.test.ts` → "AC20: a delete request gets 404 from the router" | PASS | |
| WB7 | BR12, BR13 | `ticket.service.ts:218-221` (list `requester_id`), `:368-388` (`canRead`), `:523-526` (`FOR UPDATE … AND requester_id`) | own rows only; foreign = missing = 404 | `ticket.read.service.test.ts` → "AC21: only the own rows", "AC22, AB2, AB10: another person's number and a missing number give the same 404", "the IT Staff gets 404 on a ticket that is unassigned or assigned to another person"; `ticket.change.service.test.ts` → "AC33, AB3: another person's cancel gives 404 and nothing changes", "AC22, AB3: another person's edit gives 404 and nothing changes" | PASS | |
| WB8 | BR26, AB8, AB15 | `ticket.service.ts:955-960` (key, hash, fast replay), `:169-178` (`findReplay`, 409), `:996-1004` (P2002 on `idempotency_key` → read the winner) | replay / conflict / parallel / per-person scope | `ticket.create.service.test.ts` → "AC40: …", "AC41 and AB8: parallel identical requests give one ticket, and every answer holds it", "AC42 and AB15: …", "AC42: parallel requests with the same key and different bodies give one winner and 409 for the rest", "AC44 and AB15: the key is scoped per person; …", "AC60: a replay after an edit answers with the current title", "AC61: an edit that lands between the first insert and the replay shows in the replay answer (N10)", "AC63: a replay after the category went inactive still answers with the ticket" | PASS | |
| WB9 | BR14, BR15 | `ticket.service.ts:196-203` (`searchFilter`, `escapeLike`), `:218-…` (order) | `TKT-` prefix dropped; title contains OR number when digits; `%`, `_`, `\` escaped | `ticket.read.service.test.ts` → "AC27 (N11): search by TKT-<n>, tkt-<n>, and <n> finds the number", "AC28 (N11): %, _, quotes, and SQL text are plain text", "a number that does not fit the column does not break the search"; `ticket.list.service.test.ts` → "AC68: waiting_requester first, then the S2 order …" | PASS | Q2 is about the title side of a prefixed number search |
| WB10 | BR16 | `ticket.service.ts:463-…` (`listTicketChanges`) | oldest first; actor current name; system row `actor: null` | `ticket.read.service.test.ts` → "AC29: oldest first, with the actor name, in the shared list schema", "the actor shows the current name of the person (S1 A6)", "the history shows a row without an actor as `actor: null` and keeps the row in the list" | PASS | |
| WB11 | BR19–BR24, BR28, BR29 | `ticket.service.ts:541-604` (edit), `:608-633` (cancel); `apps/api/src/modules/application/ticket/ticket.utils.ts:54-57` (`TRANSITIONS`: create, edit, cancel from `new`, no assignee) | 404 → version 409 → validator 409 → category 422 → write; no-op edit writes nothing; row lock | `ticket.change.service.test.ts` → "the status of the ticket decides the action (AC35)" (`test.each(TICKET_STATUS)`), "AC36: the version walk 1, 2, 3 and the stale cancel", "AC51: a stale version with no change also gives 409 (the version check runs first)", "the 409 precedence: …" (3 tests), "AC54 (A1): an edit with the stored values …", "AC53 (N10): a failed history insert keeps the old values and the version", "AC53 (cancel): a failed history insert keeps the status and the version", "AC37 and AB7: ten parallel cancels with version 1 give one success, …", "AC37: a held row lock makes both callers wait; …" | PASS | |
| WB12 | BR17 (S5 BR17 guard) | `ticket.service.ts:558`, `:614` (`assigned: current.assignee_id !== null`) | assigned `new` → 409 | `ticket.change.service.test.ts` → "AC54: an edit of an assigned new ticket gives 409 …", "AC55: a cancel of an assigned new ticket gives 409 …", "AC58: an unassigned ticket edits and cancels as in S2" | PASS | |
| WB13 | BR33 | `ticket.service.ts:563-565` | another type or category + a `reclassified` row → 409 | `apps/api/src/test/ticket/ticket.edit-locked.service.test.ts` → "AC64: a new type gives 409 TYPE_CATEGORY_LOCKED and the ticket does not change", "AC65: title and description change when the request keeps the stored type and category", "an Admin request that changes nothing writes no row, so the Requester still edits the type" | PASS | |
| WB14 | L185 (mutation answer and history) | `ticket.service.ts:588-603` (edit), `:616-626` (cancel); `DETAIL_SELECT` history-derived fields (`changes` of `rejected`/`closed_no_response`, `_count` of `reclassified`) | the answer is read before the `edited` / `cancelled` row; neither type feeds a derived field | `ticket.change.service.test.ts` → "AC46: …"; BB36, BB44 (answer values) | PASS | No stale field today. A future derived field over `edited` or `cancelled` would break L185; no test guards it |
| WB15 | H04 | `ticket.service.ts:36` (select comment), `:110-148` (`toTicketDetail`) | no `idempotency_key`, `request_hash`, `requester_id`, `sub` | `ticket.create.service.test.ts` → "the answer never names the key, the hash, or the sub (H04)"; `ticket.read.service.test.ts` → "the detail never names idempotency_key, request_hash, requester_id, or the sub (H04)" | PASS | |
| WB16 | BR31, AC56, AB12 | `apps/api/src/app.ts:78-90` (global limiter, production 100 / 15 s) | no per-person quota | `apps/api/src/test/middleware/rate.limit.test.ts` (429 cases at `:96`, `:149`, `:175`, `:186`) | PASS | Not run against production limits here (BB48) |
| WB17 | S06 | `ticket.route.ts:32-38` (32 KiB JSON), `internal/body-limit.shared.ts:11-14` (16 MiB multipart) | 413 before parse | `ticket.route.test.ts` → "AB4: 413 above 16 MiB, while the body streams, and nothing is stored" | PASS | See Q3 (api.md says 32 KiB for the create) |
| WB18 | api.md activity log | `apps/api/src/modules/application/ticket/ticket.controller.ts:47`, `:56`, `:64` | `CREATE` on a first create only; `UPDATE` only when changed; cancel `UPDATE` | `ticket.route.test.ts` → "S02: writes one CREATE activity row on a first create and none on a replay", "AC54, S02: an edit with no change gives 200, keeps the version, and writes no activity row" | PASS | |
| WB19 | BR6 (migration), BR11 (restrict) | `apps/api/prisma/migrations/*ticket_request*/migration.sql` | sequence and `RESTRICT` | `apps/api/src/test/migration/ticket-tables.migration.test.ts` → "starts the ticket number at 1 and raises it by 1 (BR6)", "declares the five ticket keys of this migration as RESTRICT", "refuses to delete a person that has a ticket (BR11, AC45 data side)" | PASS (CI) | Not run locally (`test:migration` needs `:5432`). CI "SOP Gate" run `50147767269`, job `backend-migration`, on `b533e56`: 170 pass, 0 fail |
| WB20 | BR18, BR25, BR30, BR32, BR34 | – | web | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-request-be-security.md` | 0 (F2–F5 low, accepted) | PASS |
| fe | covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): Codex CLI `gpt-6-luna`, round 1, verdict APPROVED, record `docs/reviews/2026-12-17-ticket-request-be-code-r1.md`; delta `docs/reviews/2026-12-17-ticket-request-be-code-delta-4171fa4.md`, verdict APPROVED.

QA security checks on `e05950a`: IDOR and number enumeration (BB22, BB23, BB25), authority fields in the body (BB11, BB40), idempotency misuse and replay (BB31 to BB37), parallel changes (BB30), stale version (BB26), control characters (BB9, BB40), oversized input (BB21, BB42), stored script returned as JSON (BB15), access after key loss (BB38). No high or medium security issue found. Nothing was sent through a private channel for this report.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB6 | `docs/modules/ticket/README.md:206` (AC2) and `:281` (AB4) still say that Eka (Requester + IT Staff keys) gets 403 on create. rbac AC9 and BR7 (2026-12-17) say 201, and the code answers 201. Re-check on `b533e56`: AC2 now says 201 for Eka (rbac BR7), and AB4 no longer names Eka (PR #159, `6090d18`). | SA | fixed in `6090d18` |
| Q2 | low | BB20b | A number search with the `TKT-` prefix also matches titles that contain the digits (`ticket.service.ts:198-202`). `search=TKT-19` gave #19 and a ticket titled "Ana 19". README A3 is an ASSUMPTION ([Guessing]) and AC27 does not cover the overlap. Decide whether a prefixed search means the number only. Re-check on `b533e56`: README A3 (`:389`) and AC27 (`:231`) are unchanged. Retest on `6898cee` (PR #175): SA decision (2026-12-18): keep the OR match; README A3 (`:389`) records it, and `ticket.read.service.test.ts` → "AC27 (A3): TKT-<n> also finds a title that holds <n>, …" passes. Over HTTP `search=TKT-4` showed TKT-4 and a ticket titled "Ana 4". | SA | fixed in `6898cee` |
| Q3 | low | WB17 | `docs/modules/ticket/api.md:101` says 413 above 32 KiB on `POST /tickets`. Since S3 the create is multipart with a 16 MiB limit (`ticket.route.ts:41-42`, `body-limit.shared.ts:11-14`). `api.md:38` and the shapes table do not say multipart. Re-check on `b533e56`: `api.md:38` and `:101` are unchanged. Retest on `6898cee` (PR #175): `api.md:38` says `multipart/form-data`, and `:101` gives 16 MiB for the multipart `POST /tickets` and 32 KiB for the JSON routes. | ARC | fixed in `6898cee` |

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (PASS through CI: WB19. UNVERIFIED: BB47 → WB5, WB11; BB48 → WB16; BB49 → WB8. N/A: BB50, WB20. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (machine check on `b533e56`: 116 ids, 0 missing after AB13 was added to BB50).
- [x] No high or medium finding is open. (Q1 is fixed in `6090d18`; Q2 and Q3 are fixed in `6898cee`.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
