# Category

Status: implemented (contract `6986cff`, [plan](../../plans/2026-12-16-ticket-holiday-category.md); slice S8; BE merged in PR #111, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/modules/application/category/`, contract `packages/shared/src/category/`, frontend `apps/web/src/features/category/` 
Base path: `/api/app/categories` (web route `/category`). Design: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md)
Plans: [`2026-12-16-ticket-holiday-category`](../../plans/2026-12-16-ticket-holiday-category.md)
Slice: S8 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-holiday-category`](https://github.com/mandalikaitdeveloper/ticketing/milestone/8)). The holidays of the same slice are in [`../holiday/README.md`](../holiday/README.md). The Ready stop covers both folders

Rule IDs in this file (BR, AC, AB, A, Q) belong to this folder. "holiday Q8" names a question of the holiday folder. "S1 BR17" names a rule of `docs/modules/department/README.md`; "S2 A7" one of `docs/modules/ticket/README.md`; "S5 BR14" one of `docs/modules/ticket/assignment/README.md`.

## Purpose

A category is a topic of a ticket, for example Jaringan (`docs/product-context.md:61`). Slice S1 created five fixed categories. Slice S8 lets the IT Admin add, rename, reorder, deactivate, and reactivate categories.

## Problem and impact

- **Problem.** The category list is fixed by a migration (S1 BR17, BR18). When the IT team needs a new topic, or a topic is no longer used, only a developer can change it.
- **Who has it.** The IT Admin cannot shape the list. The Requester picks "Lainnya" for a topic that is missing, so the dashboard counts per category (S7) lose meaning.
- **Outcome.**
  1. The IT Admin opens "Pengaturan → Kategori" and sees every category, active and inactive, in form order.
  2. The IT Admin adds a category with a name and an order number.
  3. The IT Admin renames a category and changes its order number.
  4. The IT Admin deactivates a category, and reactivates it later. An inactive category leaves the form options. Old tickets keep it.
- **Success signal.** PG-04 of FRM-IT-03 §XXIII passes: "Tambah kategori, lalu nonaktifkan → Muncul lalu hilang dari formulir. Tiket lama tetap memakainya."
- **Non-goals.** A delete of a category. A category per request type, per department, or nested categories. A ticket count per category on the settings screen (S7 dashboard). A merge of two categories. A change of the S2 options read `GET /api/app/tickets/categories`. Organization isolation between deployments (open decision S09).
- **Affected modules and data.** The `categories` table of S1 gets write paths. The S2 create and edit, and the S5 change type, read the active flag and the order through their existing options read. The sidebar group "Pengaturan" gets one entry. The activity log gets rows.

## Decided before S8 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 BR17, `apps/api/prisma/migrations/20261216101635_ticket_roles_department/migration.sql:72-78` | Five categories exist at the start, all active, with `sort_order` 1 to 5: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya |
| S1 `data.md` → Delete strategy; `apps/api/prisma/schema.prisma:169-180, 263` | A category has the status `is_active` and is never deleted. A ticket references it with `onDelete: Restrict`. The name is unique without regard to case (`UNIQUE (lower(name))`) and not blank |
| S2 `api.md:27, 47`; S2 A7 | The form options list only active categories, ordered by `sort_order`, then `name`, at most 100 rows. The edit dialog keeps the current inactive category of the ticket |
| S5 BR14, `flow.md:83` | The change type action accepts the current category or an active one |
| S5 `flow.md:128` | The history row `reclassified` stores the category as `{ id, name }` at the time of the change |
| S1 BR2, BR11, BR14; S5 BR1 | The keys come from the ERP session. The settings use `ticketing:category:manage`; the form options use `ticketing:category:read` (rbac BR13). An `is_system` account passes `ticketing:category:manage` (a non-actor key, rbac BR8) |

## Actors and permissions

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| IT Admin | Read the settings list, add, rename, reorder, deactivate, reactivate | `ticketing:category:manage` (IT Admin preset; replaced `ticketing:role:it-admin`, rbac 2026-12-17) | all categories (one list for the deployment) | implemented |
| `is_system` account | The same as the IT Admin (S1 BR14, S5 Q4) | none (bypass of `requirePerm`; `ticketing:category:manage` is not an actor key) | all categories | implemented |
| IT Staff | Nothing new. 403 on the settings | no `ticketing:category:manage` | none | implemented |
| Requester | Nothing new. Picks from the active categories in the form (S2) | `ticketing:category:read` | none | implemented |

## Scope

In scope:
- The settings list of all categories (F-30, FRM-IT-03 §XVII).
- Add, rename, change the order number, deactivate, reactivate (FRM-IT-03 §V, §XVII; user Q5 to Q7).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: this worktree has no `.codegraph/` index. The findings come from file reads at `7ef1571`. [Certain]

- Exists: the model `Category` with `id`, `name` (`VarChar(100)`), `sort_order` (default 0), `is_active`, `created_at`, `updated_at` (`apps/api/prisma/schema.prisma:169-180`). The CHECK `categories_name_not_blank` and the index `categories_name_lower_key` exist as hand SQL (`schema.prisma:167-168`). [Certain]
- Exists: the S2 options read and its strict answer `ResponseTicketCategoryListSchema` with `id` and `name`, at most 100 items (`packages/shared/src/ticket/ticket.schema.ts:308-314`). It does not change. [Certain]
- Exists: S2 and S5 refuse an inactive category that is not the current one with 422 on `category_id` (`docs/modules/ticket/api.md:87`; `docs/modules/ticket/assignment/flow.md:83`). So a deactivation takes effect on the next create, edit, or change type with no new code there. [Certain]
- Exists: the history row `reclassified` keeps the old name (`docs/modules/ticket/assignment/flow.md:128`). A rename does not rewrite the history. The detail shows the current name (`docs/modules/ticket/api.md:48`). [Certain]
- Affected: S1 BR18 says "S1 has no screen and no endpoint that changes a category". It stays true for S1. S8 adds them. [Certain]
- Not found: any category write path, any category shared module, any settings list of categories.

### Practice

- Practice: a reference value that records point to is deactivated, not deleted, so old records keep their meaning. FRM-IT-03 §V ("menambah atau menonaktifkan kategori") and PG-04 ("Tiket lama tetap memakainya"). Rule D11 of `backend-dev-flow/references/rules.md` (delete strategy: status flag). [Certain]
- Practice: a function that only an administrator may call needs its own key check. OWASP API Security Top 10 2023, API5 (as in the holiday folder). [Certain]
- Practice: FRM-IT-03 §V (initial categories; "Admin IT dapat menambah atau menonaktifkan kategori"), §XIII (`categories`: `name` unique, `is_active`), §XIV (`/api/settings/categories`: Admin IT), §XVII (Pengaturan → Kategori: "Tambah, ubah nama, dan nonaktifkan kategori"), §XXIII PG-04, and the SA draft F-30 hold the company rules. FRM §XVII and the SA draft disagree on rename; the user chose FRM (Q5). [Certain]

### Recommendation

1. Keep the S1 table. Add write paths for name, order, and the active flag. Never delete.
2. Keep the S2 options read unchanged. It already filters by the active flag and orders by `sort_order`.
3. Keep at least one active category, so the create form always has a choice (Q6).

### Weak points of the request

1. **FRM §XVII and the SA draft disagree on rename. Resolved by Q5.** FRM says "ubah nama", F-30 says "tambah dan nonaktifkan". A rename changes the name that old tickets show, because a ticket points to the category by id. The history keeps the old name (`reclassified` `{ id, name }`). Evidence: FRM-IT-03 §XVII; SA draft F-30.
2. **A form with no category blocks every new ticket. Resolved by Q6.** S2 requires a category on create (`ticket.schema.ts:43`). If every category is inactive, no Requester can create a ticket. BR6 keeps one active. Two IT Admins who deactivate the last two active categories at the same moment must not both succeed (AB4).
3. **A new category lands after "Lainnya" by default. Resolved by Q7.** The seed has `sort_order` 1 to 5 with "Lainnya" at 5. A new category with the next number shows after "Lainnya". The IT Admin sets the number to place it. Equal numbers order by name. Evidence: `migration.sql:72-78`; S2 `api.md:47`.
4. **The options read stops at 100 rows. Resolved by Q8.** More than 100 active categories would hide some from the form (`ticket.schema.ts:312`). BR8 caps the total at 100.
5. **An open create form can hold a category that is deactivated meanwhile.** The create then gets 422 on `category_id` (S2). The Requester picks again. Existing behavior, no new rule. Evidence: `docs/modules/ticket/api.md:87`.

Conflicts with S1, S2, S3, or S5 decisions: none.

## Business rules

For the planned starting list (ERP, POS, HRIS, DRP, Lainnya), see [ticket BR42 to BR44](../ticket/README.md#software-request-types-and-categories). BR1 to BR11 stay.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Only a person who holds `category:manage` reads the settings list and changes a category. The IT Admin preset holds it. An `is_system` account has the same access, because it is not an actor key. A person without the key gets 403. The options read of the ticket forms needs `category:read` (rbac BR13). | FRM-IT-03 §XIV; S1 BR14; S5 BR1; rbac BR1, BR8, BR13; OWASP API5 | guard | clear |
| BR2 | The IT Admin adds a category with a name and an optional order number. A new category is active. | FRM-IT-03 §V, §XVII; user Q7 | shared schema + service | clear |
| BR3 | A name has 1 to 100 characters after the spaces at both ends are removed. It is unique among all categories, active and inactive, without regard to case. | S1 `data.md` (unique `lower(name)`, not blank, `VarChar(100)`) | shared schema + DB | clear |
| BR4 | The order number is a whole number from 1 to 999. Without a number, a new category gets the highest current number plus 1, or 999 when the highest is 999. Two categories may have the same number. The form options and the settings list order by the number, then by the name. | user Q7; S2 `api.md:47` | shared schema + service | assumption (A1) |
| BR5 | The IT Admin renames a category and changes its order number, whether it is active or inactive. Every ticket shows the current name. A history row keeps the name of its time. | user Q5; FRM-IT-03 §XVII | service | clear |
| BR6 | The IT Admin deactivates an active category, unless it is the last active category. An inactive category leaves the options of the create form, of the edit form (except as the current category of the ticket), and of the change type dialog. Tickets that use it keep it. | user Q6; FRM-IT-03 §V, PG-04; S2 A7; S5 BR14 | service | clear |
| BR7 | The IT Admin reactivates an inactive category. It returns to the form options at its order number. | user Q6 | service | clear |
| BR8 | At most 100 categories exist, active and inactive together. An add beyond 100 is refused. | user Q8; S2 `ticket.schema.ts:312` | service | clear |
| BR9 | The settings list shows every category, active and inactive, with its order number and its status, in the order of BR4, with no pages. | user Q8 | shared schema + service + screen | clear |
| BR10 | No key deletes a category. | S1 `data.md` → Delete strategy; FRM-IT-03 §V | router (no route) | clear |
| BR11 | Each add, rename, change of order, deactivation, and reactivation writes one activity log row with the actor and the values. | rule S02; user Q5 | controller | clear |

## Acceptance criteria

The start state is the S1 seed: Akun dan akses (1), Aplikasi (2), Jaringan (3), Perangkat kerja (4), Lainnya (5), all active. A1 is an IT Admin, S1 an IT Staff, P1 a Requester, Z an `is_system` account without a key.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given A1 or Z, when the person opens the category settings list, then the answer is 200. | category list | route test |
| AC2 | BR1 | Given S1 or P1, when the person reads the settings list or adds, renames, reorders, deactivates, or reactivates a category, then the answer is 403 and nothing changes. Given no session, the answer is 401. P1 still reads the form options (S2). | - | route test |
| AC3 | BR2, BR4 | Given the seed, when A1 adds "Printer" with no order number, then "Printer" is active with the number 6 and shows after "Lainnya" in the form options. | add dialog | service test |
| AC4 | BR4 | Given the seed, when A1 adds "Email" with the number 5, then the form options show Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Email, Lainnya ("Email" before "Lainnya" by name at the same number). | add dialog | service test |
| AC5 | BR4 | Given A1 adds a category with the number 0, 1000, or 2.5, then the answer is 422 on the order number. With 1 and with 999 the category is saved. | add dialog, edit dialog | route test |
| AC6 | BR3 | Given the seed, when A1 adds "jaringan" or "  Jaringan  ", then the answer is 409 and names the field `name`. Given "Jaringan" is inactive, the answer is still 409. | add dialog | route test |
| AC7 | BR3 | Given A1 adds a name of only spaces or of 101 characters, then the answer is 422 on the name. With 100 characters the category is saved. | add dialog, edit dialog | route test |
| AC8 | BR5 | Given ticket TKT-1 uses "Perangkat kerja", when A1 renames it to "Perangkat Kerja dan Printer", then the detail of TKT-1 shows "Perangkat Kerja dan Printer". A `reclassified` history row made before the rename still shows "Perangkat kerja". | edit dialog | service test |
| AC9 | BR5, BR3 | Given the seed, when A1 renames "Aplikasi" to "JARINGAN", then the answer is 409. When A1 renames "Aplikasi" to "aplikasi", the name changes (the same category). | edit dialog | route test |
| AC10 | BR5 | Given "Lainnya" has the number 5, when A1 changes it to 99, then "Lainnya" shows last in the form options after any category with a number below 99. | edit dialog | service test |
| AC11 | BR6 | Given ticket TKT-1 uses "Jaringan", when A1 deactivates "Jaringan", then the create form options do not hold "Jaringan", TKT-1 still shows "Jaringan", and the edit of TKT-1 by its Requester still offers "Jaringan" as its current category (PG-04). | category list, create ticket | service test + QA black box (PG-04) |
| AC12 | BR6 | Given "Jaringan" is inactive, when P1 creates a ticket with "Jaringan", or A1 changes the type of another ticket to "Jaringan", then the answer is 422 on `category_id` (S2, S5). | create ticket, change type dialog | route test (existing S2 and S5 tests with a category set inactive by S8) |
| AC13 | BR6 | Given only "Lainnya" is active, when A1 deactivates "Lainnya", then the answer is 409 and "Lainnya" stays active. | category list | route test |
| AC14 | BR6 | Given only "Aplikasi" and "Lainnya" are active, when two IT Admins deactivate one each at the same moment, then one gets success, the other gets 409, and one category stays active. | - | service test (parallel) |
| AC15 | BR7 | Given "Jaringan" (number 3) is inactive, when A1 reactivates it, then the create form options hold "Jaringan" again between "Aplikasi" and "Perangkat kerja". | category list | service test |
| AC16 | BR6, BR7 | Given "Jaringan" is active, when A1 activates it again, then the answer is 200 and nothing changes. Given "Jaringan" is inactive, a second deactivation answers 200 and nothing changes. | - | route test |
| AC17 | BR8 | Given 100 categories exist (any mix of active and inactive), when A1 adds one more, then the answer is 409 and 100 categories exist. Given 99 exist, the add succeeds. | add dialog | service test |
| AC18 | BR9 | Given "Jaringan" is inactive, when A1 opens the settings list, then it shows all five seed categories in the order 1 to 5, with "Jaringan" marked inactive. | category list | route test + QA black box |
| AC19 | BR10 | Given a person who holds `ticketing:category:manage`, when the person sends a delete for a category, then the answer is 404 (no such route) and the category stays. | - | route test |
| AC20 | BR11 | Given A1 adds "Printer", renames it, changes its number, deactivates it, and reactivates it, then the activity log holds five rows with the actor A1, each naming the category and the new value. | - | route test |
| AC21 | BR1 to BR7 | Given A1 adds "Printer", when P1 opens the create form, then "Printer" is an option. After A1 deactivates "Printer", it is not an option, and a ticket created earlier with "Printer" still shows it (PG-04, full path). | category list, create ticket | QA black box (PG-04) |

QA scope: black box AC1 to AC21, white box BR1 to BR11 (in one QA report with the holiday folder for slice S8).

## Abuse cases

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Missing key | A person without `ticketing:category:manage` (for example a Requester or an IT Staff preset) calls a settings read or write | 403. No change. The key check runs before the category lookup | BR1 | route test | implemented |
| AB2 | Tampered fields | An add or edit carries `id`, `is_active` on the edit, `created_at`, or `ticket_count` | 422 for each field that the request does not own | BR2, BR5 | route test | implemented |
| AB3 | Table flood | A script adds categories in a loop | 409 after 100 categories. The global rate limiter caps the rate | BR8 | service test | implemented |
| AB4 | Last active race | Two deactivations of the last two active categories at the same moment | One success, one 409. One stays active | BR6 | service test (parallel) | implemented |
| AB5 | Script in the name | The name holds `<script>` or HTML | Stored and returned as typed. Every screen renders it as text | BR3 | route test + UI test | implemented |
| AB6 | Unknown id | An edit names an id that does not exist or is not a UUID | 404 for an unknown id, 422 for a malformed id | BR5 | route test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Category`: status `is_active`, never deleted (S1). No delete route | D11 | [data.md](data.md) → Delete strategy |
| Ownership scope | One list for the deployment. No row scope | S05, S09 | [flow.md](flow.md) → Access gate and scope |
| Route gate | The S5 IT Admin gate on every settings endpoint. The S2 options read keeps its gate | S01, AB1 | [api.md](api.md) → Gate |
| Permission keys | None added | S01, S1 BR11 | [api.md](api.md) → Gate |
| Path key | The `id` (UUID). The name changes, so it is not a key | L048 | [api.md](api.md) |
| Action endpoints | Deactivate and activate are POST actions. The PATCH writes only name and order | D12, D14 | [api.md](api.md) → Endpoints |
| Order range | CHECK `categories_sort_order_range` 1 to 999; the S1 default 0 becomes 1 | D13 | [data.md](data.md) → Models |
| Set rules | At most 100 rows and at least one active row: a transaction-scoped advisory lock on add and deactivate, with a count inside. Documented exception to D13 (no set constraint) | D13, D14 | [flow.md](flow.md) → Set lock |
| Name uniqueness | The S1 index `lower(name)`; P2002 → 409 `CATEGORY_NAME_TAKEN` with the field | D13 | [data.md](data.md) → Data rules |
| Default order | Highest number plus 1, read inside the add lock. At 999 the new category gets 999 (equal numbers allowed) | BR4 | [flow.md](flow.md) → Set lock |
| No-op change | Same values, a repeat deactivate, or a repeat activate → 200 with the item, no write, no log (A2) | D12 (S5 "No-op change") | [flow.md](flow.md) |
| Idempotency | No `idempotency_key`. A repeat add gets 409 on the name | S11 | [api.md](api.md) |
| S2 options read | Unchanged. It already filters by the flag and orders by the number | H06 | [flow.md](flow.md) → Effect on the form options |
| Body limit | 32 KiB on POST and PATCH | S06 | [api.md](api.md) → Error codes |
| Rate limit | The global limiter only | S15 | [api.md](api.md) → Rate limit |
| Plain text | The name is stored and returned as typed | AB5 | [ui.md](ui.md) |
| Activity log | Every write after the commit, when a value changed | S02, R002 | [flow.md](flow.md) |
| List mode | One bounded read of every category, no pages; tabs split it on the client (user Q8) | FD04, D10 | [ui.md](ui.md) → List loading mode |
| Contract compatibility | Five new endpoints, additive | H06 | [api.md](api.md) → Contract changes |
| Test reset | `resetDatabase()` restores the five seed rows and deletes the others | T06 | [data.md](data.md) → Reference check |

