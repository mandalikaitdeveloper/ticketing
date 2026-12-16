# Ticket

Status: discovery draft (slice S2, milestone `ticket-request`). No plan yet.
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/` (names are set by `ARC` in the design)
Base path: set by `ARC`
Plans: none yet
Slice: S2 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-request`](https://github.com/mikaeladityan/ticketing/milestone/2), issue #9)

## Purpose

An employee of another department asks the IT team for help. Today the request goes by chat or
speech, and nobody can see it later. Slice S2 gives the Requester a ticket: create it, list it,
read it with its history, and cancel it before work starts. Later slices add assignment and work.

## Problem and impact

- **Problem.** Requests to IT have no record. A Requester cannot show what was asked, when, or
  what happened to it. IT cannot count or order the requests (FRM-IT-03 §XI no. 22; SA draft §1).
- **Who has it.** The Requester (employee outside IT) has no place to send a request and no status to
  read. The IT Admin has nothing to assess. Every later slice (S3 to S7) needs the ticket record.
- **Outcome.**
  1. A Requester creates a ticket of any of the four request types. It starts as `new`.
  2. A Requester sees own tickets in a list and opens one with its history.
  3. A Requester cancels an own ticket that is still `new`.
  4. One validator allows or refuses each status change. A version number stops two changes from overwriting each other.
- **Success signal.** QA cases TK-01, TK-02, TK-03, TK-07 to TK-10, KM-01, KM-04, KM-05, and LG-09 of FRM-IT-03 §XXIII pass for the S2 part (TK-04, TK-05 need attachments of S3; TK-01 "Masuk ke daftar Admin IT" depends on Q2). Each acceptance criterion below is a black-box case.
- **Non-goals.** Attachments (S3). Replies (S3). Approval: removed from the product (`docs/modules/department/README.md` → Q11). Assignment, priority, target time, reassign, reject, change of type or category (S5). Work, resolve, still broken, close (S6). Counters and dashboard (S7). Bell notifications (S9). Priority drop and automation (S10). Calendar (S11). Edit of a ticket by the Requester (the FRM has no such action). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New ticket data and history data. Reads `Person`, `Department`, and `Category` of S1. The `auth` module (draft removal at logout, Q4). `me` and the sidebar (a "Tiket saya" entry). The `@ticketing/shared` contract (new schemas, new enums). `docs/product-context.md` already lists the statuses and the vocabulary.

## Codebase findings

CodeGraph: the index of the main checkout is at `main` 5de74ce. It has no S1 files and no ticket code. `codegraph explore` was not usable in this session (the shell has no `timeout` command and the MCP tools are deferred), so the findings come from file reads of this worktree. [Certain]

### Exists

- S1 data: `Department` (slug, display name), `Person` (`sub`, three key flags, `is_system`, `department_id`, `last_login_at`), `Category` (name, `is_active`, five seeded rows) (`apps/api/prisma/schema.prisma:126-173`). Person rows exist only for people with a role key (`docs/modules/department/README.md` → BR4).
- `deriveRole` gives `it_admin`, `it_staff`, `requester`, or `null`. The order is IT Admin, IT Staff, Requester. `is_system` without a key gives `it_admin` (`packages/shared/src/rbac/roles.ts:19-37`).
- Role keys exist in the catalog: `ticketing:role:requester`, `:it-staff`, `:it-admin` (`packages/shared/src/rbac/permissions.ts:7-9`). The ERP manifest has no other ticket key (BR11 of the department module).
- `requirePerm(key)` lets an `is_system` account pass every check (`apps/api/src/middleware/permission.ts:12-15`). `requirePerm` checks one key only, so a person with the Requester key and the IT Staff key passes `requirePerm(requester)` although the role is IT Staff.
- Errors: `NotFoundError` 404, `ForbiddenError` 403, `ValidationError` 422, `ConflictError` 409 with a `code` (`apps/api/src/lib/errors.ts:13-52`). `STALE_VERSION` exists only as text in rule D12; no code uses it (grep over `apps/api/src` and `packages/shared/src`).
- Lists use `GetPagination(page, take)` and a `{ items, total, page, take, query }` answer (`apps/api/src/lib/utils/pagination.ts:1-8`, `activity-log.service.ts:11-40`). The department list of S1 limits `take` to 1..100 and `page` to 1 or more, and rejects unknown keys (`packages/shared/src/department/department.schema.ts:24-31`).
- The activity log has the actions CREATE, UPDATE, DELETE, CLEAN, LOGIN, LOGOUT, and a text of 255 characters (`apps/api/prisma/schema.prisma:11-30`). It is an audit trail of the app, not a ticket history (`docs/product-context.md` → Domain Vocabulary).
- The sidebar is a static tree with a `perm` per item. It has no ticket entry (`apps/web/src/components/layout/sidebar.config.ts:46-71`).
- The web app has a logout flow in `apps/web/src/features/auth/` (`auth.service.ts`, `use.auth.ts`) and a logout menu item (`apps/web/src/test/layout/logout-menu-item.test.tsx`). Draft removal (F-02) must hook into it.

### Reuse

- `AppError` classes, `sendSuccess`, `GetPagination`, `logActivity` (every mutating handler, R002), the strict list-query helpers `rejectUnknownKey` and `zQueryNumber` (`packages/shared/src/lib/`), `requirePerm`, `<Can>`, and `apiFetch`.
- The `Category` and `Person` rows of S1. The ticket points to them and shows the CURRENT name (A6 of the department module).

### Affected

- New: ticket data, history data, the validator, the contract, the routes, and the screens.
- Changed: the sidebar, the `/` redirect for the Requester home page (S1 BR19 says "Tiket saya" comes with its slice), and the web logout flow (Q4). The department module is read only.
- The blast radius is small: no code calls ticket code yet. [Certain]

### Not found

- Any ticket table, route, schema, screen, or status enum. Any ticket number rule. Any version column or `STALE_VERSION` use.
- Any idempotency code: no `idempotency_key` in `apps/api/src` or `packages/shared/src`. Rule S11 (`.agents/skills/backend-dev-flow/references/rules.md:147`) asks for one on "a document". This slice would be the first use if a ticket counts as a document (round 2).
- A shared validator of status transitions. A request-rate limit on a business route (`src/middleware/rate.limit.ts` exists; no route of the application modules uses it in this tree). [Likely]

### Practice

- Practice: ITIL 4 separates an incident ("unexpected, breaks or slows down an IT service") from a service request ("a formal request from a user for something new or for access to a standard service"). FRM-IT-03 §V keeps both as request types, plus Access and Project. Source: itil.org.uk, "Incident vs service request", <https://www.itil.org.uk/blog/incident-vs-service-request> (read 2026-12-16). The page says nothing about cancelled requests. [Certain]
- Practice: optimistic concurrency. The client sends the version it read. The server applies the change only if the stored version still matches, and answers a conflict otherwise. HTTP does this with `If-Match` and answers 412; this app uses a body field and answers 409 (rule D12, FRM-IT-03 §XV). Source: MDN, "If-Match", <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match> (read 2026-12-16). The text of RFC 9110 §13.1.1 was not read. [Likely]
- Practice: with Prisma, `updateMany` with the expected `version` in `where` returns a count. A count of 0 means a conflict. Source: rule D12; a secondary guide, <https://dev.to/zenstack/how-to-build-a-high-concurrency-ticket-booking-system-with-prisma-184n> (search result only, page not opened). The official Prisma page that was fetched (<https://www.prisma.io/docs/orm/prisma-client/queries/transactions>) had no section on this pattern. [Likely]
- Practice: a sequence number is not gapless. "`nextval` calls are never rolled back", so a failed create can leave a hole. Source: PostgreSQL docs, CREATE SEQUENCE, <https://www.postgresql.org/docs/current/sql-createsequence.html> (read 2026-12-16). So the ticket number must be unique and increasing, and must not promise "no gaps". [Certain]
- Practice: object-level authorization. Check on every request that the caller may act on that object; sequential ids are easy to guess. OWASP API Security Top 10 2023, API1 Broken Object Level Authorization, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization> (read 2026-12-16). A visible number `TKT-<n>` is guessable, so the 404 check carries all the protection. [Certain]
- Practice: show user text as text, not as HTML. OWASP Cross Site Scripting Prevention Cheat Sheet, <https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html> (read 2026-12-16). [Certain]
- Practice: a repeated create request needs a key to stay safe. The IETF draft `Idempotency-Key` header: same key and other payload gives 422; same key while the first request runs gives 409. Source: <https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/> (draft 09, not an RFC; read 2026-12-16). The repo rule S11 uses 409 `IDEMPOTENCY_CONFLICT` for another payload, which differs from the draft. [Certain]
- Practice: pagination fits a user who looks for something specific or compares items; infinite scroll fits a stream of similar items. Source: Nielsen Norman Group, "Infinite Scrolling Tips", <https://www.nngroup.com/articles/infinite-scrolling-tips/> (read 2026-12-16). The page lists the infinite-scroll cases; the pagination cases are our inference. [Likely]
- Practice: collect and keep personal data only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2) and Pasal 43, <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article numbers from a secondary summary, as in the department module). A ticket text can hold personal data. [Likely]
- Practice: FRM-IT-03 §III, §IV, §V, §VII, §XI, §XIII, §XV, §XVI, §XVII, §XXIII, and the SA draft hold the company rules for this slice. The marks `K` and `R` are those of the FRM.

