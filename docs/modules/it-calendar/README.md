# IT work calendar

Status: implemented (contract `f17697e`; BE merged in PR #117, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18). Plan: [2026-12-16-it-calendar](../../plans/2026-12-16-it-calendar.md).
Owner modules: backend `apps/api/src/modules/application/it-calendar/`, contract `packages/shared/src/it-calendar/`, frontend `apps/web/src/features/it-calendar/`
Base path: `/api/app/it-calendar` (web route `/it-calendar`)
Decision record: [ADR 0019](../../architecture/0019-it-work-calendar-read.md)
Design files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md)
Plans: [2026-12-16-it-calendar](../../plans/2026-12-16-it-calendar.md)
Slice: S11 of `docs/prd/README.md` → Delivery slices (milestone [`it-calendar`](https://github.com/mandalikaitdeveloper/ticketing/milestone/11), issues #53 to #57)

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A reference to another slice says "S2 BR27", "S5 BR4", and so on. The IT Staff accounts of the FRM test data are named S1 and S2. The text says "IT Staff S1" to tell them from the slices.

## Purpose

Employees ask the IT team again and again what IT works on now. The IT work calendar answers that question for every user. It shows the assigned tickets of IT as bars on a month, a week, or a day list. The content comes from the tickets, so nobody types data twice (FRM-IT-03 §X, `K`).

## Problem and impact

- **Problem.** An employee cannot see the work of IT, so IT gets questions about the queue all day (FRM-IT-03 §XI no. 22, `K`). The Requester sees only own tickets (S2 BR12). The IT Admin sees the queue (S5), but the IT Staff and the other employees have no view of the whole workload over time.
- **Who has it.** Every Requester, every IT Staff, and the IT Admin. FRM-IT-03 §IV gives "Melihat kalender kerja IT" to every actor. The three Jabatan presets hold `ticketing:calendar:read`.
- **Outcome.**
  1. Every user who holds `ticketing:calendar:read` opens the menu "Kalender IT" and sees the IT work of a month or a week (a day list on a phone).
  2. Each bar shows the title and the IT Staff name over the dates of its status label: Dijadwalkan, Dikerjakan, Menunggu pemohon, or Selesai.
  3. Each user gets only the data that the user may see. Another employee sees five fields. The Requester of the ticket and the IT team see the priority and the "Lewat target" mark too.
  4. Holidays have a grey background and their name.
  5. The calendar is read only. A target changes in the ticket detail (S5).
- **Success signal.** QA cases KL-01 to KL-08 of FRM-IT-03 §XXIII pass, with KL-01 to KL-05 (Wajib) first. The API answer for a Requester holds no field outside the five of FRM §X for another person's ticket (KL-04, WB-13).
- **Non-goals.** No write action in the calendar. No event that is not a ticket (no meeting, no leave of IT Staff, no shift). No export, no print, no iCal feed. No drag and drop of bars. No email or chat reminder. No department filter. No new permission key.
- **Affected modules and data.** Reads the tickets of S2 with the assignment of S5, the work times of S6 (start of process, resolve, overdue mark, close after resolve), and the holiday list of S8. Adds one menu entry for every holder of `ticketing:calendar:read`. Adds a helper text under the title field of the S2 create form (BR19). No table is written by this slice [Likely: the design confirms it].

## Decided before S11 (binding, not asked again)

| Source | Decision |
|---|---|
| rbac BR1, BR8 (replaced S1 BR2, BR14) | The keys come from the ERP at each request. An `is_system` account passes a non-actor key and never acts as a Requester. A person without `ticketing:calendar:read` gets 403. |
| S1 Q11; `docs/product-context.md` → Ticket Statuses | No approval step. The FRM actor Penyetuju and the status "Menunggu persetujuan" do not exist. |
| S2 BR8, BR27 | A ticket can have no department. It shows "Tanpa departemen". |
| S2 BR10 | User text shows as text, never as HTML. |
| S2 BR18; ADR 0015 decision 4 | Times are stored in UTC and shown in Asia/Jakarta. The zone is one constant. |
| S5 BR4, BR18 | An assigned ticket has an IT Staff, a priority, and a target time. The Requester of a ticket sees its priority, target, and IT Staff name. |
| S5 BR22, AB18 | The IT Admin opens any ticket. A Requester opens only own tickets (404 for another). The IT Staff detail rule comes with S6. |
| `AGENTS.md` → Frontend rules | Ticketing keeps Poppins, its palette, and shadcn/ui. The FRM text "SAP Fiori Morning Horizon, Source Sans 3" (§XVI) does not apply. |

## Actors and permissions

S11 added no permission key. The gate is `ticketing:calendar:read` (rbac BR2, 2026-12-17). History: the gate was the derived role of the removed model.

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | Open the calendar. Filter by IT Staff, status label, and "Tiket saya". See five fields of every shown ticket, and the number, priority, and "Lewat target" mark of own tickets. "Buka tiket" on own tickets only | `ticketing:calendar:read` and `ticketing:ticket:read-own` (replaced `ticketing:role:requester`, rbac 2026-12-17) | all shown tickets (five fields); own tickets (extended fields) | implemented |
| IT Staff | Open the calendar. Filter by IT Staff, request type, and status label. See the extended fields of every shown ticket. "Buka tiket" follows the S6 detail rule (A1) | `ticketing:calendar:read` and `ticketing:ticket:read-assigned` (replaced `ticketing:role:it-staff`, rbac 2026-12-17) | all shown tickets | implemented |
| IT Admin | The same as IT Staff. "Buka tiket" on every ticket (S5 BR22) | `ticketing:calendar:read` and `ticketing:ticket:read-all` (replaced `ticketing:role:it-admin`, rbac 2026-12-17) | all shown tickets | implemented |
| `is_system` account | Passes the non-actor key `ticketing:calendar:read` (rbac BR8); `can_open` follows the keys that it holds | none (bypass) | all shown tickets | implemented |
| Account without `ticketing:calendar:read` | Nothing. 403 on the calendar read | none | none | implemented |

## Scope

In scope:
- One read of the calendar items for a date window of at most 62 days, filtered on the server by the keys of the viewer.
- The list of IT Staff for the filter, readable by every holder of `ticketing:calendar:read` (id and name only).
- The holidays of the window, from the S8 list.
- The screen "Kalender IT": month and week on a desktop, a day list on a phone, a summary on click, filters, URL state, empty and error states.
- The menu entry "Kalender IT" for every holder of `ticketing:calendar:read`.
- The helper text under the title field of the create form (delta to S2, BR19).

Out of scope:
- Every write. A target changes in the ticket detail (S5, FRM §XVIII).
- The data of S6 and S8. S11 reads them and adds no column for them (Q1).
- The bell (S9) and the dashboard (S7, S12).

## Codebase findings

CodeGraph: this worktree has no `.codegraph/`. The findings come from file reads of this worktree at `7ef1571` (S1, S2, S3, S5 contracts). [Certain]

- Exists: `Ticket` has `status`, `assignee_id`, `priority`, `target_at`, `department_id`, `type`, `title`, `created_at`, and `updated_at` (`apps/api/prisma/schema.prisma:242-276`). `TicketChange` has `type`, `actor_id`, `before`, `after`, and `created_at` (`:278-296`). [Certain]
- Exists: `TicketChangeType` has `assigned` and `reassigned` (`schema.prisma:205-217`). The time of the latest assignment is the `created_at` of the latest of these two history rows. S5 added no `assigned_at` column (`docs/modules/ticket/assignment/data.md:79`). [Certain]
- Exists: `TicketStatus` holds `new`, `in_progress`, `waiting_requester`, `resolved`, `closed`, `rejected`, and `cancelled` (`schema.prisma:182-190`). [Certain]
- History: `deriveRole`, `requireRole`, and the three role keys existed at design time. They are removed; the calendar uses `ticketing:calendar:read` and the `ticketing:ticket:read-*` keys (rbac, 2026-12-17). [Certain]
- Exists: the person list `GET /api/app/persons?it_staff=true` needs `ticketing:person:read` (`docs/modules/department/api.md`). The calendar reads its own IT Staff list with `ticketing:calendar:read`. [Certain]
- Exists: ADR 0015 holds the zone constant `Asia/Jakarta` and the working-day predicate in `apps/api/src/lib/working-time.ts` (decisions 1, 3, 4). [Certain]
- Exists: the web has `date-fns` 4 and `react-day-picker` 10 (`apps/web/package.json:60`, `:67`) and a date picker `apps/web/src/components/ui/calendar.tsx`. No month grid of events exists. [Certain]
- Reuse: `requirePerm` for the gate, the zone constant of ADR 0015, the S2 rule "Tanpa departemen", the status pill of `apps/web/src/components/ui/status-pill.tsx`.
- Affected: the S2 create form gets a helper text under "Judul" (BR19, Q2). The S2 FE track is not built yet (`docs/prd/README.md` row S2, `contract-locked`).
- Affected: the menu (`docs/modules/navigation.md`) gets "Kalender IT" for every holder of `ticketing:calendar:read`.
- Not found: `assigned_at`, `started_at`, `resolved_at`, `closed_reason`, an overdue mark, and a holiday table. The ticket data says that S5, S6, and S10 add them when they need them (`docs/modules/ticket/data.md:95`). The start of process, the resolve time, the overdue mark, and the close after resolve come from S6. The holidays come from S8. Both slices run in parallel and are not locked. [Certain]
- Not found: a read of tickets for every holder of a read key. Every ticket read so far is scoped to the own tickets or to the IT Admin. [Certain]

### Practice

- Practice: an API returns only the properties that the caller may see, and the server filters them, not the client. OWASP API Security Top 10 2023, API3 Broken Object Property Level Authorization, <https://owasp.org/API-Security/editions/2023/id/0xa3-broken-object-property-level-authorization/> (search result, 2026-12-16), and OWASP WSTG-APIT-03 "Testing for Excessive Data Exposure", <https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/12-API_Testing/03-Testing_for_Excessive_Data_Exposure> (search result). WSTG compares the answers of users with different rights. FRM §XV says the same: "API kalender hanya mengirim data yang boleh dilihat penerimanya". So BR9 and AB1. [Certain]
- Practice: an API limits the number of records in one answer. OWASP API Security Top 10 2023, API4 Unrestricted Resource Consumption, <https://owasp.org/API-Security/editions/2023/fr/0xa4-unrestricted-resource-consumption/> (search result, 2026-12-16). FRM §XIV limits the window to 62 days. The item cap of BR21 comes from the user volume answer (Q8). [Likely]
- Practice: a calendar of one resource offers day, week, and month views. A month cell holds 3 appointments in the cozy size, and a "More" link gives the rest. On a phone the month view becomes a date picker plus a list of the selected day. SAP Fiori design guidelines, "Single Planning Calendar", <https://www.sap.com/design-system/fiori-design-web/v1-154/ui-elements/single-planning-calendar/usage> (search result, 2026-12-16). FRM §XVIII has the same 3 bars and "+N lainnya" and a day list on the phone. [Likely]
- Practice: a planning calendar that compares several persons is a separate control (one row per person). SAP Fiori, "Planning Calendar", <https://www.sap.com/design-system/fiori-design-web/v1-142/ui-elements/planning-calendar/usage> (search result). FRM §XVIII asks for a month and week grid with a staff filter, not one row per staff. So S11 follows the single-calendar layout. [Likely]
- Practice: a published IT work schedule is readable by the people who may read the underlying records. Micro Focus Service Manager, "Forward Schedule of Change", <https://docs.microfocus.com/SM/9.61/Codeless/Content/change/concepts/Change_Mgmt/Change_Mgmt_Forward_Schedule.htm> (search result). ServiceNow limits a change schedule to its owner unless it is shared, <https://www.servicenow.com/docs/r/it-service-management/change-management/change-schedules-view.html> (search result). FRM §X (`K`) chose the open model with a field limit. [Likely]
- Practice: a grid of dates is one stop in the Tab order, and arrows move inside it. W3C WAI-ARIA APG, "Grid Pattern", <https://www.w3.org/WAI/ARIA/apg/patterns/grid/> (search result, page not opened). FRM §XVIII asks for Tab to each bar and Enter to open it. The design picks one and says why. [Guessing]
- Practice: personal data is shown only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2), <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article number from a secondary summary, as in S1, S2, and S5). The IT Staff name is shown to every user by a company decision (FRM §X, `K`). The Requester name is never shown in the calendar (BR9). [Likely]
- Practice: FRM-IT-03 §IV, §X, §XIV, §XV, §XVI, §XVII (Judul), §XVIII, §XIX, §XXIII (KL-01 to KL-08, BB-38), §XXV, §XXVI no. 7, and the SA draft (F-24, BR-18, BB-34, WB-13) hold the company rules for this slice. The marks `K` and `R` are those of the FRM.

