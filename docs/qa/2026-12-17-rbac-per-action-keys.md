# QA: rbac-per-action-keys

Date: 2026-12-17 · Branch: `feature/rbac-per-action-keys` · Plan: [2026-12-17-rbac-per-action-keys](../plans/2026-12-17-rbac-per-action-keys.md)
Modules: [rbac](../modules/rbac/README.md) (touches `ticket`, `department`, `auth`, `me`, `category`, `holiday`, `it-calendar`, `notification`)
Head commit: `67e3659` (merge base with `origin/main`: `35e68c2`) · Team mode: team · QA holder: Mikael Aditya N (position `QA`; the same person built the tracks, so the QA final review goes to codex, `docs/team.md` → Review rules 4)
Result: PASS (re-test on `db1ef74`; QA final review APPROVED) · Sign-off: Mikael Aditya N, 2026-12-17

> First run on `67e3659`: FAIL (Q2 medium). Re-test on `db1ef74` after the fixes of the orchestrator: every BB and WB row is PASS, no high or medium finding is open, and the QA final review is APPROVED (rounds 1 to 4, `docs/reviews/2026-12-17-rbac-per-action-keys-qa-final-r1.md` to `-r4.md`). See "Re-test on `db1ef74`". The rows below keep the first-run text; the re-test section and the Findings table give the current state. The code of the reviewed commits equals `db1ef74`; later commits add only this report, review records, and ledger rows.

## Environment

- API: `127.0.0.1:4130` (`NODE_ENV=development`, `DEPLOYMENT_STAGE=test`, `LOG_LEVEL=http`), started from `apps/api` with `bun src/server.ts`. Stopped after each run; the port had no listener afterwards (checked twice). No clock case, so no control server on port 4131. Web: not run (no browser approval).
- Database: live `ticketing_rbac_contract_be` (15 migrations, `migrate status` up to date), Redis `127.0.0.1:6390` index 2. The suites ran on `ticketing_rbac_contract_be_test`, Redis index 3. Never a development or production database of another slot. Before the first run `env | grep -E '^(DATABASE_URL|REDIS_DB)='` printed nothing.
- Accounts (limited-key only, L054; no super-admin session). All rows and sessions come from the test fixtures (`createPerson`, `createSessionToken`) through scratch scripts in `/tmp/rbac/qa/`, never under `apps/`:
  - Presets (`packages/shared/src/rbac/permission-presets.ts`): Rina, Dani, Gita (Pemohon, Gita without a department), S1, S2 (Staf IT), A1, A2 (Admin IT).
  - Union: Eka (Pemohon + `ticket:work`), EkaRA (Pemohon + `read-assigned` + `work`), A3 (Admin IT + `work`), MixRA (Pemohon + Admin IT), MixSA (Staf IT + Admin IT), RepOA (`read-own`, `read-assigned`, `reply-own`, `reply-assigned`), RA_RO (`read-all`, `reply-own`), RA_notif (`read-all`, `notification:read`), A1_less (Admin keys for read, reply, close, reject, reclassify; no assign).
  - One person per registry key (32 persons, each holds exactly one key) for AB1 to AB9 and the permission matrix.
  - No key: Noa. `is_system`: Z (no key) and Y (holds `ticket:create`). ALL32 holds all 32 keys. S3 "never logged in" has no person row.
  - Real logins: `startSession` of `auth.service.ts` (the function of the SSO callback) wrote the key snapshot for the T7 cases. ERP SSO itself was not available.
- Tools: Bun 1.4.5 `fetch` scripts (`seed.ts`, `seed2.ts`, `bb.ts`, `login.ts`, `extra.ts` in `/tmp/rbac/qa/`) and three `curl` probes. Env values equal the CI job `backend-integration` (`.github/workflows/sop-gate.yml`), passed inline. No `.env.test` value was changed.
- Limits: a successful ERP code exchange, the ERP back-channel logout token, the web screens in a browser, and the `/` resolver (planned in the FE slices, out of scope) were not run. The back-channel end of a session was done through its two writes (`ended_at` and `forgetSessions`).