### Recommendation

1. Build only T1 and T4 (the S2 transitions), behind one validator that refuses every other pair with 409.
2. Show a Requester only own tickets. Return 404 for another person's ticket, identical to a missing one.
3. Keep the ticket text as plain text with the FRM limits (title 120, description 4000).
4. Ask the five questions of round 1 before design. The answers change scope (Q2), data (Q1, Q5), and the screens (Q3, Q4).

### Weak points of the request

1. **S2 has no IT-side screen, so half of TK-01 cannot be checked.** TK-01 expects the ticket "Masuk ke daftar Admin IT" and LG-03 sends the IT Admin to "Penugasan tiket" (FRM-IT-03 §XXIII). The IT Admin queue belongs to S5 (`docs/prd/README.md` → S5). From S2 to S5 nobody in IT can read a ticket. Release V1 follows S7, so no user is hurt, but QA cannot close that half in S2. Q2 asks.
2. **A Requester without a department conflicts with the FRM data rule.** FRM-IT-03 §XIII stores a department on each ticket ("Departemen saat tiket dibuat"). S1 lets a person without an ERP division sign in and gives that person no department (`docs/modules/department/README.md` → BR3, BR10, AC7, AC16). A ticket by Gita has no department to copy. Q1 asks.
3. **The version check has almost no effect in S2.** The only change after create is the cancel by the same Requester. A conflict needs two tabs of that person. A second actor (IT Admin assignment, S5) comes later (`docs/prd/README.md` → S5, T6 keeps `new`). The slice still needs the check, because later slices depend on it. A test must raise the version in the database to prove it.
4. **`requirePerm` is not enough for "only a Requester creates".** It passes `is_system` (`permission.ts:12-15`) and passes a person who holds the Requester key plus the IT Staff key, whose role is IT Staff. FRM-IT-03 §IV (`K`) says the IT team does not create tickets. S2 needs an explicit role check, not only a key check. The department module already says this for `is_system` (BR14).
5. **A typo cannot be fixed.** The FRM has no edit action for the Requester. A wrong title means cancel and create again. That can make duplicate tickets and noise for IT. Evidence: FRM-IT-03 §VII lists every valid transition and F-03 to F-07 have no edit. Round 2 asks whether edit is wanted before V1.
6. **Cancel stays valid after assignment.** T4 starts from `new`, and T6 (assign) keeps the status `new` (FRM-IT-03 §VII). In S5 an assigned ticket can still be cancelled by the Requester, and an IT Staff may lose a ticket. FRM §XVI shows "Batalkan" on `new` for the Requester without a condition on assignment. This is an S5 and S9 matter. S2 only records it.
7. **First use of idempotency in the repo.** Rule S11 asks for an `idempotency_key` on a request that posts "a document". Nothing in the code implements it (see "Not found"). If a ticket counts as a document, S2 builds the first one and the contract lock grows. If not, a double click makes two tickets. Round 2 asks.
8. **The visible number is guessable.** `TKT-<n>` grows by one (FRM-IT-03 §XIII, `docs/product-context.md`). A person can try every number. Only the 404 rule protects the data (OWASP API1). The answer must not tell "exists but not yours" from "missing".
9. **Unlimited creation.** The FRM sets no limit on tickets per person. One person can fill the IT Admin queue. Round 2 asks.
10. **The FRM text still says "approval" in the create flow.** FRM-IT-03 §XVII says "Permintaan ini dikirim ke [nama penyetuju]..." and T1 ends in "Menunggu persetujuan" for Access and Project. Those parts are void (`docs/product-context.md` → Ticket Statuses). The design must not copy them.

