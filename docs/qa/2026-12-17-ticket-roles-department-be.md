# QA: ticket-roles-department (S1), backend only

Date: 2026-12-17 · Branch: none (BE track merged to `main` in PR #106; QA runs on `origin/main`) · Plan: [2026-12-16-ticket-roles-department](../plans/2026-12-16-ticket-roles-department.md)
Modules: [department](../modules/department/README.md) (sub-feature `person`), `me` (department BR23)
Head commit: `e05950a` (`origin/main`, merge PR #160) · Regression head: `b533e56` (`origin/main`, merge PR #172; CI "SOP Gate" success) · Team mode: team · QA holder: Ragel Listiyono
Result: PASS · Sign-off: Ragel Listiyono, 2026-12-18. Every executed BB and WB row is PASS on `e05950a` and again in the regression on `b533e56`. WB16 (migration) is PASS through the CI migration run on `b533e56`. One row stays UNVERIFIED with a reason and a covering proof (BB33 → WB8). N/A rows: BB34 to BB36 and WB18 (no HTTP surface, or UI). No high or medium finding.

> Scope: backend only, by the QA holder's decision of 2026-12-17. The FE track is on `main` since PR #162. The UI parts of AC1 to AC3 and AC23, AC27 to AC29 are covered by `docs/qa/2026-12-17-ticket-fe-takeover.md`.
> `docs/qa/README.md` names one report per branch. This file is a BE-only report on `main`; the name suffix `-be` is the user's choice, not a repo rule.

## Environment

- API: `127.0.0.1:4110`, `NODE_ENV=development`, started from a detached worktree of `e05950a` with `bun --env-file=<scratch env> src/server.ts`. Worker: `src/worker.ts`, the same env.
- Database: `ticketing_qa_bb_test` for the black box and `ticketing_qa_test` for `bun test`, in a disposable container `ticketing-qa-pg` (`postgres:16-alpine`, `127.0.0.1:55433`). Redis: disposable container `ticketing-qa-redis` (`redis:7-alpine`, `127.0.0.1:56380`), `REDIS_DB` 4 (black box) and 2 (`bun test`). No container of another project was used or touched.
- `test:setup` refused the target: `scripts/prisma-test-target.sh` requires `localhost:5432/ticketing_test`, and port 5432 belongs to another project. QA ran the same two steps by hand: `bunx prisma generate` (step 1 of `test:setup`) and `prisma migrate deploy` with the explicit URL of the container. Result: "All migrations have been successfully applied."
- Provider: a scratch stub of an OpenID Connect provider on `127.0.0.1:3910` (discovery, JWKS with one ES256 key, authorize, token with `client_secret_basic` and PKCE, signed logout tokens). It is **not** ERP-FLAMBOYAN. It lives outside the repo. Every login in this report runs the real API flow: `GET /api/auth/sso/login` → stub authorize → `GET /api/auth/sso/callback` → `POST /api/auth/refresh`.
- Accounts (stub claims, no password exists): P1 (Requester preset), S1 (IT Staff preset), A1 (IT Admin preset), an account with the three presets, Eka (Requester + IT Staff), N2 (no key), Gita (Requester, no division), Dewi, Rina, Dani, Tono, Fira (Requester), S1b, S1c, S1d, S3, Sa, Sb (IT Staff), Z (`is_system`, no key). Each run tags the subs, emails, and slugs with a run id (`r2`).
- Tools: Bun 1.4.5 `fetch` driver (scratch, outside the repo), `psql` inside the container for row checks (read only).

### Gate and automated tests (`e05950a`)

| Command | Exit | Output |
|---|---|---|
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions "0 error, 0 warn"; arch 22 pass, 0 fail; `tsc --noEmit` clean |
| `NODE_ENV=test bun test --serial` on `src/test/department`, `src/test/category`, `src/test/me`, `src/test/auth/start-session.test.ts`, and 14 ticket files | 0 | 752 pass, 51 skip, 0 fail (22 files). The 51 skips are `clock-default.offset.test.ts:34`: it runs only inside the child process of `clock-default.test.ts`, which passed in the same run |
| `NODE_ENV=test bun test --serial src/test/lib/person-directory.test.ts src/test/auth/sso/sso.callback.test.ts src/test/auth/sso/backchannel.route.test.ts` | 0 | 96 pass, 0 fail |
| `bun test src/department src/rbac src/lib/text.test.ts src/ticket src/me` (in `packages/shared`) | 0 | 536 pass, 0 fail (19 files) |
| `bun run --cwd apps/api test:migration` | not run | UNVERIFIED: the migration tests accept only a local `:5432` database (`src/test/test-environment.ts`, `isLocalTestDatabaseUrl`) |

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
| black box driver of this report, run `g4` on `b533e56` | 0 | 32 checks: 31 PASS. The driver marks BB29 FAIL because it still expects 422 for the NUL and bidi query cases; the answers are 400 and 200, the documented values that BB29 records (`apps/api/docs/CONVENTIONS.md:97`). BB29 stays PASS |

- Production code changed since `e05950a` that this slice uses: none in the department, person, or `me` code. `auth.service.ts` got a JSDoc block only (Issue #148 G14). Every login of the regression ran the BR4 path again.
- Issue #148 items for this slice: G14 (JSDoc) and A11 (`Refresh token expired` and `me.service` error tests, PR #170) are verified: the tests exist and pass in the full suite.
- Limits: `test:migration` ran in CI only. BB33 stays UNVERIFIED (a held callback inside the transaction). The UI rows are N/A (FE QA report).

## Black box

Cases from the AC rows of `docs/modules/department/README.md`. Real HTTP against `127.0.0.1:4110`. The evidence is the status line and the response excerpt that the driver printed; no token, cookie, or code appears.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1, BR1 | main | P1 (Requester preset) logs in; `GET /api/app/me`, `GET /api/app/tickets`, `GET /api/app/departments` | `/me` 200 with the 9 Requester keys; tickets 200; departments 403 | `/me` 200, 9 keys equal to the preset; 200; 403 | PASS | status lines. UI part ("sees the requester screens"): N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB2 | AC2, BR1 | main | S1 (IT Staff preset) logs in; `/me`, `/tickets/worklist`, `/tickets`, `/departments` | `/me` 200 with the 7 IT Staff keys; worklist 200; own list 403; departments 403 | as expected | PASS | status lines. UI part: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB3 | AC3, BR1 | main | A1 (IT Admin preset) logs in; `/me`, `/departments`, `/persons`, `/tickets` | `/me` 200 with the 18 IT Admin keys; 200; 200; own list 403 (no `read-own`) | as expected | PASS | status lines. UI part (Pengaturan): N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB4 | AC4, BR2 | main | Account with the three presets: `GET /tickets`, `/tickets/worklist`, `/tickets/assignments`, `/departments`, `/persons` | all 200 (union) | 200 ×5 | PASS | status lines |
| BB5 | AC5, BR2 | main | Eka (Requester + IT Staff): `GET /tickets`, `/tickets/worklist`, `/departments` | 200, 200, 403 | 200, 200, 403 | PASS | status lines. Menu "Tiket saya": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB6 | AC6, AC32, BR3, BR4 | permission | N2 (no Ticketing key, not `is_system`, own division slug) logs in; `/me`; `GET` of `/tickets`, `/departments`, `/persons`, `/tickets/worklist`, `/tickets/categories`; row check | login completes; `/me` 200 with `[]`; five 403; 0 person rows; 0 departments for the slug | login completes; `/me` 200 `permissions: []`; 403 ×5; persons 0; departments 0 | PASS | status lines, `SELECT count(*)` on `persons` and `departments`. Akses Ditolak page: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB7 | AC7, BR3 | boundary | Gita (Requester, ID token without `erp_division`) logs in; `/me`, `/tickets` | login ok; `division: null`; 200 | `/me` 200 `division: null`; 200 | PASS | status lines |
| BB8 | AC16, BR10 | boundary | A1 `GET /persons?search=Gita …`; count `departments` before and after the Gita login | Gita listed, `department: null`; count unchanged | 1 item, `department: null`; 3 → 3 | PASS | response excerpt, row count |
| BB9 | AC8, AC15, BR4, BR10 | main | Dewi logs in with `gudang-r2`, then with `finance-r2`; A1 `GET /persons?search=Dewi`, `?department=finance-r2` | 1 row for the sub; department `finance-r2`; listed under the filter | rows 1; `finance-r2`; listed | PASS | row count, response excerpt |
| BB10 | AC9, BR5 | main | One sub logs in with `a-r2@x.id`, then with `b-r2@x.id`; row check | 1 row with the new email | `1\|b-r2@x.id` | PASS | `SELECT count(*), max(email)` |
| BB11 | AC10, BR6 | main | A1 `GET /persons?it_staff=true&search=<S3 email>` before and after the first S3 login | total 0, then 1 | 0, then 1 | PASS | response `total` |
| BB12 | AC11, BR7, BR4 | main | S1b (IT Staff) in the list; S1b logs in again with the Requester keys only | `it_staff=true` total 1 → 0; full list 1; `ticket:work` not in the key snapshot | 1 → 0; 1; not kept | PASS | response `total`, `person_permissions` row check |
| BB13 | AC12, BR8 | main | Rina and Dani (`ac12g-r2`) and Tono (`ac12f-r2`) log in; A1 `GET /departments?search=ac12` | 2 departments, slug order | `["ac12f-r2","ac12g-r2"]` | PASS | response excerpt |
| BB14 | AC13, BR9 | main | A1 `PATCH /departments/ac12g-r2` `{"display_name":"  Gudang  "}`; list again | 200; `Gudang` (trimmed); the other slug keeps `null` | 200; `"Gudang"`; `null` | PASS | response excerpt. "Every screen shows Gudang": N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB15 | AC33, BR23 | main | Rina `GET /me` before and after BB14; Gita `GET /me` | slug, then `Gudang`; Gita `null` | `ac12g-r2` → `Gudang`; `null` | PASS | response excerpt |
| BB16 | api.md PATCH (activity log) | main | Row check of `logging_activities` after BB14 (worker running) | 1 `UPDATE` row naming the slug | 1 | PASS | `SELECT count(*) … LIKE '%ac12g-r2%'` |
| BB17 | AC14, BR9, L201, L202 | negative | A1 `PATCH /departments/ac12f-r2` with: `""`, `"   "`, `{}`, 200 chars, 201 chars, NUL, tab, LF, U+0085, U+202E, DEL, a number, `null` | 422 for each bad body; 200 for 200 chars; never 500 | 422 ×12; 200 for 200 chars | PASS | status per case |
| BB18 | AC14 | negative | Row check after BB17 | only the 200-char value is stored | length 200, `a` only | PASS | row check |
| BB19 | api.md errors | negative | A1 `PATCH` an unknown slug; slug path with `%00`; with U+202E; with 101 characters | 404 `NOT_FOUND`; 422; 422; 422 | 404 `NOT_FOUND`; 422; 422; 422 | PASS | status lines |
| BB20 | AC18, BR12, AB1 | negative | Keys of a `GET /departments` item; `PATCH` with `head_id`, `backup_id`, `role`, `permissions`, `division`, `slug` beside `display_name` | keys `created_at, display_name, id, slug`; each extra field 422 | as expected; 422 ×6 | PASS | response excerpt. The list screen: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB21 | AC19, BR7, BR13 | main | S1c logs in; the stub signs a logout token for its `sid`; `POST /api/auth/sso/backchannel-logout`; `/me` with the old token; row check; IT Staff list | 200; 401; person row unchanged (id, email, name, `last_login_at`, `updated_at`); still listed | 200; 401; unchanged; total 1 | PASS | status lines, row compare |
| BB22 | AC21, BR7 | main | Sa logs in, Sb logs in 1.5 s later; A1 `GET /persons?it_staff=true` | each row has its own `last_login_at`, equal to its session start | Sa `…16:05:20.873Z`, Sb `…16:05:22.396Z`, each equal to its `sso_sessions.started_at` | PASS | response excerpt, row check. The AC dates (1 Dec, 10 Dec) were not set: the API takes the real time |
| BB23 | AC22, BR14 | permission | Z (`is_system`, no key) logs in; `/me`; `GET /departments`, `/persons`; `PATCH /departments/system`; row check; IT Staff list | `/me` 200 `[]`; 200 ×3; 1 row, `is_system` true, 0 key rows; not listed | as expected (`t\|0`, total 0) | PASS | status lines, row check. Pengaturan menu: N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| BB24 | BR14 (create block) | permission | Z `POST /api/app/tickets` (multipart) | 403 | 403 | PASS | status line |
| BB25 | AC24, BR15 | main | Fira (Requester keys, division `it-r2`) `GET /tickets`, `/me` | 200; Requester keys | 200; keys equal | PASS | status lines |
| BB26 | AC25, AC30, BR16, BR21, AB2, AB3 | permission | S1 `PATCH` a department; P1 `GET /persons?it_staff=true`, `?page=2`, `GET /departments`, `PATCH` a department; S1 `GET /persons`; no token `GET /persons` and `PATCH`; bad token `GET /departments` | 403 ×6, 401 ×3; no person data in a 403 body; names unchanged | 403 ×6, 401 ×3; no `@x.id` in any 403 body; both names still `null` | PASS | status lines, body search, row check |
| BB27 | AC26, BR17 | main | P1 `GET /api/app/tickets/categories` on the freshly migrated database; row check | 5 active: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya | 200; the 5 names; `5\|5` active/all | PASS | response excerpt, row count |
| BB28 | AC31, BR22 | permission | S1d logs in; the stub (standing in for ERP) signs a logout token with `sub` only; back-channel logout; `/tickets/worklist` with the old token; new login with the Requester keys; `/me` | 200; 401; the new keys | 200; 401; Requester keys | PASS | status lines. Simulated: the ERP Jabatan key change itself needs ERP |
| BB29 | api.md List query, D10 | boundary | A1: departments `take=101`, `page=0`, `take=100`, `sort=slug`, search 101 / 100 chars, `%`, `'; --`, `take=abc`, search with U+202E; persons `it_staff=yes`, `role=admin`, `department` 101 chars, `take=0`, search with `%00` | 422, 422, 200, 422, 422, 200, 200, 200, 422, 200, 422, 422, 422, 422, 400 | as expected | PASS | status per case. The driver first expected 422 for the NUL and bidi query cases. `apps/api/docs/CONVENTIONS.md:97` says a query param needs no control check and the `sanitizer` answers NUL with 400 `INVALID_INPUT`. The row uses the documented values |
| BB30 | api.md person item, H04, D10 | main | A1 `GET /persons` pages 1 and 2 (`take=5`) of the run | keys `department, email, id, last_login_at, name, open_tickets, position`; no `sub`, key list, `is_system`, or token; name order; equal totals | as expected; total 19/19 | PASS | response excerpt |
| BB31 | AB4, BR4, BR5 | abuse | Two first-login callbacks of one sub at the same moment (steps 1–2 run first, then both callbacks in parallel) | both 302 to the web with a refresh cookie; 1 person row; 9 key rows | 302 ×2 with cookie, no error page; 1 row; 9 keys | PASS | status lines, row counts |
| BB32 | AB6, BR8 | abuse | Two first-login callbacks of two persons with one new slug at the same moment | both succeed; 1 department; both persons point to it | 302 ×2; 1; 1 distinct department id | PASS | row counts |
| BB33 | AB5, BR4 | abuse | Out-of-order logins: the older login commits last | the newer claims stay | not run: the driver cannot hold one callback inside the transaction | UNVERIFIED | covered in WB8 by a held-lock test |
| BB34 | AC17, BR11 | – | Manifest content | – | no HTTP surface | N/A | contract test only, WB12 |
| BB35 | AC20, BR13 | – | Ticket shows the current name of S1 | – | verified in S2 (README AC20 note) | N/A | `2026-12-17-ticket-request-be.md` BB for ticket AC16 |
| BB36 | AC23, AC27, AC28, AC29 | – | Menu entries per key set; Pengaturan shows Departemen | – | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md). The 403 side is in BB1 to BB3, BB23, BB26 |

AB7 and AB8 are accepted operational limits (README → Abuse cases). They have no case.

## White box

Code at `e05950a`. Each named test file was opened before the row was written (L184).

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, BR2, BR14 | `apps/api/src/middleware/permission.ts:12-21`; `packages/shared/src/rbac/scope.ts:6-7` | held keys = session keys, plus every non-actor key when `is_system`; missing key → `ForbiddenError` | `apps/api/src/test/department/department.route.test.ts` → "403 for %s (AC6, AC25, AC30)", "200 for an is_system account %s (N3)"; `packages/shared/src/rbac/scope.test.ts` | PASS | Union: no order and no refusal between keys (BB4, BB5) |
| WB2 | BR3, BR4 | `apps/api/src/modules/auth/auth.service.ts:75-89` | `earnsRow`: any key OR `is_system` OR an existing row; else no row | `apps/api/src/test/auth/start-session.test.ts` → "AC32: a non-system login without any key gets a session, no person, and no department", "AC22: an is_system login without a key gets one person row and no key rows", "a first login without a key still writes no row (AC32)" | PASS | Both sides tested |
| WB3 | BR4 | `apps/api/src/lib/person-directory.ts:46-89` | upsert department, upsert person, replace key rows | `apps/api/src/test/lib/person-directory.test.ts` → "AC8: the same sub keeps one row and follows the new division", "AC11: a later login without the work key deletes its row and updates the name and position", "BR10: the login writes one row for each registry key" | PASS | |
| WB4 | BR4 (existing person, no key) | `apps/api/src/modules/auth/auth.service.ts:77` | existing row → update with the empty key set | `start-session.test.ts` → "replaces the key snapshot with the empty set and updates name, email, division, and position", "a keyless login waits for the held login lock of its sub, sees the row of the keyed first login, and empties its keys" | PASS | |
| WB5 | BR5 | `apps/api/prisma/schema.prisma:144` (`sub @unique`); `person-directory.ts:68` (`ON CONFLICT (sub)`) | identity by `sub`, email updates | `person-directory.test.ts` → "AC9: the same sub keeps one row and takes the new email" | PASS | |
| WB6 | BR6, BR7 | `apps/api/src/modules/application/department/person/person.service.ts:23-42` (`holdersOf(ticketWork)` at `:30`) | `it_staff=true` filters holders of `ticket:work`; no other hide rule | `apps/api/src/test/department/person/person.service.test.ts` → "AC13: a person that never logged in is not listed; …", "AC11: a person that lost the work key …", "an is_system account with no key row is not in the IT Staff list (the bypass is not a key)", "AC21: each row shows its own date of last login" | PASS | The test titles name AC13 where README says AC10: the titles follow an older numbering. Low drift, no behavior effect |
| WB7 | BR8 | `person-directory.ts:48-55` (`ON CONFLICT (slug)`); `schema.prisma:128` (`slug @unique`) | one department per slug; parallel insert waits on the index | `person-directory.test.ts` → "AC12: three persons in two divisions make two departments", "AB6: parallel first logins of different persons with one new slug make one department" | PASS | |
| WB8 | BR4 (AB4, AB5) | `person-directory.ts:38-39` (advisory lock), `:76` (`WHERE persons.last_login_at <= EXCLUDED.last_login_at`) | older login writes no row and no keys | `person-directory.test.ts` → "AB4: two parallel first logins of one sub make one row and no error", "AB5: an older login does not replace the keys of a newer login", "AB5: an older login that ends later does not overwrite the newer claims", "an equal started_at still applies the update (the same login twice)" | PASS | Both sides of the guard tested |
| WB9 | BR9 | `apps/api/src/modules/application/department/department.service.ts:35-46`; `packages/shared/src/department/department.schema.ts:9-16` | trim, 1–200, `noControlCharacters`; P2025 → 404 | `department.service.test.ts` → "AC13: sets the trimmed display name and keeps the other rows", "an unknown slug gives NotFoundError"; `department.route.test.ts` → "404 for an unknown slug and no activity row", "422 for a blank slug in the path"; `packages/shared/src/department/department.schema.test.ts` | PASS | |
| WB10 | BR10, BR23 | `person-directory.ts:47-55`; `apps/api/src/modules/application/me/me.service.ts:30` | null division → no department; `/me` division: null / display name / slug | `person-directory.test.ts` → "AC16 and null division: no department row and no department link", "a person that moves to no division loses the department link (BR10)"; `apps/api/src/test/me/me.route.test.ts` → "a named department gives its display name, not the slug", "a department without a display name falls back to the slug", "a person without a department and a session without a division give null" | PASS | |
| WB11 | BR13 | `apps/api/src/modules/auth/sso/sso.service.ts:197` | back-channel logout updates `sso_sessions` only, never `persons` | `person.service.test.ts` → "AC19: a back-channel logout leaves the person row unchanged" | PASS | No delete path for a person exists (route `person.route.ts:12` is GET only) |
| WB12 | BR11, AC17 | `packages/shared/src/rbac/sso-manifest.ts` | 32 keys, no role key, no `sso:ticketing:access` | `packages/shared/src/rbac/sso-manifest.test.ts` → "lists 32 keys: the 4 foundation keys and the 28 per-action keys, and no role key (AC20, BR15)", "never lists the app access key, which ERP sets itself" | PASS | |
| WB13 | BR12, AB1 | `packages/shared/src/department/department.schema.ts:9-16` (`strictObject`) | any other body key → 422 | `department.schema.test.ts`; BB20 | PASS | |
| WB14 | BR15 | `auth.service.ts:76` | no division condition anywhere in the key path | `start-session.test.ts` → "a null division gives a person without a department and creates no department"; BB25 | PASS | Operational rule for the ERP admin stays outside the code |
| WB15 | BR16, BR21 | `department.route.ts:12-19`; `person.route.ts:12` | `requirePerm` before `validate` on every route | `department.route.test.ts` → "401 without a token", "403 for %s and the name does not change (AB2)"; `department/person/person.route.test.ts` → "403 for %s with no person data in the answer" | PASS | |
| WB16 | BR17, AC26 | `apps/api/prisma/migrations/20261216101635_ticket_roles_department/migration.sql:73` | 5 active rows inserted | `apps/api/src/test/migration/directory-tables.migration.test.ts` → "AC26: seeds exactly the five categories of BR17, all active, in order" | PASS (CI) | Not run locally (`test:migration` needs `:5432`). CI "SOP Gate" run `50147767269`, job `backend-migration`, on `b533e56`: 170 pass, 0 fail. BB27 proves the result on a migrated database |
| WB17 | BR18 | `apps/api/src/modules/application/` | S1 adds no category write route | – | PASS | Category writes came with S8 (`category.route.ts`), outside S1 |
| WB18 | BR19, BR20 | – | web menu | – | N/A | N/A — BE-only scope (sudah dicakup docs/qa/2026-12-17-ticket-fe-takeover.md) |
| WB19 | BR22 | `apps/api/src/middleware/auth.ts:24` (session check) | an ended session → 401 at once | `me.route.test.ts` → "401 once the session ended"; BB28 | PASS | The key change itself happens in ERP |
| WB20 | api.md PATCH activity log | `department.controller.ts:17` | `logActivity(c, "UPDATE", …)` after the write | `department.route.test.ts` → "writes one UPDATE activity row with the session email" | PASS | |
| WB21 | D10, H04 | `department.service.ts:28`; `person.service.ts:10-42` | fixed order with tie-break; mapped DTO without `sub` or keys | `department.service.test.ts` → "orders by slug ascending and answers the paged envelope", "items name id, slug, display_name, and created_at only"; `person.service.test.ts` → "an item has no sub, no role, and no permission list (H04, rbac BR1)", "12 rows cost a fixed number of SQL statements: …(no N+1)" | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-16-ticket-roles-department-be-security.md` | 0 | PASS |
| fe | covered by `docs/qa/2026-12-17-ticket-fe-takeover.md` | – | N/A — BE-only scope |

CODE review (another model family): Codex CLI `gpt-6-luna`, round 1, verdict APPROVED, record `docs/reviews/2026-12-17-ticket-roles-department-be-code-r1.md`; delta `docs/reviews/2026-12-17-ticket-roles-department-be-code-delta-6d28394.md`, verdict APPROVED. The security evidence still names `deriveRole` and `role: null`. The rbac branch replaced them; its own review covers the change (`docs/qa/2026-12-17-rbac-per-action-keys.md`).

QA security checks on `e05950a` (no exploit detail needed; nothing open): IDOR and directory scraping (BB26), self-escalation by body fields (BB20), control characters in every text field and path param (BB17, BB19), parallel first logins (BB31, BB32), session end by back-channel (BB21, BB28). No high or medium security issue found.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB30, WB21 | `docs/modules/department/api.md:43` and `:62` still describe `role: null` on `/me` and a `role` field on a person item. The code has no `role`, and the item names `open_tickets` (`person.schema.ts`). `:83` still says "Add `role` to the `/me` answer". Re-check on `b533e56`: the `role` part is fixed (PR #159, PR #163; `:21`, `:64`; `:83` is a dated history row). Still open: the person item list at `api.md:62-64` does not name `open_tickets`, which `ResponsePersonSchema` returns. Retest on `6898cee` (PR #175): `api.md:62-64` names `open_tickets`, equal to `ResponsePersonSchema`. | ARC | fixed in `6898cee` |
| Q2 | low | WB6 | Test titles in `person.service.test.ts` (`AC13`) and `start-session.test.ts` (`AC13`) use AC numbers that differ from README (AC10, AC11). Traceability only. Re-check on `b533e56`: unchanged (`person.service.test.ts:54`, `start-session.test.ts:84`). Retest on `6898cee` (PR #175): the titles say `AC10` (`person.service.test.ts:54`) and `AC11` (`start-session.test.ts:84`), as README AC10 and AC11; the three files pass (118 pass, 0 fail). | BE | fixed in `6898cee` |
| Q3 | low | header | `docs/modules/department/README.md:3` says `Status: planned`, and most BR rows say `planned`. The BE track is merged (PR #106). Re-check on `b533e56`: `:3` now says `Status: implemented` (PR #167). Still open: 20 AC and BR rows keep the status `planned`. Retest on `6898cee` (PR #175): `grep -c '| planned |$' docs/modules/department/README.md` gives 0. | ARC | fixed in `6898cee` |

## Sign-off

- [x] Every BB and WB row is PASS, or UNVERIFIED or N/A with a reason and a covering proof. (PASS through CI: WB16. UNVERIFIED: BB33 → WB8. N/A: BB34 to BB36, WB18. The regression on `b533e56` passed.)
- [x] Every AC, BR, and AB of the module README maps to a row (machine check on `b533e56`: 64 ids, 0 missing).
- [x] No high or medium finding is open. (Q1 to Q3 are fixed in `6898cee`.)
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Ragel Listiyono, 2026-12-18 (QA holder; final regression on `b533e56`).