### Recommendation

1. Build one read for every holder of `ticketing:calendar:read` with a server-side field filter by viewer (BR9). The web never hides a field that the server sent.
2. Read the S6 times and the S8 holidays as they are. Add no column for them. Lock S11 after S6 and S8 (Q1).
3. Compute the bar dates on the server in Asia/Jakarta, so the web copies no status rule (BR3 to BR7).
4. Keep S11 one slice: 24 rules and 47 examples, a read only, no migration [Likely].

### Weak points of the request

1. **S11 needs data that no locked contract has. Resolved by Q1.** The bar dates need the latest assignment time, the first start of process, the last resolve time, the overdue mark, and the difference between "closed after resolve" (T14) and "closed without response" (T15). S6 owns all of these, and S10 owns T15. The holiday shade needs the S8 list. The S11 lock waits for S6 and S8, then rebases. If S6 or S8 do not provide a fact that BR3 to BR6 or BR13 need, that is a blocker for `ARC` at the lock (flow §5). Evidence: `docs/modules/ticket/data.md:95`; `docs/prd/README.md` row S11 said "Depends: V1 release" only before D11 (2026-12-17).
2. **The type filter conflicts with the field limit. Resolved by Q3.** FRM §XVIII lists the filter "jenis permintaan" for everyone. FRM §X (`K`) does not give the type to another employee. A Requester with the type filter could find every "Permintaan akses" of other people. The type filter is for IT Staff and IT Admin only (BR11).
3. **Titles of V1 tickets were not written for a public calendar. Resolved by Q2.** The calendar comes in V2. The helper text "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." goes into the S2 create form from V1 (BR19). This changes a screen of S2, outside this folder. The S2 FE track is not built yet. The coordinator must pass the change to S2 in time, or V1 titles stay without the warning. Evidence: FRM §X, §XVII row Judul; `docs/modules/ticket/ui.md:109`.
4. **FRM gives no rule for a reassign or a reopen. Resolved by Q4 and Q5.** A reassigned `new` ticket starts its bar at the latest assignment. A reopened ticket (T13) keeps one bar from the first start of process. Evidence: FRM §X shows one range per label and nothing more.
5. **The ticket number is not in the five fields. Resolved by Q7.** Another employee does not get the number. The Requester of the ticket and the IT team get it. Evidence: FRM §X (`K`).
6. **"Target terlewati" during a wait. Resolved by Q6.** The target stops while a ticket waits (FRM §VIII). The calendar uses the overdue mark of S6 and has no rule of its own. Evidence: FRM §X row Menunggu pemohon.
7. **The staff filter needs a staff list that a Requester can read.** The person list is IT Admin only (`docs/modules/department/api.md:23`). The calendar needs its own list with id and name only (BR11). No other field of a person leaves the server.
8. **FRM "Semua peran" includes the Penyetuju.** That FRM actor does not exist (S1 Q11). Void, no question.
9. **The FRM style text conflicts with the repo.** FRM §XVI names SAP Fiori Morning Horizon and Source Sans 3. The repo keeps Poppins, its palette, and shadcn/ui (`AGENTS.md` → Frontend rules). The repo rule wins. FRM §XIX colors map to the existing status tokens.
10. **No item cap in the FRM. Resolved by Q8.** A window of 62 days can hold many tickets. The user expects under 300 tickets per month. BR21 caps one answer at 2 000 items.