## Deviation from FRM-IT-03

Decided in S1 (`docs/modules/department/README.md` → Deviation from FRM-IT-03, Q11). S2 inherits them. The start bundle must show them.

| FRM-IT-03 text | Mark | S2 rule |
|---|---|---|
| T1: Access and Project end in "Menunggu persetujuan" | `K` | Every type ends in `new` (BR3). |
| T4: cancel from "Menunggu persetujuan" and "Baru" | `K` | Cancel only from `new` (BR19). |
| §XVII create form: "Permintaan ini dikirim ke [nama penyetuju]..." | `K`/`R` | No such text. The detail says who acts next: the IT Admin (BR16). |
| T2, T3, T16 and the status `pending_approval` | `K` | Do not exist. |

## Actors and permissions

Key names come from S1. S2 adds no key (BR11 of the department module). Scope follows S05.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | Create a ticket, list own tickets, open own ticket, cancel own `new` ticket | `ticketing:role:requester` and the role is Requester | own tickets | planned |
| IT Staff | Nothing in S2 (Q2) | `ticketing:role:it-staff` | none | pending Q2 |
| IT Admin | Nothing in S2 (Q2) | `ticketing:role:it-admin` | all tickets | pending Q2 |
| `is_system` account without a role key | Never creates or cancels (S1 BR14). Reading: Q2 | none (bypass of `requirePerm`) | none | planned |
| Person with the Requester key and the IT Staff key | Role is IT Staff, so no create (S1 BR2, BR20) | both keys | none | planned |

A system position passes every permission check. Do not use it to show a 403 or a hidden control.

## Scope

In scope:
- Create a ticket of type `incident`, `service`, `access`, or `project` (F-03, T1).
- List own tickets with paging, filter, and search (F-04).
- Ticket detail with the history of all actions (F-05).
- Cancel an own `new` ticket (F-07, T4).
- No ticket draft after logout or account switch (F-02, Q4).
- The status validator and the version of the ticket.

Out of scope: see Non-goals. Other transitions are listed only to mark them as later:
T5, T6, T8 (S5); T7, T9, T10, T12, T13, T14 (S6); T11, T15 (S10).

