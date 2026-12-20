# Ticket

Status: implemented (contract `dc727c2`, [plan](../../plans/2026-12-16-ticket-request.md); BE merged in PR #108, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18). Files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Design choices D1 to D3 are answered (Clarifications). Slice S2, milestone `ticket-request`.
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Base path: `/api/app/tickets` (web routes `/ticket`)
Plans: none yet
Slice: S2 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-request`](https://github.com/mandalikaitdeveloper/ticketing/milestone/2), issue #9)

## Purpose

An employee of another department asks the IT team for help. Today the request goes by chat or
speech, and nobody can see it later. Slice S2 gives the Requester a ticket: create it, list it,
read it with its history, edit it, and cancel it before work starts. Later slices add assignment and work.

## Problem and impact

- **Problem.** Requests to IT have no record. A Requester cannot show what was asked, when, or
  what happened to it. IT cannot count or order the requests (FRM-IT-03 §XI no. 22; SA draft §1).
- **Who has it.** The Requester (employee outside IT) has no place to send a request and no status to
  read. The IT Admin has nothing to assess. Every later slice (S3 to S7) needs the ticket record.
- **Outcome.**
  1. A Requester creates a ticket of any of the four request types. It starts as `new`.
  2. A Requester sees own tickets in a list and opens one with its history.
  3. A Requester edits or cancels an own ticket while it is `new` and has no assignee (S5 BR17).
  4. One validator allows or refuses each status change. A version number stops two changes from overwriting each other. A key per form open stops a double submit.
- **Success signal.** QA cases TK-01 (without "masuk daftar Admin IT"), TK-02, TK-03, TK-07 to TK-10, KM-01, KM-04, KM-05, and LG-09 of FRM-IT-03 §XXIII pass for the S2 part. TK-04 and TK-05 need attachments (S3). The "masuk daftar Admin IT" part of TK-01 is tested in S5 (Q2).
- **Non-goals.** Attachments and replies (S3: [reply/README.md](reply/README.md)). Approval: removed from the product (`docs/modules/department/README.md` → Q11). Assignment, priority, target time, reassign, reject, change of type or category by the IT Admin (S5: [assignment/README.md](assignment/README.md)). Work, resolve, still broken, close (S6: [work/README.md](work/README.md)). Counters and dashboard (S7). Bell notifications (S9: [notification](../notification/README.md)). Priority drop and automation (S10: [automation/README.md](automation/README.md)). Calendar and its title notice (S11). Any read of a ticket by the IT Admin (from S5) or the IT Staff (from S6). A business quota on tickets (Q9). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New ticket data and history data. Reads `Person`, `Department`, and `Category` of S1. The web logout flow (a confirmation when the create form has text). `me` and the sidebar (a "Tiket saya" entry). The `@ticketing/shared` contract (new schemas, new enums). `docs/product-context.md` already lists the statuses and the vocabulary.

## Codebase findings

CodeGraph: the index of the main checkout is at `main` 5de74ce. It has no S1 files and no ticket code. `codegraph explore` was not usable in this session (the shell has no `timeout` command and the MCP tools were deferred), so the findings come from file reads of this worktree. [Certain]

### Exists

- S1 data: `Department` (slug, display name), `Person` (`sub`, three key flags, `is_system`, `department_id`, `last_login_at`), `Category` (name, `is_active`, five seeded rows) (`apps/api/prisma/schema.prisma:126-173`). Person rows exist only for people with a Ticketing key (`docs/modules/department/README.md` → BR4).
- History (replaced, rbac 2026-12-17): `deriveRole` and the three role keys `ticketing:role:*` are gone. Authorization uses one key per action and per data scope (`packages/shared/src/rbac/permissions.ts`, [rbac README](../rbac/README.md)).
- `requirePerm(key)` lets an `is_system` account pass every key except an actor key (rbac BR8). A person who holds several keys gets the union of the scopes (rbac BR4, BR7).
- Errors: `NotFoundError` 404, `ForbiddenError` 403, `ValidationError` 422, `ConflictError` 409 with a `code` (`apps/api/src/lib/errors.ts:13-52`). `STALE_VERSION` and `IDEMPOTENCY_CONFLICT` exist only as text in rules D12 and S11; no code uses them.
- Lists use `GetPagination(page, take)` and a `{ items, total, page, take, query }` answer (`apps/api/src/lib/utils/pagination.ts:1-8`, `activity-log.service.ts:11-40`). The department list of S1 limits `take` to 1..100 and `page` to 1 or more, and rejects unknown keys (`packages/shared/src/department/department.schema.ts:24-31`).
- A global rate limiter covers every route: 100 requests per 15 seconds per identity in production, then a block of 300 seconds (`apps/api/src/app.ts:78-90`; `enableBlocking` is on in production only). The limiter code is `apps/api/src/middleware/rate.limit.ts:102`.
- The activity log has the actions CREATE, UPDATE, DELETE, CLEAN, LOGIN, LOGOUT, and a text of 255 characters (`apps/api/prisma/schema.prisma:11-30`). It is an audit trail of the app, not a ticket history (`docs/product-context.md` → Domain Vocabulary).
- The sidebar is a static tree with a `perm` per item. It has no ticket entry (`apps/web/src/components/layout/sidebar.config.ts:46-71`).
- The web app has a logout flow in `apps/web/src/features/auth/` (`auth.service.ts`, `use.auth.ts`) and a logout menu item (`apps/web/src/test/layout/logout-menu-item.test.tsx`). The confirmation of BR25 hooks into it.

### Reuse

- `AppError` classes, `sendSuccess`, `GetPagination`, `logActivity` (every mutating handler, R002), the strict list-query helpers `rejectUnknownKey` and `zQueryNumber` (`packages/shared/src/lib/`), `requirePerm`, `<Can>`, `apiFetch`, and the global rate limiter.
- The `Category` and `Person` rows of S1. The ticket points to them and shows the CURRENT name of a person (A6 of the department module).

### Affected

- New: ticket data, history data, the validator, the idempotency record, the contract, the routes, and the screens.
- Changed: the sidebar, the Requester home page (S1 BR19 says "Tiket saya" comes with its slice), and the web logout flow. The department module is read only.
- The blast radius is small: no code calls ticket code yet. [Certain]

### Not found

- Any ticket table, route, schema, screen, or status enum. Any ticket number rule. Any version column.
- Any idempotency code: no `idempotency_key` in `apps/api/src` or `packages/shared/src`. This slice builds the first use (BR26, rule S11 at `.agents/skills/backend-dev-flow/references/rules.md:147`).
- A shared validator of status transitions.

### Practice

- Practice: ITIL 4 separates an incident ("unexpected, breaks or slows down an IT service") from a service request ("a formal request from a user for something new or for access to a standard service"). FRM-IT-03 §V keeps both as request types, plus Access and Project. Source: itil.org.uk, "Incident vs service request", <https://www.itil.org.uk/blog/incident-vs-service-request> (read 2026-12-16). The page says nothing about cancelled requests. [Certain]
- Practice: optimistic concurrency. The client sends the version it read. The server applies the change only if the stored version still matches, and answers a conflict otherwise. HTTP does this with `If-Match` and answers 412; this app uses a body field and answers 409 (rule D12, FRM-IT-03 §XV). Source: MDN, "If-Match", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match> (read 2026-12-16). The text of RFC 9110 §13.1.1 was not read. [Likely]
- Practice: with Prisma, `updateMany` with the expected `version` in `where` returns a count. A count of 0 means a conflict. Source: rule D12; a secondary guide, <https://dev.to/zenstack/how-to-build-a-high-concurrency-ticket-booking-system-with-prisma-184n> (search result only, page not opened). The official Prisma page that was fetched (<https://www.prisma.io/docs/orm/prisma-client/queries/transactions>) had no section on this pattern. [Likely]
- Practice: a sequence number is not gapless. "`nextval` calls are never rolled back", so a failed create can leave a hole. Source: PostgreSQL docs, CREATE SEQUENCE, <https://www.postgresql.org/docs/current/sql-createsequence.html> (read 2026-12-16). So the ticket number must be unique and increasing, and must not promise "no gaps". [Certain]
- Practice: object-level authorization. Check on every request that the caller may act on that object; sequential ids are easy to guess. OWASP API Security Top 10 2023, API1 Broken Object Level Authorization, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization> (read 2026-12-16). A visible number `TKT-<n>` is guessable, so the 404 check carries all the protection. [Certain]
- Practice: show user text as text, not as HTML. OWASP Cross Site Scripting Prevention Cheat Sheet, <https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html> (read 2026-12-16). [Certain]
- Practice: a repeated create request needs a key to stay safe. The IETF draft `Idempotency-Key` header: same key and other payload gives 422; same key while the first request runs gives 409. Source: <https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/> (draft 09, not an RFC; read 2026-12-16). The repo rule S11 answers 409 `IDEMPOTENCY_CONFLICT` for another payload. The two differ (ASSUMPTION A2). [Certain]
- Practice: pagination fits a user who looks for something specific or compares items; infinite scroll fits a stream of similar items. Source: Nielsen Norman Group, "Infinite Scrolling Tips", <https://www.nngroup.com/articles/infinite-scrolling-tips/> (read 2026-12-16). The page lists the infinite-scroll cases; the pagination cases are our inference. [Likely]
- Practice: collect and keep personal data only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2) and Pasal 43, <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article numbers from a secondary summary, as in the department module). A ticket text can hold personal data. [Likely]
- Practice: FRM-IT-03 §III, §IV, §V, §VII, §XI, §XIII, §XV, §XVI, §XVII, §XXIII, and the SA draft hold the company rules for this slice. The marks `K` and `R` are those of the FRM.

### Recommendation (after rounds 1 to 3)

1. Build T1, edit, and T4 (the S2 changes) behind one validator that refuses every other pair with 409.
2. Show a person only own tickets, and require `ticketing:ticket:read-own` at each request. Return 404 for another person's ticket, identical to a missing one. Return 403 for a person without the key.
3. Keep the ticket text as plain text with the FRM limits (title 120, description 4000).
4. Copy the department of the Requester onto the ticket at creation. Allow an empty department.
5. Require an `idempotency_key` on create (rule S11) and the `version` on edit and cancel (rule D12).

### Weak points of the request

Resolved by the answers:

1. **No IT-side screen in S2 (half of TK-01).** Resolved by Q2: S2 is Requester only. The "masuk daftar Admin IT" part of TK-01 moves to S5. The gap stays real for QA: until S5 nobody in IT can read a ticket.
2. **A Requester without a department.** Resolved by Q1 and Q5: the ticket is created with no department (BR8, BR27).
3. **No edit action.** Resolved by Q6, as a deviation from the FRM (see the table below).
4. **Cancel after assignment.** Resolved by Q8 as a forward note for S5 (see "Forward notes").
5. **First use of idempotency.** Resolved by Q7 (BR26). The contract lock grows by one field on create.
6. **Unlimited creation.** Resolved by Q9: the global rate limiter only (BR31).
7. **A draft after logout.** Resolved by Q4: no draft is kept (BR25).

Still open or new:

8. **`requirePerm` passes `is_system` for a non-actor key.** History (rbac, 2026-12-17): the S2 design added a second check for "only a Requester". Now `ticketing:ticket:create` is an actor key, so `is_system` does not pass it (rbac BR8). Ticketing refuses no key combination (rbac BR7). FRM-IT-03 §IV (`K`) says the IT team does not create tickets; the ERP presets enforce it.
9. **The version check has a small effect in S2.** One actor writes a ticket: the Requester. A conflict needs two tabs of the same person, for example an edit in one tab and a cancel in the other (AC36). A second actor arrives in S5. A test must raise the version in the database for some cases.
10. **Edit changes what the IT Admin may already have read (from S5).** The history keeps the old and the new value of each edit (BR29). Q8 limits edit to a `new` ticket that has no assignee, so the later cost is small. [Likely]
11. **The visible number is guessable.** `TKT-<n>` grows by one (FRM-IT-03 §XIII, `docs/product-context.md`). Only the 404 rule protects the data (OWASP API1). The answer must not tell "exists but not yours" from "missing" (AB10).
12. **Losing the Requester key hides the person's own tickets.** By Q1 and Q5 access follows the key ("selama dia punya RBAC"). A person who loses the key gets 403 on own tickets, and the tickets stay (BR11, BR27). From S5 the IT Admin reads them (S5 BR22).
13. **Two refusal codes for one repeated key.** The IETF draft says 422 for the same key with another body. The repo rule S11 says 409 `IDEMPOTENCY_CONFLICT`. The repo rule is binding here (A2). The web client must not depend on the draft.
14. **"Sub kanban" is an undefined term.** The user named it for the change path after assignment (Q8). It is not in `docs/product-context.md`. S5 must define it before it is used as a term (C12).
15. **The FRM text still says "approval" in the create flow.** FRM-IT-03 §XVII says "Permintaan ini dikirim ke [nama penyetuju]..." and T1 ends in "Menunggu persetujuan" for Access and Project. Those parts are void (`docs/product-context.md` → Ticket Statuses). The design must not copy them.

## Deviation from FRM-IT-03

Rows 1 to 4 were decided in S1 (`docs/modules/department/README.md` → Deviation from FRM-IT-03, Q11). Row 5 is new in S2 (Q6). The start bundle must show them.

| FRM-IT-03 text | Mark | S2 rule |
|---|---|---|
| T1: Access and Project end in "Menunggu persetujuan" | `K` | Every type ends in `new` (BR3). |
| T4: cancel from "Menunggu persetujuan" and "Baru" | `K` | Cancel only from `new` (BR19). |
| §XVII create form: "Permintaan ini dikirim ke [nama penyetuju]..." | `K`/`R` | No such text. The detail says who acts next: the IT team (BR16). |
| T2, T3, T16 and the status `pending_approval` | `K` | Do not exist. |
| §IV matrix: "Mengubah jenis dan kategori" is for the IT Admin only. §VII and F-03 to F-07 give the Requester no edit action | none (matrix row, no mark) | The Requester edits title, description, request type, and category of an own ticket while it is `new` (BR28). Decided by the user (Q6). The IT Admin keeps the change of type and category in S5. |

## Forward notes (not S2 rules)

- S5 (Q8). Edit and cancel by the Requester are allowed only while the ticket is `new` AND not yet assigned. Resolved by S5 BR17, and BR19 and BR28 now say it. "Sub kanban" means a reply (S3) and a reject by the IT Admin (S5 Q1).
- S5 and S6. The IT Admin reads tickets from S5 and the IT Staff from S6 (Q2).
- S11. The note on the title field about the IT calendar belongs to the calendar slice.

## Actors and permissions

Key names come from S1. S2 adds no key (BR11 of the department module). Scope follows S05.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of the Requester keys | Create a ticket, list own tickets, open own ticket, edit and cancel an own `new` ticket with no assignee | `ticket:create`, `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own` | own tickets | implemented (rbac) |
| Holder of `ticket:read-assigned` | Open an assigned ticket and its history (S6 BR3). Without `ticket:create`, `ticket:read-own`, `ticket:update-own`, and `ticket:cancel-own`, list, create, edit, and cancel give 403 | `ticket:read-assigned` | assigned tickets | implemented (rbac) |
| Holder of `ticket:read-all` | Open any ticket and its history (S5 BR22). Without the Requester keys, list, create, edit, and cancel give 403 | `ticket:read-all` | all tickets | implemented (rbac) |
| `is_system` account | Passes every non-actor key. Without an actor key it gets 403 on create, own list, edit, and cancel (rbac BR8) | none (bypass of non-actor keys) | per key held | implemented (rbac) |
| Person with several presets | The union of the keys and scopes (rbac BR7) | all held keys | union | implemented (rbac) |
| Person that lost `ticket:read-own` | 403 on own tickets (BR27). The tickets stay | none | none | implemented (rbac) |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- Create a ticket of type `incident`, `service`, `access`, or `project` (F-03, T1), with an idempotency key.
- List own tickets with paging, filter, and search (F-04).
- Ticket detail with the history of all actions (F-05).
- Edit title, description, request type, and category while `new` and not assigned (Q6, Q8).
- Cancel an own `new` ticket with no assignee (F-07, T4, Q8).
- No ticket draft: the form content is lost on reload or logout, and the logout asks for confirmation (F-02, Q4).
- The status validator and the version of the ticket.

Out of scope: see Non-goals. Other transitions are listed only to mark them as later:
T5, T6, T8 ([S5](assignment/README.md)); T7, T9, T10, T12, T13, T14 ([S6](work/README.md)); T11, T15 ([S10](automation/README.md)).

## Business rules

One rule per row. "A1" to "A6" are ASSUMPTION rows in `Clarifications`.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Only a person who holds `ticket:create` creates a ticket (rbac, 2026-12-17; was: the derived role Requester). A person without the key, and an `is_system` account without it, never create: 403 before any row read. | FRM-IT-03 §IV (`K`); rbac BR1, BR8 | guard | implemented |
| BR2 | A new ticket needs a title, a request type, a category, and a description. Title: 1 to 120 characters after trim. Description: 1 to 4000 characters after trim. The count is that of the shared schema (A5). | FRM-IT-03 §XVII, F-03; A5 | shared schema | implemented |
| BR3 | The request type is `incident`, `service`, `access`, or `project`. Every type starts as `new`. No type needs approval. | FRM-IT-03 §V; `docs/product-context.md`; S1 Q11 | shared schema + service | implemented |
| BR4 | The category must exist and be active when the ticket is created. An edit may keep the current category of the ticket, also when it is inactive (A7). An edit that picks another category needs an active one. | FRM-IT-03 §V, §XIII (`categories.is_active`) | service | implemented |
| BR5 | A create request carries the four fields of BR2, the idempotency key (BR26), and from S3 up to 3 files (S3 BR14). The server sets the number, the requester, the department, the status, the version, and the times. A request with any other field is refused. Priority is empty. | FRM-IT-03 §VIII (`K`); rule S10; S3 BR12, BR14 | shared schema (strict) | implemented |
| BR6 | The server gives each ticket a number, shown as `TKT-<number>` without padding. Numbers are unique and increase. A gap is allowed. The first number is 1 (A4). | FRM-IT-03 §XIII ("Ditampilkan sebagai TKT-1048"); PostgreSQL CREATE SEQUENCE; A4 | DB constraint | implemented |
| BR7 | The requester of a ticket is the logged-in person. It never comes from input. | rule S10; OWASP API1 | service | implemented |
| BR8 | The ticket stores the department of the requester at the time of creation. A later move of the person in ERP does not change it. The screens show the display name of that department (the slug when no name is set, S1 BR9). A requester without a department gives a ticket without a department, shown as "Tanpa departemen". Access never depends on the department. The name of a person stays the current name (S1 A6). | user Q1, Q5; FRM-IT-03 §XIII; S1 BR9, BR10 | service | implemented |
| BR9 | Create writes the ticket and its first history row in one transaction. If one write fails, neither stays. | FRM-IT-03 §XV; NF-05 | service transaction | implemented |
| BR10 | Title and description are plain text. A script or HTML tag shows as text and never runs. | FRM-IT-03 NF-03; OWASP XSS Cheat Sheet | web + shared schema | implemented |
| BR11 | No key deletes a ticket. A cancelled ticket stays in the list and is read only. Tickets are kept (A6). | FRM-IT-03 §VII (list of valid transitions); rule D11; A6 | scope | implemented |
| BR12 | A Requester lists and opens only own tickets. A ticket of another person gives 404, the same answer as a missing ticket. | FRM-IT-03 NF-02, KM-01; rule S05; OWASP API1; user Q5 ("biarkan user bisa lihat datanya sendiri") | service | implemented |
| BR13 | A person creates, lists, edits, and cancels own tickets only with the key of the action (`ticket:create`, `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own`). The IT Staff preset, the IT Admin preset, and the `is_system` bypass give none of these keys: 403. A person who also holds the Requester keys passes (rbac BR7). From S5 the IT Admin also reads any ticket and its history, through the ticket reader gate (S5 BR22). From S6 the IT Staff reads the tickets assigned to that person, through the same gate (S6 BR3). Any other ticket gives 404 for the IT Staff. | user Q2 ("Hanya Pemohon"); FRM-IT-03 NF-02; `docs/prd/README.md` S5, S6; S5 BR22; S6 BR3; rbac BR3, BR7, BR8 | guard + service | implemented |
| BR14 | The list is paged from the server: `page` from 1, `take` from 1 to 100 (default 20). The tickets with the status `waiting_requester` come first (S6 BR29). Inside each group the order is the latest change first, with the number as tie-break. | user Q3; FRM-IT-03 §XI no. 21, NF-08; rule D10; user Q4 of S6 (S6 BR29) | shared schema + service | implemented |
| BR15 | The list filters by status and by request type, and searches text of at most 100 characters. A search matches the title and the number (A3). Another parameter is refused. | FRM-IT-03 F-04, §XIV; rule S22; A3 | shared schema + service | implemented |
| BR16 | The detail shows the fields of the ticket and the history of all actions. S3, S5, S6, and S10 add their own actions to the same history. Each history row has the actor, the time, and the change. The actor shows the current name (S1 A6). A row that the system writes has no actor, and the screen shows "Sistem" (S10). The detail says who acts next. | FRM-IT-03 F-05, NF-05, §XI no. 18, §XVII | service | implemented |
| BR17 | Until S5, the priority reads "Belum ditetapkan" and the target time is empty, in the list and in the detail. | FRM-IT-03 §VIII (`K`), §XVII, TK-10 | web | implemented |
| BR18 | Times are stored in UTC and shown in Asia/Jakarta. | FRM-IT-03 §XIII | web + DB | implemented |
| BR19 | Only the requester of a ticket cancels it, and only when the status is `new` and the ticket has no assignee (S5 BR17). The status becomes `cancelled`. | FRM-IT-03 §VII T4 (changed by S1 Q11), §IV; TK-08, TK-09; user Q8; S5 BR17 | validator + service | implemented |
| BR20 | A cancel needs no reason. The history keeps who cancelled and when. | FRM-IT-03 §VII (T3, T5, and T15 name a reason; T4 does not) | schema | implemented |
| BR21 | `cancelled` is final. No action leaves it, and the ticket is read only. | FRM-IT-03 §VII; `docs/product-context.md` | validator | implemented |
| BR22 | One validator allows or refuses each status-bound action. S2 allows T1 (no ticket to `new`, by a Requester), edit (status `new`, by the requester of the ticket), and T4 (`new` to `cancelled`, by the requester of the ticket). Every other pair of status and action gets 409. S5 adds T5, T6, T8, F-13, and F-14. The validator key is the pair status and assignment (ADR 0015). S6 adds T7, T9, T10, T12, T13, T14 and the actor kinds of ADR 0016. S10 adds T11 and T15. | FRM-IT-03 NF-01, WB-01 (adapted); rule D12; user Q6 | validator | implemented |
| BR23 | A ticket has a version. It is 1 at creation and rises by 1 at each change, in every slice. Each request that changes a ticket carries the version that the client read. A different version gives 409 `STALE_VERSION` and changes nothing. A missing version is refused with 422. | FRM-IT-03 NF-06, §XV; rule D12 | shared schema + service | implemented |
| BR24 | Two change requests for the same ticket at the same moment (two cancels, or an edit and a cancel) with the same version: one succeeds, the other gets 409. | FRM-IT-03 NF-06; rules D12, D14 | conditional write | implemented |
| BR25 | The create form keeps no draft. The text is lost when the page reloads or the person logs out. The logout asks for confirmation when the form has text. The page does not ask on a reload or a tab close. | user Q4; FRM-IT-03 F-02, NF-10, §XVI, LG-09 | web | implemented |
| BR26 | A create request carries an `idempotency_key` (UUID) made once per form open. A replay with the same key and the same body returns the ticket that the first request made, and creates no second ticket. The key is scoped per person. A missing key is refused with 422. The same key with another body is refused (A2). | user Q7 ("ada aturan idempotency"); rule S11, T08; IETF draft 09 | service + DB constraint | implemented |
| BR27 | The key of the action is checked at each request. A person that lost the Requester keys gets 403 on own tickets, and the tickets stay. The department is never a condition. | user Q1 ("selama beliau punya rbac"), Q5; S1 BR1, BR3, BR15 | guard | implemented |
| BR28 | The requester of a ticket edits its title, description, request type, and category. The edit needs the status `new` and no assignee (S5 BR17). The limits and the category rule of create apply (BR2, BR4). No other field changes. After an IT Admin reclassified the ticket, BR33 locks type and category. | user Q6 (deviation from FRM-IT-03 §IV); user Q8; S5 BR17 | service | implemented |
| BR29 | Each edit that changes a value writes a history row with the old and the new value, in the same transaction as the change, and raises the version by 1. An edit that changes no value writes nothing and keeps the version (A1). | user Q6; FRM-IT-03 NF-05, §XV; A1 | service transaction | implemented |
| BR30 | The create form and the edit form warn the Requester not to write a password in the description. | FRM-IT-03 §XVII | web | implemented |
| BR31 | The ticket routes use the global rate limiter of the API only. S2 sets no quota per person. | user Q9; `apps/api/src/app.ts:78-90` | middleware | implemented |
| BR32 | When the create form has text, a press on Batal and a menu link ask for confirmation before the text is dropped. "Has text" means a character other than a space in the title or the description. With no text, the page leaves at once. Confirm drops the text and leaves. Cancel keeps the page and the text. | user D1; `docs/DESIGN.md` DS-O05; BR25 | web | implemented |
| BR33 | After an IT Admin changed the type or the category of a ticket (a `reclassified` history row exists), the Requester edit changes title and description only. A request with another type or category answers 409 `TYPE_CATEGORY_LOCKED` and writes nothing. A request that sends the stored type and category passes. The detail field `type_category_locked` is true from the first `reclassified` row. The answer is 409, not 422: the body is valid and the refusal depends on the ticket history, like `STALE_VERSION`. An IT Admin request that changes no value writes no row, so it does not lock. | user decision 2026-12-17 (Rev.01 gap C9); BR28 | service | implemented |
| BR34 | The create form says under the title that every employee can read the title in the IT work calendar. The text is that of S11 BR19. | FRM-IT-03 §X (`R`), §XVII; user Q2 of S11; S11 BR19 | web | implemented |

## Acceptance criteria

QA scope: black box AC1 to AC66, white box BR1 to BR34 (QA report in `docs/qa/`).

The `Screen` column uses the screen names of `ui.md` → Screens: ticket list, create ticket, ticket detail, edit ticket, cancel ticket, discard form, logout confirm. A `-` means that no screen is involved.

Example persons: Rina and Dani (Requester, department `gudang`, display name "Gudang"), Gita (Requester, no department), S1 (IT Staff), A1 (IT Admin), Z (`is_system`, no Ticketing key), Eka (keys of the Requester preset and the IT Staff preset).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR2, BR3, BR7 | Given Rina is a Requester, when she creates a ticket with a new key, title "Printer lantai 2 mati", type `incident`, category "Perangkat kerja", and description "Printer tidak mencetak sejak pagi", then the answer is 201, the status is `new`, the requester is Rina, the version is 1, and the priority is empty. | create ticket | route test + QA black box (TK-01) |
| AC2 | BR1 | Given A1 (IT Admin) or S1 (IT Staff) is logged in, when the person sends the request of AC1, then the answer is 403 and no ticket exists. When Eka (Requester and IT Staff keys) sends it, then the answer is 201 (rbac BR7). | - | route test |
| AC3 | BR1 | Given Z is `is_system` without `ticketing:ticket:create`, when Z sends the request of AC1, then the answer is 403 and no ticket exists. | - | route test |
| AC4 | BR1 | Given no session, when a request creates a ticket, then the answer is 401. | - | route test (KM-05) |
| AC5 | BR2 | Given Rina fills a title of 120 "a" and a description of 4000 "b", when she sends the form, then the ticket is created. | create ticket | service test (TK-03) |
| AC6 | BR2 | Given Rina sends a title of 121 "a", then the answer is 422 with a message on the title. With a description of 4001 "b", then 422 with a message on the description. No ticket is created. | create ticket | route test (TK-03) |
| AC7 | BR2 | Given Rina sends an empty form, or a title of only spaces, then the answer is 422 with a message on each missing field, and no ticket is created. | create ticket | route test (TK-02) |
| AC8 | BR2 | Given Rina sends a title of 120 "a" followed by 2 spaces (122 characters), then the ticket is created: the length counts after trim (120). | create ticket | service test |
| AC9 | BR3 | Given Rina creates one ticket of each type `incident`, `service`, `access`, and `project`, then all 4 tickets have the status `new`. | create ticket | service test + QA black box |
| AC10 | BR3 | Given Rina sends the type "other", then the answer is 422 and no ticket is created. | - | route test |
| AC11 | BR4 | Given the category "Jaringan" is active, when Rina uses it, then the ticket is created. Given a category that a test sets to inactive, or an id that does not exist, then the answer is 422 and no ticket is created. | create ticket | service test |
| AC12 | BR5 | Given Rina adds `priority: "high"`, `status: "closed"`, `requester_id`, or `department_id` to the create request, then the answer is 422 and no ticket is created. | - | route test (AB1) |
| AC13 | BR5, BR17 | Given Rina creates a ticket, when she opens it and the list, then the priority shows "Belum ditetapkan" and the target is empty. | ticket detail, ticket list | QA black box (TK-10) |
| AC14 | BR6 | Given Rina creates two tickets one after the other, then the second number is larger than the first and both show as `TKT-<number>` with no leading zero. | ticket detail | service test |
| AC15 | BR6 | Given Rina and Dani send a create request at the same moment, then both succeed and the two numbers differ. | - | service test (parallel) |
| AC16 | BR8 | Given the department `gudang` has the display name "Gudang", and Rina (`gudang`) creates a ticket, and ERP then moves her to `finance`, when she opens the ticket, then it still shows the department "Gudang". After ERP renames Rina and she logs in, the ticket shows her new name. | ticket detail | service test |
| AC17 | BR8, BR27 | Given Gita has the Requester key and no department, when she creates a ticket and opens her list, then the ticket is created (201), its department is empty and shows "Tanpa departemen", and the list answers 200 with the ticket. | create ticket, ticket list | service test |
| AC18 | BR9 | Given the write of the history row fails, when Rina creates a ticket, then the answer is an error and no ticket row exists. | - | service test (forced failure) |
| AC19 | BR10 | Given Rina creates a ticket with the title `<script>alert(1)</script>`, when she opens the list and the detail, then the text shows as typed and no script runs. | ticket list, ticket detail | QA black box (KM-04) |
| AC20 | BR11 | Given Rina has a cancelled ticket, when a client sends a delete request for it, then no route exists and the answer is 404. The ticket stays in her list with the status "Dibatalkan". | ticket list | route test |
| AC21 | BR12 | Given Rina has 2 tickets and Dani has 3, when Rina opens the list, then 2 rows show. | ticket list | route test |
| AC22 | BR12 | Given Dani opens the ticket of Rina by its id, then the answer is 404. The answer for an id that does not exist is the same. | - | route test (KM-01) |
| AC23 | BR13 | Given Rina has a ticket, when A1, S1, or Z sends a list, an edit, or a cancel request for it, then each answer is 403 and the ticket does not change. When A1 or Z opens it, then the answer is 200 (S5 BR22). When S1 opens it and is not its assignee, then the answer is 404 (S6 BR3). | - | route test |
| AC24 | BR14 | Given Rina has 25 tickets, when she opens page 1 with the default `take`, then 20 rows show and the total is 25. Page 2 shows 5 rows. | ticket list | route test (TK-07) |
| AC25 | BR14 | Given Rina sends `take=101` or `page=0`, then the answer is 422. | - | route test |
| AC26 | BR14 | Given Rina changed ticket A on Monday and ticket B on Tuesday, and both are `new`, then the list shows B above A. Given ticket C waits for Rina since Sunday, then the list shows C above both (S6 BR29). | ticket list | route test |
| AC27 | BR15 | Given Rina has an `access` ticket "Akses folder Gudang" and an `incident` ticket "Printer mati", when she filters by type `access`, then only the first shows. When she searches "printer" (any case), then only the second shows. When she searches the number of the first ticket, then only the first shows. Given a third ticket has the title "Ana 19" and the first ticket has the number 19, when she searches `TKT-19`, then both show (A3). | ticket list | route test (TK-07) |
| AC28 | BR15 | Given Rina sends `owner=dani`, or a search of 101 characters, then the answer is 422. Given a search "%" or `'; --`, then the answer is 200 and the text is searched as typed. | - | route test (AB11) |
| AC29 | BR16 | Given Rina created a ticket, edited its title, and cancelled it, when she opens it, then the history shows 3 rows: "created", "edited", and "cancelled", each with Rina as actor and a time, in time order. | ticket detail | QA black box (PR-10 part) |
| AC30 | BR16 | Given Rina created a ticket, when she opens it, then the detail says that the IT team acts next, with the text "Menunggu ditinjau tim IT." | ticket detail | QA black box |
| AC31 | BR17, BR18 | Given Rina creates a ticket at 2026-12-16 03:00 UTC, then the detail shows 16 Des 2026, 10.00 (UTC+7). | ticket detail | visual + service test |
| AC32 | BR19, BR20 | Given Rina has a `new` ticket with version 1, when she cancels it with only the version, then the status is `cancelled`, the version is 2, the history has a "cancelled" row by Rina, and no reason was needed. | ticket detail, cancel ticket | route test (TK-08) |
| AC33 | BR19 | Given Dani sends a cancel for the ticket of Rina, then 404. Given a ticket that a test sets to `in_progress`, when Rina cancels it, then 409 and the status stays. An assigned `new` ticket also gives 409 (S5 AC55). | - | route test (TK-09) |
| AC34 | BR21, BR22 | Given Rina cancelled her ticket, when she sends a second cancel, then 409 and nothing changes. The detail shows no cancel button and no edit button. | ticket detail | route test + QA black box |
| AC35 | BR22 | Given one ticket with no assignee in each of the 7 statuses (set by test fixtures), when the requester sends an edit, then only the ticket in `new` changes and the 6 others give 409. The same holds for a cancel: 1 of 7 succeeds and 6 give 409. An assigned `new` ticket gives 409 on both (S5 AC54, AC55). | - | service test (WB-01) |
| AC36 | BR23, BR24 | Given a new ticket has version 1, when Rina edits it with version 1, then the version is 2. When she then cancels with version 1, then 409 `STALE_VERSION` and the status stays `new`. When she cancels with version 2, then the status is `cancelled` and the version is 3. Given no version in the request, then 422. | - | service test (WB-11) |
| AC37 | BR24 | Given Rina sends two cancel requests with version 1 at the same moment, then one gives 200 and the other 409, and the history has exactly 1 "cancelled" row. Given an edit and a cancel with version 1 at the same moment, then one gives 200 and the other 409. | - | service test (parallel) |
| AC38 | BR25 | Given Rina typed a title and did not send it, when she reloads the page, then the form is empty. | create ticket | QA black box |
| AC39 | BR25 | Given the form of Rina has text, when she chooses Keluar, then a confirmation shows. After she confirms, and Dani logs in on the same browser, the form is empty. Given the form has no text, then the logout shows no confirmation. | create ticket, logout confirm | QA black box (LG-09) |
| AC40 | BR26 | Given Rina sent a create request with key K1 and got ticket number N, when she sends the same request with key K1 again, then the answer holds the same ticket (same id and number) and the table has 1 ticket row for K1. | create ticket | service test (T08) |
| AC41 | BR26 | Given Rina sends two identical create requests with key K1 at the same moment, then 1 ticket exists and both answers hold it. | - | service test (parallel, T08) |
| AC42 | BR26 | Given Rina made a ticket with key K1, when she sends key K1 with another title, then the answer is 409 `IDEMPOTENCY_CONFLICT` and no second ticket exists (A2). | - | service test (T08) |
| AC43 | BR26 | Given Rina sends a create request with no key, or a key that is not a UUID, then the answer is 422 and no ticket exists. | - | route test |
| AC44 | BR26 | Given Rina used key K1, when Dani sends the same key K1 with his own request, then Dani gets his own new ticket: the key is scoped per person. | - | service test (T08) |
| AC45 | BR27 | Given Rina has 2 tickets, and ERP removed the Requester key from her Jabatan, when she logs in again and requests her list, then the answer is 403 and the 2 ticket rows still exist. | - | service test |
| AC46 | BR28, BR29 | Given Rina has a `new` ticket with version 1, when she edits the title to "Printer lt 2 rusak" with version 1, then the answer is 200, the title changed, the version is 2, and the list order uses the new change time. | ticket detail, edit ticket | route test |
| AC47 | BR28, BR29 | Given Rina has a `new` ticket of type `incident`, when she edits its type to `access`, its category to "Akun dan akses", and its description, then the ticket has the new values and its status is still `new`. The history row holds the old and the new value of each changed field. | edit ticket | service test |
| AC48 | BR28, BR2, BR4 | Given Rina edits her `new` ticket with a title of 121 characters, a description of 4001 characters, the type "other", or an inactive category, then each answer is 422 and the ticket does not change. | edit ticket | route test |
| AC49 | BR28, BR13 | Given Dani edits the `new` ticket of Rina, then 404. Given A1, S1, or Z edits it, then 403. The ticket does not change. | - | route test |
| AC50 | BR28, BR22 | Given a ticket that a test sets to `in_progress`, or a `cancelled` ticket, when Rina edits it, then 409 and the ticket does not change. | - | route test |
| AC51 | BR28, BR23 | Given a ticket has version 2, when Rina edits it with version 1, then 409 `STALE_VERSION` and the ticket does not change. | - | service test |
| AC52 | BR28, BR5 | Given Rina adds `status`, `priority`, `requester_id`, or `department_id` to the edit request, then 422 and the ticket does not change. | - | route test (AB1) |
| AC53 | BR29 | Given the write of the history row fails, when Rina edits her ticket, then the answer is an error, the ticket keeps its old values, and the version does not change. | - | service test (forced failure) |
| AC54 | BR29 | Given Rina has a `new` ticket with version 1, when she sends an edit with the values that the ticket already has and version 1, then the answer is 200, the version stays 1, and no history row is added (A1). | edit ticket | service test |
| AC55 | BR30 | Given Rina opens the create form or the edit form, then a warning about passwords in the description shows. | create ticket, edit ticket | visual |
| AC56 | BR31 | Given production limits, when one identity sends more than 100 requests in 15 seconds to the ticket routes, then the limiter answers 429. S2 adds no other quota. | - | existing limiter tests (`apps/api/src/test/middleware/rate.limit.test.ts`); no new test |
| AC57 | BR32 | Given Rina typed a title in the create form, when she presses Batal or a menu link, then a dialog asks to discard the text. When she confirms with Buang, then the text is dropped and she lands on the ticket list or the linked page. | create ticket, discard form | QA black box |
| AC58 | BR32 | Given the discard dialog of AC57 shows, when Rina presses Batal in the dialog, then the dialog closes, she stays on the create page, and the text is still in the form. | create ticket, discard form | QA black box |
| AC59 | BR32 | Given the create form is empty or holds only spaces, when Rina presses Batal or a menu link, then she leaves at once and no dialog shows. | create ticket | QA black box |
| AC60 | BR26 | Given Rina created a ticket with key K1 and title "Printer lantai 2 mati", and then edited the title to "Printer lt 2 rusak", when she sends the create request again with key K1 and the first body, then the answer is 200 with `replayed: true`, no second ticket exists, and the ticket holds the edited title. | - | service test (T08) |
| AC61 | BR26 | Given Rina created a ticket with key K1, when she sends the same create request twice at the same moment and an edit of the title lands between the first insert and the replay, then both answers hold the same number, the replay answer has `replayed: true`, and it holds the current title. One ticket exists. | - | service test (parallel, forced order, T08) |
| AC62 | BR4, BR28 | Given the category of Rina's `new` ticket is inactive (set by a test), when she edits the title and keeps that category, then the answer is 200. When she edits it to another inactive category, then the answer is 422 on the category and the ticket does not change. | edit ticket | service test |
| AC63 | BR26, BR4 | Given Rina created a ticket with key K1 and category C, and C then became inactive (set by a test, S8), when she sends the same create request with key K1 again, then the answer is 200 with `replayed: true` and the same number, and no error shows. | - | service test (T08) |
| AC64 | BR33, BR28 | Given the IT Admin changed the type of Rina's `new` ticket (a `reclassified` row exists), when Rina edits it with another type or another category, then the answer is 409 `TYPE_CATEGORY_LOCKED`, the ticket keeps its values and its version, and no history row is added. | edit ticket | service test + route test |
| AC65 | BR33, BR29 | Given the same ticket, when Rina edits the title and the description and sends the stored type and category, then the answer is 200, the history row `edited` holds only the title and the description, and the detail has `type_category_locked: true`. Before any reclassify, the field is false. | edit ticket | service test |
| AC66 | BR34 | Given Rina opens "Buat Tiket", then the text of S11 AC39 shows under "Judul". | create ticket | visual |

## Abuse cases

Permissions, scoped data, and a repeatable document create are in scope, so AB2 is mandatory (AB4 of the template).

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Tampered authority fields | A create or edit request carries `requester_id`, `status`, `priority`, `number`, `department_id`, or `version` where it does not belong | 422. The server sets all of them | BR5, BR7, BR28 | route test | implemented |
| AB2 | Cross-owner read | Dani opens or lists the ticket of Rina by id or by number | 404, same body as a missing ticket. Not in his list | BR12 | route test | implemented |
| AB3 | Cross-owner change | Dani edits or cancels the ticket of Rina | 404. The ticket does not change | BR12, BR19, BR28 | route test | implemented |
| AB4 | Missing key | IT Admin, IT Staff, or Z creates, lists, edits, or cancels without the key of the action. An IT Staff opens a ticket of another assignee | 403 on the first four actions. 404 on the open. No change | BR1, BR13, S6 BR3 | route test | implemented |
| AB5 | Wrong state | Edit or cancel of a `cancelled` ticket, or of a ticket set to `in_progress`, or of a `new` ticket with an assignee (S5 BR17) | 409. No change | BR22 | service test | implemented |
| AB6 | Stale version | Edit or cancel with an old version | 409 `STALE_VERSION`. No change | BR23 | service test | implemented |
| AB7 | Parallel change | Two cancels, or an edit and a cancel, with the same version at the same moment | One 200, one 409. One history row per success | BR24 | service test (parallel) | implemented |
| AB8 | Double submit | The same create request (same key) sent twice or in parallel | One ticket. Both answers hold it | BR26 | service test (parallel) | implemented |
| AB9 | Stored script | HTML or script in the title or the description, at create or edit | Shown as text in the list, the detail, and the history | BR10 | UI test + QA black box | implemented |
| AB10 | Number enumeration | A person tries `TKT-1`, `TKT-2`, and so on | 404 for every number that is not an own ticket. No difference between "missing" and "not yours" | BR12 | route test | implemented |
| AB11 | Oversized input | `take=10000`, a search of 101 characters, a title of 121, a description of 4001, or a body of 1 MB | 422 (or 413 for the body) before the data is read or stored. SQL wildcards and quotes are plain text | BR2, BR14, BR15 | route test | implemented |
| AB12 | Mass creation | One Requester sends a burst of create requests | The global limiter answers 429 above its limit. No business quota | BR31 | existing limiter tests | implemented |
| AB13 | Draft leak | Rina types in the form, logs out, Dani logs in on the same browser | The form of Dani is empty. The app keeps no draft | BR25 | QA black box (LG-09) | implemented |
| AB14 | Bad category | A create request uses an inactive category, an edit picks another inactive category, or a request uses an id of another table | 422. No change | BR4 | service test | implemented |
| AB15 | Key misuse | The same key with another body, a key of another person, or a missing key | 409 `IDEMPOTENCY_CONFLICT` (A2), an own new ticket, or 422. No ticket of another person is returned | BR26 | service test | implemented |
| AB16 | Access after key loss | A person that lost the Requester key calls its old tickets | 403. The tickets stay and do not change | BR27 | service test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. The open items of discovery are answered here. D1 to D3 are answered (`Clarifications`).

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Ticket`: never. `TicketChange`: never, no update path. A retention job for persons is not built in S2 (A6) | D11, S17 | [data.md](data.md) |
| Ownership scope | A Requester reads and writes own tickets only. Another person's ticket and a missing ticket both give 404 `TICKET_NOT_FOUND`. Ticketing has no tenant | S05, S09 | [flow.md](flow.md) |
| Route gate (item 6) | One per-action key guard per route (`ticket:read-own`, `ticket:create`, `ticket:update-own`, `ticket:cancel-own`), then `validate`. No role check. A missing key answers 403 before any row read. History: the S2 design used a role key plus `requireRole("requester")`; replaced by these keys (rbac, 2026-12-17) | S01, S20, BR1, BR13 | [flow.md](flow.md) → Access gate |
| Status enum and validator (item 1) | The enum holds all 7 statuses (AC35 fixtures, fixed vocabulary). The validator holds the three S2 rows: create, edit, cancel. Later slices add rows with their endpoints and tests | D12, D06, H06, T07 | [data.md](data.md), [flow.md](flow.md) → Validator |
| Edit request shape (item 2) | `PATCH /tickets/:number` with all four fields and `version`. One field set serves create and edit | H01, H02 | [api.md](api.md) |
| Locking and version | One transaction with `SELECT ... FOR UPDATE` on the ticket row, then the checks, then the write and the change row. Two writers for one version cannot both commit | D12, D13, D14, T07 | [flow.md](flow.md) → Edit and cancel |
| Which 409 wins (item 3) | `STALE_VERSION` before `INVALID_STATUS_TRANSITION` | D12 | [flow.md](flow.md) → Order of checks |
| Replay result (S11 "first result") | Both replay paths (the read before the insert, and the P2002 catch path) answer 200 with `replayed: true` and the ticket as it is now: the same number and the current values, also when an edit landed in between. The first result of a create is the ticket resource with its number. A ticket is mutable (BR28), so the replay returns that same resource in its current state and never a second effect. A stored response snapshot is not needed | S11, T08, D13 | [flow.md](flow.md) → Idempotency |
| Idempotency (item 4) | The ticket row is the record: `idempotency_key` and `request_hash`, unique with `requester_id`. Replay: 200 and `replayed: true`. First create: 201. Other body: 409 `IDEMPOTENCY_CONFLICT`. No retention job, because the record lives with the ticket. A read before the insert is a fast path; the unique index decides | S11, T08, D13, E03 | [flow.md](flow.md) → Idempotency |
| History table (item 5) | `ticket_changes` with `type`, `version`, `actor_id`, `before`, `after`. Unique `(ticket_number, version)`. Written in the transaction of the change. The repo name `*_changes` replaces `ticket_events` | S02, S17, D03 | [flow.md](flow.md) → History rows |
| Transaction | Create: ticket and first change in one `$transaction`. Edit and cancel: change and ticket in the locked transaction. The activity log call is outside it | D03, R002, R011 | [flow.md](flow.md) |
| Ticket number | `Int` identity sequence, first value 1, gaps allowed, shown as `TKT-<number>`, used in every path | D13, L048 | [data.md](data.md) |
| List pagination | `page`, `take` (max 100, default 20), order `updated_at` descending then `number` descending, `PaginatedResponse`. No `sortBy` | D10, D05, FD04 | [api.md](api.md) |
| History pagination | A separate paged read, oldest first, so one answer stays bounded. Paged, 20 rows (D3) | D10, S22 | [api.md](api.md) |
| Category options | `GET /tickets/categories`, hard limit 100 rows, no `page`. A deliberate exception to D10: the table is small and the IT Admin edits it in S8 | D10 (exception), S22 | [api.md](api.md) |
| Search index | No trigram index. The search runs on the rows of one requester, after the `requester_id` filter. Revisit when S5 adds a search over all tickets | S22, D02 | [data.md](data.md) |
| Body limit | 32 KiB on `POST /tickets`, `PATCH /tickets/:number`, and `POST /tickets/:number/cancel` | S06, S22 | [api.md](api.md) |
| Rate limit (item 7) | No new rule. No ticket route skips the global limiter | S15, BR31 | [api.md](api.md) → Rate limit |
| Plain text (BR10) | The API stores and returns text as typed. The web renders it as text. No sanitizer rewrites the value | BR10 | [ui.md](ui.md) |
| Authority fields | Number, requester, department, status, version, times, and priority are server values | S10 | [api.md](api.md) |
| Contract compatibility | Only new endpoints, enums, and schemas. No existing schema changes | H06 | [api.md](api.md) |
| Priority and target columns | Nullable columns and the `TicketPriority` enum exist now, always null in S2. S5 writes them without a contract change | H06, D06 | [data.md](data.md) |
| Shared code | The validator and the idempotency helper stay in the ticket module until a second feature needs them. `requirePerm` and `requireAnyPerm` are the only guards (rbac BR1) | A08, AGENTS.md → Coding guidelines 3 | [flow.md](flow.md) |
| Decision record | `docs/architecture/0013-ticket-change-contract.md` holds the pattern that S3, S5, S6, and S10 reuse | – | ADR 0013 |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S2 |
| C2 | Actors, permissions, scope | Clear | Requester only in S2: user Q2. Access by key, not by department: user Q1, Q5. FRM-IT-03 §IV; BR1, BR12, BR13, BR27 |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`, `Forward notes`; user Q2, Q6, Q8, Q9 |
| C4 | Rules and examples | Clear | BR1 to BR34 each have an example in AC1 to AC66. The open details are ASSUMPTION rows A1 to A6 |
| C5 | Data, lifecycle, delete strategy | Clear | Department copy: user Q5. No delete: BR11. Retention: ASSUMPTION A6. Number: BR6, A4 |
| C6 | States and transitions | Clear | T1, edit, and T4 only (FRM-IT-03 §VII; `docs/product-context.md` → Ticket Statuses; user Q6). All other transitions are out of scope |
| C7 | UX flow and list mode | Clear | List mode: user Q3 (paged, 20). Draft: user Q4. The screens come in `ui.md` after Ready |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB16. Idempotency: user Q7. Limiter: user Q9 |
| C9 | Integrations and background work | N/A | S2 has no queue, no storage, no Sheets, and no notification (attachments S3, bell S9, automation S10) |
| C10 | Non-functional, privacy, compliance | Clear | Limits, audit, and rate (BR2, BR9, BR14, BR31). Personal data in text: BR30, retention A6 (UU 27/2022, secondary source) |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected |
| C12 | Terminology | Clear | Terms come from `docs/product-context.md`. "Draf" is only the object of the rule "no draft" (BR25). "Tanpa departemen" is UI text. "Sub kanban" is not used in any rule: it stays a forward note for S5 (weak point 14) |
| C13 | Completion signal | Clear | AC1 to AC66 cover BR1 to BR34 (QA black box or an automated test per row) |

## Clarifications

### Session 2026-12-16

Rounds 1 to 3 (user answers, relayed by the coordinator):

- Q1 (a Requester without an ERP division, for example Gita, wants to create a ticket) → A: option 1, "Boleh, departemen kosong". User: "1 selama beliau punya rbac". The ticket has no department and shows "Tanpa departemen". Access depends only on the role key. (user) Applied to BR8, BR27, AC17, AB16, weak point 2. History: this answer used the S1 role key; rbac removed it, and the rights come from the keys only (rbac BR1).
- Q2 (what do the IT Admin and the IT Staff see after S2) → A: "Hanya Pemohon". S2 has Requester screens and API only. The IT Admin reads tickets from S5 and the IT Staff from S6. TK-01 "masuk daftar Admin IT" is tested in S5. (user) Applied to BR13, AC23, `Actors and permissions`, `Scope`, weak point 1.
- Q3 (D10, how the "Tiket saya" list loads) → A: option 1. List pages from the server, 20 rows, as in S1. (user) Applied to BR14, AC24 to AC26, C7.
- Q4 (does the create form keep a draft) → A: no draft is kept. The form content is lost on reload or logout. The logout asks for confirmation when the form has text (LG-09). (user) Applied to BR25, AC38, AC39, AB13.
- Q5 (department on the ticket). First answer, user: "selama dia punya RBAC dan dia memang pemohon ya berarti bisa, jangan base on department jadi biarkan user bisa lihat data nya sendiri". Access never depends on the department, and a Requester sees own tickets. Re-asked as a label question → A: "Gudang, saat tiket dibuat". The ticket stores the department at creation (FRM-IT-03 §XIII). The person name stays current (S1 A6). (user) Applied to BR8, BR12, BR27, AC16, AC21, AC22.
- Q6 (new: may the Requester edit a ticket) → A: yes. The Requester edits title, description, request type, and category while the ticket is `new`. Each edit writes a history row and uses the version check. This deviates from FRM-IT-03 (see the deviation table). (user) Applied to BR22, BR28, BR29, AC46 to AC54, AB1, AB3, AB5 to AB7.
- Q7 (a double submit of create) → A: option 1. User: "1 kan ada aturan idempotency". The server prevents it with an idempotency key per form open (rule S11). A replay with the same key returns the ticket already created. (user) Applied to BR26, AC40 to AC44, AB8, AB15.
- Q8 (cancel and edit after assignment, S5) → A: option 1. User: "1 nanti melalui sub canban saja". Edit and cancel are allowed only while the ticket is `new` and not yet assigned. After an assignment, a change goes through a "sub kanban", a later slice whose meaning S5 clarifies. In S2 no assignment exists, so the S2 rule is "while `new`". Recorded in `Forward notes`, not as an S2 AC. (user) Applied to BR19, BR28, weak points 4 and 14.
- Q9 (a limit on tickets per person) → A: the existing API rate limiter only. No business quota. (user) Applied to BR31, AC56, AB12.

### Session 2026-12-16, design choices

User answers D1 to D3, all with the recommended option:

- D1 → A: option 1. Ask before the typed text is dropped on Batal, on a menu link, and on Keluar. No question on a reload or a tab close. (user) Applied to BR25, BR32, AC57 to AC59, `ui.md`, `flow.md`.
- D2 → A: option 1. The Requester lands on Tiket Saya (`/ticket`) after the login. The IT Staff and the IT Admin keep the S1 home. (user) Applied to `ui.md` and `docs/modules/department/ui.md`.
- D3 → A: option 1. The history on the detail page is paged from the server, 20 rows. (user) Applied to `ui.md`, `api.md`.

Round-2 candidates that were not asked, and how each closed:

| Candidate | Closed as |
|---|---|
| Double submit | Q7 (BR26) |
| Mass creation | Q9 (BR31) |
| Search matches title only or title and number | ASSUMPTION A3 |
| Key change after create | Clear: a person without `ticketing:ticket:read-own` gets 403 on own tickets (BR27), from Q1 and Q5 ("selama dia punya RBAC") |
| Number format | Clear: `TKT-<n>` without padding (FRM-IT-03 §XIII "Ditampilkan sebagai TKT-1048"). The first number: ASSUMPTION A4 |
| Character count of title and description | ASSUMPTION A5 |
| Retention of tickets and personal data | ASSUMPTION A6 |
| Calendar notice on the title field | Clear: out of S2, scope of S11 (FRM-IT-03 §X) |
| Empty priority and target columns | Clear: BR17 (FRM-IT-03 §VIII, §XVII, TK-10) |
| Edit before work starts | Q6 (BR28) |
| Cancel after assignment | Q8 (forward note for S5) |
| Size of the validator table and the status enum | Open item for `ARC` (below), not a user question |

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1 (no-op edit): an edit that carries the stored values and the right version answers 200, changes nothing, keeps the version, and writes no history row. The version is still checked first, so a stale version gives 409. Reason: the Requester gets what the form meant, and the history holds real changes only (NF-05 lists actions that change data). Source: [Guessing]. The other option is a 422 "tidak ada perubahan".
- ASSUMPTION A2 (same idempotency key, another body): 409 `IDEMPOTENCY_CONFLICT`, no second ticket. Reason: rule S11 and T08 of this repo say 409. The IETF draft 09 (<https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/>) says 422 for this case; the repo rule wins. Source: `.agents/skills/backend-dev-flow/references/rules.md:147`, `:192`.
- ASSUMPTION A3 (search): the search matches the title and the ticket number (with or without `TKT-`). The two matches are joined with OR: the search drops a leading `TKT-` first, so `TKT-19` also shows a ticket with "19" in its title. Source: [Guessing]; FRM-IT-03 F-04 says only "pencarian". History: the SA confirmed the OR match on 2026-12-18 (QA S2-Q2).
- ASSUMPTION A4 (first number): the first ticket number is 1. The FRM example `TKT-1048` is an example, not a start. Source: [Guessing].
- ASSUMPTION A5 (character count): the limit of 120 and 4000 counts as the shared Zod schema counts after trim (UTF-16 units). The column counts code points, which never exceed that count, so the database never overflows. Source: [Likely]; JavaScript string length.
- ASSUMPTION A7 (category kept on edit): an edit may keep the current category of the ticket even when that category is inactive. Choosing a different inactive category is refused with 422. Reason: the edit sends all four fields, so a strict BR4 would block every edit of a ticket whose category an IT Admin switched off (S8). In S2 all five seeded categories are active, so the rule applies from S8. Source: [Guessing]; ARC decision of DESIGN review r2.
- ASSUMPTION A6 (retention): Ticketing keeps every ticket and deletes none (BR11). A retention rule for old tickets and for personal data in their text comes with a later slice. Source: [Guessing]; UU 27/2022 Pasal 43 (secondary source) asks for deletion when the purpose ends, so the later rule is a real need.

## Open items for ARC (design, not user questions)

All seven items are answered by `ARC` in the design (2026-12-16). The answer of each item is in `SOP decisions` above.

1. The validator and the status enum: the enum holds all 7 statuses, the validator holds the 3 S2 rows. Answered in [flow.md](flow.md) → Validator and [data.md](data.md) → Enums.
2. The edit request shape: all four fields and `version`. Answered in [api.md](api.md).
3. Which 409 wins: `STALE_VERSION`. Answered in [flow.md](flow.md) → Order of checks.
4. Idempotency: columns on the ticket row, replay 200 with `replayed: true`, no retention job. Answered in [flow.md](flow.md) → Idempotency.
5. The history row format: `ticket_changes` with `before` and `after`. Answered in [flow.md](flow.md) → History rows.
6. The route gate: one per-action key (the S2 design added a role check; replaced by rbac, 2026-12-17). Answered in [flow.md](flow.md) → Access gate.
7. The rate limiter: no ticket route skips it. Answered in [api.md](api.md) → Rate limit.

## Ready

Ready: 2026-12-18, Epheyy (SA). The user asked for [software request types and categories](#software-request-types-and-categories). Epheyy decided Q1 to Q6 with the user. Next: ARC (Mikael). See the [screen requirements](ui.md#software-request-types-and-categories).

### SA hand-off for software request types and categories (2026-12-18)

Epheyy (SA) → Mikael (ARC) on `feature/ticket-software-types`. Inline delivery, branch only, no PR.

- **Self-review SA passed.** Q1 to Q6 map to BR35 to BR44. AC67 to AC78 name a screen and a check. AB17 and AB18 cover a wrong type key and the calendar filter.
- The [create form](ui.md#software-request-types-and-categories) lists the five labels and their examples. Each other screen shows the same labels.
- **Next for ARC.** Add `procurement` to the shared enum and the Prisma enum. Write the category migration of BR42 and BR43.
- Update `api.md`, `data.md`, `flow.md` and the glossary of `docs/product-context.md`. The labels `Gangguan` and `Permintaan Proyek` appear there.
- **Check 1.** An IT Admin may already have added "ERP", "POS", "HRIS" or "DRP" by hand. A name is unique without regard to case (category BR3). The migration must not fail on such a name.
- **Check 2.** A deployment may hold "Aplikasi" tickets that are not ERP work. BR43 shows them as "ERP". Confirm with the user before the release if real tickets exist.
- **Check 3.** Issue #183 on `feature/ticket-target-start` makes a project need a manual finish (its BR28). Apply the same rule to `procurement` there.
- Keep the old test fixtures with "Printer", "Jaringan" and "Perangkat kerja". They test built rules, not the new labels.
- Copy the SA self-review to the plan ledger. Mikael holds BE. Kujangga holds FE after the contract lock.

### Original ticket approval

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with the six ASSUMPTION rows A1 to A6.

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (`Screen` column, status line, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, and `SOP decisions`, and fills the `ARC` cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 and Q5 in the matrix and the department fact. Q2 in "Slice S2 has three screens" and the matrix. Q3 in the list loading mode. Q4 in the create page and the two confirm dialogs. Q6 in the edit dialog. Q7 in the hidden `idempotency_key`. Q8 in "Ubah" and "Batalkan Tiket" (status `new`). Q9 needs no screen. D1 in the discard dialog, D2 in the home page, D3 in the Riwayat section. Every Clarifications entry still holds.
- [x] No business rule or term is invented. New UI text only: the labels and the confirm questions, written with `docs/DESIGN.md` wording. "Tiket Saya" is the menu title of the FRM ("Tiket saya") in title case (DS-W02).
- [x] Each AC has a screen or `-`. Each AC stays testable. AC57 to AC59 cover the discard dialog (D1).
- [x] Every screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Open questions for `ARC` (design tasks, not user questions):

1. The Riwayat section needs a paged read of the history (D3). The create page and the edit dialog need a read of the active categories. S1 has no category endpoint (S1 BR18). Decide the endpoints.
2. The detail hides "Ubah" and "Batalkan Tiket" from the status. The screen must not copy the rule (frontend rule FA01). Decide how the web learns which actions are allowed.
3. The menu entry needs the key only. `GET /api/app/me` has no `role` field after rbac (2026-12-17); the web gates an entry by `ticket:read-own`.
4. The "form has text" flag crosses the `ticket` feature and the logout item. Decide the owner of the flag (`ui.md` → Build notes).
5. A Requester whose session started before S1 has no person row. Decide the answer.
6. The edit dialog sends all four fields and `version` (`ui.md`). Confirm the request shape (open item 2 above).

`ARC` reply (2026-12-16, same day): 1. Two reads: a paged history read and a category options read ([api.md](api.md)). 2. The detail answer carries `allowed_actions` ([flow.md](flow.md) → Validator). 3. The menu gates the entry by key (`ticketing:ticket:read-own`, rbac 2026-12-17). 4. A jotai atom in `apps/web/src/lib/` ([flow.md](flow.md) → Web flow). 5. 403, and the person logs in again ([flow.md](flow.md) → Access gate). 6. Confirmed.

## Open questions

Three design choices wait for the user. All three are answered and closed (2026-12-16, see Clarifications). No question waits for the user. The items for `ARC` above are design tasks.

**D1 — Flow: when does the create page ask before it drops the typed text?**
Kenapa penting: Pemohon bisa kehilangan tulisan yang panjang. Pilihan ini menentukan kapan aplikasi bertanya dulu.
1. Tanya saat menekan Batal, saat pindah lewat menu, dan saat Keluar (rekomendasi) — aturan DS-O05 mewajibkan peringatan untuk form halaman, dan BR25 sudah meminta untuk Keluar [`docs/DESIGN.md` DS-O05; BR25]
2. Tanya hanya saat Keluar — sesuai kalimat BR25, tetapi tulisan hilang tanpa tanya saat pindah halaman [BR25]
3. Tanya juga saat halaman dimuat ulang atau tab ditutup — paling aman, tetapi AC38 menulis bahwa form kosong setelah reload, dan browser menampilkan kotak tanya bawaan [AC38]

**D2 — Flow: halaman awal Pemohon setelah masuk**
Kenapa penting: Pemohon melihat halaman ini setiap kali masuk. Pilihan ini mengubah layar Dasbor dari S1.
1. Langsung ke Tiket Saya (rekomendasi) — FRM-IT-03 §XVI menulis halaman awal Pemohon adalah "Tiket saya", dan S1 BR19 menunda entri itu sampai slice tiket [FRM-IT-03 §XVI; `docs/modules/department/README.md` BR19]
2. Tetap Dasbor sapaan dari S1, dengan menu Tiket Saya — tidak ada perubahan di S1, tetapi Pemohon harus klik satu kali lagi [`docs/modules/department/ui.md`]

**D3 — List loading mode: Riwayat di halaman Detail Tiket**
Kenapa penting: Satu tiket bisa punya banyak perubahan. Pilihan ini menentukan cara riwayat dimuat dan batas ukuran jawaban.
1. Paginasi dari server, 20 baris (rekomendasi) — sama dengan daftar Tiket Saya (Q3) dan batas 20 baris dari pola object page [Q3; `.agents/skills/frontend-design/references/floorplans.md` → Object page]
2. Infinite scroll dengan tombol "Muat lagi" — cocok untuk aliran baris sejenis, tetapi riwayat dibaca dari awal ke akhir dan jarang panjang [`https://www.nngroup.com/articles/infinite-scrolling-tips/`]
3. Semua baris sekaligus — paling sederhana, tetapi ukuran jawaban tumbuh tanpa batas saat Pemohon mengubah tiket berulang kali [rule S22]

## Software request types and categories

**Status** — implemented on `feature/ticket-software-types`, 2026-12-18 ([plan](../../plans/2026-12-18-ticket-software-types.md)). Release condition: the user checks the production "Aplikasi" tickets first (SA Check 2). Met on 2026-12-21: every one is ERP work. The rules above that name the four old labels or the S1 categories are replaced by BR35 to BR44.
This change extends BR3, BR15 and the create form of this folder. It also changes [S1 BR17](../department/README.md#business-rules), [S5 BR3, BR8 and BR14](assignment/README.md#business-rules), and [S11 BR11](../it-calendar/README.md#business-rules).

### Problem and impact

- **Problem.** The IT team builds and runs the company software: ERP, POS, HRIS and DRP. The request types and the categories still describe a general IT help desk.
- **Evidence.** The create form gives "Printer mati" as the example of Gangguan. Three of the five starting categories are about accounts, networks and devices.
- **Who has it.** The Requester picks a category that does not name the system. The IT Admin cannot see which system gets the most tickets on the dashboard (S7 counts per category).
- **Outcome.**
  1. The Requester picks one of five types with names for software work, including the new type "Pengadaan".
  2. The Requester picks the system as the category: ERP, POS, HRIS, DRP, or Lainnya.
  3. The dashboard counts per category then show the load of each system.
- **Non-goals.** A link between a category and a type. A settings screen for the types. An approval or a purchase flow for "Pengadaan". A rename of the stored type keys. A change of the dashboard cards.

### Codebase findings

Paths below refer to dev commit `5931ff9`.

- `packages/shared/src/enums.ts:13` holds the four type keys. `apps/api/prisma/schema.prisma:209-214` holds the same keys as the enum `TicketType`.
- `apps/web/src/features/ticket/ticket.labels.ts:19-22` and `apps/web/src/features/it-calendar/it-calendar.labels.ts:42-45` hold the type labels. The labels exist twice.
- `apps/web/src/features/ticket/components/ticket-fields.tsx:13-18` holds the examples of the create form.
- `apps/api/src/modules/application/ticket/ticket.service.ts:422` skips the target proposal for `project` only.
- `apps/api/prisma/migrations/20261216101635_ticket_roles_department/migration.sql:72-78` creates the five starting categories.
- The dashboard counts per status, priority and category (S7). It has no count per type, so no card changes.

### Business rules

| ID | Rule | Source |
|---|---|---|
| BR35 | Five request types exist. Key and label: `incident` "Error Sistem", `service` "Permintaan Perubahan", `access` "Permintaan Akses", `project` "Pengembangan Baru", `procurement` "Pengadaan". | Q1, Q2; extends BR3 |
| BR36 | The four old keys stay. A stored ticket keeps its type and shows the new label. | Q1 |
| BR37 | Every screen that shows a type uses the labels of BR35. These are the create form, the edit dialog, the list, the detail, the history, the assignment queue, the change type dialog and the calendar. | Q1 |
| BR38 | The create form shows one example per type ([ui.md](ui.md#software-request-types-and-categories)). No example names a printer or another device repair. A "Pengadaan" example names software and hardware. | Q1, Q3 |
| BR39 | A `procurement` ticket follows the rules of the other types. It starts as `new` and needs no approval. Any type can change to it and from it. | Q2; BR3, BR28; S5 BR14; S1 Q11 |
| BR40 | A `procurement` ticket gets no proposed target, like `project`. The IT Admin types the target by hand. | Q4; extends S5 BR8 |
| BR41 | Every type filter offers the five types: the ticket list (BR15), the assignment queue (S5 BR3) and the calendar (S11 BR11). The access rule of each filter stays. | Q2 |
| BR42 | A new deployment starts with five active categories in this order: ERP, POS, HRIS, DRP, Lainnya. | Q5; replaces S1 BR17 |
| BR43 | An existing deployment moves to the list of BR42 once. "Aplikasi" is renamed to "ERP". POS, HRIS and DRP are added. "Akun dan akses", "Jaringan" and "Perangkat kerja" become inactive and sort after Lainnya. | Q6; category BR4 to BR7 |
| BR44 | A ticket that uses an old inactive category keeps it. A history row keeps the category name of its time. After the move, the IT Admin still manages the list in "Pengaturan → Kategori". | category BR2 to BR7 |

### Acceptance criteria

Rina is a Requester and A1 an IT Admin. "The release" means the release of this change.

| ID | Rule | Example | Screen | Verification |
|---|---|---|---|---|
| AC67 | BR35, BR37 | Given Rina opens "Buat Tiket", then Jenis Permintaan shows five options in this order: Error Sistem, Permintaan Perubahan, Permintaan Akses, Pengembangan Baru, Pengadaan. | create ticket | UI test, QA black box |
| AC68 | BR35, BR39 | Given Rina creates a ticket of type `procurement` with the category "ERP", then the answer is 201 and the status is `new`. Given the type `purchase`, then the answer is 422 on `type`. | create ticket | service test |
| AC69 | BR36, BR37 | Given TKT-1 was created as `incident` before the release, when Rina opens TKT-1 after the release, then its type shows "Error Sistem". | ticket detail | UI test |
| AC70 | BR38 | Given Rina opens "Buat Tiket", then no example holds the word "Printer". The example of Pengadaan reads "Lisensi software, langganan aplikasi, laptop atau server baru". | create ticket | UI test |
| AC71 | BR40 | Given a `procurement` ticket is `new`, when A1 picks the priority "Tinggi", then no target is proposed. When A1 sends no target, then the answer is 422. | assign dialog | service test |
| AC72 | BR39 | Given Rina's ticket is `new` with type `service`, when A1 changes the type to `procurement`, then the status stays `new`. The history shows "Permintaan Perubahan" and "Pengadaan". | change type dialog | route test |
| AC73 | BR41 | Given Rina has one `procurement` ticket and one `incident` ticket, when she filters her list by "Pengadaan", then only the first shows. Given A1 filters the queue by "Pengadaan", then only `procurement` tickets show. | ticket list, queue | service test |
| AC74 | BR42 | Given an empty database, when every migration runs, then the form options are ERP, POS, HRIS, DRP, Lainnya, in this order. | create ticket | migration test |
| AC75 | BR43, BR44 | Given TKT-2 uses "Jaringan" and TKT-3 uses "Aplikasi", when the move runs, then TKT-2 still shows "Jaringan" and TKT-3 shows "ERP". The create form does not offer "Jaringan". | ticket detail, create ticket | migration test |
| AC76 | BR43 | Given the move ran, when A1 opens "Pengaturan → Kategori", then ERP, POS, HRIS, DRP and Lainnya show as active. The three old categories show as inactive after Lainnya. | category list | route test |
| AC77 | BR43 | Given A1 added "pos" by hand before the release, when the move runs, then it does not fail. Exactly one active category named POS, in any case, exists. | category list | migration test |
| AC78 | BR44 | Given the move ran, when A1 reactivates "Jaringan", then the create form offers "Jaringan" again. | category list | service test |

### Abuse cases

| Case | Attempt | Expected result | Verification |
|---|---|---|---|
| AB17 | A client sends the label "Pengadaan" or an unknown key as `type`. | 422 on `type`. No ticket is created (BR35). | route test |
| AB18 | Rina, a Requester, filters the calendar by the type `procurement`. | 403 `CALENDAR_FILTER_FORBIDDEN`, as for every type (S11 BR11, BR41). | route test |

### Coverage

| Area | Status | Evidence |
|---|---|---|
| C1 Outcome | Clear | AC67, AC74 |
| C2 Access | Clear | No key changes. The existing type filter rules stay (BR41, AB18). |
| C3 Scope | Clear | Non-goals above. No new screen. |
| C4 Rules | Clear | BR35 to BR44 each have an example in AC67 to AC78. |
| C5 Lifecycle | Clear | BR36, BR44. No ticket loses its type or its category. |
| C6 Transitions | Clear | BR39. No new status or transition. |
| C7 UX | Clear | [ui.md](ui.md#software-request-types-and-categories), AC67, AC70 |
| C8 Failures | Clear | AC68, AC71, AC77, AB17, AB18 |
| C9 Jobs | Clear | The waiting automation (S10) works the same for every type. |
| C10 Privacy and audit | Clear | No new personal data. The category move is a migration; the IT Admin actions keep the activity log (category BR11). |
| C11 Impact | Clear | Codebase findings above; the hand-off in Ready names the checks for ARC. |
| C12 Terminology | Clear | Q1, Q2. "Pengadaan" means buying software, licences or hardware. The glossary of `docs/product-context.md` needs the new labels (ARC). |
| C13 Completion | Clear | AC67 to AC78 name a check each. |

### Clarifications for software request types and categories

#### Session 2026-12-18

| Question | User decision |
|---|---|
| Q1 Should the type names fit software work? | Yes. Error Sistem, Permintaan Perubahan, Permintaan Akses (kept), Pengembangan Baru. Printer repair is not IT work here. |
| Q2 Which fifth type? | "Pengadaan", instead of the proposed "Koreksi Data". |
| Q3 What does "Pengadaan" cover? | Software and hardware. |
| Q4 How does a "Pengadaan" target work? | Manual, with no proposal, like "Pengembangan Baru". |
| Q5 Which categories does a deployment start with? | ERP, POS, HRIS, DRP, Lainnya. No "Web Ticketing" and no "Server dan Database". |
| Q6 How does an existing deployment get them? | A migration changes the starting list. "Aplikasi" becomes "ERP", and the old device and network categories become inactive. |