## Delta to module-level docs

The `ARC` records step applies each change after the slice merges.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/modules/department/README.md` | Business rules BR18; Non-goals | BR18: add "S8 adds the category settings (category BR1 to BR11)." |
| 2 | `docs/product-context.md` | Domain Vocabulary, row Category | Replace "adds or deactivates categories" with "adds, renames, orders, deactivates, and reactivates categories" |
| 3 | `docs/modules/README.md` | Module table | Add the row `category` |
| 4 | `docs/modules/department/data.md` | Models row `Category`; Delete strategy row `Category` | `sort_order`: "CHECK 1 to 999 and default 1 from S8 (category data.md)". Delete strategy: replace "no change path in S1" with "change paths in S8 (category BR5 to BR7)" |
| 5 | `docs/modules/department/ui.md`, `docs/modules/navigation.md` | Menu; Destinations | Add the IT Admin entry "Pengaturan → Kategori" (`/category`) after "Hari Libur" |
| 6 | `docs/modules/ticket/api.md` | Endpoint `GET /tickets/categories` | Add to the purpose: "The IT Admin changes the rows in S8 (category api.md)" |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; PRD → S8; FRM PG-04 |
| C2 | Actors, permissions, scope | Clear | IT Admin only: FRM-IT-03 §XIV; S1 BR14; S5 BR1. One list for the deployment (S09) |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`; user Q5 to Q7 |
| C4 | Rules and examples | Clear | BR1 to BR11 each have an example (AC1 to AC21). The order range is ASSUMPTION A1 |
| C5 | Data, lifecycle, delete strategy | Clear | Never deleted (S1 `data.md`). Active flag both ways (user Q6). Rename (user Q5). Cap 100 (user Q8) |
| C6 | States and transitions | Clear | Two states, active and inactive, both ways, by the IT Admin. The last active stays (user Q6). A repeat is a no-op (A2) |
| C7 | UX flow and list mode | Clear | One screen, unpaged, all categories (user Q8). `ui.md` comes in `feature-design` |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB6. Last active race (AB4). Open form with a category deactivated meanwhile: S2 422 (weak point 5) |
| C9 | Integrations and background work | N/A | No queue, no storage, no import, no notification |
| C10 | Non-functional, privacy, compliance | Clear | At most 100 rows (user Q8). Activity log (BR11). No personal data |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. New settings contract. S2 options read unchanged. S1 BR18 note (Delta row 1) |
| C12 | Terminology | Clear | "Category (Kategori)" exists in `docs/product-context.md:61`. Delta row 2 widens its text. "Urutan" is a UI label for the order number |
| C13 | Completion signal | Clear | AC1 to AC21 name their test or QA case |