## Business rules

One rule per row. "Pending Qn" means a question of round 1 or 2 can change the rule.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Only a person whose role is Requester creates a ticket. The role is the derived role (S1 BR2). IT Staff, IT Admin, and an `is_system` account without a key never create. | FRM-IT-03 §IV (`K`); `docs/modules/department/README.md` BR2, BR14, BR20 | service + guard | planned |
| BR2 | A new ticket needs a title, a request type, a category, and a description. Title: 1 to 120 characters after trim. Description: 1 to 4000 characters after trim. | FRM-IT-03 §XVII, F-03 | shared schema | planned |
| BR3 | The request type is `incident`, `service`, `access`, or `project`. Every type starts as `new`. No type needs approval. | FRM-IT-03 §V; `docs/product-context.md`; S1 Q11 | shared schema + service | planned |
| BR4 | The category must exist and be active when the ticket is created. | FRM-IT-03 §V, §XIII (`categories.is_active`) | service | planned |
| BR5 | The request carries only the four fields of BR2. The server sets the number, the requester, the department, the status, the version, and the times. A request with any other field is refused. Priority is empty. | FRM-IT-03 §VIII (`K`); rule S10 | shared schema (strict) | planned |
| BR6 | The server gives each ticket a number, shown as `TKT-<number>`. Numbers are unique and increase. A gap is allowed. | FRM-IT-03 §XIII; `docs/product-context.md`; PostgreSQL CREATE SEQUENCE | DB constraint | planned |
| BR7 | The requester of a ticket is the logged-in person. It never comes from input. | rule S10; OWASP API1 | service | planned |
| BR8 | The ticket keeps the department of the requester at the time of creation. A requester without a department gives a ticket without a department. | FRM-IT-03 §XIII; S1 BR10 | service | pending Q1, Q5 |
| BR9 | Create writes the ticket and its first history row in one transaction. If one write fails, neither stays. | FRM-IT-03 §XV; NF-05 | service transaction | planned |
| BR10 | Title and description are plain text. A script or HTML tag shows as text and never runs. | FRM-IT-03 NF-03; OWASP XSS Cheat Sheet | web + shared schema | planned |
| BR11 | No role deletes a ticket. A cancelled ticket stays in the list and is read only. | FRM-IT-03 §VII (list of valid transitions); rule D11 | scope | planned |
| BR12 | A Requester lists and opens only own tickets. A ticket of another person gives 404, the same answer as a missing ticket. | FRM-IT-03 NF-02, KM-01; rule S05; OWASP API1 | service | planned |
| BR13 | What the IT Staff and the IT Admin can read in S2 is not set yet. | FRM-IT-03 §IV; `docs/prd/README.md` S2 and S5 | service | pending Q2 |
| BR14 | The list is paged from the server: `page` from 1, `take` from 1 to 100 (default 20). The order is the latest change first, with the id as tie-break. | FRM-IT-03 §XI no. 21, NF-08; rules D10; S1 list | shared schema + service | pending Q3 |
| BR15 | The list filters by status and by request type, and searches text of at most 100 characters. A search matches the title and the number. Another parameter is refused. | FRM-IT-03 F-04, §XIV; rule S22; search match is [Guessing] | shared schema + service | planned (search match: round 2) |
| BR16 | The detail shows the fields of the ticket and the history of all actions. Each history row has the actor, the time, and the change. The actor shows the current name (S1 A6). The detail says who acts next. | FRM-IT-03 F-05, NF-05, §XI no. 18, §XVII | service | planned |
| BR17 | Until S5, the priority reads "Belum ditetapkan" and the target time is empty. | FRM-IT-03 §VIII (`K`), TK-10 | web | planned |
| BR18 | Times are stored in UTC and shown in Asia/Jakarta. | FRM-IT-03 §XIII | web + DB | planned |
| BR19 | Only the requester of a ticket cancels it, and only when the status is `new`. The status becomes `cancelled`. | FRM-IT-03 §VII T4 (changed by S1 Q11), §IV; TK-08, TK-09 | validator + service | planned |
| BR20 | A cancel needs no reason. The history keeps who cancelled and when. | FRM-IT-03 §VII (T3, T5, and T15 name a reason; T4 does not) | schema | planned |
| BR21 | `cancelled` is final. No action leaves it, and the ticket is read only. | FRM-IT-03 §VII; `docs/product-context.md` | validator | planned |
| BR22 | One validator allows or refuses each status change. S2 allows T1 (no ticket to `new`, by a Requester) and T4 (`new` to `cancelled`, by the requester of the ticket). Every other pair of status and action gets 409. | FRM-IT-03 NF-01, WB-01 (adapted); rule D12 | validator | planned |
| BR23 | A ticket has a version. It is 1 at creation and rises by 1 at each change. Each change request carries the version that the client read. A different version gives 409 `STALE_VERSION` and changes nothing. A missing version is refused with 422. | FRM-IT-03 NF-06, §XV; rule D12 | shared schema + service | planned |
| BR24 | Two cancel requests for the same ticket at the same time: one succeeds, the other gets 409. | FRM-IT-03 NF-06; rules D12, D14 | conditional write | planned |
| BR25 | The create form keeps no ticket draft after a logout or an account switch. The logout asks for confirmation when the form has text. | FRM-IT-03 F-02, NF-10, §XI no. 19, §XVI, LG-09 | web | pending Q4 |
| BR26 | A repeated create request must not make two tickets. | rule S11 (if a ticket is a "document") | service | pending round 2 |

