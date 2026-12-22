# Ticket summary: menu counters and dashboard counts

Status: implemented ([plan](../../../plans/2026-12-16-ticket-dashboard.md), approved 2026-12-16; BE merged in PR #113, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/modules/application/ticket/summary/`, contract `packages/shared/src/ticket/summary/`, frontend `apps/web/src/features/ticket/summary/` and the sidebar in `apps/web/src/components/layout/`
Base path: `/api/app/tickets` (`/counters`, `/dashboard/status-counts`, `/dashboard/priority-counts`, `/dashboard/category-counts`, `/dashboard/resolution-time`); web route `/ticket/dashboard` (S12)
Decision record: [ADR 0022](../../../architecture/0022-menu-counters-and-resolution-time.md)
Plans: [2026-12-16-ticket-dashboard](../../../plans/2026-12-16-ticket-dashboard.md)
Slice: S7 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-dashboard`](https://github.com/mandalikaitdeveloper/ticketing/milestone/7), issues #33 to #37 and #86)

Rule IDs in this file (BR, AC, AB, A, Q, D) belong to this feature folder. A reference to another slice names it: "S5 BR3", "S12 BR1". The IT Staff accounts of the FRM test data are named S1 and S2. The text says "Staf S1" to tell them from the slices.

Why the folder is `summary` and not `dashboard`: slice S12 owns `docs/modules/ticket/dashboard/` on its own branch. Two parallel branches that write one folder conflict. The `ARC` records step may merge the two folders later (`Delta to module-level docs`).

## Purpose

Each person sees in the menu how many tickets wait for an action from that person (F-22). The IT Admin sees on the page "Dasbor IT" how many tickets exist per status, per priority, and per category, and how long IT takes to resolve a ticket (F-25).

## Problem and impact

- **Problem.** Before the bell of S9, a person finds work only by opening each list (FRM-IT-03 §XXV: "Selama lonceng belum ada, ... menampilkan jumlah"; SA draft F-22: "pengganti lonceng di V1"). The IT Admin has no counts of the tickets and no resolution time (FRM-IT-03 §XVII "Pertahankan kartu yang ada"; SA draft §2.1, row Manajemen: "Tidak ada data kinerja IT").
- **Who has it.** The Requester, the IT Staff, and the IT Admin (counters). The IT Admin (dashboard counts).
- **Outcome.**
  1. The menu entries "Tiket Saya", "Antrean Saya", and "Penugasan Tiket" show the count of tickets that wait for the viewer.
  2. The page "Dasbor IT" shows the ticket counts per status, per priority, and per category, and the average resolution time.
- **Success signal.** QA cases DB-01 ("Hitung manual tiket per status, prioritas, dan kategori → Sama dengan dasbor", W, V1), DB-02 ("Hitung manual rata-rata waktu selesai → Sama dengan dasbor", W, V1), and the S7 part of DB-04 ("Buka dasbor sebagai P1 dan S1 → Akses ditolak", W) pass. KPI-05 of the SA draft becomes visible.
- **Non-goals.** The cards Lewat Target, Beban Kerja Staf, and Rata-rata Respons Pertama (F-26, S12). The bell (F-23, S9). Counts on the tabs of a list (Q7). A period filter or a date range on the dashboard (Q3). An export (SA draft §3: "Ekspor laporan" is out of scope). A "seen" state for a counter (Q9). A per-staff resolution time. Any write action. The page `/`: it goes to the home page of the keys ([department/ui.md](../../department/ui.md) → Screen flow), and S7 does not change it. Organization isolation between deployments (open decision S09).
- **Affected modules and data.** Reads only. The ticket data of S2 (`status`, `requester_id`, `category_id`), S5 (`assignee_id`, `priority`, the `assigned` history row), S6 (`resolved_at`, `close_allowed_at`, the history rows `info_requested` and `answered`), and S8 (`categories.is_active`, `sort_order`). The sidebar of `apps/web` gets a counter on three entries. The page "Dasbor IT" of S12 gets four S7 cards. The `@ticketing/shared` contract grows by the counter answer and the dashboard answers.

## Decided before S7 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 Q11, ADR 0012 | No approval step. Access comes only from the keys at each request. The FRM entry "Persetujuan" and its count do not exist. |
| S1 BR2, BR14 (history, replaced by rbac BR1, BR7, BR8, 2026-12-17) | No key order and no special rights of an `is_system` account exist. Each counter follows one read key; a person with several keys gets the union. |
| S2 ui.md → Menu | "Tiket Saya" shows to a holder of `ticket:read-own`. |
| S5 ui.md → Menu | "Penugasan Tiket" shows to a holder of `ticket:read-all`, including an `is_system` account (non-actor key). |
| S5 BR3 | The view "Belum Ditugaskan" holds the tickets with the status `new` and no assignee. |
| S6 BR1, BR31, ADR 0016 decision 1 | "Antrean Saya" shows to a holder of `ticket:read-assigned`, also a holder of the IT Admin keys. `ticket:read-assigned` is an actor key, so the `is_system` bypass does not give it (rbac BR8; history: `holdsItStaffKey`, replaced). |
| S6 BR21, data.md | A `resolved` ticket can close from `close_allowed_at` (5 working days after the resolve). `resolved_at` is the time of the latest resolve and is cleared at "Masih bermasalah". |
| S6 BR13, BR14, flow.md → History rows | A waiting period starts at the `info_requested` history row and ends at the `answered` history row. |
| S2 BR18 | Times are stored in UTC and shown in Asia/Jakarta. |
| S2 BR31 | Only the global rate limiter applies. |
| S9 Q7 | The S7 menu counters stay after the bell of S9. |
| S12 BR1, BR2, Q2, plan N11 | The page "Dasbor IT" (`/ticket/dashboard`) is for the IT Admin. S7 adds its cards to it. The slice that builds first creates the page, and the other adds its blocks. |
| S12 ADR 0020 decisions 1, 2, 4, 5 | Dashboard numbers are computed at the read. One endpoint per card. The server owns the clock (`generated_at`). The first assignment is the earliest `assigned` history row. |

## Actors and permissions

Keys come from the registry (rbac, ADR 0023). No role exists. Status: implemented (rbac, 2026-12-17).

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of `ticket:read-own` | See the counter of "Tiket Saya" | `ticket:read-own` | own tickets (`requester_id`) | implemented (rbac) |
| Holder of `ticket:read-assigned` | See the counter of "Antrean Saya" | `ticket:read-assigned` | own assigned tickets (`assignee_id`) | implemented (rbac) |
| Holder of `ticket:read-all` and `dashboard:read` | See the counter of "Penugasan Tiket"; read the four S7 cards on "Dasbor IT" | `ticket:read-all`, `dashboard:read` | all tickets | implemented (rbac) |
| `is_system` account | Passes the non-actor keys: the "Penugasan Tiket" counter and the cards. No "Tiket Saya" or "Antrean Saya" counter (actor keys, rbac BR8) | none (bypass of non-actor keys) | all tickets | implemented (rbac) |
| IT Staff, Requester | No dashboard card. 403 (DB-04) | – | none | implemented |

## Scope

In scope:
- One counter on each of the menu entries "Tiket Saya", "Antrean Saya", and "Penugasan Tiket" (F-22; Q1, Q2, Q5).
- Four cards on "Dasbor IT", above the S12 cards: Jumlah per Status, Jumlah per Prioritas, Jumlah per Kategori, Rata-rata Waktu Selesai (F-25; DB-01, DB-02; Q3, Q4, Q8, Q10).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: this worktree has no `.codegraph/`. The findings come from file reads of this worktree at `93eee44` (the S8 contract on top of S1, S2, S3, S5, S9) and of the S6 and S12 worktrees. [Certain]

- Exists: `TICKET_STATUS` has 7 values and `TICKET_PRIORITY` has 3 (`packages/shared/src/enums.ts:8,12`). `Ticket.priority` is nullable (`apps/api/prisma/schema.prisma:278`). `TICKET_OPEN_STATUSES` holds `new`, `in_progress`, `waiting_requester` (`packages/shared/src/enums.ts:10`).
- Exists: `Category` has `is_active` and `sort_order` (`apps/api/prisma/schema.prisma:172-183`). `Ticket.category_id` is required (`schema.prisma:272`).
- Exists: indexes `tickets (assignee_id, status)`, `(status, number)`, `(category_id)`, `(requester_id, updated_at, number)`, `(status, target_at)` (`schema.prisma:296-301`). The counters can read through the first two and the requester index. [Likely]
- Exists: the sidebar gates an item by `perm` (`apps/web/src/components/layout/sidebar.config.ts`). The sidebar has no count element yet. [Certain]
- Exists: the global limiter allows 100 requests per 15 seconds per client in production (`apps/api/src/app.ts:80-84`). A counter read every 60 seconds and the S9 bell poll every 60 seconds use 2 of them per minute. [Certain]
- Exists: the page `/` is the S1 greeting (`apps/web/src/app/(application)/index.tsx`). It shows no ticket data. [Certain]
- Affected: S6 was not locked at discovery. It locked at `a215e97` (`origin/feature/s6-integration` `44a5e5d`) during the design; the lock holds the facts below (`flow.md` → Contract lock check). Its approved design (worktree `ticket-work-close` at `51f90dd`) adds `resolved_at`, `close_allowed_at`, `waiting_since`, `first_responded_at` and the history types `info_requested`, `answered`, `resolved`, `reopened`, `closed` (`docs/modules/ticket/work/data.md` → Models, flow.md → History rows). S7 needs `resolved_at`, `close_allowed_at`, and the two history types. ADR 0016 → Consequences: "S7 can count the 'Perlu tanggapan' and 'Perlu ditutup' numbers with the same helper and the same statuses." [Certain]
- Affected: S12 is planned, not locked (worktree `ticket-dashboard-cards` at `2e60393`). It owns `/ticket/dashboard`, the page component, the menu entry "Dasbor IT", and the API base `/api/app/tickets/dashboard` (S12 api.md, plan N11). [Certain]
- Affected: the FRM mockup file `dashboard.js` ("kartu yang ada") is not in the repo and not in the FRM text. The content of the existing cards comes only from DB-01 and DB-02. [Certain]
- Affected: the PRD row "Dashboard: greeting screen (V1 keeps the existing dashboard ...)" reads F-25 as the greeting page. DB-01 and DB-02 need counts and an average. The row needs a fix (Delta row 1). [Certain]
- Not found: any counter, any aggregate read of tickets, any resolution-time read. [Certain]

### Practice

- Practice: a navigation badge shows a count only when the count is above 0, and shows "99+" above 99. HMRC design patterns, Notification badge, <https://design.tax.service.gov.uk/hmrc-design-patterns/notification-badge>; eBay Playbook, Badge, <https://playbook.ebay.com/design-system/components/badge> (search results only, 2026-12-16). S9 BR11 uses the same rule for the bell. [Likely]
- Practice: a resolution-time metric pauses while the ticket waits for the customer. Atlassian, Setting up SLAs (Jira Service Management Data Center 4.19), <https://confluence.atlassian.com/servicemanagementserver0419/setting-up-slas-1087529825.html> (search result only, 2026-12-16): the clock pauses on the status "Waiting for customer". SA draft KPI-05 states the same rule. [Likely]
- Practice: each status table of FRM-IT-03 §VI and SA draft §6.3 names who must act: Baru → IT Admin, then the assigned staff; Diproses → IT Staff; Menunggu pemohon → Requester; Selesai → IT Staff or IT Admin. Source of Q1, Q2, Q5. [Certain]
- Practice: an answer holds only the properties that its consumer needs. OWASP API3:2023, as cited in S12. Basis of BR8, BR17. [Likely]
- Practice: a function for administrators needs its own key check with default deny. OWASP API5:2023, as cited in S5 and S12. Basis of BR9. [Certain]

### Recommendation

1. Compute every counter and every count at the read (S12 ADR 0020 decision 1). Store nothing.
2. Derive the scope of each counter from the session only. Take no person parameter.
3. Reuse the S6 statuses and columns and the S12 first-assignment rule. Define no second meaning.
4. Keep S7 one slice: 19 rules, five small reads, one index migration (ADR 0022). [Likely]

### Weak points of the request

1. **S7 depends on S6.** The counters read `resolved` and `close_allowed_at`; the average reads `resolved_at` and the waiting history. The S7 lock must follow the S6 lock. S6 locked at `a215e97` during the design and holds these facts (`flow.md` → Contract lock check, items 1 and 2). A later change of the S6 contract reopens the S7 design before the S7 lock. Evidence: Codebase findings → Affected.
2. **The content of "the existing dashboard" is inferred.** The mockup is not available. The four cards come from DB-01 and DB-02 only. If the process owner expects other cards, QA DB-01 and DB-02 still pass, but the owner is not satisfied. Evidence: Codebase findings → Affected.
3. **The page is shared with S12.** S7 is V1 and S12 is V2. If V1 ships before S12 merges, "Dasbor IT" holds only the S7 cards, and S7 creates the page and the menu entry (S12 plan N11). Evidence: PRD → Delivery slices.
4. **The "Tiket Saya" counter does not drop after the Requester reads the solution.** A `resolved` ticket counts until IT closes it, at least 5 working days (Q9, S6 BR21). The Requester can learn to ignore the number. The user accepted this (Q9).
5. **The waiting time can be gamed.** An IT Staff can send a question (T9) to pause the clock of the average. The question shows in the thread and the history (S6 BR15, BR27), so the IT Admin can see it (AB6). [Likely]
6. **A priority change moves a ticket between the priority rows of the average.** The average uses the priority at the read (A3). The S10 priority drop moves a ticket to a lower row. [Likely]
7. **All-time counts grow forever.** The counts read every ticket with no period (Q3). A service desk table stays small, and the counts read indexes or one scan. `feature-design` runs one `EXPLAIN` per read. [Likely]

Conflicts with S1, S2, S5, S6, S9, or S12 decisions: none found.

## Deviation from FRM-IT-03

| FRM-IT-03 text | Mark | S7 rule |
|---|---|---|
| §XVI "Persetujuan tampil ... lengkap dengan jumlah yang menunggu" | none | No approval step (S1 Q11), so no approval counter |
| §XIV `GET /api/dashboard` | none | One read per card (S12 ADR 0020 decision 2). `feature-design` names the routes |

## Business rules

Status `draft` means the rule rests on the FRM or on a decision. Status `assumption (An)` means it rests on an ASSUMPTION row of `Clarifications`. Status `clear` means the user or a source decided it.

### Menu counters (F-22)

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Three menu entries show a counter: "Tiket Saya", "Antrean Saya", and "Penugasan Tiket". A counter shows only with its entry, to the persons who see that entry (S2, S5, S6 menu rules). No other entry and no list tab shows a counter. | F-22; user Q7; S2, S5, S6 ui.md → Menu | web | clear |
| BR2 | The counter of "Tiket Saya" is the count of the tickets of the viewer (the viewer is the Requester) with the status `waiting_requester` or `resolved`. | user Q5, Q9; SA draft §6.3; S6 BR29 | service | clear |
| BR3 | The counter of "Antrean Saya" is the count of the tickets whose assignee is the viewer and whose status is `new` or `in_progress`, plus the tickets whose assignee is the viewer, whose status is `resolved`, and whose close is allowed now (`close_allowed_at` at or before now). | user Q1; SA draft §6.3; S6 BR21 | service | clear |
| BR4 | The counter of "Penugasan Tiket" is the count of all tickets with the status `new` and no assignee. | user Q2; S5 BR3; SA draft §6.3, KPI-06 | service | clear |
| BR5 | A counter of 0 does not show. A counter from 1 to 99 shows the number. A counter above 99 shows "99+". | HMRC, eBay (Practice); S9 BR11 | web | implemented |
| BR6 | The counters load when a page opens, when the browser window gets the focus, and every 60 seconds while the tab is visible. | user Q6; FRM-IT-03 NF-08 (60 seconds for notifications); S9 ui.md → Count badge | web | clear |
| BR7 | Each counter counts only in the scope of its entry and is computed from the current data at the read. The scope comes from the session, never from a request parameter. | S05; S12 ADR 0020 decision 1; OWASP API1 | service | implemented |
| BR8 | The counter answer holds a number only for the entries that the viewer sees. Every other counter is empty (null). A Requester never receives the count of "Penugasan Tiket" or "Antrean Saya". | OWASP API3:2023; BR1 | service + shared schema | implemented |

### Dashboard counts (F-25)

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR9 | The S7 cards and their data need `dashboard:read`. An `is_system` account passes (non-actor key). A person without `dashboard:read` gets 403, whatever other keys the person holds (rbac, 2026-12-17). | FRM-IT-03 §XVI, DB-04; S12 BR1; OWASP API5 | guard + web | implemented |
| BR10 | "Dasbor IT" shows four S7 cards above the S12 cards, in this order: Jumlah per Status, Jumlah per Prioritas, Jumlah per Kategori, Rata-rata Waktu Selesai. Without S12 the page shows only the S7 cards. | user Q8; FRM-IT-03 §XVII ("Pertahankan kartu yang ada, lalu tambahkan"); S12 plan N11 | web | superseded by [dashboard BR16](../dashboard/README.md#business-rules) (2026-12-22): the overall average moves to the KPI row, and the four cards become charts in band 3 |
| BR11 | The card Jumlah per Status counts every ticket, with no period. It has one row for each of the 7 statuses, a row with 0 included, and the total. The rows add up to the total. | user Q3; FRM-IT-03 DB-01 | service + web | clear |
| BR12 | The card Jumlah per Prioritas counts every ticket, with no period. It has the rows Tinggi, Sedang, Rendah, and Belum Ditetapkan (no priority), a row with 0 included. The rows add up to the total of BR11. | user Q3; FRM-IT-03 DB-01; SA draft BR-05 | service + web | clear |
| BR13 | The card Jumlah per Kategori counts every ticket by its current category, with no period. It has one row for each category that has at least one ticket, and one row for each active category with 0. An inactive category shows the mark "Nonaktif". The rows add up to the total of BR11. | user Q3, Q10; FRM-IT-03 DB-01; S8 category settings | service + web | clear |
| BR14 | The card Rata-rata Waktu Selesai reads the tickets whose `resolved_at` is in the last 30 days, the start included. The status is `resolved` or `closed`. A ticket with no `resolved_at` (in work, reopened, or closed without a resolve) is not in it. | user Q4; SA draft KPI-05; S6 data.md | service | clear |
| BR15 | The resolution time of one ticket is `resolved_at` minus the time of its first assignment, minus the sum of its waiting periods before `resolved_at`. A waiting period runs from an `info_requested` history row to the next `answered` history row. The time is in calendar time. A value below 0 counts as 0. | user Q4; SA draft KPI-05; S6 BR13; S12 ADR 0020 decision 5; A1, A2 | service | clear (A1, A2) |
| BR16 | The card shows the average of BR15 over all tickets of BR14, and one average per priority (Tinggi, Sedang, Rendah) by the priority of the ticket at the read. Each average shows its ticket count. An average without tickets shows "Belum ada data", not 0. Each average is in whole minutes, rounded half up. | user Q4; S12 BR8 (format, empty state); A3 | service + web | clear (A3) |
| BR17 | The answers hold only counts, averages, names of categories, and the data time. They hold no person, no ticket title, and no requester. | OWASP API3:2023 | shared schema + service | implemented |
| BR18 | The S7 cards load when the page opens, when the browser window gets the focus, and on "Muat Ulang". Each card shows the time of its data in Asia/Jakarta. Each card loads and fails on its own. | S12 BR11, A4; S2 BR18 | web | implemented |
| BR19 | The S7 cards read only. They change no ticket and write no history row and no activity log row. | FRM-IT-03 §XVII; scope | route (GET only) | implemented |

## Acceptance criteria

### Fixture C (counters and counts)

"Now" for the counter examples: Monday 18 Jan 2027 10:00 Asia/Jakarta. Persons: Rina and Dani (Requester), Staf S1 and Staf S2 (IT Staff), A1 (IT Admin), A2 (IT Admin with the IT Staff key), Z (`is_system`, no Ticketing key), Eka (Requester keys and IT Staff keys). Categories: Akun dan akses, Aplikasi, Jaringan, Perangkat kerja, Lainnya, Email (active, no ticket), Printer lama (inactive), Faks (inactive, no ticket).

| Ticket | Requester | Status | Assignee | Priority | Category | `close_allowed_at` (Asia/Jakarta) |
|---|---|---|---|---|---|---|
| TKT-1 | Rina | `new` | – | – | Jaringan | – |
| TKT-2 | Dani | `new` | – | – | Aplikasi | – |
| TKT-3 | Rina | `new` | Staf S1 | high | Jaringan | – |
| TKT-4 | Rina | `in_progress` | Staf S1 | medium | Aplikasi | – |
| TKT-5 | Rina | `waiting_requester` | Staf S1 | low | Perangkat kerja | – |
| TKT-6 | Rina | `resolved` | Staf S1 | high | Jaringan | Fri 15 Jan 2027 10:00 |
| TKT-7 | Dani | `resolved` | Staf S1 | medium | Aplikasi | Mon 25 Jan 2027 10:00 |
| TKT-8 | Rina | `closed` | Staf S1 | low | Akun dan akses | Mon 11 Jan 2027 10:00 |
| TKT-9 | Dani | `in_progress` | Staf S2 | high | Aplikasi | – |
| TKT-10 | Rina | `cancelled` | – | – | Lainnya | – |
| TKT-11 | Dani | `rejected` | – | – | Jaringan | – |
| TKT-12 | Dani | `in_progress` | A2 | medium | Printer lama | – |

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR2 | Given fixture C, when Rina loads her counters, then "Tiket Saya" shows 2 (TKT-5, TKT-6). TKT-1, TKT-3, TKT-4, TKT-8, and TKT-10 do not count | sidebar | service test + QA black box |
| AC2 | BR2 | Given fixture C, when Dani loads his counters, then "Tiket Saya" shows 1 (TKT-7). TKT-2, TKT-9, TKT-11, and TKT-12 do not count | sidebar | service test |
| AC3 | BR3 | Given fixture C, when Staf S1 loads the counters, then "Antrean Saya" shows 3 (TKT-3, TKT-4, TKT-6). TKT-5 (`waiting_requester`), TKT-7 (close not allowed yet), and TKT-8 (`closed`) do not count | sidebar | service test + QA black box |
| AC4 | BR3 | Given fixture C, when Staf S1 loads the counters at Mon 25 Jan 2027 10:00, then TKT-7 counts and "Antrean Saya" shows 4. At Mon 25 Jan 2027 09:59 it shows 3 | sidebar | service test |
| AC5 | BR3, BR7 | Given fixture C, when Staf S2 loads the counters, then "Antrean Saya" shows 1 (TKT-9). No ticket of Staf S1 counts | sidebar | service test |
| AC6 | BR4 | Given fixture C, when A1 loads the counters, then "Penugasan Tiket" shows 2 (TKT-1, TKT-2). TKT-3 (assigned), TKT-10 (`cancelled`), and TKT-11 (`rejected`) do not count | sidebar | service test + QA black box |
| AC7 | BR1, BR3, BR4 | Given fixture C, when A2 loads the counters, then "Penugasan Tiket" shows 2 and "Antrean Saya" shows 1 (TKT-12). A2 has no "Tiket Saya" counter | sidebar | service test |
| AC8 | BR1, BR8 | Given fixture C, when Z (`is_system`) loads the counters, then only "Penugasan Tiket" has a number (2). The "Antrean Saya" and "Tiket Saya" counters are null | sidebar | route test |
| AC9 | BR8 | Given fixture C, when Rina reads the raw counter answer, then only the "Tiket Saya" counter has a number; the other two are null. When Eka reads it, then "Tiket Saya" and "Antrean Saya" have a number (0 each) and "Penugasan Tiket" is null: Eka holds `ticket:read-own` and `ticket:read-assigned`, and each counter follows its own read key (rbac BR3) | - | route test (exact keys) |
| AC10 | BR5 | Given a counter of 0, 1, 99, and 100, when the sidebar shows it, then 0 shows nothing, 1 shows "1", 99 shows "99", and 100 shows "99+" | sidebar | UI test |
| AC11 | BR6 | Given fixture C, Rina has "Tiket Saya" 2 and Staf S1 asks for information on TKT-4, when 60 seconds pass with the tab visible, then Rina's counter shows 3 without a page change. The counter of Staf S1 shows 2 after its next load | sidebar | UI test (fake timer) + QA black box |
| AC12 | BR6 | Given the tab is hidden, when 60 seconds pass, then no counter request goes out. When the tab is visible again, then one request goes out at once | sidebar | UI test (fake timer) |
| AC13 | BR7 | Given any counter request with a parameter (`person_id`, `scope`), when it is sent, then the answer is 422 and no count is read | - | route test |
| AC14 | BR11 | Given fixture C, when A1 reads Jumlah per Status, then the rows are Baru 3, Diproses 3, Menunggu Pemohon 1, Selesai 2, Ditutup 1, Ditolak 1, Dibatalkan 1, and the total is 12 | `/ticket/dashboard` | service test + QA black box (DB-01) |
| AC15 | BR11 | Given no ticket exists, when A1 reads Jumlah per Status, then all 7 rows show 0 and the total is 0 | `/ticket/dashboard` | service test |
| AC16 | BR12 | Given fixture C, when A1 reads Jumlah per Prioritas, then the rows are Tinggi 3, Sedang 3, Rendah 2, Belum Ditetapkan 4, and they add up to 12 | `/ticket/dashboard` | service test + QA black box (DB-01) |
| AC17 | BR13 | Given fixture C, when A1 reads Jumlah per Kategori, then the rows are Jaringan 4, Aplikasi 4, Perangkat kerja 1, Akun dan akses 1, Lainnya 1, Printer lama 1 with the mark "Nonaktif", and Email 0. Faks does not show. The rows add up to 12 | `/ticket/dashboard` | service test + QA black box (DB-01) |
| AC18 | BR9 | Given Rina, Staf S1, and Eka, when each opens `/ticket/dashboard` or calls an S7 card API, then the route guard redirects to `/`, which opens the home page of the keys of the person (for example the IT Staff queue), and the API answers 403 (DB-04). History: the screen showed "Akses Ditolak" before 2026-12-18, E2E report E1 (rbac `ui.md` → States) | `/ticket/dashboard` | route test + QA black box |
| AC19 | BR9 | Given Z (`is_system`, no Ticketing key), when Z calls the S7 card APIs, then each answers 200 | - | route test |
| AC20 | BR10 | Given A1 opens "Dasbor IT" with S12 merged, when the page shows, then the four S7 cards come first in the order of BR10, then the S12 cards. Without S12 the page shows only the four S7 cards and no empty place | `/ticket/dashboard` | UI test + visual |
| AC21 | BR17 | Given any S7 card answer, when it is read, then it holds no person, no ticket title, no requester, and no email | - | route test (exact keys) |
| AC22 | BR18 | Given the page is open, when A1 presses "Muat Ulang", then the S7 cards load again and each data time changes. When one S7 card API fails, then that card shows its error and the other cards keep their data | `/ticket/dashboard` | UI test |
| AC23 | BR19 | Given A1 uses the page, when the S7 cards load, then the page sends only GET requests and no history row and no activity log row appear | `/ticket/dashboard` | route test |

### Fixture R (resolution time)

"Now": Wednesday 10 Feb 2027 10:00 Asia/Jakarta. Times are Asia/Jakarta. "Assigned" is the first `assigned` history row.

| Ticket | Priority | Status | Assigned | Waiting periods | `resolved_at` | Minutes (BR15) |
|---|---|---|---|---|---|---|
| R1 | high | `resolved` | Mon 1 Feb 08:00 | none | Mon 1 Feb 12:00 | 240 |
| R2 | medium | `closed` | Tue 2 Feb 09:00 | Tue 2 Feb 10:00 to Wed 3 Feb 10:00 (1440) | Wed 3 Feb 15:00 | 1800 − 1440 = 360 |
| R3 | medium | `resolved` | Thu 4 Feb 08:00 | none | Thu 4 Feb 11:00 | 180 |

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC24 | BR14, BR15, BR16 | Given fixture R, when A1 reads Rata-rata Waktu Selesai, then the total shows "4 jam 20 menit" from 3 tickets ((240 + 360 + 180) / 3 = 260 minutes). Tinggi shows "4 jam" from 1 ticket. Sedang shows "4 jam 30 menit" from 2 tickets ((360 + 180) / 2 = 270). Rendah shows "Belum ada data" | `/ticket/dashboard` | service test + QA black box (DB-02) |
| AC25 | BR15 | Given ticket R4 assigned Mon 1 Feb 08:00 with two waiting periods, 09:00 to 10:00 (60) and 11:00 to 13:00 (120), and resolved Mon 1 Feb 14:00, when the card holds only R4, then it shows "3 jam" from 1 ticket (360 − 180 = 180) | `/ticket/dashboard` | service test |
| AC26 | BR15 | Given ticket R5 first assigned Mon 1 Feb 08:00 to Staf S1, reassigned at 09:00 to Staf S2, and resolved at 10:00, when the card holds only R5, then it shows "2 jam" (from the first assignment) | `/ticket/dashboard` | service test |
| AC27 | BR14, BR15 | Given ticket R6 assigned Mon 1 Feb 08:00, resolved 10:00, reopened 12:00, and resolved again 13:00, when the card holds only R6, then it shows "5 jam" (300 minutes, the latest `resolved_at`, A2) | `/ticket/dashboard` | service test |
| AC28 | BR14 | Given now 10 Feb 2027 10:00, when a `resolved_at` is 11 Jan 2027 10:00 (exactly 30 days before), then the ticket counts. When it is 11 Jan 2027 09:59, then it does not count | `/ticket/dashboard` | service test |
| AC29 | BR14 | Given a ticket reopened and now `in_progress`, a ticket `closed` without `resolved_at`, and a `rejected` ticket, when the card is read, then none of them is in an average or a count | `/ticket/dashboard` | service test |
| AC30 | BR16 | Given two tickets of 61 and 62 minutes, when the card holds only them, then the total shows "1 jam 2 menit" (61.5 rounded half up to 62) | `/ticket/dashboard` | service test |
| AC31 | BR16 | Given no ticket with `resolved_at` in the last 30 days, when the card is read, then the total and each priority show "Belum ada data", not 0 | `/ticket/dashboard` | UI test |
| AC32 | BR16 | Given R3 (`medium`, 180 minutes) and the IT Admin changes its priority to `low` before the read, when the card is read, then R3 counts under Rendah, not Sedang (A3) | `/ticket/dashboard` | service test |

QA scope: report needed: black box AC1 to AC32 (DB-01, DB-02, the S7 part of DB-04), white box BR1 to BR19. `feature-plan` copies this line into `Execution Context`.

## Abuse cases

Permissions, counts of other persons' work, and a metric that can be gamed are in scope. Each row becomes one test or one QA case.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Wrong keys on the cards | A holder of the Requester keys, a holder of the IT Staff keys, or a person with both calls an S7 card API | 403 for each. The key check runs before any read | BR9 | route test | implemented |
| AB2 | Counter scope tampering | A caller adds `person_id`, `assignee_id`, `requester_id`, or `scope` to the counter request | 422. The scope comes from the session only | BR7 | route test | implemented |
| AB3 | Queue size leak | A Requester reads the raw counter answer to learn the size of the unassigned queue or of a staff queue | Only the own "Tiket Saya" counter has a number; the others are null | BR8 | route test (exact keys) | implemented |
| AB4 | Expensive polling | Many open tabs poll the counters, or a script calls the counter API many times a second | The global limiter answers 429. Each read is a fixed set of counts. A hidden tab sends no poll | BR6; S2 BR31 | route test + UI test | implemented |
| AB5 | Excess data on the cards | The client reads the raw card answers for persons, titles, or requesters | None of them is in the answers | BR17 | route test (exact keys) | implemented |
| AB6 | Gamed resolution time | An IT Staff sends a question (T9) only to pause the clock | The waiting time is subtracted as KPI-05 says. The question shows in the thread and the history with its sender (S6 BR15, BR27) | BR15 | QA black box | implemented |
| AB7 | Old number taken as current | A page or a counter stays open for hours | Counters reload every 60 seconds while visible. Cards show the data time and reload on focus | BR6, BR18 | UI test | implemented |
| AB8 | Stored script | A category name holds HTML or script | The card shows it as text | BR13; S2 BR10 | UI test | implemented |
| AB9 | Lost key | An IT Staff loses the IT Staff key in ERP and logs in again | The entry "Antrean Saya" and its counter disappear at the next session refresh; the counter answer no longer holds it | BR1, BR8; S1 BR2 | route test | implemented |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; F-22, F-25; FRM-IT-03 §XVII, §XXV; DB-01, DB-02 |
| C2 | Actors, permissions, scope | Clear | Menu rules of S2, S5, S6; IT Admin for the cards (DB-04, S12 BR1). No organization scope (S09) |
| C3 | Scope and non-goals | Clear | user Q3, Q7, Q8, Q9; S12 owns F-26; S9 owns the bell |
| C4 | Rules and examples | Clear | BR1 to BR19 each have an example (AC1 to AC32), negative cases included |
| C5 | Data, lifecycle, delete strategy | Clear | Reads only. No stored counter, flag, or snapshot. No delete |
| C6 | States and transitions | N/A | S7 changes no status. It reads the statuses of S2, S5, S6 |
| C7 | UX flow and list mode | Clear | Counters in the sidebar (BR1, BR5, BR6). Four cards above S12 (Q8). No list with paging: fixed rows per card |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB9. Boundaries: `close_allowed_at` equal to now (AC4), 30 days (AC28), rounding (AC30), empty (AC15, AC31) |
| C9 | Integrations and background work | N/A | No queue, no job, no storage, no notification |
| C10 | Non-functional, privacy, compliance | Clear | Global limiter (S2 BR31, `app.ts:80-84`). Minimal answers (BR8, BR17) |
| C11 | Impact on modules and the contract | Clear | Additive contract. Depends on the S6 lock (weak point 1). Shares the page with S12 (BR10) |
| C12 | Terminology | Clear | FRM-IT-03 terms: "Tiket saya", "Antrean saya", "Penugasan tiket", "Dasbor IT", "waktu selesai". Delta row 2 adds "menu counter" and "resolution time" to the vocabulary |
| C13 | Completion signal | Clear | AC1 to AC32 name their test or QA case; DB-01, DB-02, DB-04 |

## Clarifications

### Session 2026-12-16

Round 1 (user, AskUserQuestion):

- Q1 (what the counter of "Antrean Saya" counts) → A: the tickets where the staff must act: own `new` and `in_progress`, plus own `resolved` whose close is allowed. `waiting_requester` does not count. (user) Applied to BR3, AC3 to AC5.
- Q2 (what the counter of "Penugasan Tiket" counts) → A: "Belum ditugaskan" only: `new` with no assignee. (user) Applied to BR4, AC6.
- Q3 (which tickets the dashboard counts per status, priority, and category) → A: every ticket, no period. No priority shows as "Belum Ditetapkan". (user) Applied to BR11, BR12, BR13, Non-goals.
- Q4 (how the average resolution time is computed) → A: KPI-05: from the first assignment to the resolve, minus the waiting time; one total and one per priority; tickets resolved in the last 30 days. (user) Applied to BR14 to BR16.

Round 2 (user, AskUserQuestion):

- Q5 (what the counter of "Tiket Saya" counts) → A: `waiting_requester` and `resolved`, so the Requester checks the solution. (user) Applied to BR2, AC1, AC2.
- Q6 (when the counters load) → A: on a page change, on the window focus, and every 60 seconds while the tab is visible, as the S9 bell. (user) Applied to BR6, AC11, AC12.
- Q7 (counts on the list tabs too) → A: no, the menu only. S5 and S6 screens do not change. (user) Applied to BR1, Non-goals.
- Q8 (where the S7 cards go on "Dasbor IT") → A: above the S12 cards. (user) Applied to BR10, AC20.

Round 3 (user, AskUserQuestion):

- Q9 (does a `resolved` ticket count in "Tiket Saya" for the whole grace period) → A: yes, until it is closed. No "seen" state. (user) Applied to BR2, weak point 4, Non-goals.
- Q10 (which categories the per-category card shows) → A: each category with at least one ticket (an inactive one with the mark "Nonaktif"), and each active category with 0. (user) Applied to BR13, AC17.

Design choices (asked by the design session, 2026-12-16, AskUserQuestion with previews):

- D1 (the counter look, also on the collapsed sidebar) → A: a badge at the right end of the entry; on the collapsed sidebar a small number badge on the icon corner. (user) Applied to `ui.md` → Sidebar counters.
- D2 (the content of the three count cards) → A: one row per item with the label, the number, and a thin bar in proportion to the total. (user) Applied to `ui.md` → Dasbor IT.
- D3 (the layout of the four S7 cards) → A: four equal columns on a wide screen, two by two on a medium screen, stacked on a phone. (user) Applied to `ui.md` → Dasbor IT.

ASSUMPTION rows (the Ready stop and the start bundle show them):

- ASSUMPTION A1 (calendar time): the resolution time and the waiting periods are in calendar time, not working hours. Source: S5 Q2 (the target is in calendar hours), S12 A1; FRM-IT-03 issue 4 (work hours) is open. [Likely] Applied to BR15.
- ASSUMPTION A2 (reopened ticket): a reopened and resolved-again ticket uses the latest `resolved_at`. The time in `resolved` before the reopen counts as IT time; only the waiting periods are subtracted. Source: KPI-05 subtracts only "waktu Menunggu pemohon"; S6 data.md (`resolved_at` is the latest resolve). [Guessing] Applied to BR15, AC27.
- ASSUMPTION A3 (priority row): the average per priority uses the priority of the ticket at the read, not at the resolve. Source: no history read for the priority; S12 counts by the current assignee (S12 weak point 6). [Guessing] Applied to BR16, AC32.
- ASSUMPTION A4 (card order and names): the four card names and their order (BR10) follow the DB-01 wording and the order of the words in it. Source: FRM-IT-03 DB-01, DB-02; [Guessing] for the names. Applied to BR10.

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | None: S7 adds no data. The read models keep theirs (S2, S8) | D11 | [data.md](data.md) → Delete strategy |
| Ownership scope | Counters: the session scope of each entry. Cards: the holder of `ticketing:dashboard:read` reads all tickets. No department or tenant condition | S05, S09 | [flow.md](flow.md) → Counter scope |
| Route gates | Counter gate `requireAnyPerm` of `ticketing:ticket:read-own`, `ticketing:ticket:read-assigned`, `ticketing:ticket:read-all`; the gate `ticketing:dashboard:read` on the four cards | S01, OWASP API5 | [api.md](api.md) → Gates |
| Permission keys | None added | S01, S1 BR11 | [api.md](api.md) → Gates |
| Counter shape | One answer with three fixed keys; null for a hidden entry | H06, L034, OWASP API3 | ADR 0022 decision 1 |
| One endpoint per card | Four GET routes under `/dashboard/`; no S12 answer grows | H06, L034 | ADR 0020 decision 2, ADR 0022 decision 4 |
| Computed at the read | No counter, snapshot, or job | D08, D13 | ADR 0020 decision 1 |
| Clock | One `now` per request from the controller; `generated_at` in each answer; the web formats only | S10, FA01 | [flow.md](flow.md) → Time |
| Waiting time | Pairs of `info_requested` and `answered` history rows; no stored total | D13 | ADR 0022 decision 3 |
| First assignment | The earliest `assigned` history row (S12) | D13 | ADR 0020 decision 5 |
| Raw SQL | Tagged templates with `Prisma.join`; one statement per read | D09, S22 | [flow.md](flow.md) → Reads |
| Indexes | `tickets (resolved_at)`; the counters reuse S2 and S5 indexes; one `EXPLAIN` per read in the plan | D02 | [data.md](data.md) → Models |
| Row bounds | Counters: 1 row. Status 7, priority 4, average 3 rows. Category: one row per category | D10, S22 | [api.md](api.md) → Order of rows |
| Query input | Strict empty query schemas; any parameter gives 422 | H02, AB2 | [api.md](api.md) → Request and answer shapes |
| Answer minimization | Counts, averages, and category names only | H04, OWASP API3 | [api.md](api.md) → Request and answer shapes |
| Activity log | None: the reads write nothing | R002 | [api.md](api.md) → Endpoints |
| Rate limit | The global limiter only; poll 60 s, none while hidden | S15 | [api.md](api.md) → Rate limit |
| List mode | Fixed-size card rows; no paging, recorded in `ui.md` | FD04 | [ui.md](ui.md) → List loading mode |
| Contract compatibility | Additive: 5 endpoints, 6 schemas (the cards reuse the S12 query schema), 1 index migration | H06 | [api.md](api.md) → Contract changes |
| Ownership with S12 | Own leaf `ticket/summary/`; no S12 file edited; first builder creates the page | A02 | [flow.md](flow.md) → Ownership with S12 |
| Contract lock order | After S6 (locked); before or after S12 as the coordinator names | H07 | [flow.md](flow.md) → Contract lock check |
| Decision record | ADR 0022 | – | ADR 0022 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder, the plan, the review records, ADR 0022, and the S7 PRD row. The `ARC` records step applies each change below after S7 merges. Other slices may change the same sections: merge the deltas by hand.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/prd/README.md` | Features, row "Dashboard" | Replace "greeting screen (V1 keeps the existing dashboard ...)" with "greeting screen; the IT Admin counts and the average resolution time are on Dasbor IT (S7, `ticket/summary/`)" |
| 2 | `docs/product-context.md` | Domain Vocabulary | Add "menu counter" (the count on a menu entry, BR1 to BR4) and "resolution time" ("Waktu selesai", BR15) |
| 3 | `docs/modules/README.md` | Table row `ticket` | Add "menu counters and dashboard counts (S7)" and the link `ticket/summary/` |
| 4 | `docs/modules/navigation.md` | Destinations | Add the counter on "Tiket Saya", "Antrean Saya", "Penugasan Tiket" (BR1, BR5) |
| 5 | `docs/modules/ticket/dashboard/README.md` (S12) | Non-goals, BR2 | Name the S7 cards above the S12 cards (BR10). Merge the folders `summary/` and `dashboard/` if `ARC` decides so |
| 6 | `docs/modules/ticket/ui.md`, `assignment/ui.md`, `work/ui.md` | Menu | Each entry names its counter rule (BR2, BR3, BR4) |
| 7 | `docs/architecture/README.md` | ADR index | Add the row "0022 Menu counters and the resolution-time read" (Proposed, then Accepted at the start bundle) |
| 8 | `docs/modules/ticket/api.md` | Endpoints intro | Add one line: the S7 reads live under `/api/app/tickets/counters` and `/api/app/tickets/dashboard/` ([`summary/api.md`](summary/api.md)) and mount before `/:number` |
| 9 | `docs/modules/ticket/data.md` | Models, row `Ticket` | Add the index `(resolved_at)` |
| 10 | `apps/api/docs/DATABASE.md` | `tickets` indexes | Add `(resolved_at)` (a BE task of the plan) |

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with every ASSUMPTION row (A1 to A4). Next: `SA` writes the `ui.md` requirements (`feature-design` step 6 part A).

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (BR8, AC8, AC9, AB3 wording for the null counters, Clarifications D1 to D3, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, `SOP decisions`, and ADR 0022, and fills the endpoint cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1, Q2, Q5, Q9 in the Menu table. Q6 in the counter load row. Q7 in the Menu note (no tab counts). Q3, Q10 in the count cards. Q4 in the average card. Q8, D3 in the layout. D1 in the counter look. D2 in the card rows.
- [x] No business rule or term is invented. New UI text only: the card labels, the hint of the average, the accessible name of the counter, "Belum ada kategori.", and "Data pukul". The status and priority words come from S2 and S5 `ui.md`.
- [x] Each AC names its screen or `-` and stays testable. Every AC with a screen appears in an `Elements` row, except AC18 and AC19 (access), which appear in the Permission matrix.
- [x] The two places are in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Decide where the counter endpoint lives and its gate: every holder of a read key reads it, and the scope comes from the session only (BR7).
2. Decide the shape of an absent counter: null keys in one strict answer, or optional keys (BR8).
3. Decide how the service reads the waiting periods (BR15) and the first assignment (S12 ADR 0020 decision 5).
4. Decide the indexes for the counters and for the 30-day read of `resolved_at`.
5. Record the dependency on the S6 facts and on the S12 page as checks at the contract lock.


### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, the `Delta to module-level docs` rows 7 to 10, this note, and ADR 0022. The endpoint cells of `ui.md` stand as `SA` wrote them. The DESIGN review (step 7) and the plan are next.

Approach: one counter read with three fixed keys whose scope comes from the session, and four small card reads under the S12 prefix, all computed at the request with one server `now`. The waiting time comes from the S6 history pairs. One index migration.

Self-review of part B, run on the files at this commit:

- [x] Permission keys (none), delete strategy (none), and contract compatibility (additive) are decided (`SOP decisions`).
- [x] The Consumer rule holds. Each of the five endpoints names its `ui.md` consumer. Every `ui.md` data name (`my_tickets`, `worklist`, `assignment_queue`, `items`, `status`, `priority`, `category`, `name`, `is_active`, `count`, `total`, `overall`, `by_priority`, `average_minutes`, `ticket_count`, `generated_at`) has its source in [api.md](api.md).
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist: every file the change needs exists; each item has a status; no Zod fields or column types are copied; the Permission matrix has no empty cell; `data.md` has the `Normalization` table and the `Reference check`; the `Abuse cases` table exists.
- [x] L137: no invariant is added, so no fixture or script can break.
- [x] L062: the module docs name rules and contracts. The lock steps and the test list belong to the plan.

Open items for the plan (not user questions): the checks of [flow.md](flow.md) → Contract lock check at T4; one `EXPLAIN` per read; the agreement test of the counter conditions and the sidebar gates; the update of `apps/api/docs/DATABASE.md` and the Postman collection.

## Open questions

None for the user. S6 is locked (`a215e97`). The coordinator sequences the S7 lock and the S12 build order (weak points 1, 3).