### Verification (run on `67e3659`, 2026-12-17)

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | `Bun 1.4.5: sesuai packageManager` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions `0 error, 0 warn`; arch `22 pass, 0 fail`; `tsc --noEmit` clean |
| `bun run --cwd packages/shared gate` | 0 | conventions `0 error, 0 warn`; `tsc` clean; `412 pass, 0 fail`, 33 files |
| `bun run --cwd apps/api test` | 0 | `2601 pass, 51 skip, 0 fail`, 2652 tests, 156 files. The 51 skips are `clock-default.offset.test.ts` in the direct run; its parent test runs them in a child process |
| `bun run --cwd apps/api test:migration` | 0 | `170 pass, 0 fail`, 14 files |
| `bun scripts/check-parity.ts --strict` | 0 | `enum-parity: 0 error`, `module-parity: 0 error` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` | 0 | conventions `0 error, 0 warn`; arch `10 pass`; `tsc` clean; logic `46 files, 266 pass` |
| `bun run --cwd apps/web test:ui` | 0 | `35 files, 173 pass` |
| `bun run --cwd apps/web build` | 0 | `built in 220ms`, Nitro output written (warnings about `"use client"` directives only) |
| `bun run check:security -- --base 35e68c2 --head HEAD` | 0 | `security-quality: PASS (212 changed files, 2 security scope(s))` |
| `bun audit` | 1 | 2 moderate advisories, both in `minimatch@10.2.6` through dev tools (`archunit`, `ts-morph`). The branch changes no dependency file. See Q6 |

The numbers equal the ledger rows `be full suite` (2601 pass, 156 files), `be T13`, and `fe T16` (logic 266, arch 10) of the plan. The security scan runs again on the final commit in `branch-finish`.

Targeted runs for named evidence: `bun test packages/shared/src/rbac` 50 pass (AC7, AC8, AC20); `test src/test/migration/rbac-person-permissions.migration.test.ts` 5 pass (AC21); `test src/test/arch/rbac-keys.arch.test.ts src/test/ticket/route-keys.route.test.ts` 11 pass (AC23); web `application-shell.test.tsx` and `access-denied-page.test.tsx` 6 pass; web `src/test/auth` and `sidebar.permissions.test.ts` 14 files, 98 pass.

## Black box

Cases from the AC rows. "A" below means the live API on port 4130. Evidence for each live row is the status line of the scratch run (`/tmp/rbac/qa/bb.out`, `login.out`, `extra.out`); the rows hold only statuses, ticket fields, and markers, never a token.

### Permission matrix (AC23, BR18, AC17, AB3, AB6)

One request for each row of the 65-row route-key table (`apps/api/src/test/ticket/ticket-route-keys.table.ts`) and each of 38 principals: no token, Noa, Z (`is_system`, no key), Rina (Pemohon), S1 (Staf IT), A1 (Admin IT), and the 32 single-key persons. Path parameters named a ticket, a reply, or an id that does not exist, and bodies were `{}`, so an allowed call stops at 404 or 422 and changes no row.

| Measure | Value |
|---|---|
| Cases | 2470 (65 routes × 38 principals) |
| Expected 401 (no token) | 65, all 401 |
| Expected 403 (no key of the route in the effective keys) | 2140, all 403 |
| Expected "not 401 and not 403" (a key of the route is effective) | 265, all passed the guard |
| Mismatches | 0 |

The expectation of each case came from the registry (`effectiveKeys`, the `actor` flag), not from the route files. So the matrix also proves BR8 on every route: Z passes the non-actor keys and fails every route whose keys are all actor keys (reply POST, `ticket:create`, `ticket:work`, the `update-own`, `cancel-own`, `reopen-own` routes).

### Scenarios

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | Rina (Requester preset) POST /tickets | 201 | 201 | PASS | live API response |
| BB2 | AC1 | permission | S1 (Staf IT preset) POST /tickets | 403 and no ticket row | 403 FORBIDDEN; rows=0 | PASS | live API response; row count by title |
| BB3 | AC1 | negative | Rina POST /tickets with an empty title | 422 | 422 VALIDATION_ERROR | PASS | live API response |
| BB4 | AB7 | negative | Rina POST /tickets with a `permissions` field | 422 (strict schema) | 422 VALIDATION_ERROR | PASS | live API response |
| BB5 | AC1 | permission | POST /tickets without a token | 401 | 401 UNAUTHORIZED | PASS | live API response |
| BB6 | AC17 | permission | Noa (no key) POST /tickets | 403 | 403 FORBIDDEN | PASS | live API response |
| BB7 | AC2 | permission | S1 (read-assigned, work) GET /tickets/assignments | 403 | 403 FORBIDDEN | PASS | live API response |
| BB8 | AC2 | main | A1 (Admin IT preset) GET /tickets/assignments | 200 | 200 | PASS | live API response |
| BB9 | AC3 | permission | A1 (assign, no work) starts the ticket assigned to A1 | 403 | 403 FORBIDDEN | PASS | live API response |
| BB10 | AC3 | boundary | A3 (assign + work) starts a ticket assigned to A1 | 404 (not the assignee) | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB11 | AC3 | main | A3 (assign + work) starts the ticket assigned to A3 | 200 | 200 | PASS | live API response |
| BB12 | AC4 | main | EkaRA (read-own + read-assigned) GET own ticket, assigned ticket, other ticket | 200, 200, 404 | 200, 200, 404 | PASS | live API response |
| BB13 | AC4 | main | EkaRA GET /tickets (own list) and GET /tickets/worklist (assigned list) | own ticket in /tickets; assigned ticket in /worklist | /tickets=[own]; /worklist=[assigned] | PASS | live API response |
| BB14 | AC4 | boundary | The AC4 wording: "the list has her own tickets and the tickets assigned to her". Does `GET /tickets` hold the assigned ticket? | one list with both rows | `GET /tickets` lists own rows only; the assigned ticket is in `/worklist` only | PASS (re-test) | First run FAIL (Q1). Re-test: AC4 now names the two lists; `/tickets` has the own ticket and not the assigned one, `/worklist` the reverse |
| BB15 | AB4 | negative | S1 GET /tickets/worklist; a ticket assigned to S2 must not be listed | S1's ticket listed, S2's not | listed 43, 44, 45, 47, 54; not 46 | PASS | live API response |
| BB16 | AB4 | permission | S1 (read-assigned) GET a ticket assigned to S2 | 404 (BR5) | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB17 | AC15 | permission | S1 GET Rina's new unassigned ticket | 404 | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB18 | AC5 | main | MixRA (reply-own + reply-all) replies on Dani's ticket | 201, `sender_role` it_admin | 201; it_admin | PASS | live API response |
| BB19 | AC5 | permission | Dani (reply-own only) replies on Rina's ticket | 404 | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB20 | AC5 | main | Dani replies on his own ticket | 201, `sender_role` requester | 201; requester | PASS | live API response |
| BB21 | BR3 | boundary | Person with only `reply-all`: reply on Dani's ticket, then read it | reply 201 (an action never reads a read key); read 403 | reply 201; read 403 FORBIDDEN | PASS | live API response |
| BB22 | BR3 | negative | Person with `read-all` + `reply-own` replies on Rina's ticket | 404 (reply scope never reads `read-all`) | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB23 | BR4 | main | RepOA (reply-own + reply-assigned) replies on an own, an assigned, and another ticket | 201 requester, 201 it_staff, 404 | 201 requester; 201 it_staff; 404 | PASS | live API response |
| BB24 | AC5 | main | S1 (reply-assigned) replies on the assigned ticket | 201, `sender_role` it_staff | 201; it_staff | PASS | live API response |
| BB25 | AC5 | negative | S1 replies on a ticket assigned to S2 | 404 | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB26 | AC6 | permission | Rina, Noa, Dani GET Dani's ticket | 404, 403, 200 | 404, 403, 200 | PASS | live API response |
| BB27 | AC6 | boundary | Rina GET a ticket number that does not exist | 404 (same as outside scope) | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB28 | AC9 | main | Eka (create + work) POST /tickets | 201 | 201 | PASS | live API response |
| BB29 | AC10 | main | Z (`is_system`, no key) GET /tickets/assignments | 200 | 200 | PASS | live API response |
| BB30 | AC10 | permission | Z POST /tickets | 403 (actor key) | 403 FORBIDDEN | PASS | live API response |
| BB31 | AC10 | permission | Z POST /tickets/:number/start | 403 (actor key) | 403 FORBIDDEN | PASS | live API response |
| BB32 | AB3 | boundary | Z GET /me | 200, empty permission list, `is_system` true | 200; []; true | PASS | live API response |
| BB33 | AC11 | main | Y (`is_system`, holds `ticket:create`) POST /tickets | 201 | 201 | PASS | live API response |
| BB34 | AC12 | main | Y GET /departments (non-actor key through the bypass) | 200 | 200 | PASS | live API response |
| BB35 | AC12 | permission | Rina and Noa GET /departments | 403, 403 | 403, 403 | PASS | live API response |
| BB36 | BR9 | permission | Rina GET /persons (gap C6) | 403 | 403 FORBIDDEN | PASS | live API response |
| BB37 | BR9 | permission | S1 PATCH /departments/gudang | 403 | 403 FORBIDDEN | PASS | live API response |
| BB38 | AC13 | main | A1 GET /persons?it_staff=true (holders of `ticket:work`); S3 never logged in | S1, S2, EkaRA listed; Rina and S3 absent | S1, S2, EkaRA listed; Rina, S3 absent | PASS | live API response |
| BB39 | BR12 | boundary | Field names of a /persons item | no `role` field | `id, name, email, position, department, last_login_at, open_tickets` | PASS | live API response |
| BB40 | AC14 | main | Rina creates a ticket; A1, A2 (assign), RA_notif (read-all + notification:read), S1 read the bell | A1 and A2 get "ticket_created"; RA_notif and S1 get none | A1 yes, A2 yes, RA_notif no, S1 no | PASS | live API response |
| BB41 | AC15 | main | Rina GET her new ticket: `allowed_actions` | `edit`, `cancel`, `reply`; no `assign`, `reject` | `cancel, edit, remove, reply` | PASS (note) | Q3: `remove` (grant `reply-own`) is also present, as on `main`; `flow.md` omits it |
| BB42 | AC15 | main | A1 (Admin IT preset) GET Rina's new unassigned ticket | `assign, change_type, reject, reply` | same | PASS | live API response |
| BB43 | AC15 | main | S1 GET the in_progress ticket assigned to S1 | `reply, request_info, resolve` | same | PASS | live API response |
| BB44 | AC15 | main | Rina GET her in_progress ticket | `reply`; no `edit`, `cancel`, `resolve` | `remove, reply` | PASS (note) | Q3 |
| BB45 | AC15 | boundary | A1 (no work key) GET the in_progress ticket assigned to S1 | admin actions and `reply`; no `resolve` | `change_priority, change_target, reassign, reply` | PASS | live API response |
| BB46 | AC15 | boundary | Person with only `read-all` GET the new ticket | empty `allowed_actions` | `[]` | PASS | live API response |
| BB47 | AC15 | boundary | MixRA (Pemohon + Admin IT) GET Rina's in_progress ticket | no work action; admin actions and `reply` | `change_priority, change_target, reassign, reply` | PASS | live API response |
| BB48 | AC16 | main | Rina GET /me | 200; 9 keys; no `role` field | 200; 9 keys; fields `sub, email, name, is_system, division, position, permissions, erp_profile_url, erp_web_url` | PASS | live API response |
| BB49 | AC17 | main | Noa (no key) GET /me | 200 and an empty key list | 200; [] | PASS | live API response |
| BB50 | AC17 | permission | GET /me without a token | 401 | 401 UNAUTHORIZED | PASS | live API response |
| BB51 | AC18 | main | S1, Noa, Rina, A1 GET /tickets/categories | 200, 403, 200, 200 | 200, 403, 200, 200 | PASS | live API response |
| BB52 | AC18 | permission | Rina GET /categories (settings list, `category:manage`) | 403 | 403 FORBIDDEN | PASS | live API response |
| BB53 | AC19 | main | S1 GET the calendar with the type filter | 200 | 200 | PASS | live API response |
| BB54 | AC19 | permission | Rina calendar with the type filter | 403 `CALENDAR_FILTER_FORBIDDEN` | 403 CALENDAR_FILTER_FORBIDDEN | PASS | live API response |
| BB55 | AC19 | main | Rina calendar with `mine=true` | 200 | 200 | PASS | live API response |
| BB56 | AC19 | permission | S1 calendar with `mine=true` | 403 `CALENDAR_FILTER_FORBIDDEN` | 403 CALENDAR_FILTER_FORBIDDEN | PASS | live API response |
| BB57 | AC19 | permission | A1 (read-all, no read-own) calendar with `mine=true` | 403 `CALENDAR_FILTER_FORBIDDEN` | 403 CALENDAR_FILTER_FORBIDDEN | PASS | live API response |
| BB58 | AC19 | boundary | A1 calendar with the type filter | 200 | 200 | PASS | live API response |
| BB59 | AC19 | permission | Noa calendar | 403 FORBIDDEN (no `calendar:read`) | 403 FORBIDDEN | PASS | live API response |
| BB60 | AC19 | negative | Rina calendar with an unknown `role` query parameter | 422 | 422 VALIDATION_ERROR | PASS | live API response |
| BB61 | BR4 | negative | S1 (close-assigned) closes a resolved ticket assigned to S2 | 404 | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB62 | BR4 | main | S1 closes a resolved ticket assigned to S1 (grace period over) | 200 | 200 | PASS | live API response |
| BB63 | BR4 | main | Single-key `close-assigned` person closes the ticket assigned to that person | 200 | 200 | PASS | live API response |
| BB64 | BR4 | main | Single-key `close-all` person closes a ticket assigned to S2 | 200 | 200 | PASS | live API response |
| BB65 | BR4 | main | Person with `close-all` and no `assign` closes any resolved ticket | 200 | 200 | PASS | live API response |
| BB66 | BR3 | permission | Rina (no close key) closes her resolved ticket | 403 | 403 FORBIDDEN | PASS | live API response |
| BB67 | BR4 | boundary | S1 close with a stale `version` | 409 | 409 STALE_VERSION | PASS | live API response |
| BB68 | AB1 | main | Single-key `ticket:assign` person assigns a ticket, then reads it and the queue | assign 200; read 403; queue 403 | assign 200; read 403; queue 403 | PASS | live API response |
| BB69 | AB2 | main | MixRA (Pemohon + Admin IT) creates a ticket and assigns another | 201 and 200 (union, BR7) | 201; 200 | PASS | live API response |
| BB70 | BR3 | main | A1 (`reject`) rejects a new ticket | 200 | 200 | PASS | live API response |
| BB71 | BR3 | permission | Single-key `assign` person rejects a ticket | 403 | 403 FORBIDDEN | PASS | live API response |
| BB72 | BR3 | main | A1 (`reclassify`) changes the type | 200 | 200 | PASS | live API response |
| BB73 | BR3 | permission | S1 changes the type | 403 | 403 FORBIDDEN | PASS | live API response |
| BB74 | BR3 | main | Rina (`update-own`) edits her new ticket | 200 | 200 | PASS | live API response |
| BB75 | BR5 | negative | Rina edits Dani's ticket | 404 | 404 TICKET_NOT_FOUND | PASS | live API response |
| BB76 | BR3 | main | Dani (`cancel-own`) cancels his new unassigned ticket | 200 | 200 | PASS | live API response |
| BB77 | BR3 | main | Rina (`reopen-own`) reopens her resolved ticket, as a JSON body | not 401, 403, 404 | 422 VALIDATION_ERROR (the route reads multipart); guard passed | PASS (guard only) | The real reopen is BB95 |
| BB78 | BR3 | permission | S1 reopens a ticket | 403 | 403 FORBIDDEN | PASS | live API response |
| BB79 | ADR 0022 | main | Counters of a single `read-own`, `read-assigned`, and `read-all` person | only the counter of the held key is a number | own `[0,null,null]`; assigned `[null,0,null]`; all `[null,null,28]` (order: my_tickets, worklist, assignment_queue) | PASS | live API response |
| BB80 | ADR 0022 | boundary | MixSA counters; Noa counters | `my_tickets` null; `worklist` and queue numbers; Noa 403 | `[null,0,28]`; 403 | PASS | live API response |
| BB81 | ADR 0022 | boundary | Z (`is_system`, no key) counters | queue is a number (`read-all` by the bypass); the two actor counters null | `[null,null,28]` | PASS | live API response |
| BB82 | AB6 | negative | A token whose session holds `ticketing:role:it-admin` calls 5 guarded routes and /me | 403 on the 5 routes; /me 200 | 403 ×5; 200 | PASS | live API response |
| BB83 | AB7 | negative | Admin sends `permissions` in a PUT /target-defaults body and a PATCH /departments body | 422, 422 | 422, 422 | PASS | live API response |
| BB84 | N4 | boundary | Session with all 32 keys: token length, then GET /me | under 4096 bytes; 200; 32 keys | 1751 bytes; 200; 32 keys | PASS | live API response |
| BB85 | N4 | main | ALL32 GET /tickets/assignments with that token | 200 | 200 | PASS | live API response |
| BB86 | AC22, T7 | main | `startSession` with the Admin IT preset (18 keys); then GET /tickets/assignments and POST assign on a missing ticket | snapshot 18 rows; 200; guard passed | 18 rows; 200; 404 | PASS | `login.out` |
| BB87 | AC22 | permission | Second `startSession` of the same person without `ticket:assign` | snapshot 17 rows, no `assign`; new token: assign 403, target-suggestion 403, reject passes the guard | 17 rows, no assign; 403; 403; 404 | PASS | `login.out` |
| BB88 | AB5 | boundary | The token of login 1 (session still active) POST assign | The token keeps the keys of its login until ERP ends the session (api.md AB5) | guard passed (404) | PASS (note) | By design; ERP ends the session on a Jabatan change |
| BB89 | AB5 | boundary | End the session of login 1 (`ended_at` and `forgetSessions`, as the back-channel logout does); call /me with both tokens | old 401; new 200 | 401; 200 | PASS | `login.out` |
| BB90 | AB9 | boundary | The person of BB87 in the holders of `ticket:assign` | not a holder | 0 | PASS | `login.out` |
| BB91 | AB6 | negative | Login with `ticketing:role:it-admin`, `ticketing:ticket:read-assigned`, and a foreign key | only the registry key is stored | `["ticketing:ticket:read-assigned"]` | PASS | `login.out` |
| BB92 | AC17 | boundary | Login with no Ticketing key, not `is_system` | no person row; /me 200; assignments 403 | 0 rows; 200; 403 | PASS | `login.out` |
| BB93 | BR10, BR17, AB9 | boundary | A person with 7 Staf IT keys logs in again with no key at all (ERP removed every key) | snapshot 0 rows (department BR4: "an existing person is always updated, also when its keys are removed") | First run: 7 rows stay. Re-test: 0 rows | PASS (re-test) | Q2 fixed; `rt-login.out` |
| BB94 | BR10, AC13 | negative | The person of BB93: is it listed in `GET /persons?it_staff=true`, and may A1 assign a ticket to it? | not listed; assign refused | First run: listed; assign 200. Re-test: the new person has 0 key rows and is not listed (checked by person id); assign 422 | PASS (re-test) | Q2 fixed; `rt-extra.out`, `q2check` |
| BB95 | BR3 | main | Rina (`reopen-own`) reopens her resolved ticket, multipart | 200 | 200; status after `in_progress` | PASS | `extra.out` |
| BB96 | BR5 | negative | Dani (`reopen-own`) reopens the ticket of Rina | 404 | 404 | PASS | `extra.out` |
| BB97 | AC7, AC8, AC20 | main | `bun test packages/shared/src/rbac` | the presets, scope, and manifest tests pass | 50 pass, 0 fail | PASS | test output |
| BB98 | AC21 | main | `rbac-person-permissions.migration.test.ts` on a migrated test database | the backfill gives each flag the keys of its preset; two flags give the union | 5 pass (AC21 test at `:91`) | PASS | test output |
| BB99 | AC23 | main | `rbac-keys.arch.test.ts` and `route-keys.route.test.ts` | the table matches every route file; 401, 403, key-passes per row | 11 pass, 0 fail | PASS | test output |
| BB100 | AC16, AC17 | permission | Web: the shell gate shows "Akses Ditolak" for a session with no key, the shell for one key, and the shell for `is_system` without a key (component tests) | as named | 6 pass (`application-shell.test.tsx`, `access-denied-page.test.tsx`) | PASS | test output. Visual part: n/a (no browser approval) |

Coverage of the AC rows: AC1 BB1 to BB6; AC2 BB7, BB8; AC3 BB9 to BB11; AC4 BB12 to BB14; AC5 BB18 to BB25; AC6 BB26, BB27; AC7, AC8, AC20 BB97; AC9 BB28; AC10 BB29 to BB31; AC11 BB33; AC12 BB34, BB35; AC13 BB38 (and BB94); AC14 BB40; AC15 BB41 to BB47; AC16 BB48, BB100; AC17 BB6, BB49, BB50, BB92, BB100 and the matrix; AC18 BB51, BB52; AC19 BB53 to BB60; AC21 BB98; AC22 BB86, BB87; AC23 BB99 and the matrix. AB1 BB68; AB2 BB69; AB3 BB30, BB32; AB4 BB15, BB16; AB5 BB88, BB89; AB6 BB82, BB91; AB7 BB4, BB83; AB8 is a document (WB15); AB9 BB90, BB93.

### ARC open check: `actor_role` and `sender_role`

Both still exist in code. They are labels, not permissions, and no removed role feeds them:

- `sender_role` (`TicketSenderRoleDTO`) comes from `replySenderRole(grants)` (`ticket.utils.ts:154`): `reply-own` in the grants gives `requester`, `reply-all` gives `it_admin`, else `it_staff`. The work actions use a fixed label: `request_info` and `resolve` give `it_staff`, `reopen` gives `requester` (`work.service.ts:326-328`). `closeRoleOf(grants)` (`work.service.ts:146`) gives `it_admin` for `close-all`, else `it_staff`.
- `actor_role` of a notification event copies that label (`reply.service.ts:344`, `work.service.ts:250`, `:304`, `:432`). The fixed labels in `ticket.service.ts:628` (`requester`), `:735`, `:791`, `:822` (`it_admin` for `assign`, `reassign`, `reject`) follow the key that the route needs. `notification.service.ts:57` reads `actor_role === "it_admin"` only to decide whether the assignee also gets the event.
- Live proof: BB18 (MixRA replies on another ticket: `it_admin`), BB20 (Dani on his own ticket: `requester`), BB23 (RepOA: `requester` on an own ticket and `it_staff` on an assigned ticket), BB24 (`it_staff`). The own relation decides, not the preset name.
- No wire field `role` remains on `/me` (BB48) or on a `/persons` item (BB39). A grep of `apps/` and `packages/` for `requireRole`, `deriveRole`, `holdsItStaffKey`, `holds_*_key`, and `ticketing:role:` finds only the tests that assert their absence (`permission.test.ts`, `rbac-keys.arch.test.ts`, `scope.test.ts`, `permissions.test.ts`, `sso-manifest.test.ts`, `person.schema.test.ts`, the migration test, and two fixtures that name a retired key on purpose).

Result: PASS. The labels are derived from grants or from the relation. One residual risk, not a finding: a person who holds `reply-own` and `reply-all` and is the Requester of the ticket gets `requester` (the own key wins in `replySenderRole`). That is the intended order (BB18 and BB20 show both sides).

## White box

Diff read: `git diff 35e68c2..67e3659` (214 files; 54 production source files, the rest tests and docs). Test paths: `apps/api/src/test/` unless a prefix is given.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/api/src/middleware/permission.ts:12`, `:15`, `:23` | Both guards read only effective keys; no role import | `arch/rbac-keys.arch.test.ts:65` → "no source file under apps/ and packages/ uses a role helper, a role flag, or a role key"; `middleware/permission.test.ts:174` → "the module exports no requireRole and no holdsItStaffKey" | PASS | The QA grep (above) agrees |
| WB2 | BR2 | `packages/shared/src/rbac/permissions.ts:4-50` | 28 action keys + 4 foundation keys; no role key | `packages/shared/src/rbac/permissions.test.ts:43` → "the catalog lists the four foundation keys and the 28 per-action keys, and no role key (BR2)"; `:91` → AB6 | PASS | BB84: 32 keys |
| WB3 | BR3 | `packages/shared/src/rbac/scope.ts:27`; `reply/reply.service.ts:245-258`; `work/work.service.ts:130-143` | Each family reads its own keys; the action scope is not a read key | `packages/shared/src/rbac/scope.test.ts:76` → "each family reads only its own keys (BR3)"; `ticket/reply/reply.post.service.test.ts:588` → "BR3: the reply scope is the reply keys, not the read keys …" | PASS | BB21, BB22, BB71, BB73 |
| WB4 | BR4 | `scope.ts:27-47`; `ticket/ticket.service.ts:348-369` (`scopeWhere`, `scopeSql`, `canRead`) | Union of own, assigned, all for read, reply, close | `scope.test.ts:60`, `:71`, `:82`; `ticket/ticket.utils.test.ts:347` | PASS | BB12, BB23, BB61 to BB65 |
| WB5 | BR5 | `work/work.service.ts:132-134` (403 before a row read); `ticket.service.ts:369` and `reply.service.ts:257-260` (404 outside scope) | A missing key gives 403; a ticket outside the scope gives 404, equal to a missing number | `ticket/work/work.start.service.test.ts:110` → "an IT Admin with `ticket:work` who is not the assignee gets 404 … (BR5)"; `ticket/ticket.read.service.test.ts:239` → "another person's number and a missing number give the same 404"; `holiday/holiday.route.test.ts:112` → "the key gate runs before the lookup" | PASS | BB16, BB26, BB27 |
| WB6 | BR6 | `packages/shared/src/rbac/permission-presets.ts:6-50` | Each §IV cell maps to its keys; each preset key is in the registry | `permission-presets.test.ts:80`, `:90`, `:97`, `:103`, `:113`, `:121` | PASS | BB97 |
| WB7 | BR7 | `permission.ts:12-13` (no conflict rule); `ticket.service.ts:668` | A person with several presets gets the union; no key combination is refused | `permission-presets.test.ts:121`; `ticket/ticket.assign.service.test.ts:140` → "A1 … and Eka, who holds the Requester and IT Staff key, are valid"; `ticket/ticket.read.service.test.ts:744` | PASS (re-test) | First run: no route test for AC9 and AB2 (Q4). Now `ticket/ticket.route.test.ts:1135` and `:1145`; BB28 and BB69 cover it live |
| WB8 | BR8 | `scope.ts:6-10`; `permission.ts:12-13` | `is_system` passes every non-actor key; an actor key only when held | `scope.test.ts:14`, `:25`, `:31`; `middleware/permission.test.ts:77`, `:84`, `:89`, `:141`, `:157`; `permissions.test.ts:64` | PASS | BB29 to BB34 and the matrix (Z) |
| WB9 | BR9 | `department/department.route.ts:12`, `:15`; `department/person/person.route.ts:12` | The department and person routes name `department:read`, `department:manage`, `person:read` | `department/department.route.test.ts:54`, `:90`; `department/person/person.route.test.ts:76`; matrix rows of `route-keys.route.test.ts:52` | PASS | BB35 to BB37 |
| WB10 | BR10 | `lib/person-directory.ts:72-77`; `modules/auth/auth.service.ts:72-73`; `lib/persons-holding.ts:11-22` | The login replaces the key rows of the person, but only when the login has a key or `is_system` | `lib/person-directory.test.ts:61`; `lib/persons-holding.test.ts:24`, `:55`; `auth/start-session.test.ts:50`, `:80`; `ticket/notification/notification.writer.service.test.ts:36` | PASS (re-test) | First run FAIL (Q2). Fix: `auth.service.ts:75-78` (`lockLoginOfSub`, `earnsRow` also true for an existing person), `person-directory.ts:38`. New tests: `auth/start-session.test.ts:95`, `:109`, `:125` (parallel first login), `:152` (a first keyless login writes no row); `ticket/ticket.assign.service.test.ts:131` (assign gives 422) |
| WB11 | BR11 | `ticket/ticket.utils.ts:45-67` (`TRANSITIONS`), `:95-140` (`grantsOf`, `allowedActions`, `canAct`) | Grants = key + relation + status; no role | `ticket/ticket.utils.test.ts:189`, `:347`; `ticket/ticket.read.service.test.ts:735`, `:744`, `:753` | PASS | BB41 to BB47. Q3 (docs) |
| WB12 | BR12 | `modules/application/me/me.service.ts:32`; `apps/web/src/app/(application)/route.tsx` (shell gate); `apps/web/src/features/auth/home-page.ts` | `/me` returns the key list and no `role`; the shell shows Akses Ditolak without a key | `me/me.route.test.ts:36`, `:47`, `:65`; `packages/shared/src/me/me.schema.test.ts:17`, `:26`; web `test/auth/home-page.test.ts:30`; web `test/layout/application-shell.test.tsx:40` | PASS | BB48, BB49, BB100. The `/` redirect stays planned (README BR12) |
| WB13 | BR13 | `ticket/ticket.route.ts:46` | `GET /tickets/categories` guarded by `category:read` | `ticket/route-keys.route.test.ts:71` (each single key of the row passes); `category/category.route.test.ts:101` | PASS | BB51 |
| WB14 | BR14 | `it-calendar/it-calendar.service.ts:47-60`, `:166` | `type` needs `read-assigned` or `read-all`; `mine` needs `read-own`; refused before a ticket read | `it-calendar/it-calendar.service.test.ts:217`; `it-calendar/it-calendar.route.test.ts:263` | PASS | BB53 to BB59 |
| WB15 | BR15 | `packages/shared/src/rbac/sso-manifest.ts`; `docs/integration/ticketing-permissions.json`; `docs/integration/ticketing-rbac-erp-change.md:27`, `:114` | The manifest lists 32 keys and no role key; ERP goes first | `packages/shared/src/rbac/sso-manifest.test.ts:32`, `:89` | PASS | Document read: release order, smoke checks, rollback present. AB8 is a document case |
| WB16 | BR16 | `apps/api/prisma/migrations/20261217094236_rbac_person_permissions/migration.sql:21-62` (backfill), `:66` (CHECK), `:69-71` (DROP last) | Each old flag gives its preset; two flags give the union | `migration/rbac-person-permissions.migration.test.ts:91` → "AC21: the backfill gives each flag the keys of its preset, and two flags give the union"; `:59`, `:64`, `:72`, `:81` | PASS | `test:migration` 170 pass |
| WB17 | BR17 | `auth.service.ts:68-95`; `person-directory.ts:72-77` | A new login replaces the snapshot with the keys of the login | `middleware/permission.test.ts:94` → "AC22: a key that ERP removed answers 403 on the next login"; `auth/start-session.test.ts:80` | PASS (re-test) | First run FAIL (Q2). Now also holds for a login with no key: `start-session.test.ts:95` and BB93. BB86 to BB91 still pass |
| WB18 | BR18 | `apps/api/src/test/ticket/ticket-route-keys.table.ts` (65 rows) | Every route under `modules/application/` except `me/` is a row | `arch/rbac-keys.arch.test.ts:24`, `:30`, `:40`; `ticket/route-keys.route.test.ts:45`, `:52`, `:60`, `:71` | PASS | BB99 and the matrix (2470 cases) |
| WB19 | Error paths | `permission.ts:18`, `:27` (`ForbiddenError`); `reply.service.ts:246`, `:260`; `work.service.ts:134-143` | Every guard error is a `ForbiddenError` with the key named; the services return 404, not 403, for a ticket outside the scope | `permission.test.ts:100` → "the message names the key" | PASS | The diff adds no P2002/P2025 path and no lock; the transaction code of the services keeps its tests |