## Acceptance criteria

QA scope: black box AC1 to AC38, white box BR1 to BR26 (QA report in `docs/qa/`).

Example persons: Rina and Dani (Requester, department `gudang`), Gita (Requester, no department), S1 (IT Staff), A1 (IT Admin), Z (`is_system`, no role key), Eka (keys Requester and IT Staff). Rows marked "Draft" follow the recommended default of a pending question.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR2, BR3, BR7 | Given Rina is a Requester, when she creates a ticket with title "Printer lantai 2 mati", type `incident`, category "Perangkat kerja", and description "Printer tidak mencetak sejak pagi", then the answer is 201, the status is `new`, the requester is Rina, and the priority is empty. | create ticket | route test + QA black box (TK-01) |
| AC2 | BR1 | Given A1 (IT Admin), S1 (IT Staff), or Eka (Requester and IT Staff keys) is logged in, when the person sends the request of AC1, then the answer is 403 and no ticket exists. | - | route test |
| AC3 | BR1 | Given Z is `is_system` without a role key, when Z sends the request of AC1, then the answer is 403 and no ticket exists. | - | route test |
| AC4 | BR1 | Given no session, when a request creates a ticket, then the answer is 401. | - | route test (KM-05) |
| AC5 | BR2 | Given Rina fills a title of 120 "a" and a description of 4000 "b", when she sends the form, then the ticket is created. | create ticket | service test (TK-03) |
| AC6 | BR2 | Given Rina sends a title of 121 "a", then the answer is 422 with a message on the title; with a description of 4001 "b", then 422 with a message on the description; no ticket is created. | create ticket | route test (TK-03) |
| AC7 | BR2 | Given Rina sends an empty form, or a title of only spaces, then the answer is 422 with a message on each missing field, and no ticket is created. | create ticket | route test (TK-02) |
| AC8 | BR2 | Given Rina sends a title of 120 "a" followed by 2 spaces (122 characters), then the ticket is created: the length counts after trim. | create ticket | service test |
| AC9 | BR3 | Given Rina creates one ticket of each type `incident`, `service`, `access`, and `project`, then all 4 tickets have the status `new`. | create ticket | service test + QA black box |
| AC10 | BR3 | Given Rina sends the type "other", then the answer is 422 and no ticket is created. | - | route test |
| AC11 | BR4 | Given the category "Jaringan" is active, when Rina uses it, then the ticket is created. Given a category that a test sets to inactive, or an id that does not exist, then the answer is 422 and no ticket is created. | create ticket | service test |
| AC12 | BR5 | Given Rina adds `priority: "high"`, `status: "closed"`, `requester_id`, or `department_id` to the request, then the answer is 422 and no ticket is created. | - | route test (AB1) |
| AC13 | BR5 | Given Rina creates a ticket, when she opens it, then the priority shows "Belum ditetapkan". | ticket detail | QA black box (TK-10) |
| AC14 | BR6 | Given Rina creates two tickets one after the other, then the second number is larger than the first and both show as `TKT-<number>`. | ticket detail | service test |
| AC15 | BR6 | Given Rina and Dani send a create request at the same moment, then both succeed and the two numbers differ. | - | service test (parallel) |
| AC16 | BR8 | Draft (Q1, Q5). Given Rina (`gudang`) creates a ticket, and ERP then moves her to `finance`, when she opens the ticket, then it still shows the department `gudang`. | ticket detail | service test |
| AC17 | BR8 | Draft (Q1). Given Gita has no department, when she creates a ticket, then it is created and the department shows "Tanpa departemen". | ticket detail | service test |
| AC18 | BR9 | Given the write of the history row fails, when Rina creates a ticket, then the answer is an error and no ticket row exists. | - | service test (forced failure) |
| AC19 | BR10 | Given Rina creates a ticket with the title `<script>alert(1)</script>`, when she opens the list and the detail, then the text shows as typed and no script runs. | ticket list, ticket detail | QA black box (KM-04) |
| AC20 | BR11 | Given Rina has a cancelled ticket, when a client sends a delete request for it, then no route exists and the answer is 404; the ticket stays in her list with the status "Dibatalkan". | ticket list | route test |
| AC21 | BR12 | Given Rina has 2 tickets and Dani has 3, when Rina opens the list, then 2 rows show. | ticket list | route test |
| AC22 | BR12 | Given Dani opens the ticket of Rina by its id, then the answer is 404. The answer for an id that does not exist is the same. | - | route test (KM-01) |
| AC23 | BR13 | Pending Q2. | - | - |
| AC24 | BR14 | Given Rina has 25 tickets, when she opens page 1 with the default `take`, then 20 rows show and the total is 25; page 2 shows 5 rows. | ticket list | route test (TK-07) |
| AC25 | BR14 | Given Rina sends `take=101` or `page=0`, then the answer is 422. | - | route test |
| AC26 | BR14 | Given Rina changed ticket A on Monday and ticket B on Tuesday, then the list shows B above A. | ticket list | route test |
| AC27 | BR15 | Given Rina has an `access` ticket "Akses folder Gudang" and an `incident` ticket "Printer mati", when she filters by type `access`, then only the first shows; when she searches "printer" (any case), then only the second shows. | ticket list | route test (TK-07) |
| AC28 | BR15 | Given Rina sends `owner=dani`, or a search of 101 characters, then the answer is 422. Given a search "%" or `'; --`, then the answer is 200 and the text is searched as typed. | - | route test (AB11) |
| AC29 | BR16 | Given Rina created a ticket and cancelled it, when she opens it, then the history shows "created" and "cancelled", each with Rina as actor and a time, in time order. | ticket detail | QA black box (PR-10 part) |
| AC30 | BR16 | Given Rina created a ticket, when she opens it, then the detail says that the IT Admin acts next. | ticket detail | QA black box |
| AC31 | BR17, BR18 | Given Rina creates a ticket at 2026-12-16 03:00 UTC, then the detail shows 16 Des 2026, 10.00 (UTC+7), and the priority and the target time show as not set. | ticket detail | visual + service test |
| AC32 | BR19, BR20 | Given Rina has a `new` ticket, when she cancels it with only the version, then the status is `cancelled`, the history has a "cancelled" row by Rina, and no reason was needed. | ticket detail | route test (TK-08) |
| AC33 | BR19 | Given Dani sends a cancel for the ticket of Rina, then 404. Given A1 sends it, then 403. Given a ticket that a test sets to `in_progress`, when Rina cancels it, then 409 and the status stays. | - | route test (TK-09) |
| AC34 | BR21, BR22 | Given Rina cancelled her ticket, when she sends a second cancel, then 409; the detail shows no cancel button. | ticket detail | route test + QA black box |
| AC35 | BR22 | Given a ticket in each of the 7 statuses (set by test fixtures), when the requester sends a cancel, then only the ticket in `new` is cancelled and the 6 others give 409. | - | service test (WB-01) |
| AC36 | BR23 | Given a new ticket has version 1, when Rina cancels with version 1, then the ticket has version 2. Given a test raised the version to 2, when Rina cancels with version 1, then 409 `STALE_VERSION` and the status stays `new`. Given no version, then 422. | - | service test (WB-11) |
| AC37 | BR24 | Given Rina sends two cancel requests with version 1 at the same moment, then one gives 200 and the other 409; the history has exactly 1 "cancelled" row. | - | service test (parallel) |
| AC38 | BR25 | Draft (Q4). Given Rina typed a title and did not send it, when she chooses Keluar, then a confirmation shows; after she confirms and Dani logs in on the same browser, the form is empty. | create ticket, logout | QA black box (LG-09) |

