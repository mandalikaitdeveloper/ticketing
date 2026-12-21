# Ticket dashboard cards

Status: implemented (contract `0834487`, [plan](../../../plans/2026-12-16-ticket-dashboard-cards.md); BE merged in PR #114, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/modules/application/ticket/dashboard/`, contract `packages/shared/src/ticket/dashboard/`, frontend `apps/web/src/features/ticket/dashboard/`
Base path: `/api/app/tickets/dashboard` (web route `/ticket/dashboard`)
Decision record: [ADR 0020](../../../architecture/0020-dashboard-read-model-and-late-predicate.md)
Plans: [2026-12-16-ticket-dashboard-cards](../../../plans/2026-12-16-ticket-dashboard-cards.md)
Slice: S12 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-dashboard-cards`](https://github.com/mandalikaitdeveloper/ticketing/milestone/12), issues #58 to #62)

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A reference to another slice names it: "S5 BR3", "S2 BR18". The IT Staff accounts of the FRM test data are named S1, S2, and S3. The text says "Staf S1" to tell them from the slices.

## Purpose

The IT Admin sees in one place which tickets are late, how many open tickets each IT Staff holds, and how fast IT gives a first response. Slice S12 creates the "Dasbor IT" page with three cards: Lewat Target, Beban Kerja Staf, and Rata-rata Respons Pertama (F-26).

## Problem and impact

- **Problem.** The IT Admin cannot see late tickets and cannot see the load of each IT Staff (FRM-IT-03 §XI no. 15; SA draft §2.1, row Admin IT: "Dasbor tidak menampilkan keterlambatan"). A late ticket is found only by opening tickets one by one. Work goes to staff who already hold many tickets.
- **Who has it.** The IT Admin, who controls the queue (S5). Indirectly the Requester, whose ticket stays late without anyone noticing.
- **Outcome.**
  1. The IT Admin opens "Dasbor IT" from the menu.
  2. The card Lewat Target shows the count of late tickets and the five tickets that are late the longest.
  3. The card Beban Kerja Staf shows, for each IT Staff, the count of open tickets and the count of late tickets.
  4. The card Rata-rata Respons Pertama shows the average time from the first assignment to the first response, over the last 30 days.
- **Success signal.** QA case DB-03 of FRM-IT-03 §XXIII ("Periksa Lewat target, Beban kerja staf, dan Rata-rata respons pertama → Sama dengan data uji", L, V2) passes. The access part of DB-04 ("Buka dasbor sebagai P1 dan S1 → Akses ditolak", W) passes for the S12 page. KPI-03 and KPI-04 of the SA draft (§2.3) become visible.
- **Non-goals.** The existing dashboard cards of F-25: counts by status, priority, and category, and the average resolution time (DB-01, DB-02). They belong to S7 ([summary](../summary/README.md)), which puts them on the same page (Q2). The follow-up counters in the menu (F-22, S7). Bell notifications (S9). An export of the numbers (SA draft §3: "Ekspor laporan" is out of scope). A per-staff average of the first response (A8). A new filter in the queue of S5 (Q4). Any write action on the dashboard.
- **Affected modules and data.** Reads only. The ticket data of S2 and S5 (`status`, `target_at`, `assignee_id`), the history of S5 (the first `assigned` row), the person directory of S1 (the IT Staff key flag), and the first-response fact of S6 (S6 BR18, BR19). The sidebar gets one IT Admin entry. The `@ticketing/shared` contract grows by the dashboard answer.

## Decided before S12 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 Q11, ADR 0012 | No approval step. Access comes only from the RBAC keys at each request. |
| S1 BR2, BR14 | History (replaced, rbac 2026-12-17): the derived role order is gone. An `is_system` account passes `ticketing:dashboard:read`, a non-actor key (rbac BR8). |
| S1 BR7, A1 | The IT Staff list holds every person with the IT Staff key at the last login. An IT Admin with the IT Staff key is in the list. |
| S1 A6 | A screen shows the current name of a person. |
| S2 BR18 | Times are stored in UTC and shown in Asia/Jakarta. |
| S2 BR31 | Only the global rate limiter applies. |
| S5 D1 | The IT Admin home page is the queue `/ticket/assignment`. Superseded on 2026-12-21: a person with `dashboard:read` lands on Dasbor IT ([dashboard BR2](../../dashboard/README.md#business-rules)). |
| S5 D4 | An open ticket has the status `new`, `in_progress`, or `waiting_requester` (`TICKET_OPEN_STATUSES`). |
| S5 Q2, ADR 0015 | The target time is counted in calendar hours. The IT Admin may change it. The stored target is the authority. |
| S5 BR19, data.md | An assigned ticket keeps an assignee, a priority, and a target together (CHECK `tickets_assignment_complete`). |
| PRD → Delivery slices | S12 holds F-26. It builds in wave W5, after S6 (PRD → Build order, D11). S6 holds the overdue and on-time flags and the first response (F-19). S7 holds the existing dashboard (F-25). |

## Actors and permissions

S12 added no permission key. The page now needs `dashboard:read` (rbac BR2, 2026-12-17). History: the gate was the derived role.

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of `dashboard:read` (IT Admin preset) | Open "Dasbor IT" and read the three cards | `dashboard:read` | all tickets and all IT Staff | implemented (rbac) |
| `is_system` account | Same (S1 BR14, S5 Q4): `dashboard:read` is not an actor key | none (bypass of non-actor keys) | all | implemented (rbac) |
| Holder of the IT Staff keys without `dashboard:read` | Nothing. 403 (DB-04) | `ticket:work` | none | implemented (rbac) |
| Holder of the Requester keys without `dashboard:read` | Nothing. 403 (DB-04) | `ticket:read-own` | none | implemented (rbac) |

## Scope

In scope:
- The page "Dasbor IT" for the IT Admin, with a menu entry (Q2, Q8).
- The card Lewat Target: count and the five tickets late the longest (FRM-IT-03 §XVII, Q4).
- The card Beban Kerja Staf: open and late count per IT Staff (Q3, Q7).
- The card Rata-rata Respons Pertama: the average over the last 30 days from the first assignment (Q1, Q5, Q6).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: this worktree has no `.codegraph/`. The index of the main checkout is at `main` 5de74ce and has none of the S1 to S5 files. The findings come from file reads of this worktree at `7ef1571`. [Certain]

- Exists: `Ticket` has `status`, `assignee_id`, `priority`, and `target_at`, and the indexes `(assignee_id, status)` and `(status, number)` (`apps/api/prisma/schema.prisma:242-276`). No index starts with `target_at` or pairs `status` with `target_at`. S5 left `(status, target_at)` "with the query that needs it" (`docs/modules/ticket/assignment/data.md` → Reference check).
- Exists: `TICKET_OPEN_STATUSES = ["new", "in_progress", "waiting_requester"]` (`packages/shared/src/enums.ts:10`). S5 data.md says "S7 reuses it for the load of the staff". The workload card reuses it (Q3).
- Exists: `TicketChange` with the type `assigned` and `created_at` (`apps/api/prisma/schema.prisma:278-293`; `packages/shared/src/enums.ts:13`). The first `assigned` row of a ticket is the time of its first assignment. S5 has no `assigned_at` column (`docs/modules/ticket/assignment/data.md` → Reference check: "A later slice adds a nullable column when it needs one").
- Exists: `PersonPermission` (`person_permissions`) and `Person.last_login_at` (`apps/api/prisma/schema.prisma`). The IT Staff list reads the holders of `ticket:work`. History: the flag `holds_it_staff_key` is replaced (rbac, 2026-12-17). The S5 picker counts `open_tickets` per person through `GET /api/app/persons?it_staff=true` (`docs/modules/ticket/assignment/api.md` → Endpoints, last row).
- Exists: `TicketReply` with `sender_role` (`requester`, `it_staff`, `it_admin`) and `created_at` (`apps/api/prisma/schema.prisma:226-230, 309-330`). An IT reply is possible only after S6 (S5 README → Decided before S5, row "S3 answers").
- Exists: the queue `GET /api/app/tickets/assignments` with `view=assigned` and `assignee_id` (`docs/modules/ticket/assignment/api.md` → List query). The workload card links to it without a contract change (Q4).
- Exists: the sidebar gates an item by `perm` (`apps/web/src/components/layout/sidebar.config.ts:25-29, 92-130`). S1 lists "Dasbor IT" as a future entry that comes with its slice (`docs/modules/department/ui.md:48`).
- Affected: the S6 slice is not designed yet (worktree `ticket-work-close` at `7ef1571` has no S6 folder). S12 needs two S6 facts: the time of the first response (WB-09) and the target after a wait (FRM-IT-03 §VIII point 8, SA BR-10). [Certain]
- Affected: the S7 slice has no branch and no design. The page "Dasbor IT" does not exist (`docs/modules/department/ui.md:48`). [Certain]
- Not found: any dashboard code, any aggregate read of tickets, any first-response column, any overdue flag. [Certain]

### Practice

- Practice: a ticket is late ("Lewat target") when its target time passed while the status is `new` or `in_progress`. While it waits for the Requester the lateness is not counted. FRM-IT-03 §VIII "Penanda keterlambatan"; SA draft BR-09; WB-08 (boundary "target = waktu sekarang ± 1 menit", rule "waktu sekarang > target"). [Certain]
- Practice: the FRM asks for "Lewat target (jumlah dan lima yang paling lama terlambat), Beban kerja staf (tiket terbuka per staf), dan Rata-rata respons pertama" (FRM-IT-03 §XVII, Dasbor IT; §XXII `dashboard.js`). [Certain]
- Practice: KPI-04 of the SA draft measures the first response from the assignment to the first IT reply. KPI-03 measures the share of tickets resolved on time. [Certain]
- Practice: a service desk dashboard shows the open tickets that breached the SLA with the overdue time and the assignee. ServiceNow, "Insights and Opportunities for Incident dashboard reference", <https://www.servicenow.com/docs/r/it-service-management/now-assist-for-it-service-management-itsm/insights-opportunities-incident-dashboard-reference.html> (search result only, 2026-12-16). [Likely]
- Practice: a service desk dashboard flags open tickets whose assignee is no longer active, so that the work can move. ServiceNow, "Incident Premium dashboard", <https://www.servicenow.com/docs/r/BgFKZnPHldZ62gGtzQ71Mw/O6pez2Q1hJ7akU6Q0nqrVw> (search result only, 2026-12-16). Source of the default of Q7. [Likely]
- Practice: breached SLA counts grouped by assignee are a normal Jira Service Management gadget setup (Issue Statistics by Assignee with `breached()`). Atlassian Community, <https://community.atlassian.com/forums/Jira-Service-Management/Create-dashboard-to-grab-metrics-per-Agents/qaq-p/2947683> (search result only, 2026-12-16). Such a report shows the current assignee, not the assignee at the breach time: Atlassian KB, <https://confluence.atlassian.com/jirakb/how-to-display-the-user-who-was-the-assignee-when-the-sla-was-breached-in-jira-service-management-cloud-1415748011.html> (search result only). S12 also counts by the current assignee. [Likely]
- Practice: an API answer holds only the properties that the consumer needs. OWASP API Security Top 10 2023, API3 Broken Object Property Level Authorization, <https://owasp.org/API-Security/editions/2023/fr/0xa3-broken-object-property-level-authorization/> (French edition, search result only, 2026-12-16). Basis of BR13. [Likely]
- Practice: a function for administrators needs its own function-level check with default deny. OWASP API5:2023, cited and fetched in S5 (`docs/modules/ticket/assignment/README.md` → Practice). Basis of BR1. [Certain]
- Practice: personal data is shown only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2), as cited in S1, S2, and S5 (secondary source). A count per staff is work data about a person. Only the IT Admin sees it (BR1). [Likely]

### Recommendation

1. Compute every number at the moment of the read from the current ticket data. Store no counter and no flag (A3).
2. Use the FRM rule of lateness as one shared predicate, so the card, the workload count, and S6 agree.
3. Read the first-response fact that S6 defines. Do not define a second meaning in S12 (BR9).
4. Keep S12 one slice. It has 15 rules and 26 examples, smaller than S5 (23 rules, 71 examples). [Likely]

### Weak points of the request

1. **S12 depends on S6, which is not designed.** The average needs the first-response time, and the late card needs the target after a wait. Both are S6 facts. So the S12 contract lock must follow the S6 lock, and the coordinator sequences it (Q1). If S6 stores the facts in another way, the S12 design changes at the rebase (A5). Evidence: PRD → S6 scope; Codebase findings → Affected.
2. **S12 builds the page before the existing cards exist.** FRM-IT-03 §XVII says "Pertahankan kartu yang ada, lalu tambahkan". S7 is not designed. S12 creates the page, and S7 must fit its cards into it (Q2). This is an order change, recorded in `Deviation from FRM-IT-03`.
3. **The PRD row and F-26 name two cards, the FRM names three.** The user chose three (Q1). The PRD row of S12 changes in this branch.
4. **A late count changes with time alone.** No event happens when a target passes. A page that stays open shows an old number. A4 sets the refresh, and the page shows the time of its data.
5. **An average can be gamed and hides outliers.** An IT Staff can send a short first reply to lower the number (AB7). One very late ticket moves the average a lot. The FRM names an average ("Rata-rata"), so S12 shows the average and the count of tickets behind it (BR8). [Likely]
6. **The workload counts by the current assignee.** A reassign moves the open and late counts to the new staff. This is the same as the market practice above. [Likely]
7. **The late time counts nights and weekends.** The target is in calendar hours (S5 Q2), so the late time is in calendar time too (A1). A ticket late since Friday 10:00 shows "3 hari" on Monday 10:00.

Conflicts with S1, S2, or S5 decisions: none found. S5 D1 (home page) stands (Q8).

## Deviation from FRM-IT-03

| FRM-IT-03 text | Mark | S12 rule |
|---|---|---|
| §XVII Dasbor IT: "Pertahankan kartu yang ada, lalu tambahkan …" | none | S12 creates the page with only the three new cards. S7 adds the existing cards to the same page, above these three (user Q2; S7 BR10) |

## Business rules

Status `draft` means the rule rests on the FRM or on a decision. Status `assumption (An)` means it rests on an ASSUMPTION row of `Clarifications`. Status `clear` means the user or a source decided it.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | The page "Dasbor IT" and its data need `dashboard:read`. The IT Admin preset holds it. An `is_system` account passes, because it is not an actor key. A person without the key gets 403, whatever other keys the person holds. The menu entry "Dasbor IT" follows the same key. The home page of the IT Admin stays the queue. | FRM-IT-03 §IV, §XVI, DB-04; S1 BR2, BR14; S5 BR1, D1; rbac BR7, BR8; OWASP API5; user Q8 | guard + web | clear |
| BR2 | S12 creates the page "Dasbor IT" with three cards in this order: Lewat Target, Beban Kerja Staf, Rata-rata Respons Pertama. Each card shows a number at the top (a KPI tile). The cards Lewat Target and Beban Kerja Staf also show their list below the tiles. S7 puts its four cards above these three (S7 BR10). | user Q2, D2; FRM-IT-03 §XVII | web | superseded by BR16 (2026-12-22) |
| BR3 | A ticket is late when its status is `new` or `in_progress` and the time now is later than its target time. A ticket with the status `waiting_requester`, `resolved`, `closed`, `rejected`, or `cancelled` is never late on the dashboard. A ticket without a target is never late. A target equal to the time now is not late. | FRM-IT-03 §VIII "Penanda keterlambatan", WB-08; SA draft BR-09 | service | implemented |
| BR4 | The card Lewat Target shows the count of all late tickets and at most five of them: the earliest target first, then the lower ticket number. Each row shows the ticket number, the title, the assigned IT Staff, the target time, and the late time. A click on a row opens the ticket detail. | FRM-IT-03 §XVII; user Q4 | service + web | clear |
| BR5 | The late time is the time now minus the target time, in calendar time. It is shown in days and hours, or in minutes when it is less than one hour. | S5 Q2 (calendar hours); A1 | web | assumption (A1) |
| BR6 | The card Beban Kerja Staf has one row for each person who holds the IT Staff key at the last login. It also has one row for each other person who is the assignee of an open ticket, with the mark "Bukan Staf IT lagi". A person without the IT Staff key and without an open ticket has no row. | user Q3, Q7; S1 BR7 | service | clear |
| BR7 | Each workload row shows the count of open tickets of the person (status `new`, `in_progress`, or `waiting_requester`) and the count of the late tickets of the person (BR3). Rows are ordered by the open count, highest first, then the late count, highest first, then the name. A click on the name opens the queue "Sudah Ditugaskan" filtered by that person. | user Q3, Q4; S5 D4; A2 | service + web | clear (order A2) |
| BR8 | The card Rata-rata Respons Pertama shows the average of (first response time minus first assignment time) over the tickets whose first response time is in the last 30 days, the start included. It also shows the count of those tickets. The first assignment is the first assignment of the ticket, not a later reassign. A first response before the first assignment counts as 0 minutes, so no time is negative. A ticket that was never assigned is not in the average. The status is no condition: a rejected ticket with a first response counts. With no such ticket the card shows "Belum ada data", not zero. | user Q1, Q5, Q6, Q9, Q10; SA draft KPI-04 | service + web | clear |
| BR9 | The first response time of a ticket is the fact that S6 records (FRM-IT-03 WB-09: the first IT reply; a resolve without a reply uses the time of the solution). S12 does not define it. The S12 contract lock follows the S6 contract lock. | user Q1; PRD → S6 scope; FRM-IT-03 WB-09 | design + plan | clear |
| BR10 | Every number is computed from the current data at the moment of the read. S12 stores no counter, no flag, and no snapshot. | A3 | service | assumption (A3) |
| BR11 | The page loads its data when it opens, again when the browser window gets the focus, and when the IT Admin presses "Muat Ulang". It shows the time of its data. It has no timer. Times show in Asia/Jakarta. | S2 BR18; A4 | web | assumption (A4) |
| BR12 | The page reads only. It changes no ticket and writes no history row. | FRM-IT-03 §XVII; scope | route (GET only) | implemented |
| BR13 | The answer holds only the fields that the cards show. It holds no email, no `sub`, no permission flag, no requester, and no description. | OWASP API3:2023; UU 27/2022 Pasal 16 ayat (2) (secondary); A6 | shared schema + service | assumption (A6) |
| BR14 | A late ticket counts in the card Lewat Target whoever its assignee is, also when the assignee lost the IT Staff key. | BR3; user Q7 | service | implemented |
| BR15 | The card reads the target that the ticket holds now. When S6 moves the target after a wait, the card uses the moved target. | FRM-IT-03 §VIII point 8; SA draft BR-10; A5 | service | assumption (A5) |
| BR16 | Since 2026-12-22 the page has three bands. Band 1 is one KPI row with four tiles in this order: Lewat Target, Tiket Terbuka, Rata-rata Respons Pertama, Rata-rata Waktu Selesai. Band 2 holds the late list (two thirds of the width) and the workload chart (one third). Band 3 holds four charts: Jumlah per Status, Jumlah per Prioritas, Jumlah per Kategori, Waktu Selesai per Prioritas. On a phone every block stacks in this order. | user Q12, Q13, Q14 (2026-12-22) | web | implemented |
| BR17 | Each chart is a horizontal bar chart. Its value axis runs from 0 to the largest value of that chart, so the largest bar fills the track. Each bar shows its value as text at its end. A row with the value 0 or without data shows its label and its text and no bar. | user Q15, Q16 (2026-12-22); plan `2026-12-22-it-dashboard-layout` → Discovery (Practice) | web | implemented |
| BR18 | The workload chart has one stacked bar per row of BR6, in the order of BR7. The part "Dalam target" is the open count minus the late count, in the primary color. The part "Lewat target" is the late count, in the destructive color. The value text is "<open> terbuka · <late> lewat target". A click on the name opens the queue of BR7. | user Q17 (2026-12-22); BR6, BR7 | web | implemented |
| BR19 | The tile Lewat Target shows its value in the destructive color when the count is above 0, and in the foreground color at 0. The tile Tiket Terbuka shows the sum of the open counts of BR7 and the count of IT Staff rows as its hint. The tile Rata-rata Waktu Selesai shows the overall average of S7 BR14. | user Q14 (2026-12-22); S7 BR14 | web | implemented |

## Acceptance criteria

Fixture "now" for AC5 to AC12: Monday 18 Jan 2027 10:00 Asia/Jakarta. Ticket fixtures (all assigned, so each has a priority and a target):

| Ticket | Status | Assignee | Target (Asia/Jakarta) |
|---|---|---|---|
| TKT-101 | `in_progress` | Staf S1 | Fri 15 Jan 2027 10:00 |
| TKT-102 | `new` | Staf S2 | Mon 18 Jan 2027 09:00 |
| TKT-103 | `waiting_requester` | Staf S1 | Thu 14 Jan 2027 10:00 |
| TKT-104 | `resolved` | Staf S1 | Wed 13 Jan 2027 10:00 |
| TKT-105 | `in_progress` | Staf S2 | Mon 18 Jan 2027 10:00 |
| TKT-106 | `in_progress` | Staf S2 | Mon 18 Jan 2027 10:01 |
| TKT-107 | `in_progress` | Budi (no IT Staff key at the last login) | Wed 20 Jan 2027 10:00 |
| TKT-108 | `closed` | Citra (no IT Staff key at the last login) | Mon 11 Jan 2027 10:00 |

Staf S1, Staf S2, and Staf S3 hold the IT Staff key. Staf S3 has no ticket.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR2 | Given an IT Admin, when the IT Admin opens "Dasbor IT" from the menu, then the page `/ticket/dashboard` shows the cards Lewat Target, Beban Kerja Staf, and Rata-rata Respons Pertama in this order | `/ticket/dashboard` | route test + QA black box |
| AC2 | BR1 | Given the Requester P1 and the IT Staff S1, when each opens `/ticket/dashboard` or calls its API, then the route guard redirects to `/`, which opens the home page of the keys of the person (for example the IT Staff queue), the API answers 403, and the menu has no "Dasbor IT" (DB-04). History: the screen showed "Akses Ditolak" before 2026-12-18, E2E report E1 (rbac `ui.md` → States) | `/ticket/dashboard` | route test + QA black box |
| AC3 | BR1 | Given an `is_system` account without a Ticketing key, when it opens the page, then it reads the three cards | `/ticket/dashboard` | route test |
| AC4 | BR1 | Given an IT Admin, when the IT Admin logs in, then the home page is still `/ticket/assignment`. Superseded on 2026-12-21 by [dashboard AC2](../../dashboard/README.md#acceptance-criteria): the home page is Dasbor IT | `/` | route test |
| AC5 | BR3 | Given the fixtures, when the IT Admin reads the card Lewat Target, then the count is 2: TKT-101 and TKT-102 | `/ticket/dashboard` | service test + QA black box (DB-03) |
| AC6 | BR3 | Given the fixtures, when the card is read, then TKT-103 (`waiting_requester`), TKT-104 (`resolved`), TKT-108 (`closed`), TKT-105 (target equal to now), and TKT-106 (target one minute later) are not in it | `/ticket/dashboard` | service test |
| AC7 | BR4 | Given seven late tickets TKT-201 to TKT-207 with the targets 11, 12, 13, 13, 14, 15, and 16 Jan 2027 at 10:00 (TKT-203 and TKT-204 share 13 Jan), when the card is read, then the count is 7 and the rows are TKT-201, TKT-202, TKT-203, TKT-204, TKT-205 in this order | `/ticket/dashboard` | service test |
| AC8 | BR4 | Given no late ticket, when the card is read, then the count is 0 and the card shows "Tidak ada tiket lewat target." | `/ticket/dashboard` | UI test |
| AC9 | BR4, BR5 | Given the fixtures, when the card is read, then the first row is TKT-101 with Staf S1 and the late time "3 hari", and the second row is TKT-102 with Staf S2 and the late time "1 jam". A click on TKT-101 opens `/ticket/101` | `/ticket/dashboard` | UI test + QA black box |
| AC10 | BR6, BR7 | Given the fixtures, when the card Beban Kerja Staf is read, then the rows are: Staf S2 (3 open, 1 late), Staf S1 (2 open, 1 late), Budi (1 open, 0 late, "Bukan Staf IT lagi"), Staf S3 (0 open, 0 late) | `/ticket/dashboard` | service test + QA black box (DB-03) |
| AC11 | BR6 | Given the fixtures, when the card is read, then Citra has no row: she holds no IT Staff key and her only ticket is `closed` | `/ticket/dashboard` | service test |
| AC12 | BR7 | Given the card, when the IT Admin clicks Staf S1, then the queue `/ticket/assignment` opens on the tab "Sudah Ditugaskan" with the filter Staf IT = Staf S1 | `/ticket/dashboard` | UI test |
| AC13 | BR8 | Given now Wednesday 10 Feb 2027 10:00, ticket A first assigned Monday 1 Feb 2027 10:00 with the first response at 12:30, and ticket B first assigned Monday 1 Feb 2027 09:00 with the first response at 13:00, when the card is read, then it shows "3 jam 15 menit" from 2 tickets ((150 + 240) / 2 = 195 minutes) | `/ticket/dashboard` | service test + QA black box (DB-03) |
| AC14 | BR8 | Given now 10 Feb 2027 10:00, ticket C first assigned 1 Feb 2027 10:00 to Staf S1, reassigned at 11:00 to Staf S2, with the first response by Staf S2 at 12:00, when the card holds only ticket C, then it shows "2 jam" from 1 ticket | `/ticket/dashboard` | service test |
| AC15 | BR8 | Given now Wednesday 10 Feb 2027 10:00, when a first response is at 11 Jan 2027 10:00 (exactly 30 days before), then it counts. When it is at 11 Jan 2027 09:59, then it does not count | `/ticket/dashboard` | service test |
| AC16 | BR8 | Given no first response in the last 30 days, when the card is read, then it shows "Belum ada data" and no zero | `/ticket/dashboard` | UI test |
| AC17 | BR8, BR9 | Given a ticket assigned but with no first response, also when it is `rejected` after the assignment, when the card is read, then the ticket is not in the average and not in the count | `/ticket/dashboard` | service test |
| AC18 | BR10 | Given the fixtures and the count 2 at 10:00, when the IT Admin reads the card again at 10:02 with no change of data, then TKT-105 and TKT-106 are late too and the count is 4 | `/ticket/dashboard` | service test |
| AC19 | BR11 | Given the page is open, when the IT Admin presses "Muat Ulang", then the data loads again and the time of the data changes. Times show in Asia/Jakarta | `/ticket/dashboard` | UI test |
| AC20 | BR12 | Given an IT Admin uses the page, when any card loads, then the page sends only GET requests and no history row or activity log row of type write appears | `/ticket/dashboard` | route test |
| AC21 | BR13 | Given the API answer, when it is read, then it holds no `email`, no `sub`, no key flag, no requester, and no description | - | route test (exact keys) |
| AC22 | BR14 | Given TKT-107 of Budi passes its target while `in_progress`, when the card Lewat Target is read, then TKT-107 is in it with the assignee Budi | `/ticket/dashboard` | service test |
| AC23 | BR15 | Given a ticket whose target S6 moved after a wait, from 15 Jan 10:00 to 19 Jan 10:00, when the card is read on 18 Jan 10:00, then the ticket is not late | `/ticket/dashboard` | service test (needs the S6 writer) |
| AC24 | BR1 | Given a person with the Requester key and the IT Staff key, when the person calls the API, then it answers 403 | - | route test |
| AC25 | BR2 | Given S7 is not merged, when the IT Admin opens the page, then the page shows only the three S12 cards and no empty place for S7 cards | `/ticket/dashboard` | visual |
| AC26 | BR8 | Given now 10 Feb 2027 10:00, ticket D with an IT Admin reply at Monday 1 Feb 2027 09:00 and the first assignment at 09:30, and ticket E with the first assignment at 1 Feb 2027 10:00 and the first response at 11:00, when the card holds only D and E, then D counts as 0 minutes and the card shows "30 menit" from 2 tickets ((0 + 60) / 2) | `/ticket/dashboard` | service test |
| AC27 | BR8 | Given now 10 Feb 2027 10:00, ticket F first assigned Monday 1 Feb 2027 10:00 with the first response at 12:00, and F is then `rejected`, when the card holds only F, then it shows "2 jam" from 1 ticket | `/ticket/dashboard` | service test (`dashboard.first-response.service.test.ts`) |
| AC28 | BR16 | Given an IT Admin on a 1440 px wide screen, when the page opens, then the KPI row shows Lewat Target, Tiket Terbuka, Rata-rata Respons Pertama, Rata-rata Waktu Selesai in this order, and the late list and the workload chart stand above the four charts | `/ticket/dashboard` | UI test (block order) + visual |
| AC29 | BR16 | Given a 390 px wide screen, when the page opens, then the blocks stack in the order of BR16, the four tiles first | `/ticket/dashboard` | visual |
| AC30 | BR17 | Given the status counts Baru 7, Diproses 11, Menunggu Pemohon 3, Selesai 6, Ditutup 7, Ditolak 2, Dibatalkan 1 (total 37), when the chart Jumlah per Status shows, then the header shows "Total 37", the axis ends at 11, the bar of Diproses fills the track, the bar of Baru is 7/11 of it, and each of the 7 rows shows its label and its number | `/ticket/dashboard` | logic test (chart rows) + visual |
| AC31 | BR17 | Given every status count is 0 (total 0), when the chart shows, then each of the 7 rows (Baru, Diproses, Menunggu Pemohon, Selesai, Ditutup, Ditolak, Dibatalkan) shows its label and the text 0, and no row has a bar | `/ticket/dashboard` | logic test |
| AC32 | BR17 | Given Rendah has no resolved ticket in 30 days, when the chart Waktu Selesai per Prioritas shows, then the row Rendah shows "Belum ada data" and no bar | `/ticket/dashboard` | logic test |
| AC33 | BR18 | Given Dimas with 6 open and 4 late, and Budi with 6 open and 0 late, when the workload chart shows, then the bar of Dimas has 2 "Dalam target" and 4 "Lewat target", the text is "6 terbuka · 4 lewat target", and Dimas comes before Budi (BR7) | `/ticket/dashboard` | logic test (chart rows) + visual |
| AC34 | BR19 | Given 7 late tickets, when the tile Lewat Target shows, then its value 7 is in the destructive color; given 0, then 0 is in the foreground color | `/ticket/dashboard` | UI test |
| AC35 | BR18 | Given the workload row of Dimas (`person.id` d-1), when the IT Admin clicks the name Dimas in the workload chart, then the queue `/ticket/assignment?view=assigned&assignee_id=d-1` opens | `/ticket/dashboard` | UI test |
| AC36 | BR19 | Given workload rows with open counts 6, 5, 6, 0 and 4 rows with `is_it_staff` true, when the tile Tiket Terbuka shows, then its value is 17 and its hint is "4 Staf IT" | `/ticket/dashboard` | UI test |

QA scope: report needed: black box AC1 to AC27 (DB-03, DB-04 part), white box BR1 to BR15. `feature-plan` copies this line into `Execution Context`. Layout change 2026-12-22: black box AC28 to AC36, white box BR16 to BR19.

## Abuse cases

Permissions and data about persons are in scope. Each row becomes one test.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Missing key | A person without `ticketing:dashboard:read` (a Requester preset, an IT Staff preset, or both) calls the dashboard API | 403 for each. The key check runs before any read | BR1 | route test | implemented |
| AB2 | Query tampering | The call adds `scope=all`, `take=10000`, `assignee_id`, or any unknown parameter | 422. The schema is strict and takes no parameter | BR1, BR12 | route test | implemented |
| AB3 | Excess data | The client reads the raw answer to find email, `sub`, key flags, the requester, or the description | None of them is in the answer | BR13 | route test (exact keys) | implemented |
| AB4 | Expensive read | The client calls the API many times a second | The global limiter answers 429. Each read returns at most 5 late rows and one row per IT Staff | BR4, BR6; S2 BR31 | route test | implemented |
| AB5 | Old number taken as current | A page stays open for hours | The page shows the time of its data and loads again on focus | BR11 | UI test | implemented |
| AB6 | Hidden lateness | The IT Admin moves the target of a late ticket to the future | The ticket leaves the card. The S5 history shows the change and the actor (S5 AB9) | BR3; S5 BR16 | QA black box | implemented |
| AB7 | Gamed first response | An IT Staff sends a short first reply only to lower the average | The reply counts as S6 defines it. The history and the reply show it. S12 shows no per-staff average (A8) | BR8, BR9 | QA black box | assumption (A8) |
| AB8 | Stored script | A ticket title or a person name holds HTML or script | The card shows it as text | BR4, BR6; S2 BR10 | UI test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | None: S12 adds no data. The read models keep theirs (S2, S5) | D11 | [data.md](data.md) → Delete strategy |
| Ownership scope | The IT Admin reads all tickets and persons. No department, requester, or tenant condition | S05, S09 | [flow.md](flow.md) → Access |
| Route gate | The S5 IT Admin gate on the three reads; no `bodyLimit` (GET) | S01, OWASP API5 | [api.md](api.md) → Gate |
| Permission keys | None added | S01, S1 BR11 | [api.md](api.md) → Gate |
| One endpoint per card | Three GET routes instead of the FRM `GET /api/dashboard`. A later card (S7) is a new route; no strict answer grows | H06, L034 | ADR 0020 decision 2 |
| Computed at the read | No counter, snapshot, or job | D08, D13 | ADR 0020 decision 1 |
| Late predicate | `TICKET_LATE_STATUSES` in `@ticketing/shared` for the SQL; the S6 function `targetMark` for one ticket; one agreement test | A02, AGENTS.md → Coding guidelines 3 | ADR 0020 decision 3 |
| Clock | One `now` per request from the controller; `generated_at` in each answer; the web formats only | S10, FA01 | [flow.md](flow.md) → Time |
| First assignment time | The earliest `assigned` history row; no `assigned_at` column | D13 | ADR 0020 decision 5 |
| First response | The S6 column `first_responded_at`; S12 locks after S6 and checks it | H07 | [flow.md](flow.md) → Contract lock check |
| Raw SQL | Tagged templates with `Prisma.join` for the status lists; one statement per read | D09, S22 | [flow.md](flow.md) → Reads |
| Indexes | `tickets (status, target_at)` (exists from S9); `tickets (first_responded_at)` (S12 migration); one `EXPLAIN` per read in the plan | D02 | [data.md](data.md) → Models |
| Row bounds | Late: 5 rows and a count. Workload: one row per IT Staff and other assignee of an open ticket. First response: one row | D10, S22 | [api.md](api.md) → Order of rows |
| Query input | A strict empty query schema; any parameter gives 422 | H02, AB2 | [api.md](api.md) → Request and answer shapes |
| Answer minimization | Only the fields that the cards show; no email, `sub`, requester, description, or priority | H04, OWASP API3 | [api.md](api.md) → Request and answer shapes |
| Activity log | None: the reads write nothing | R002 | [api.md](api.md) → Endpoints |
| Rate limit | The global limiter only | S15 | [api.md](api.md) → Rate limit |
| List mode | Fixed-size lists, no paging, recorded in `ui.md` | FD04 | [ui.md](ui.md) → List loading mode |
| Contract compatibility | Additive: 3 endpoints, 4 schemas, 1 constant, 1 index migration | H06 | [api.md](api.md) → Contract changes |
| Contract lock order | After the S6 lock (user Q1); the coordinator names the branch | H07 | [flow.md](flow.md) → Contract lock check |
| Decision record | ADR 0020 | – | ADR 0020 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder. The `ARC` records step applies each change below after S12 merges. Other slices may change the same sections: merge the deltas by hand.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/product-context.md` | Domain Vocabulary | Add "Dasbor IT", "late" ("Lewat target", BR3), "workload" ("Beban kerja staf", BR6, BR7), and "first response" ("Respons pertama", owned by S6) |
| 2 | `docs/modules/README.md` | Table row `ticket` | Add "dashboard cards for the IT Admin (S12)" and the link `ticket/dashboard/` |
| 3 | `docs/modules/department/ui.md` | Menu (line 48) | "Dasbor IT" comes with S12 and holds the S12 cards. S7 adds its cards to the same page |
| 4 | `docs/modules/navigation.md` | Sidebar table | Add the row "Dasbor IT", path `/ticket/dashboard`, gate IT Admin |
| 5 | `docs/modules/ticket/assignment/data.md` | Reference check, row `tickets.assigned_at` and the index row | `assigned_at`: add "S12 reads the first assignment from the `assigned` history row (ADR 0020 decision 5)". Index row: add "S12 adds `(status, target_at)` (`dashboard/data.md`)" |
| 7 | `docs/modules/ticket/data.md` | Models, row `Ticket` | Add the index `(first_responded_at)` of S12 (the index `(status, target_at)` comes with the S9 delta) |
| 8 | `docs/modules/ticket/api.md` | Endpoints intro | Add one line: the dashboard reads of S12 live under `/api/app/tickets/dashboard` ([`dashboard/api.md`](dashboard/api.md)) and mount before `/:number` |
| 9 | `apps/api/docs/DATABASE.md` | `tickets` indexes | Add the S12 indexes (the plan task of the records step) |
| 6 | `docs/architecture/README.md` | ADR index | Add the row "0020 Dashboard read model and the late predicate" (Proposed, then Accepted at the start bundle) |

The PRD row of S12 is in the write set of this branch: its scope gains "first response average (FRM-IT-03 §XVII, user Q1)" and its dependency gains "S6 contract lock".

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; FRM-IT-03 §XI no. 15, §XVII; SA draft §2.1 |
| C2 | Actors, permissions, scope | Clear | IT Admin only: FRM-IT-03 DB-04; S5 BR1. `is_system`: S1 BR14. No organization scope (S09) |
| C3 | Scope and non-goals | Clear | user Q1 (three cards), Q2 (page), Q4 (no queue filter); S7 owns F-25 |
| C4 | Rules and examples | Clear | BR1 to BR15 each have an example (AC1 to AC26); BR16 to BR19 have AC28 to AC36 (2026-12-22) |
| C5 | Data, lifecycle, delete strategy | Clear | Reads only, no stored data (A3). No delete |
| C6 | States and transitions | N/A | S12 changes no status. It reads the statuses of S2 and S5 (BR3) |
| C7 | UX flow and list mode | Clear | One page, three cards, no list with paging: the late list has at most 5 rows (FRM), the workload list one row per IT Staff (A7). Refresh A4. Menu and home Q8 |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB8. Target equal to now (AC6). Former staff (Q7). Reassign (Q6). Empty states (AC8, AC16) |
| C9 | Integrations and background work | N/A | No queue, no job, no storage, no notification |
| C10 | Non-functional, privacy, compliance | Clear | Global limiter (S2 BR31). Minimal answer (BR13). Work data per person for the IT Admin only (BR1) |
| C11 | Impact on modules and the contract | Clear | Additive contract. Depends on the S6 contract (BR9, A5). S7 fits into the page (Q2) |
| C12 | Terminology | Clear | FRM-IT-03 §XVII names: "Dasbor IT", "Lewat target", "Beban kerja staf", "Rata-rata respons pertama". Delta row 1 adds them to the vocabulary |
| C13 | Completion signal | Clear | AC1 to AC26 name their test or QA case; DB-03, DB-04 |

## Clarifications

### Session 2026-12-16

Round 1 (user, AskUserQuestion):

- Q1 (does S12 also build the card Rata-rata Respons Pertama) → A: yes, three cards, as FRM-IT-03 §XVII and DB-03. The S12 contract lock waits for the S6 lock of the first-response fact. (user) Applied to Purpose, Scope, BR8, BR9, weak points 1 and 3, the PRD row.
- Q2 (where do the cards go) → A: S12 creates the page "Dasbor IT", IT Admin only. S7 adds its existing cards to the same page later. (user) Applied to BR2, `Deviation from FRM-IT-03`, weak point 2.
- Q3 (what does Beban Kerja Staf show) → A: per IT Staff the open count (the S5 D4 statuses) and the late count. Every IT Staff shows, also with 0. Highest first. (user) Applied to BR6, BR7.
- Q4 (how does the IT Admin see more than five late tickets) → A: five rows and the count are enough. A row opens the detail. A staff name opens the S5 queue filtered by that staff. No change to the S5 queue contract. (user) Applied to BR4, BR7, Non-goals.

Round 2 (user, AskUserQuestion):

- Q5 (period of the average) → A: the last 30 days, by the time of the first response. (user) Applied to BR8, AC15.
- Q6 (start of the first-response time) → A: the first assignment (SA draft KPI-04). A later reassign does not restart it. (user) Applied to BR8, AC14.
- Q7 (a person who lost the IT Staff key but holds open tickets) → A: shows with the mark "Bukan Staf IT lagi" while an open ticket exists. (user) Applied to BR6, AC10, AC11.
- Q8 (home page of the IT Admin) → A: stays the queue (S5 D1). "Dasbor IT" opens from a new menu entry. (user) Applied to BR1, AC4. Superseded on 2026-12-21 by the user decision of plan `single-it-dashboard`: Dasbor IT is the home page of a person with `dashboard:read`.

Round 3 (user, AskUserQuestion, asked by the design session; Q9 changes BR8, so the Ready stop is asked again):

- Q9 (a first IT response before the first assignment, possible because the IT Admin may reply on a `new` ticket in S6) → A: it counts as 0 minutes. The ticket stays in the count. No time is negative. (user) Applied to BR8, AC26.

Round 4 (2026-12-17, user, SA Epheyy; the open question of the S12 CODE review r1, F1):

- Q10 (does a rejected ticket count in the first-response average) → A: yes, when it holds a first response. The card measures how fast IT answers. A rejected ticket without a first response does not count. (user) Applied to BR8, AC17, AC27.

Design choices (asked by the design session, 2026-12-16):

**D2 — Tata letak: Bagaimana tata letak tiga kartu di layar lebar?**
Kenapa penting: Ini menentukan apakah angka utama terbaca dalam sekali lihat, dan seberapa lebar daftar tiket lewat target.
1. Angka di atas, daftar di bawah (rekomendasi) — tiga angka di baris 1; daftar lewat target (lebar) dan daftar beban kerja di baris 2. [`frontend-design` → Overview page: "Mix card types: KPI, list"]
2. Tiga kartu sejajar — tiga kolom sama lebar, setiap kartu berisi angka dan daftarnya. Judul tiket lebih cepat terpotong. [Menebak]

- D2 → A: option 1. (user) Applied to BR2, `ui.md` → Dasbor IT.

### Session 2026-12-22 (layout and charts)

Problem (user): the page "Dasbor IT" has seven KPI and count cards and two lists of the same weight. The late count and the workload sit below the fold on a 1440×900 screen. On a phone the late list comes after all four count cards. Source: screenshots of the scratch run, `docs/plans/2026-12-22-it-dashboard-layout.md` → Discovery.

- Q12 (what is unclear) → A: all four: too many small cards, counts hard to compare, the workload table hard to read, the late list dense. (user) Applied to BR16 to BR19.
- Q13 (order of the blocks) → A: action first: KPI row, then the late list and the workload chart, then the count charts. (user) Applied to BR16, AC28, AC29.
- Q14 (KPI row) → A: four tiles: Lewat Target (destructive color above 0), Tiket Terbuka with the IT Staff count, Rata-rata Respons Pertama, Rata-rata Waktu Selesai. (user) Applied to BR16, BR19, AC34.
- Q15 (bar scale) → A: the largest value of the chart, with the number at the end of each bar. (user) Applied to BR17, AC30.
- Q16 (chart technique) → A: the shadcn/ui `Chart` component on Recharts, horizontal bars, with tooltip and legend. The user first chose SVG/CSS, then allowed a chart library. (user) Applied to BR17 and the plan.
- Q17 (workload chart) → A: one stacked bar per person, "Dalam target" and "Lewat target", in the order of BR7. (user) Applied to BR18, AC33.

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1 (late time): calendar time, shown as days and hours, or minutes under one hour. Source: S5 Q2 (the target is in calendar hours); [Guessing] for the format. Applied to BR5, AC9.
- ASSUMPTION A2 (workload order): open count highest first, then late count highest first, then the name. Source: user Q3 ("urut dari terbanyak"); the tie-breaks are [Guessing]. Applied to BR7, AC10.
- ASSUMPTION A3 (computed at read): no stored counter or snapshot. Source: S5 data.md → Normalization (`open_tickets` is derived and not stored); [Likely] that the volume allows it, measured by an `EXPLAIN` in the plan. Applied to BR10.
- ASSUMPTION A4 (refresh): load on open, on window focus, and on "Muat Ulang". No timer. Source: [Guessing]; FRM-IT-03 NF-08 sets 60 seconds for notifications only. Applied to BR11, AB5.
- ASSUMPTION A5 (S6 facts): S6 keeps the current target, after a wait, in the target of the ticket, and records the first response time as one fact per ticket that S12 can read. If S6 decides another shape, the S12 design changes before the S12 lock. Source: FRM-IT-03 §VIII point 8, WB-06, WB-09; PRD → S6 scope; [Likely]. Applied to BR9, BR15, AC23.
- ASSUMPTION A6 (fields of a late row): number, title, assignee name, target, late time. No requester, department, or priority. Source: FRM-IT-03 §XVII names no field; OWASP API3 (minimal answer); [Guessing] for the list. Applied to BR4, BR13.
- ASSUMPTION A7 (size of the workload card): all rows show without paging. The count of IT Staff is small, and S5 reads at most 100 persons for the picker. Source: S5 api.md → staff options (`take=100`); the real count is `TBD <!-- verify with the process owner: IT Staff count -->`. Applied to C7, AB4.
- ASSUMPTION A8 (no per-staff average): the first-response average is one number for the whole IT team. Source: FRM-IT-03 §XVII names one card "Rata-rata respons pertama"; [Guessing] that no per-staff view is wanted. Applied to Non-goals, AB7.

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with every ASSUMPTION row (A1 to A8). Next: `SA` writes the `ui.md` requirements (`feature-design` step 6 part A).

Ready again: 2026-12-16, user (Mikael, SA), after Q9 changed BR8 and added AC26.

Ready again: 2026-12-22, user (Mikael, SA), for the layout and chart change (BR16 to BR19, AC28 to AC34, no ASSUMPTION).

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (status line, BR2, BR8, AC26, Clarifications round 3 and D2, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, `SOP decisions`, and ADR 0020, and fills the endpoint cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 and Q5, Q6, Q9 in the tile Rata-rata Respons Pertama. Q2 and D2 in the floorplan and the layout. Q3 and Q7 in the workload list and its mark. Q4 in the late list (five rows, links). Q8 in the menu table. A1 in the late-time format, A4 in the refresh, A6 in the late-row fields, A7 in the list loading mode.
- [x] No business rule or term is invented. New UI text only: the title, the tile labels and hints, the empty texts, and "Data pukul", written with `docs/DESIGN.md` wording. The terms are the FRM-IT-03 §XVII names in title case (DS-W02).
- [x] Each AC names its screen or `-`, and stays testable. Every AC with a screen appears in an `Elements` row of `ui.md`, except AC2 to AC4 and AC24 (menu and access), which appear in the Menu table and the Permission matrix.
- [x] The one screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Decide the endpoints: one read per card or one read for the page. S7 adds cards later, and a `.strict()` answer must not grow (L034).
2. Decide how the service finds the first assignment time: the `assigned` history row of S5, or a new column.
3. Decide the late predicate so that S6 (the flag on the detail) and S12 use one definition.
4. Decide the indexes for the late read and the 30-day read (S5 left `(status, target_at)` to the query that needs it).
5. Record the dependency on the S6 first-response fact (BR9, A5) as a check at the contract lock.

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, the `Delta to module-level docs` rows 5 to 9, this note, the endpoint cells of `ui.md`, and ADR 0020. The DESIGN review (step 7) and the plan are next.

Approach: three small reads, one per card, computed at the request from the current rows with one server `now`. One late predicate that S6 shares. The first assignment comes from the S5 history, and the first response from the S6 column. One index migration.

Self-review of part B, run on the files at this commit:

- [x] Permission keys (none), delete strategy (none), and contract compatibility (additive) are decided (`SOP decisions`).
- [x] The Consumer rule holds. Each of the three endpoints names its `ui.md` consumer. Every `ui.md` data name (`count`, `items`, `number`, `title`, `target_at`, `late_minutes`, `assignee`, `person`, `is_it_staff`, `open_count`, `late_count`, `average_minutes`, `ticket_count`, `generated_at`) has its source in [api.md](api.md).
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist: every file the change needs exists; each item has a status; no Zod fields or column types are copied; the Permission matrix has no empty cell; `data.md` has the `Normalization` table and the `Reference check`; the `Abuse cases` table exists.
- [x] L137: no invariant is added, so no fixture or script can break.
- [x] L062: the module docs name rules and contracts. The lock steps and the test list belong to the plan.

Open items for the plan (not user questions): the S6 checks of [flow.md](flow.md) → Contract lock check at T4; one `EXPLAIN` per read; the agreement test of `isTicketLate` and the late SQL; the agreement test of `is_it_staff` and the S5 picker; the update of `apps/api/docs/DATABASE.md` and the Postman collection.

## Open questions

None for the user. A5 waits on the S6 design; the coordinator sequences the S6 and S12 locks.

## Multiple IT staff per ticket

Implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`). See [assignment → Multiple IT staff per ticket](../assignment/README.md#multiple-it-staff-per-ticket) and [ADR 0025](../../../architecture/0025-ticket-helpers.md). The workload open count counts PIC and helper tickets; the late count and the late list stay with the PIC; a former IT Staff helper stays visible (BR46, AC104).