### Backend and frontend skill rules (diff `35e68c2..67e3659`)

| Rule | Check on the diff | Result |
|---|---|---|
| S01, S05, BSEC001 | Each guarded route names its keys; the arch test forces a row for each route; `me/` is the only exception | PASS |
| A08 | `scope.ts` imports `permissions.ts` only; `persons-holding.ts` imports no module | PASS |
| H06 | `role` leaves `/me` and `/persons` in the contract lock (BB39, BB48) | PASS |
| D11 | The login deletes the key rows that it does not list (`person-directory.ts:73`); hard delete, no soft delete | PASS (except Q2) |
| T04, T05 | Real Postgres and Redis; the migration test reads the migrated tables; the diff adds no `.skip` or `.only` | PASS |
| R001–R011, arch | `bun run --cwd apps/api gate` exit 0 | PASS |
| FA02 | The web permission layer calls `effectiveKeys`; no wildcard bypass (`use.permissions.test.tsx`) | PASS |
| DS-N01 | The Akses Ditolak page uses shadcn components (`access-denied-page.test.tsx`) | PASS (by test; no visual check) |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-17-rbac-per-action-keys-be-security.md` (`Status: PASS`, two low notes accepted) | 0 | PASS |
| fe | `docs/reviews/2026-12-17-rbac-per-action-keys-fe-security.md` (`Status: PASS`, no finding) | 0 | PASS |

QA's own security read found one medium: Q2 (a person without a key stays assignable and stays a notification recipient). It is a directory integrity gap, not an access gap: the same person cannot call a guarded route.

CODE review (another model family): `codex:gpt-6-luna`. Track reviews: be r1 (REVISE, 1 medium fixed) and r2 (APPROVED) at `fd90aa5`; fe r1 (APPROVED, 1 low fixed) and r2 (APPROVED) at `8d96224`. The ledger has no CODE review of the integrated branch. The QA final review round (stage CODE on `<base>..HEAD`) is that review. Round 1 (`docs/reviews/2026-12-17-rbac-per-action-keys-qa-final-r1.md`, `codex:gpt-6-luna`, medium) answered BLOCKED: the spec named "file-view tools" and Codex has a shell only. Round 2 (`docs/reviews/2026-12-17-rbac-per-action-keys-qa-final-r2.md`) answered REVISE at `f51e0dc`: it confirms Q2 as medium, repeats Q1 and Q3 to Q6 as low, and adds no finding. The reviewer read only part of the 3513-line production diff. The approval round on the final commit after the Q2 fix must split the diff into slices of at most 10 files. Ledger rows: `qa black box + white box`, `self-review QA`, `review-QA-final r1`, `review-QA-final r2`, `qa checkpoint`.

Final state after the fixes: round 3 reviewed the 54 production files in 6 slices of at most 10 files at `74522ae`: s1, s2, s3, s5 APPROVED; s4 BLOCKED (the reviewer ran out of context); s6 REVISE with one medium finding (`homeFor` sends a person with only a foundation key to the dashboard). QA rejected that finding with evidence (`ui.md` lines 13, 14, 39, 40: the foundation keys are Ticketing keys, and only a person with no Ticketing key sees Akses Ditolak). Round 4 reviewed s4 in four smaller slices (s4a to s4d) and s6 again with the disposition: all APPROVED, no finding. Records: `docs/reviews/2026-12-17-rbac-per-action-keys-qa-final-r3.md` and `-r4.md`. Verdict of the QA final review: APPROVED.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB14 (fixed in `1f62769`, verified on `db1ef74`) | AC4 says "when Eka lists tickets, then the list has her own tickets and the tickets assigned to her". `GET /tickets` lists own rows only (`ticket.service.ts:218-225`, `api.md` row "own rows"). Assigned rows are in `GET /tickets/worklist`. The union applies to the detail, the replies, and the changes (BB12). Reword AC4 (README) to name the two lists, or widen the list. Prefer the wording: the route and its screen ("Tiket saya") are own-only by design. | SA (AC4 text) | fixed in `1f62769`; verified Fixed on `db1ef74` (AC4 names the two lists; BB14 PASS) |
| Q2 | medium | BB93, BB94, WB10, WB17 | A login with no Ticketing key does not update an existing person (`auth.service.ts:72-73`, condition `identity.permissions.length > 0 \|\| identity.is_system`). A person who loses every key in ERP keeps the old `person_permissions` rows. The person stays in `GET /persons?it_staff=true` and in the holders of `ticket:assign`; A1 assigns a ticket to the person (200) although the person cannot act on it. Notifications also go to that person. Department BR4 says "an existing person is always updated, also when its keys are removed"; rbac BR10, BR17, and AB9 say the next login replaces the snapshot. The same condition exists on `main` (`35e68c2`), so the branch did not add it, but its "holders of a key" design depends on it. Fix: for a person that exists, call `recordLogin` also with an empty key list; keep "no row for a first login without a key". Add a test (start-session) for the zero-key relogin. | BE | fixed in `34a74db`, `ec6bf06` (login lock per sub), `a52d8f1`; verified Fixed on `db1ef74` (BB93, BB94, WB10, WB17 PASS) |
| Q3 | low | BB41, BB44 | `allowed_actions` of the owner includes `remove` (grant `reply-own`, `ticket.utils.ts:62`), as on `main`. The result table of `flow.md` → Allowed actions and AC15 do not list it. Docs fix only. | ARC | fixed in `c7ff1aa`; verified Fixed on `db1ef74` (`flow.md` lists `remove`) |
| Q4 | low | WB7 | README AC9 and AB2 say "route test" (a person with `ticket:create` and `ticket:work`, or Pemohon + Admin IT, creates and assigns). No test names that case; the union is covered only in parts (`ticket.assign.service.test.ts:140`, `ticket.read.service.test.ts:744`). QA proved it live (BB28, BB69). Add one route test. | BE | fixed in `53b7764`; verified Fixed on `db1ef74` (`ticket.route.test.ts:1135`, `:1145`) |
| Q5 | low | white box read | `apps/web/src/test/layout/sidebar.permissions.test.ts:12-16`, `:57`: the fixture predicate `isSuperAdmin` and the title "shows every destination for a super-admin via bypass" keep a concept that the web no longer has (BR8, `use.permissions.test.tsx` "gives the wildcard string no bypass"). Rename only. | FE | fixed in `d35c32b`; verified Fixed on `db1ef74` |
| Q6 | low (process, not this branch) | `bun audit` | Exit 1: 2 moderate advisories in `minimatch@10.2.6` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), reached through `archunit` and `ts-morph` (dev tools). The branch changes no dependency, `AGENTS.md` asks for `bun audit` only when dependencies change, and CI has no audit step. Tracked outside this branch in the chore branch `chore/minimatch-advisory`. | orchestrator (chore) | tracked outside this branch (`chore/minimatch-advisory`); not a blocker (low) |

QA changed no code. Q2 goes back to BE (`docs/team.md` → Hand-offs). The low findings do not block a PASS (`docs/qa/README.md` → Findings and result), but BB14, WB10, and WB17 are FAIL rows until Q1 and Q2 are fixed and re-tested. Q1 closes by a one-line docs change.

## Re-test on `db1ef74`

Date: 2026-12-17. Commit: `db1ef74` (HEAD of the branch; fast-forward of `9224e04`; production code changed in `34a74db`, `ec6bf06`, `a52d8f1`, tests in `53b7764`, `d35c32b`, docs in `1f62769`, `c7ff1aa`, `7339964`, `db1ef74`). Fix reviews: `docs/reviews/2026-12-17-rbac-per-action-qafix-code-r1.md` (REVISE, both findings accepted and fixed) and `-r2.md` (REVISE: F1 rejected with evidence, F2 fixed by `a52d8f1`). QA did not review the content of those two records beyond the verdict line and the delta of the code (`git diff 9224e04..db1ef74 -- apps packages`: 6 files, 138 added lines).

Black box: the live API on port 4130 ran again from `db1ef74` (same slot, same databases, fresh seed: 52 sessions, 33 tickets; tokens are short-lived, so the whole set ran again, not only the five rows). The server was stopped afterwards; the port had no listener.

| Run | Result |
|---|---|
| Permission matrix (65 routes × 38 principals) | 2470 cases, 0 mismatch (Q2 changes no guard, but the run is cheap and proves it) |
| Scenarios BB1 to BB85 | 85 cases, 0 fail (BB14 now PASS with the new AC4 wording) |
| Login snapshot (`login.ts`) | LOGIN1 18 rows; LOGIN2 17 rows without `assign` (403 on assign and target-suggestion); old session ended gives 401; retired key not stored; first keyless login writes no row; Staf IT relogin 7 rows, then a relogin with no key **0 rows** (D11; the first run showed 7) |
| Q2 live (`extra.ts`, `q2check.ts`) | Reopen by the owner 200, by another Requester 404. A Staf IT person logs in again with no key: 0 key rows, not in `GET /persons?it_staff=true` (checked by person id; the person of the first run is still in the DB with 7 rows and is listed, as it is stale data from before the fix), and A1 gets **422** when it assigns a ticket to that person (the first run gave 200) |

Verification on `db1ef74` (all in this session, from the worktree root):

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | unchanged since the first run |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions `0 error, 0 warn`; arch `22 pass, 0 fail`; `tsc --noEmit` clean |
| `bun run --cwd packages/shared gate` | 0 | `412 pass, 0 fail`, 33 files |
| `bun run --cwd apps/api test` | 0 | `2608 pass, 51 skip, 0 fail`, 2659 tests, 156 files (first run: 2601 pass; the 7 new tests are the Q2 and Q4 tests) |
| `bun run --cwd apps/api test:migration` | 0 | `170 pass, 0 fail`, 14 files |
| `bun scripts/check-parity.ts --strict` | 0 | `enum-parity: 0 error`, `module-parity: 0 error` |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` | 0 | arch `10 pass`; logic `266 pass` |
| `bun run --cwd apps/web test:ui` | 0 | `35 files, 173 pass` |
| `bun run --cwd apps/web build` | 0 | built |
| `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` | 0 | `security-quality: PASS (217 changed files, 2 security scope(s))` |
| `bun run check:workflow` | 0 | `workflow-check: 0 error` |
| `bun audit` | 1 | the same 2 moderate advisories in `minimatch` (dev tools); tracked in the chore branch `chore/minimatch-advisory` (Q6). The branch changes no dependency |