BR26 has no example yet: its rule depends on round 2.

## Abuse cases

Permissions and scoped data are in scope, so AB2 is mandatory (AB4 of the template).

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Tampered authority fields | A request creates a ticket with `requester_id`, `status`, `priority`, `number`, `department_id`, or `version` | 422. The server sets all of them | BR5, BR7 | route test | planned |
| AB2 | Cross-owner read | Dani opens or lists the ticket of Rina by id or by number | 404, same body as a missing ticket. Not in his list | BR12 | route test | planned |
| AB3 | Cross-owner cancel | Dani cancels the ticket of Rina | 404. The ticket does not change | BR12, BR19 | route test | planned |
| AB4 | Wrong role creates | IT Admin, IT Staff, Eka, or Z creates a ticket | 403. No ticket | BR1 | route test | planned |
| AB5 | Cancel in a wrong state | Cancel of a `cancelled` ticket, or of a ticket set to `in_progress` | 409. No change | BR22 | service test | planned |
| AB6 | Stale version | Cancel with an old version | 409 `STALE_VERSION`. No change | BR23 | service test | planned |
| AB7 | Parallel cancel | Two cancel requests at the same moment | One 200, one 409. One history row | BR24 | service test (parallel) | planned |
| AB8 | Double submit | The same create request sent twice or in parallel | Today: two tickets. Target: one ticket (pending round 2) | BR26 | service test (parallel) | pending |
| AB9 | Stored script | HTML or script in the title or the description | Shown as text in the list, the detail, and the history | BR10 | UI test + QA black box | planned |
| AB10 | Number enumeration | A person tries `TKT-1`, `TKT-2`, and so on | 404 for every number that is not an own ticket. No difference between "missing" and "not yours" | BR12 | route test | planned |
| AB11 | Oversized input | `take=10000`, a search of 101 characters, a title of 121, a description of 4001, or a body of 1 MB | 422 (or 413 for the body) before the data is read or stored. SQL wildcards and quotes are plain text | BR2, BR14, BR15 | route test | planned |
| AB12 | Mass creation | One Requester creates 1000 tickets in a minute | Today: accepted. Target: a limit (pending round 2) | - | none | pending |
| AB13 | Draft leak | Rina types a draft, logs out, Dani logs in on the same browser | Dani sees an empty form | BR25 | QA black box (LG-09) | pending Q4 |
| AB14 | Bad category | A request uses an inactive category, or an id of another table | 422. No ticket | BR4 | service test | planned |

