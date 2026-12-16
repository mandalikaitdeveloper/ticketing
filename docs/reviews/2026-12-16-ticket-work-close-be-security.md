# Security review: ticket-work-close, BE track (S6)

Scope: apps/api (module `ticket/` with the leaf `work/`, `reply/` changes, `internal/` shared steps, `lib/working-time.ts`, `middleware/permission.ts` `holdsItStaffKey`, `ticket.route.ts` mount and gates, `apps/api/docs/DATABASE.md`, `apps/api/docs/ERROR_HANDLING.md`)
Skill: backend-security-review
Reviewer: claude:claude-sonnet-5-5 (BE executor, self-review of the builder; the CODE review by another model family follows)
Base: 9e18669 (orchestrator merge at launch). Tasks: T7 to T17 (commits 9f45bad, 5e421ed, cd84861, 13c7991, 8756a5a, 429ef1b, 2ec33b3, 25408fa, 92757a8, 543d68d, 88be5fd).
Findings: none high or medium. Five low or note findings accepted (F1 the worklist and the other lists search the title with no trigram index, F2 an IT Staff who is also the Requester of a ticket can be its assignee and resolve it, F3 no cap on the count of questions (AB12, assumption A7), F4 a Requester can delete a file of an own explanation (BR17 covers replies only), F5 a late `GRACE_PERIOD_ACTIVE` answer names `close_allowed_at` to IT roles only, no leak).
Remediation: none needed. F1 to F5 need no code, with the reasons below. During the build, one defect of the first draft was fixed test-first: the read tests found that the S3 delete of an own `explanation` would reach the CHECK `ticket_replies_delete_scope` and give a 500; `deleteReply` now answers 409 `INVALID_STATUS_TRANSITION` first (AC41).
Re-review: routes re-listed after T17 (every registration names `requirePerm(` or `requireAnyPerm(`). Affected tests: `test src/test/ticket src/test/middleware src/test/lib` 1303 pass, 0 fail. `check:conventions` 0 error, `check:arch` pass, `typecheck:heap` clean, `apps/api build` exit 0. Mutation proofs (guard removed, test failed, guard restored): version check of `closeTicket` (4 fail), version check in the lock of the text actions (AC66 fails), version check in the lock of `postReply` (3 fail, AC63 among them). `bun run check:security` runs at the final verify; its output is in the Unit 2 report.
Status: PASS

## Routes reviewed: 24 (the 13 rows of api.md → Endpoints, and the 11 routes of S2, S3, and S5 that share the files)

Every registration names its guards itself (BSEC001 reads the text `requirePerm(` or `requireAnyPerm(`).

| Route | Gate | Tests (route test: `work.route.test.ts` unless named) |
|---|---|---|
| `GET /tickets/worklist` | Worker gate: `requirePerm(it-staff)`, `requireRole("it_staff","it_admin")`, `validate("query")`; the service needs the real key | 401; 403 for Rina, A1, Z, no role, lost key, Dani; 200 for S1, Eka, A2; 422 ×6 |
| `POST /tickets/:number/start` | Worker gate, `limitDeleteBody` (32 KiB), `validate("param")`, `validate("json")` | 401; 404 S2; 403 A1, Rina, lost key; 422 ×6 (AB8); 413; 409 stale; AB4 role before lookup |
| `POST /tickets/:number/request-info` | Worker gate, `limitUpload` (16 MiB), `validate("param")`, multipart parse with the strict shared schema | 401; 404 S2; 403 A1, Rina; 422 per field and per authority part ×7; 422 and 413 file cases before any put; 413 over 16 MiB |
| `POST /tickets/:number/resolve` | same as request-info | same, plus replay writes no second activity row |
| `POST /tickets/:number/reopen` | Requester gate: `requirePerm(requester)`, `requireRole("requester")`, `limitUpload` | 401; 404 Dani; 403 S1, A1; 200 Rina; AC25 JPG; AB4 |
| `POST /tickets/:number/close` | Close gate: `requireAnyPerm(it-staff, it-admin)`, `requireRole("it_staff","it_admin")`, `limitDeleteBody`, `validate(...)` | 401; 200 S1, A1, Z; 404 S2; 403 Rina, no role; 409 `GRACE_PERIOD_ACTIVE`; 409 `new` ticket; 422 extra key |
| `GET /tickets/:number`, `GET /tickets/:number/changes` | Reader gate (widened): `requireAnyPerm(requester, it-staff, it-admin)`, `requireRole("requester","it_staff","it_admin")`; the service scopes by role | 404 ×4 for S1 on a ticket of S2; 200 own and any for the IT Admin and Z; 403 no role and lost key (`ticket.route.test.ts`) |
| `GET /tickets/:number/replies`, `POST /tickets/:number/replies`, `POST /tickets/:number/attachments/:attachment_id/links` | Reader gate (widened) | scope 404 for S1, S2, Eka; 201 IT sender; 403 for no role, lost key, ghost (`reply.route.test.ts`, `attachment.link.route.test.ts`) |
| `DELETE /tickets/:number/replies/:reply_id`, `DELETE /tickets/:number/attachments/:attachment_id` | Requester gate (unchanged, BR17) | 403 for S1, A1, S2; 404 for an IT item; 409 for an own explanation |
| `GET /tickets`, `POST /tickets`, `PATCH`, `POST /cancel` | Requester gate (S2, unchanged) | S2 tests; AC13: S1 and Eka get 403 on the list |
| `GET /tickets/assignments`, `/categories`, `/target-suggestion`, `POST assign, reassign, reject, change-type, change-priority`, the two `target-defaults` routes | S5 gates (unchanged; categories keeps the Requester and IT Admin gate) | S5 tests; S1 and Eka get 403 on categories |