Conflicts with S1, S2, S5 decisions: weak point 3 (an S2 screen changes, recorded as a delta). No other conflict found.

## Deviation from FRM-IT-03

| FRM text | Mark | S11 rule | Source |
|---|---|---|---|
| §XVIII filter "jenis permintaan" for every user | none | For IT Staff and IT Admin only. The server refuses it from a Requester (BR11) | user Q3 |
| §XVI style "SAP Fiori Morning Horizon, Source Sans 3" | none | Ticketing keeps Poppins, its palette, and shadcn/ui | `AGENTS.md` → Frontend rules |
| §X actor "Penyetuju" in "Semua peran" | `K` | The actor does not exist | S1 Q11 |

## Business rules

For the planned update to BR4, see [assignment BR29, BR34 and BR35](../ticket/assignment/README.md#planned-start-and-finish).
The [calendar screen](ui.md#planned-start-and-finish) retains the actual start after work begins.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | A person opens the calendar with `ticketing:calendar:read`. The three presets hold it. An `is_system` account passes, because it is not an actor key. An account without the key gets 403. | FRM-IT-03 §IV, §X (`K`); S1 BR2, BR14; rbac BR6, BR8 | guard | implemented |
| BR2 | The calendar shows tickets only, from the ticket data. It has no write action and no other kind of event. | FRM §X (`K`), §XVIII | service + web | implemented |
| BR3 | A ticket shows with one status label. "Dijadwalkan": status `new` with an assignee. "Dikerjakan": `in_progress`. "Menunggu pemohon": `waiting_requester`. "Selesai": `resolved`, and `closed` after a resolve (T14). Every other ticket does not show: `new` without an assignee, `rejected`, `cancelled`, and `closed` without a response (T15). | FRM §X (`K`), KL-02, KL-03; S1 Q11 | service | implemented |
| BR4 | A "Dijadwalkan" bar starts on the day of the latest assignment (T6 or T8) and ends on the day of the target. When the ticket is overdue, it ends today. | FRM §X; user Q4 | service | implemented |
| BR5 | A "Dikerjakan" or "Menunggu pemohon" bar starts on the day of the first start of process (T7) and ends on the day of the target. When the ticket is overdue, it ends today. | FRM §X; user Q5, Q6 | service | implemented |
| BR6 | A "Selesai" bar starts on the day of the first start of process and ends on the day of the last resolve (T12). | FRM §X; user Q5 | service | implemented |
| BR7 | "Overdue" is the "Lewat target" mark of S6, with no rule of its own. "Today" and every bar day are calendar days in Asia/Jakarta. | user Q6; S2 BR18; ADR 0015 decision 4 | service | implemented |
| BR8 | A request names a window `from` and `to` as dates. `to` is not before `from`. The window has at most 62 days, both ends included. A ticket shows when its bar has at least one day in the window. | FRM §XIV | shared schema + service | implemented |
| BR9 | Every viewer gets the title, the department ("Tanpa departemen" when empty), the IT Staff name, the status label, and the bar dates. The Requester of the ticket, the IT Staff, and the IT Admin also get the ticket number, the priority, and the "Lewat target" mark. Nobody gets the description, a reply, an attachment, the type, or the Requester identity in the calendar. The server leaves out every field that the viewer may not see. | FRM §X (`K`), §XV; user Q7; OWASP API3:2023 | service + shared schema | implemented |
| BR10 | "Buka tiket" shows only when the viewer may open the ticket detail under the detail rule of the ticket (S2, S5, S6). The server sends the answer with each item. | FRM §XVIII, KL-05; S5 BR22 | service | implemented |
| BR11 | The filters are: IT Staff, status label, request type, and "Tiket saya". The request type filter needs `ticketing:ticket:read-assigned` or `ticketing:ticket:read-all`. "Tiket saya" needs `ticketing:ticket:read-own` and keeps the own tickets. The server refuses a filter without its key. The IT Staff filter offers every person who holds `ticketing:ticket:work` at the last login, with id and name only. | FRM §XVIII; user Q3; S1 BR7; rbac BR10, BR14 | guard + service | implemented |
| BR12 | The desktop has a month view and a week view. A phone has a list per day. The week starts on Monday. Navigation has "Sebelumnya", "Berikutnya", and "Hari ini". | FRM §XVIII | web | implemented |
| BR13 | A holiday of the S8 list has a grey background and its name, in every view. | FRM §XVIII, KL-07; user Q1 | service + web | implemented |
| BR14 | A bar shows "<title> · <IT Staff name>". | FRM §XVIII | web | implemented |
| BR15 | A month cell shows at most three bars. The rest shows as "+N lainnya". | FRM §XVIII | web | implemented |
| BR16 | A click or Enter on a bar opens a summary with the fields of BR9 that the viewer has. The bars are reachable by keyboard. | FRM §XVIII | web | implemented |
| BR17 | The URL holds the view, the date, and the filters. The same URL in a new tab shows the same calendar. | FRM §XVIII, KL-07 | web | implemented |
| BR18 | An empty window shows "Belum ada pekerjaan IT pada periode ini." A failed read shows a short message and "Coba lagi". | FRM §XVIII, KL-08 | web | implemented |
| BR19 | The create form of S2 shows under "Judul": "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." It shows from V1. | FRM §X (`R`), §XVII; user Q2 | web (S2 screen) | implemented |
| BR20 | The menu "Kalender IT" shows for every holder of `ticketing:calendar:read`. | FRM §XVI | web | implemented |
| BR21 | One answer holds at most 2 000 items. A window with more items is refused, and the screen asks for a smaller view or a filter (A2). | user Q8; OWASP API4:2023 | service | implemented |
| BR22 | The title shows as text, never as HTML, in the bar and in the summary. | FRM §XV, BB-38; S2 BR10 | web | implemented |
| BR23 | The IT Staff name is the current name of the assignee. | S5 history read (current name); FRM §X | service | implemented |
| BR24 | Each status label has its color from the existing status tokens and always its text. | FRM §XIX | web | implemented |

## Acceptance criteria

Persons: Rina and Dani (Requester, department `gudang`, display name "Gudang"), Gita (Requester, no department), IT Staff S1 (Rani Pratama), IT Staff S2 (Budi Santoso), A1 (IT Admin), Z (`is_system`, no Ticketing key), Noa (no Ticketing key). Rina is P1 and Dani is P2 of FRM §XXII.

Fixture tickets (all times Asia/Jakarta, UTC+7). "Today" is Wed 13 Jan 2027 10:00.

| Ticket | Requester | Facts | Expected label and bar |
|---|---|---|---|
| TKT-1 "Printer gudang" | Rina | `new`, assigned to S1 Mon 11 Jan 09:00, target Fri 15 Jan 17:00, priority medium | Dijadwalkan, 11–15 Jan |
| TKT-2 "Email tidak masuk" | Dani | `in_progress`, start Tue 5 Jan 08:00, target Fri 8 Jan 17:00, S6 marks it overdue | Dikerjakan, 5–13 Jan, Lewat target |
| TKT-3 "VPN putus" | Rina | `waiting_requester`, start Thu 7 Jan 09:00, target Tue 19 Jan 17:00 | Menunggu pemohon, 7–19 Jan |
| TKT-4 "Akses folder" (type `access`) | Dani | `resolved`, start Mon 4 Jan 10:00, resolved Wed 6 Jan 15:00 | Selesai, 4–6 Jan |
| TKT-5 "Ganti mouse" | Gita | `closed` after a resolve, start Mon 4 Jan 10:00, resolved Tue 5 Jan 11:00 | Selesai, 4–5 Jan, "Tanpa departemen" |
| TKT-6 "Laptop lambat" | Rina | `new`, no assignee | not shown |
| TKT-7 | Dani | `rejected` | not shown |
| TKT-8 | Rina | `cancelled` | not shown |
| TKT-9 | Dani | `closed` without a response (T15) | not shown |

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given Rina, S1, A1, and Z, when each opens the calendar for 11–17 Jan 2027, then each gets 200. | Kalender IT | route test, QA black box (KL-01) |
| AC2 | BR1 | Given Noa (no Ticketing key), when Noa reads the calendar, then the answer is 403. Without a session the answer is 401. | - | route test |
| AC3 | BR2 | Given A1 opens the calendar, then no bar or summary has an action that changes a ticket. | Kalender IT | QA black box |
| AC4 | BR3 | Given the fixtures, when A1 reads 1–31 Jan 2027, then TKT-1 to TKT-5 show with the labels of the fixture table. | Kalender IT | service test, QA black box (KL-02) |
| AC5 | BR3 | Given the fixtures, when A1 reads 1–31 Jan 2027, then TKT-6, TKT-7, TKT-8, and TKT-9 are not in the answer. | Kalender IT | service test, QA black box (KL-03) |
| AC6 | BR4 | Given TKT-1, then its bar is 11–15 Jan 2027. | Kalender IT | service test |
| AC7 | BR4 | Given TKT-10 assigned to S1 Mon 11 Jan 09:00, reassigned to S2 Tue 12 Jan 14:00, target Fri 15 Jan 17:00, status `new`, then its bar is 12–15 Jan with the name of S2. | Kalender IT | service test |
| AC8 | BR4, BR7 | Given TKT-11 is `new`, assigned Mon 4 Jan 09:00, target Thu 7 Jan 17:00, and S6 marks it overdue, then on 13 Jan its bar is 4–13 Jan. | Kalender IT | service test |
| AC9 | BR5 | Given TKT-2, then its bar is 5–13 Jan (overdue, ends today), not 5–8 Jan. | Kalender IT | service test |
| AC10 | BR5 | Given TKT-3, then its bar is 7–19 Jan. | Kalender IT | service test |
| AC11 | BR5, BR7 | Given TKT-12 `waiting_requester`, start Mon 4 Jan, stored target Fri 8 Jan 17:00, then its bar is 4–8 Jan, because S6 never marks a waiting ticket overdue (S6 flow.md → Lateness mark). | Kalender IT | service test |
| AC12 | BR6 | Given TKT-4, then its bar is 4–6 Jan. | Kalender IT | service test |
| AC13 | BR6 | Given TKT-13: start Mon 4 Jan 10:00, resolved Tue 5 Jan, reopened Thu 7 Jan (T13), resolved again Fri 8 Jan 16:00, then its label is Selesai and its bar is 4–8 Jan. | Kalender IT | service test |
| AC14 | BR7 | Given TKT-14 started Tue 5 Jan 2027 23:30 (16:30 UTC), then its bar starts on 5 Jan. Given TKT-15 started Wed 6 Jan 00:30 (Tue 5 Jan 17:30 UTC), then its bar starts on 6 Jan. | Kalender IT | service test |
| AC15 | BR8 | Given A1 reads `from` 2027-01-01 and `to` 2027-03-03 (62 days), then the answer is 200. | - | route test |
| AC16 | BR8 | Given A1 reads `from` 2027-01-01 and `to` 2027-03-04 (63 days), or `to` before `from`, or a date that is not a calendar date, then the answer is 422 and no item is sent. | - | route test |
| AC17 | BR8 | Given A1 reads 11–17 Jan 2027, then TKT-1, TKT-2, and TKT-3 show, and TKT-4 (4–6 Jan) and TKT-5 (4–5 Jan) do not. | Kalender IT | service test |
| AC18 | BR9 | Given Dani reads 1–31 Jan, then the item of TKT-1 (of Rina) shows exactly the title, the department "Gudang", the IT Staff name, the label, and the dates. The answer also holds the technical fields of [api.md](api.md): the id of the IT Staff, the slug of the department, and `can_open` (false for Dani). It has no number, priority, mark, type, description, or Requester. | Kalender IT | route test, QA black box (KL-04) |
| AC19 | BR9 | Given Dani reads 1–31 Jan, then the item of TKT-2 (his own) also has `TKT-2`, the priority, and the mark "Lewat target". | Kalender IT | route test |
| AC20 | BR9 | Given S1 reads 1–31 Jan, then every item has the number, the priority, and the mark when it applies. | Kalender IT | route test |
| AC21 | BR9 | Given Dani reads 1–31 Jan, then the item of TKT-4 (type `access`, his own) has the title "Akses folder" as typed. Given Rina reads the same window, then she sees the title "Akses folder" as typed and no type. | Kalender IT | route test, QA black box (KL-06) |
| AC22 | BR9 | Given Dani reads 1–31 Jan, then TKT-5 shows the department "Tanpa departemen". | Kalender IT | visual |
| AC23 | BR10 | Given Dani clicks the bar of TKT-1, then the summary has no "Buka tiket". Given Rina clicks it, then the summary has "Buka tiket", which opens `/ticket/1`. | Kalender IT | route test, QA black box (KL-05) |
| AC24 | BR10 | Given A1 clicks any bar, then the summary has "Buka tiket". | Kalender IT | route test |
| AC25 | BR11 | Given S1 filters the type `access`, then only TKT-4 shows in 1–31 Jan. | Kalender IT | service test |
| AC26 | BR11 | Given Rina sends the type filter, then the answer is refused (403) and no item is sent. | - | route test (AB2) |
| AC27 | BR11 | Given Rina chooses "Tiket saya", then TKT-1 and TKT-3 show, and TKT-2, TKT-4, and TKT-5 do not. Given S1 sends "Tiket saya", then the answer is refused (403). | Kalender IT | route test |
| AC28 | BR11 | Given Rina filters IT Staff S1, then only the bars with S1 as assignee show. An id with no assigned ticket in the window gives an empty answer. A former IT Staff who still holds an open ticket shows it. The filter list offers current IT Staff (S1 and S2) with names only. | Kalender IT | route test |
| AC29 | BR11 | Given Rina filters the label "Selesai", then TKT-4 and TKT-5 show and no other. | Kalender IT | service test |
| AC30 | BR12 | Given a desktop on 13 Jan 2027, when the user opens the calendar, then the month view of January 2027 shows, with Monday as the first column. "Hari ini" from February returns to January. | Kalender IT | visual |
| AC31 | BR12 | Given a phone width, then the calendar is a list per day. | Kalender IT | visual |
| AC32 | BR13 | Given S8 lists 24 and 25 Dec 2026 as holidays, when the user opens December 2026, then both days have a grey background and the holiday name. | Kalender IT | visual, QA black box (KL-07) |
| AC33 | BR14 | Given TKT-1, then its bar text is "Printer gudang · Rani Pratama". | Kalender IT | visual |
| AC34 | BR15 | Given five bars cover Mon 11 Jan, then the month cell shows three bars and "+2 lainnya". "+2 lainnya" lists all five. | Kalender IT | UI test |
| AC35 | BR16 | Given the keyboard only, when the user presses Tab to a bar and Enter, then the summary opens. | Kalender IT | UI test |
| AC36 | BR17 | Given S1 shows the week of 11 Jan with the filter "Dikerjakan", when the URL opens in a new tab, then the same week and filter show. | Kalender IT | QA black box (KL-07) |
| AC37 | BR18 | Given the window March 2027 has no item, then the screen shows "Belum ada pekerjaan IT pada periode ini." | Kalender IT | UI test, QA black box (KL-08) |
| AC38 | BR18 | Given the API is down, then the screen shows a short message and "Coba lagi". "Coba lagi" reads again. | Kalender IT | UI test, QA black box (KL-08) |
| AC39 | BR19 | Given Rina opens "Buat Tiket", then the text "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." shows under "Judul". | Buat Tiket | visual |
| AC40 | BR20 | Given Rina, S1, A1, and Z, then each menu has "Kalender IT". Noa sees the Akses Ditolak page. | menu | UI test |
| AC41 | BR21 | Given 2 001 items in a window, when A1 reads it, then the read is refused and the screen asks for the week view or a filter. | Kalender IT | service test |
| AC42 | BR21 | Given 2 000 items in a window and no other candidate (each candidate touches the window), then the answer is 200 with 2 000 items. | - | service test |
| AC43 | BR22 | Given a title `<img src=x onerror=alert(1)>`, then the bar and the summary show the text as typed and run no script. | Kalender IT | UI test (BB-38) |
| AC44 | BR23 | Given ERP changes the name of S1 to "Rani P." and S1 logs in again, then the bar of TKT-1 shows "Rani P.". | Kalender IT | service test |
| AC45 | BR24 | Given the four labels, then each bar and pill has its text and its status color. | Kalender IT | visual |
| AC46 | BR1, BR9 | Given Z (`is_system`, no key), then Z gets the extended fields of every item and "Buka tiket" on every item. | - | route test |
| AC47 | BR9 | Given Rina loses the Requester preset keys and keeps `ticketing:calendar:read` and `ticketing:ticket:read-assigned`, then she reads the calendar with the IT Staff fields. Given she has no Ticketing key, then 403. | - | route test |

QA scope: report needed: black box AC1–AC47 (KL-01 to KL-08 of FRM §XXIII; Wajib first), white box BR1–BR24 (WB-13).

## Abuse cases

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Field leak across viewers | Dani reads the calendar and inspects the raw API answer for the ticket of Rina | Only the five fields. No number, priority, mark, type, description, reply, attachment, or Requester | BR9, S09 | route test (compare answers of Dani, Rina, S1) | implemented |
| AB2 | Inference by a filter | Rina sends the type filter `access` to find access requests of others | Refused (403), no item | BR11 | route test | implemented |
| AB3 | Huge window | A client sends `from` 2000-01-01 and `to` 2099-12-31 | 422, no query runs | BR8 | route test | implemented |
| AB4 | Number enumeration through "Buka tiket" | Dani opens `/ticket/1` by hand after he saw the bar | 404 from the S2 detail rule. The calendar gives no number to Dani | BR9, BR10, S2 BR12 | route test (S2) | implemented |
| AB5 | Script in a title | A Requester writes HTML or a script in the title | Shown as text in the bar and the summary | BR22 | UI test | implemented |
| AB6 | Tampered key hints | A client adds `role=it_admin`, `viewer=…`, or `fields=…` to the query | 422 (strict query). The server reads the keys from the session | BR1, BR9 | route test | implemented |
| AB7 | Staff list as a directory dump | A Requester reads the IT Staff filter list to collect emails or Jabatan | The list has id and name only | BR11 | route test | implemented |
| AB8 | Dense window | A client asks a window with more than 2 000 items | Refused, no oversized answer | BR21 | service test | implemented |

## SOP decisions

Only rules where discovery made a choice. The design adds its own rows.

| Rule | Decision | Reason |
|---|---|---|
| S09 | No organization scope. Every user sees the same shown tickets, filtered by field only | `docs/product-context.md`; FRM §X |
| S01 | No new key of S11 at design time. The gate is `ticketing:calendar:read` (rbac BR2) | rbac BR1, BR2; FRM §IV |
| D10 | The calendar loads one window in one request, with no page | user Q8 (option "Satu periode utuh") |
| A01, A02 | A top-level read-only module `it-calendar`; it reads other tables through Prisma and imports no other feature's service | ADR 0019 decision 1 |
| S05, S09 | The scope comes from the keys of the viewer. One answer shape; `detail` and `can_open` filled per viewer on the server | ADR 0019 decision 2; [flow.md](flow.md) → Viewer filter |
| D11 | N/A: no model | [data.md](data.md) → Delete strategy |
| D09 | One candidate query and one holiday query per read | [data.md](data.md) → Data rules |
| D02 | No new index at design time; the plan decides after `EXPLAIN (ANALYZE)` of the candidate query and the latest assignment row on 10 000 seeded tickets | [data.md](data.md) → Data rules |
| S22 (API4:2023) | The candidate query reads at most 2 001 rows; reaching it refuses the read before any bar is computed | [data.md](data.md) → Data rules |
| H06 | Additive contract only: a new module folder, `CALENDAR_LABEL`, `zCalendarDate`, and the shared ticket detail predicate (no wire change) | [api.md](api.md) → Contract changes |
| DRY (AGENTS.md coding guideline 3) | The ticket detail predicate moves to `packages/shared/src/ticket/` at its second use | ADR 0019 decision 4 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder. The `ARC` records step applies each change below. Other slices may change the same sections: merge the deltas by hand.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/modules/ticket/ui.md` | Create ticket, Elements, row "Judul" | Add the helper text "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." under the input (S11 BR19). It ships with S2 (V1), not with S11 |
| 2 | `docs/modules/ticket/README.md` | Business rules | Add a rule: "The create form says that the title is public in the IT work calendar (S11 BR19, FRM §X)" with one AC (S11 AC39) |
| 3 | `docs/modules/navigation.md` | Menu | Add "Kalender IT" for every holder of `ticketing:calendar:read` (S11 BR20) |
| 4 | `docs/product-context.md` | Domain Vocabulary | Add "Status label (Keterangan)": Dijadwalkan, Dikerjakan, Menunggu pemohon, Selesai (S11 BR3) |
| 5 | `docs/modules/README.md` | Modules table | Add the row `it-calendar` (planned, IT work calendar, slice S11) |
| 6 | `docs/architecture/README.md` | ADR index | Add the row for ADR 0019 |
| 7 | `docs/modules/ticket/flow.md` | Access gate (scope of the detail read) | Add: "The detail scope calls the shared ticket detail predicate of `packages/shared/src/ticket/`. The IT work calendar calls the same predicate for `can_open` (S11 ADR 0019 decision 4)." |
| 8 | `docs/modules/ticket/assignment/data.md` | Reference check, row `tickets.assigned_at` | Add: "S11 reads the latest `assigned` or `reassigned` history row for the calendar (S11 data.md)." |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | FRM §X, §XI no. 22; KL-01 to KL-08 |
| C2 | Actors, permissions, scope | Clear | FRM §IV, §X; S1 BR2, BR14; user Q3, Q7; A1 for the IT Staff detail link |
| C3 | Scope and non-goals | Clear | FRM §X, §XVIII ("hanya untuk dibaca"); user Q1 |
| C4 | Rules and examples | Clear | BR1 to BR24, AC1 to AC47 |
| C5 | Data, lifecycle, delete strategy | Clear | Read only. No table written. Reads S2, S5, S6, S8 data (Q1) |
| C6 | States and transitions | Clear | No transition. BR3 maps the statuses to labels; T13, T14, T15 by Q5 and BR3 |
| C7 | UX flow and list mode | Clear | FRM §XVIII; list mode one window per request (Q8) |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB8; AC14 (time zone), AC16, AC41 |
| C9 | Integrations and background work | N/A | No job, no external call. S8 holidays are a database read |
| C10 | Non-functional, privacy, compliance | Clear | 62 days (FRM §XIV), 2 000 items (Q8), field filter (FRM §XV, OWASP API3), volume under 300 per month (Q8) |
| C11 | Impact on modules and the contract | Clear | New read contract; S2 create form text; menu; depends on S6 and S8 contracts (Q1) |
| C12 | Terminology | Clear | Status labels from FRM §X; delta row 4 adds them to the vocabulary |
| C13 | Completion signal | Clear | AC1 to AC47; KL-01 to KL-08 |

## Clarifications

### Session 2026-12-16

- Q1 (the calendar needs the S6 work times and the S8 holidays; neither is locked) → A: option 1, "Kunci S11 setelah S6 dan S8". S11 reads their data as it is and adds no column. The coordinator locks S6 and S8 first; S11 rebases. (user) Applied to weak point 1, BR5 to BR7, BR13, Scope.
- Q2 (when the helper text under "Judul" shows) → A: option 1, "Sejak V1, di form S2". (user) Applied to BR19, weak point 3, delta rows 1 and 2.
- Q3 (who gets the request type filter) → A: option 1, IT Staff and IT Admin only. The server refuses it from a Requester. (user) Applied to BR11, AC26, AB2, Deviation table.
- Q4 (start of a "Dijadwalkan" bar after a reassign) → A: option 1, the latest assignment. (user) Applied to BR4, AC7.
- Q5 (start of a bar after "Masih bermasalah") → A: option 1, the first start of process, to the last resolve. (user) Applied to BR5, BR6, AC13.
- Q6 (a waiting ticket whose stored target is past) → A: option 1, the overdue mark of S6, no second rule. (user) Applied to BR7, AC11.
- Q7 (does another employee see the ticket number) → A: option 1, no. The number goes to the Requester of the ticket and the IT team. (user) Applied to BR9, AC18, AC19, AB4.
- Q8 (list loading mode, D10; and the ticket volume) → A: one whole window per request, no page; under 300 tickets per month, so the item cap is 2 000. (user) Applied to BR8, BR21, SOP decisions.
- ASSUMPTION A1: the "Buka tiket" link of an IT Staff follows the ticket detail rule of S6 as it is. S11 reads that rule and has none of its own (BR10). Resolved at the rebase: the IT Staff opens the tickets assigned to that person (S6 ADR 0016 decision 7).
- ASSUMPTION A2: a window with more than 2 000 items is refused, not cut. The server counts candidates (a superset of the items, data.md → Data rules), so a window close to the cap can be refused with slightly fewer items. The screen says "Terlalu banyak pekerjaan pada periode ini. Pilih tampilan minggu atau saring per staf." (BR21). At under 300 tickets per month a 62-day window stays far below it.
- ASSUMPTION A3: the "Lewat target" mark of a "Selesai" item is the late mark of S6 for a resolve after the target. S11 shows it and computes nothing (BR7, BR9). Resolved at the rebase: `resolved_at` later than `target_at` (S6 flow.md → Lateness mark).
- ASSUMPTION A4: the IT Staff filter list holds every person with the IT Staff key at the last login, also when the person has no bar in the window (BR11).

### Session 2026-12-16 (design)

- Q9 (the container of the summary) → A: option A, a Dialog on every size, full screen below `sm`. (user) Applied to ui.md → Summary dialog.
- Q10 (the day list on a phone) → A: option A, a week agenda Monday to Sunday, navigation per week. (user) Applied to ui.md → Kalender IT, Phone.
- Q11 (the first view on a desktop) → A: option A, the current month. (user) Applied to ui.md → List state in the URL.
- Q12 ("+N lainnya") → A: option A, a dialog with every bar of that day. (user) Applied to ui.md → Day dialog.

## Ready

Ready: 2026-12-16, user (SA Mikael). The Definition of Ready holds (`feature-discovery` step 7). Next: SA writes the `ui.md` requirements (`feature-design` step 6 part A).

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Self-review of `README.md` and the `ui.md` requirements (Screen flow, Elements, Permission matrix): pass.

- Every user answer Q1 to Q12 is in the docs, and each Clarifications entry still holds.
- No business rule is invented. The four open items are ASSUMPTION rows A1 to A4. The design adds wording only: the empty text with a filter (DS-G06), the error and dense texts, the bar order, and the phone text "Tidak ada pekerjaan.".
- Each AC is a test or a QA black-box step. KL-01 to KL-08 map to AC1, AC4, AC5, AC18, AC23, AC21, AC36, AC32, AC37, and AC38.
- The screen, both dialogs, and the changed S2 element have a Screen flow node and an Elements table. The Permission matrix has no empty cell.

Open questions for `ARC`: map data.md → "Facts read from other slices" to the S6 and S8 contracts at the rebase; confirm that the ticket detail predicate can move to the shared package without a change of behavior.

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Self-review of `api.md`, `data.md`, `flow.md`, and ADR 0019: pass.

- No permission key is added. No model, so no delete strategy. The contract change is additive (H06).
- Consumer rule: `GET /it-calendar/entries` serves the screen and both dialogs; `GET /it-calendar/it-staff` serves the Staf IT select. Every data name of the Elements tables has a source in api.md.
- SOP decisions list the choices with their rule IDs.
- Known risk: seven facts wait for S6 and one for S8 (data.md). The lock cannot start before both contracts are locked (user Q1).

## Open questions

- None for the user. For `ARC` at the lock: S6 must provide the first start of process, the last resolve, the latest assignment time (or S11 reads the S5 history), the overdue and late marks, the close kind (T14 or T15), and the IT Staff detail rule. S8 must provide the holiday dates and names for a window. A missing fact is a blocker at the lock (weak point 1).