## SOP decisions

None yet. `ARC` writes this section in the design (delete strategy D11, ownership scope S05, list
pagination D10, idempotency S11, locking D12 to D14).

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S2 |
| C2 | Actors, permissions, scope | Partial | The Requester is clear (FRM-IT-03 §IV). IT Staff and IT Admin in S2: Q2. A Requester without department: Q1 |
| C3 | Scope and non-goals | Partial | Slice scope is clear (`docs/prd/README.md` → S2). The read access of IT roles in S2: Q2 |
| C4 | Rules and examples | Partial | BR1 to BR25 have examples (AC1 to AC38). BR8, BR13, BR14, BR25 are pending Q1 to Q5; BR26 is pending round 2 |
| C5 | Data, lifecycle, delete strategy | Partial | Fields: FRM-IT-03 §XIII. Department copy: Q5. No delete: BR11. Retention of closed tickets: round 2 |
| C6 | States and transitions | Clear | T1 and T4 only (FRM-IT-03 §VII; `docs/product-context.md` → Ticket Statuses). All other transitions are out of scope, listed under Scope |
| C7 | UX flow and list mode | Partial | List mode: Q3. Draft: Q4. The screens come in `ui.md` after Ready |
| C8 | Edge, failure, and abuse cases | Partial | AB1 to AB14. Double submit and mass creation: round 2 |
| C9 | Integrations and background work | N/A | S2 has no queue, no storage, no Sheets, and no notification (attachments S3, bell S9, automation S10) |
| C10 | Non-functional, privacy, compliance | Partial | Limits and audit are clear (BR2, BR9, BR14). Retention and personal data in ticket text: round 2 |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected |
| C12 | Terminology | Partial | Terms come from `docs/product-context.md`. "Draft" (draf) is not in the vocabulary: Q4. "Tanpa departemen" depends on Q1 |
| C13 | Completion signal | Partial | Each clear rule has an AC. Pending rows need answers first |

## Clarifications

## Questions (round 1)

Five questions, ordered by impact times uncertainty. Q1 and Q5 change the data. Q2 changes the scope of the slice. Q3 is the open decision D10. Q4 changes one screen and the logout.

**Q1 — Aktor dan data: Seorang Pemohon yang akunnya di ERP tidak punya divisi (contoh: Gita) ingin membuat tiket. Apa yang terjadi?**
Kenapa penting: FRM menyimpan departemen pada setiap tiket. Di S1 Anda sudah memutuskan orang tanpa divisi tetap boleh masuk dan tidak punya departemen. Jawaban ini menentukan apakah tiket boleh tanpa departemen.
1. Boleh membuat tiket. Departemen di tiket kosong, dan layar menulis "Tanpa departemen" (rekomendasi) — sejalan dengan keputusan S1 "akses hanya lewat RBAC" [`docs/modules/department/README.md` BR3, BR10].
2. Ditolak dengan pesan "Hubungi admin ERP untuk mengisi divisi Anda" — departemen selalu terisi, tetapi Pemohon tertahan karena data ERP.
3. Boleh, dan tiket masuk ke departemen tetap bernama "Tanpa departemen" yang dibuat sungguhan — tidak ada kasus kosong, tetapi daftar departemen Admin IT berisi departemen palsu [Guessing].

**Q2 — Lingkup: Setelah slice S2 selesai, apa yang boleh dilihat Admin IT dan Staf IT?**
Kenapa penting: Kasus uji TK-01 menulis "masuk ke daftar Admin IT". Daftar itu ada di slice S5. Jawaban ini menentukan seberapa besar S2.
1. Hanya Pemohon yang punya layar dan API tiket di S2. Admin IT dan Staf IT baru melihat tiket di S5 dan S6 (rekomendasi) — sesuai pembagian slice [`docs/prd/README.md` → Delivery slices, S2 dan S5]; bagian "masuk daftar Admin IT" dari TK-01 diuji di S5.
2. Admin IT mendapat daftar dan detail tiket semua orang, hanya baca, tanpa tombol aksi. Staf IT belum — TK-01 dapat diuji penuh di S2, tetapi S2 lebih besar dan memakai pekerjaan S5 [Guessing].
3. Admin IT hanya dapat membuka detail lewat nomor tiket, tanpa daftar — murah, tetapi tidak ada cara menemukan tiket baru [Guessing].