No route is public. No route deletes an IT entry (AC40, AB14). `app.routes.ts` and `rpc.ts` need no change: the leaf `work/` mounts inside `ticket.route.ts` before `/:number`.

## Business rules without a test (step 0)

None open for the BE track. Map: BR1 to BR2 (`work.list.service.test.ts` AC1 to AC6, D3, search), BR3 (`ticket.read.service.test.ts`, `reply.read.service.test.ts`, `attachment.link.service.test.ts` scope cases; `work.route.test.ts` AC7), BR4 (`work.start.service.test.ts` AC11 to AC15, AC14 and AB17, `permission.test.ts` `holdsItStaffKey`), BR5 to BR8 (`work.start`, `work.text` tests), BR9 (file cases AC24), BR10 to BR12 and BR14 (`reply.post.service.test.ts` AC26 to AC31, AC36), BR13 and BR22 (`working-time.test.ts` AC32 to AC35, AC51 to AC54; `reply.post.service.test.ts` AC32 to AC36), BR16 (`ticket.read.service.test.ts` AC39), BR17 (`reply.delete.service.test.ts`, route AC40, AC41), BR18 (AC42 to AC45), BR20 and BR21 (`work.close.service.test.ts` AC47 to AC55), BR23 and BR24 (`ticket.utils.test.ts` `targetMark` AC56 to AC60, list and queue tests), BR25 (AC60), BR26 (stale version and race cases in every write test file), BR27 (forced failure AC64 in start, close, text, reply), BR28 (replay AC66, AC67), BR29 (`ticket.list.service.test.ts` AC68), BR30 (AC69, stored as typed). BR31 (menu and redirect) is FE scope. The web display parts of BR20 and BR30 are FE scope.

## Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | low | The worklist, "Tiket Saya", and the queue search the title with `ILIKE` and no trigram index (S22). The query is bound, `take` is at most 100, and the filter always has the assignee or requester condition first. The plan runs `EXPLAIN (ANALYZE)` on 10,000 tickets: 1.3 ms for the Aktif page | accepted; the same decision as S5 F3. A trigram index is a contract change (ARC) if a plan ever shows a slow read |
| F2 | low | An IT Admin may assign a ticket to a person who is also its Requester (an IT Staff with the Requester key who holds the role IT Staff). That person then starts, resolves, and closes the own request (S14, S5 F4) | accepted: the IT team is small, every action writes a history row with the actor and the time, and the Requester role of that person cannot answer or reopen (the derived role is IT Staff). QA may raise it as a product rule |
| F3 | low | No cap on the count of questions, so an IT Staff can wait for the Requester again and again to move the target (AB12) | accepted limit A7 of the module README. Each question is a thread entry and a history row with the actor and the time. S10 adds the priority drop |
| F4 | note | `deleteAttachment` lets the Requester delete a file of an own explanation. BR17 protects the reply, not its files | accepted: the file is the own upload of the Requester. The history keeps `attachment_deleted` with the actor. S10 or QA may tighten it |
| F5 | note | A 409 `GRACE_PERIOD_ACTIVE` carries `details.close_allowed_at` | accepted: only the worker and the IT Admin reach the close route, and the detail shows the same value to them. No other role gets it |

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file |
|---|---|---|---|---|---|---|---|
| `POST /:number/start` | ok (schema is strict, AB8) | ok (stale version 409, one history row, race test) | ok (403 Rina, A1; 403 key lost) | ok (404 S2) | n/a | ok (409 for a non-`new` status) | n/a |
| `POST /:number/request-info` | ok (strict schema, 7 authority parts give 422) | ok (S3 replay, 409 for another body or kind, AC66 race) | ok | ok | ok (1 to 2000 characters) | ok (409) | ok (3 files, 5 MiB, bytes decide the kind) |
| `POST /:number/resolve` | ok (the server sets `resolved_at`, `close_allowed_at`, `first_responded_at`) | ok (AC66) | ok | ok | ok | ok (409 unless `in_progress`) | ok |
| `POST /:number/reopen` | ok | ok (AC62 race with close) | ok (403 IT roles) | ok (404 Dani) | ok | ok (only `resolved`) | ok |
| `POST /:number/close` | ok (version only) | ok (AB10) | ok | ok (404 S2) | n/a | ok (the grace period is the stored `close_allowed_at`) | n/a |
| `POST /:number/replies` | ok (sender role and kind are server values) | ok (AC67, AC63) | ok (reader gate by role) | ok (scope by role) | ok | ok (409 for the four final statuses) | ok |
| `DELETE /:number/replies/:reply_id` | ok | ok (A12 repeat is a no-op) | ok (Requester gate) | ok (404) | n/a | ok (409 for kind other than `reply`, CHECK as the second guard) | n/a |

## Coverage (owasp.md)

Integrity classes: idempotency: found none open (the three text actions and the reply post store scope, key, and hash with a unique index; start and close use the version). Race conditions: not found (every write locks the row with `FOR UPDATE`, checks the version again, and has a held-lock race test; mutation proofs listed in Re-review). N+1: not found (one page query and one count per list; the answer and the sender names come from joins and one batched read; the cost tests count statements).

OWASP Top 10:2025: A01 Broken Access Control: checked, no finding (gates, scope by role, 404 for out of scope, role check before lookup). A02 Security Misconfiguration: n/a for this change (no config change). A03 Software Supply Chain: n/a (no dependency change; `bun audit` not needed). A04 Cryptographic Failures: n/a (no secret, no token handling changed). A05 Injection: not found (tagged SQL only, `escapeLike` on search, bound values, text stored as typed and shown as text by the web). A06 Insecure Design: found F2 and F3 (accepted). A07 Authentication Failures: not found (the key check reads the session; `authenticate` is unchanged). A08 Software or Data Integrity: not found (server computes the times and the status; the CHECKs hold the invariants). A09 Logging and Alerting: not found (each action writes the activity log with the ticket number only; no text, no name). A10 Mishandling of Exceptional Conditions: not found (a data fault throws a plain `Error`, never a hand-made 500; a failed write deletes the stored objects).

OWASP API Top 10:2023: API1 BOLA: not found (scope by role, 404). API2 Broken Authentication: n/a (unchanged). API3 Property Level Authorization: not found (strict schemas; DTOs mapped by hand, no `waiting_since`, no ids of other people). API4 Resource Consumption: found F1 (accepted); body limits 32 KiB and 16 MiB, `take` at most 100, one bounded holiday read of 400 days. API5 Function Level Authorization: not found (worker, close, and Requester gates per route; the real key checked in the service). API6 Sensitive Business Flows: found F3 (accepted). API7 SSRF: n/a (no outbound call from a user value). API8 Misconfiguration: n/a. API9 Inventory: not found (13 endpoints of api.md, Postman is a T30 task of ARC). API10 Unsafe Consumption: n/a (the storage double replaces the real call in tests; the real call is the S3 helper, unchanged).

## Checked, no issue

- Authorization: 24 routes gated; 401 and 403 tests for each new route; the 403 tokens have `is_system: false` except Z, whose case is explicit (Z fails the worker gate in the service, passes the close gate).
- SQL: no `Unsafe` raw call; the two scoped locks use `Prisma.sql` fragments with bound ids; no `await` in a loop over rows; `take` has a maximum in the query schema.
- Input: every JSON body through `validate("json")`; the three multipart routes parse with the strict shared schema; no `z.coerce.*`.
- Data exposure: answers are mapped DTOs; the activity description holds `TKT-<n>` only.
- Jobs: no queue and no job in S6.
- Organization scope: no organization boundary added.