## Clarifications

### Session 2026-12-16

- Q5 (may a category be renamed) → A: option 1. Yes, as FRM-IT-03 §XVII. Old tickets show the new name. The activity log records the change. (user) Applied to BR5, AC8, AC9, weak point 1.
- Q6 (deactivate and reactivate) → A: option 1. A category can be reactivated. The last active category cannot be deactivated. (user) Applied to BR6, BR7, AC13 to AC16, weak point 2.
- Q7 (order in the form) → A: option 1. An order number ("Urutan") in the add and edit dialog, default last. (user) Applied to BR2, BR4, AC3 to AC5, AC10, weak point 3.
- Q8 (list mode of the two settings screens) → A: option 1. No pages. Every category shows, active and inactive. At most 100 categories in total; the 101st add is refused. (user) Applied to BR8, BR9, AC17, AC18, weak point 4.
- ASSUMPTION A1: the order number is a whole number from 1 to 999, equal numbers allowed, ties by name → BR4. [Guessing]
- ASSUMPTION A2: a deactivation of an inactive category, or a reactivation of an active one, answers 200 and changes nothing → AC16. It follows S5 "No-op change" (S5 `SOP decisions`). [Likely]

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary of slice S8 with every ASSUMPTION row. The Ready stop covers this folder and [`../holiday/README.md`](../holiday/README.md). SA wrote `ui.md` (hand-off below).


### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README. Next: `ARC` writes `api.md`, `data.md`, `flow.md`, and `SOP decisions`, and fills the endpoint cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q5 in the edit dialog helper ("Nama baru juga tampil di tiket lama."). Q6 in the row buttons and the 409 toast. Q7 in the Urutan field of both dialogs. Q8 in the list mode and the hidden add button at 100.
- [x] No business rule or term is invented. New UI text only: labels, helper text, toasts, and empty states, written with `docs/DESIGN.md` wording. Assumptions stay ASSUMPTION rows.
- [x] Each AC names its screen or `-` and stays testable. Every AC with a screen appears in an `Elements` row of `ui.md`.
- [x] Every screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Guard "at least one active category" and "at most 100 categories" under parallel writes (AC14, AC17, D14). Neither fits a row CHECK.
2. Decide whether the order range 1 to 999 gets a database CHECK (D13), and what the S1 default `sort_order` 0 becomes.
3. Decide the endpoints for deactivate and reactivate, and the no-op answer (A2).


### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, `Delta to module-level docs`, and this note. The DESIGN review (step 7) and the plan are next.

Approach: keep the S1 table, add write paths with two action endpoints for the active flag, and guard the two set rules with one advisory lock. The S2 options read needs no change.

Answers to the SA questions: 1. flow.md → Set lock. 2. data.md → Models (CHECK 1 to 999, default 1). 3. api.md → Endpoints and shapes (A2 no-op).

Self-review of part B, run on the files at this commit:

- [x] Permission keys (none), delete strategy (status), and contract compatibility (additive) are decided.
- [x] The Consumer rule holds. Every endpoint names its `ui.md` consumer. Every `ui.md` data name has a source in `api.md`.
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist passes.
- [x] L137: the only `sort_order` writer is the S1 seed. `resetDatabase()` is named in `data.md`.
- [x] L062: no per-AC test list and no lock step list.

Open items for the plan: a parallel test for the two set rules; the reset of the seed rows in `resetDatabase()`.

## Open questions

None. Q5 to Q8 are answered. A1 and A2 are shown at the Ready stop.