**Q3 — Tampilan daftar (keputusan terbuka D10): Bagaimana daftar "Tiket saya" dimuat?**
Kenapa penting: Setiap layar daftar baru butuh keputusan ini sebelum desain.
1. Halaman bernomor dari server, 20 baris per halaman (rekomendasi) — FRM menulis "daftar berhalaman dari server" (§XI no. 21, NF-08), sama dengan daftar S1; Pemohon biasanya mencari satu tiket tertentu [FRM-IT-03 §XI no. 21; NN/g <https://www.nngroup.com/articles/infinite-scrolling-tips/>, kesimpulan kami sendiri dari artikel itu].
2. Gulir tanpa batas (infinite) — nyaman di ponsel, tetapi sulit kembali ke posisi semula dan tidak sesuai teks FRM.
3. Gulir tanpa batas dengan daftar virtual — kuat untuk ratusan baris, tetapi paling rumit dan belum perlu untuk tiket satu orang [Guessing].

**Q4 — Layar dan keluar (F-02): Apakah isian formulir Buat Tiket yang belum dikirim disimpan sebagai draf?**
Kenapa penting: FRM minta draf dihapus saat Keluar atau ganti akun, dengan konfirmasi (LG-09, kasus wajib). Jawaban ini menentukan apakah draf ada dan di mana.
1. Draf hanya di memori tab. Hilang saat halaman dimuat ulang, saat Keluar, atau saat ganti akun. Keluar meminta konfirmasi bila formulir berisi teks (rekomendasi) — paling aman untuk data pribadi dan memenuhi LG-09 [FRM-IT-03 §XVI, LG-09, NF-10; UU 27/2022 pembatasan tujuan, sumber sekunder].
2. Draf disimpan di browser dan tetap ada setelah muat ulang. Dihapus saat Keluar atau ganti akun — nyaman bila tab tertutup, tetapi teks tertinggal di komputer bersama bila akun berganti tanpa Keluar [FRM-IT-03 §XI no. 19].
3. Tanpa draf dan tanpa konfirmasi saat Keluar — paling sederhana, tetapi isian hilang tanpa peringatan dan LG-09 tidak berlaku [Guessing].

**Q5 — Data: Jika Pemohon pindah divisi di ERP, tiket lamanya tertulis departemen yang mana?**
Kenapa penting: Kalender, dasbor, dan laporan IT memakai departemen tiket. Jawaban ini menentukan apakah tiket lama ikut pindah.
1. Departemen saat tiket dibuat, disimpan di tiket (rekomendasi) — FRM §XIII menulis kolom departemen tiket sebagai "Departemen saat tiket dibuat"; angka per departemen tidak berubah di belakang layar [FRM-IT-03 §XIII]. Nama orang tetap mengikuti nama sekarang (A6 S1); hanya departemen yang disalin.
2. Departemen Pemohon yang sekarang — tidak ada salinan, tetapi tiket lama pindah departemen saat orangnya pindah, dan hitungan lama berubah [Guessing].
3. Simpan keduanya, tampilkan yang sekarang dan simpan yang lama untuk laporan — paling lengkap, tetapi data dan layar bertambah [Guessing].

### Further open questions (round 2 candidates)

1. **Double submit (BR26, AB8).** Does a create request carry an `idempotency_key` (rule S11; IETF draft 09 uses 422 for another payload, the repo rule uses 409)? Or does the app accept two tickets? Default: yes, key per form open (S11).
2. **Mass creation (AB12).** A limit of tickets per Requester per day or per minute? Default: a rate limit through `rateLimiter`. [Guessing] (the FRM has no limit).
3. **Search (BR15).** Does the search match the title only, or the title and the number? Default: both. [Guessing]
4. **Role change after create.** A Requester later becomes IT Staff or loses the Requester key: may the person still open and cancel the old own tickets? Default: no list or cancel as Requester; a person who has no Requester role gets 403. [Guessing]
5. **Number format.** The first number, and padding (`TKT-1048` in FRM-IT-03 §XIII has no padding). Default: start at 1, no padding. [Guessing]
6. **Character count.** Does an emoji or a line break count as one character or two? JavaScript counts UTF-16 units, the column counts code points. Default: the length of the shared schema. [Likely]
7. **Retention.** How long are closed and cancelled tickets, and the personal data in their text, kept? FRM has no rule. UU 27/2022 Pasal 43 asks for deletion when the purpose ends (secondary source). Default: keep, and decide in S6 with the close rule. [Guessing]
8. **Title note.** FRM-IT-03 §X says the form warns that the title is visible in the IT calendar (V2, S11). Show it now, or in S11? Default: show only the warning about secrets now. [Guessing]
9. **Empty columns.** Show the priority and the target in the list in S2, although both are empty until S5? Default: show the priority as "Belum ditetapkan" (TK-10) and hide the target. [Guessing]
10. **Edit before work starts (weak point 5).** May the Requester change the title or the description of a `new` ticket? FRM has no action for it. Default: no.
11. **For `ARC`, not for the user.** Does the S2 validator hold the full table of 13 transitions (T1, T4 to T15) or only T1 and T4? Does the status enum hold all 7 statuses in S2?
12. **Cancel after assignment (weak point 6).** Decide in S5 whether a `new` ticket with an assigned staff can still be cancelled, and who is told.

## Ready

Not ready. Round 1 is not answered.

## Open questions

Q1 to Q5 above. Owner: user. Blocks: Ready of S2.