White box of the fix: `auth.service.ts:75` takes the login lock of the sub before any read or write of `persons` (`person-directory.ts:38`, a tagged-template `pg_advisory_xact_lock`, no interpolation of SQL text). `auth.service.ts:76-78`: a login writes the person when it has a key, when it is `is_system`, or when the person exists. A first login without a key still writes no row (`start-session.test.ts:152`, AC32). Both lock orders are consistent (login lock, then `departments`, then `persons`). I read the diff of the two production files and found no new path that skips the lock; `recordLogin` has one production caller (`auth.service.ts`). The reviewer F1 of fix round 2 (a test helper that must observe the waiter) was rejected by the orchestrator with evidence; QA did not rerun it and relied on the green suite.

## Self-review (QA)

| Check | Result |
|---|---|
| Every AC (AC1 to AC23) has a black box case, and every BR (BR1 to BR18) has a white box row with `path:line` and a named test | yes (BB1 to BB100, WB1 to WB19; coverage list above) |
| Each AB1 to AB9 has a case or a named document check | yes (AB8 is a document) |
| Limited-key sessions only; no super-admin session was used for a permission claim (L054) | yes; Z and Y are `is_system` on purpose (BR8 cases) and each case names its keys |
| Every command of the verification table ran in this session on `67e3659` | yes |
| The evidence holds no password, token, cookie, or reset link | yes; the rows hold statuses, ticket fields, and markers only |
| Every started server is stopped | yes; two runs on port 4130, port free after each; no server on 4131 |
| Not covered | A real ERP login and the ERP back-channel token; the web screens in a browser; the `/` resolver (planned); the worker process (no job changed beyond the holder helper, covered by `target-missed.service.test.ts`, `ticket-waiting` tests) |

## Sign-off

- [x] Every BB and WB row is PASS. (State on `db1ef74`: true. BB14, BB93, BB94, WB10, WB17 passed in the re-test. The user ticks the box.)
- [x] No high or medium finding is open. (State on `db1ef74`: true. Q2 fixed; Q6 is tracked in `chore/minimatch-advisory` and is low.)
- [x] No password, token, cookie, or reset link appears in the evidence. (State: true.)

QA sign-off: Mikael Aditya N, 2026-12-17 (given in the orchestrator session after the browser QA of the FE takeover branch: 134 of 134 gate checks per persona and the IDOR checks passed).
