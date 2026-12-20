# Holiday

Status: implemented (contract `6986cff`, [plan](../../plans/2026-12-16-ticket-holiday-category.md); slice S8; BE merged in PR #111, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18)
Owner modules: backend `apps/api/src/modules/application/holiday/`, contract `packages/shared/src/holiday/`, frontend `apps/web/src/features/holiday/` 
Base path: `/api/app/holidays` (web route `/holiday`). Design: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md)
Decision records: [ADR 0015](../../architecture/0015-working-time-and-assignment-validator.md) (working time), [ADR 0017](../../architecture/0017-holiday-calendar-date.md) (calendar date, predicate, today)
Plans: [`2026-12-16-ticket-holiday-category`](../../plans/2026-12-16-ticket-holiday-category.md)
Slice: S8 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-holiday-category`](https://github.com/mandalikaitdeveloper/ticketing/milestone/8)). The category settings of the same slice are in [`../category/README.md`](../category/README.md)

Rule IDs in this file (BR, AC, AB, A, Q) belong to this folder. "category BR3" names a rule of the category folder. "S5 BR9" names a rule of `docs/modules/ticket/assignment/README.md`. The IT Staff accounts of the FRM test data are S1, S2, and S3; the text says "IT Staff S1" to tell them from the slices.

## Purpose

The IT Admin keeps the list of holidays: national holidays, cuti bersama, and company leave days. The target proposal of the assign dialog skips these days like it skips Saturday and Sunday. Slice S10 later counts working days on the same list.

## Problem and impact

- **Problem.** A working day is Monday to Friday, except the dates in the holiday list (`docs/product-context.md` → Domain Vocabulary). Ticketing has no holiday list. The S5 target proposal can fall on a holiday, and the IT Admin must correct it by hand (S5 AC26, weak point 9).
- **Who has it.** The IT Admin gets proposals on holidays. The Requester sees a target on a day that IT does not work. Slices S10 (priority drop) and S11 (IT calendar) need the list.
- **Outcome.**
  1. The IT Admin opens "Pengaturan → Hari Libur" and sees the holidays of one year.
  2. The IT Admin adds one date or a range of dates with one name, renames a holiday, and deletes a holiday.
  3. The screen warns when the holidays of the next year are not entered (FRM-IT-03 §XVII).
  4. The target proposal moves a result on a holiday to the next working day at the same time of day (FRM-IT-03 §VIII).
- **Success signal.** The examples of BB-17 and WB-05 of the SA draft pass with holidays (AC15 to AC18). PG-03 of FRM-IT-03 §XXIII ("Tambah hari libur, lalu Minta info") needs the request-info action (S6) and the working-day count (S10). It passes in S10, not in S8 (Q1).
- **Non-goals.** The working-day count `addWorkingDays` (built by S6, ADR 0016). The priority drop, the reminder, and the close without an answer (S10, Q1). Both read this holiday list (BR10). The IT calendar and its grey holiday cells (S11). A holiday that repeats each year. An import from a file or from a public holiday service. Work hours inside a day (S5 Q2: calendar hours). A holiday per department or per person. Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New holiday data. The S5 target proposal (`proposeTarget` in `apps/api/src/lib/working-time.ts`, the proposal service of the ticket module) gets a holiday-aware day predicate. The sidebar group "Pengaturan" gets one entry. The activity log gets rows.

## Decided before S8 (binding, not asked again)

| Source | Decision |
|---|---|
| ADR 0015 decisions 1 to 3, 5 | One working-time module in `src/lib/`. `proposeTarget(from, hours, isWorkingDay?)` adds calendar hours, then moves a day that is not a working day by 24 hours until a working day. The predicate is an argument. S8 passes a predicate that also refuses holidays. The service loads the holiday dates first. A stored target never moves |
| S5 BR8, BR9, Q2, Q3 | The proposal counts calendar hours. Saturday and Sunday are not working days. The day is the day in Asia/Jakarta |
| S1 BR2, BR14; S5 BR1 | The keys come from the ERP session at each request. An `is_system` account passes a non-actor key, so it passes `ticketing:holiday:read` and `ticketing:holiday:manage` (rbac BR8) |
| S1 BR11 | S8 adds no new key beyond `ticketing:holiday:read` and `ticketing:holiday:manage` (rbac BR2) |
| S2 BR18 | Times are stored in UTC and shown in Asia/Jakarta |
| PRD → Delivery slices | S8 holds F-29 and F-30. It has no ticket transition. It builds in wave W4, after the S5 `be` merge (PRD → Build order, D11), so the S5 backend exists when S8 builds |

## Actors and permissions

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| IT Admin | Read the holiday list, add, rename, delete | `ticketing:holiday:read` and `ticketing:holiday:manage` (IT Admin preset; replaced `ticketing:role:it-admin`, rbac 2026-12-17) | all holidays (one list for the deployment) | implemented |
| `is_system` account | The same as the IT Admin (S1 BR14, S5 Q4) | none (bypass of `requirePerm`; the holiday keys are not actor keys) | all holidays | implemented |
| IT Staff | Nothing in S8. 403. The calendar of S11 shows holidays to every user later | no holiday key | none | implemented |
| Requester | Nothing in S8. 403 | no holiday key | none | implemented |

## Scope

In scope:
- The holiday list of one year, with a Year filter (F-29, FRM-IT-03 §XVII).
- Add one date or a range, rename, and delete (Q2, Q3).
- The warning for a year with no holiday (Q4).
- Holidays in the target proposal of S5 (Q1).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: this worktree has no `.codegraph/` index. The findings come from file reads of this worktree at `7ef1571` (S1, S2, S3, and S5 contracts locked; no S1 to S5 backend built). [Certain]

- Exists: no holiday model, table, schema, route, or screen. `grep -i holiday` finds only docs (`apps/api/prisma/schema.prisma`, `packages/shared/src/`). [Certain]
- Exists: ADR 0015 designs `proposeTarget(from, hours, isWorkingDay?)` with a predicate over a calendar day of Asia/Jakarta (`docs/architecture/0015-working-time-and-assignment-validator.md` decisions 1 to 4). The S5 proposal steps name the S8 change: "S8 passes a holiday-aware day predicate to the same function" (`docs/modules/ticket/assignment/flow.md:141-152`). [Certain]
- Exists: `zDate` accepts a date-only string and turns it into 00:00 UTC (`packages/shared/src/lib/boundary.ts:19-51`). A holiday is a calendar date of Asia/Jakarta. Read as a `Date`, 00:00 UTC is 07:00 in Asia/Jakarta, so a careless mapping can shift a day. `feature-design` must keep the holiday date a plain calendar date on the wire. [Certain]
- Exists: `requirePerm` lets `is_system` pass every key (`apps/api/src/middleware/permission.ts:12-15`). History: `requireRole` of S2 is removed (rbac, 2026-12-17); the holiday routes use `holiday:read` and `holiday:manage`. [Certain]
- Exists: the S5 settings screen "Pengaturan → Target Bawaan" (`docs/modules/ticket/assignment/ui.md:231`) and the S1 screen "Pengaturan → Departemen" (`docs/modules/department/ui.md:33`). S8 adds its entry to the same menu group. [Certain]
- Affected: S5 AC26 says "Given no holiday list exists ... the suggestion is Friday 25 Dec 2026 10:00". It stays true with an empty list. With 24 and 25 Dec as holidays the proposal is Monday 28 Dec (AC15). The S5 docs change in the records step (`Delta to module-level docs`). [Certain]
- Affected: the S5 backend is not built yet. The S8 `be` track changes the S5 proposal service, so it starts after the S5 `be` track merges. [Certain]
- Not found: any working-day count, any date-only boundary helper, any setting screen that lists rows by year.

### Practice

- Practice: Indonesia sets national holidays and cuti bersama each year by a joint decree of three ministers (SKB 3 Menteri). The decree for 2027 was signed on 15 September 2026. It has 18 national holidays and 8 cuti bersama days, 26 dates in total. Kemenko PMK, "Pemerintah Tetapkan 18 Hari Libur Nasional dan 8 Cuti Bersama Tahun 2027", <https://kemenkopmk.go.id/node/6444>; Setneg, <https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027> (search results, 2026-12-16). So one year holds about 26 rows, and the next year is known from mid September (Q4). [Likely]
- Practice: cuti bersama binds civil servants. A private company applies it by its own policy. RCTI+, "Cek SKB 3 Menteri ... Ini Perbedaan Cuti Bersama ASN-Swasta", <https://www.rctiplus.com/news/detail/ekonomi/5473566> (search result, 2026-12-16). So the IT Admin enters the days that the company really observes, and an import of the national list would be wrong for some dates. FRM-IT-03 §VIII names "Hari libur nasional, cuti bersama, dan cuti perusahaan". [Likely]
- Practice: Jira Service Management keeps holidays on an SLA calendar, with a name and a date, an option "Repeat yearly", and an import from an ICS file. Atlassian, "Create and edit SLA calendars", <https://confluence.atlassian.com/servicemanagementserver112/create-and-edit-sla-calendars-1688901051.html> (search result, 2026-12-16). Most Indonesian holidays move each year (lunar and Saka calendars), so a yearly repeat helps little (Q2 option 3). [Likely]
- Practice: Zendesk treats holidays as time outside business hours, so SLA metrics in business hours do not count them. A holiday can span several days and can be set up to two years ahead. Zendesk, "Setting your schedule with business hours and holidays", <https://support.zendesk.com/hc/en-us/articles/4408842938522> (search result, 2026-12-16). This supports the date range (Q2) and the year window (A2). [Likely]
- Practice: a function that only an administrator may call needs its own key check, with default deny. OWASP API Security Top 10 2023, API5, <https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization> (fetched for S5, 2026-12-16). [Certain]
- Practice: FRM-IT-03 §II (Hari kerja), §VIII (Cara menghitung hari kerja: "Perubahan daftar libur berlaku untuk jadwal yang dibuat setelahnya. Isi daftar libur sebelum tahun berjalan dimulai."), §XIII (`holidays`: `date` PK, `name`), §XVII (Pengaturan → Hari libur: "Tanggal dan nama libur. Tandai jika tahun berikutnya belum diisi"), §XXIII PG-03, and the SA draft (F-29, BR-07, BR-15, BB-17, WB-04, WB-05) hold the company rules. [Certain]

### Recommendation

1. Keep one holiday per calendar date with a name, as FRM-IT-03 §XIII. Add a range in one request, stored as one row per date (Q2).
2. Pass a holiday-aware predicate to the S5 `proposeTarget`. Write no new count function (ADR 0015, Q1).
3. Gate every holiday endpoint with `ticketing:holiday:read` or `ticketing:holiday:manage`. Keep the list unpaged and bounded by one year (Q8).
4. Keep S8 one slice with the category settings. The holiday part has 14 rules and the category part has 11 [Likely].

### Weak points of the request

1. **PG-03 cannot pass in S8. Resolved by Q1.** PG-03 needs "Minta info" (S6) and the 5-working-day schedule (S10). In S8 the only consumer of the list is the target proposal. ADR 0015 decision 1 forbids a function without a consumer. Evidence: FRM-IT-03 §XXIII PG-03; ADR 0015.
2. **A date can slip by one day.** `zDate` reads `2026-12-25` as 00:00 UTC (`boundary.ts:19-51`). Asia/Jakarta is UTC+7. A server or a browser that formats that value in another zone shows 24 Dec. The design must keep a calendar date as a date-only value from the database to the screen. Evidence: `packages/shared/src/lib/boundary.ts`; S5 weak point 11.
3. **A change of the list does not move stored targets.** This is the FRM rule (§VIII, §XI no. 16) and ADR 0015 decision 5. An IT Admin who adds a holiday late does not fix the targets already set. The screen text must say so (BR10). [Certain]
4. **Cuti bersama is optional for a private company.** An import of the national list is not the same as the company list (Practice). Manual entry is the cheaper and correct way for 26 rows a year. No weak point in the request; noted for the non-goals.
5. **The list can be edited for past dates (Q3).** The S11 calendar will show the current list. A past proposal used the list of its time. The activity log is the record of the change. Accepted by the user.
6. **S8 changes S5 code that does not exist yet.** The `be` track of S8 depends on the S5 `be` merge. The PRD build order puts S8 in wave W4, after S5 in wave W3 (D11), so the order holds. Evidence: `docs/prd/README.md` → Delivery slices.

Conflicts with S1, S2, S3, or S5 decisions: none. S5 AC26 stays true for an empty list (Delta row).

## Business rules

Status `clear` means the user or a source decided it. Status `assumption (An)` means the rule rests on an ASSUMPTION row of `Clarifications`.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | A person reads the holiday list with `holiday:read` and changes it with `holiday:manage`. The IT Admin preset holds both. An `is_system` account has the same access, because they are not actor keys. A person without the key gets 403, whatever other keys the person holds. The keys are read at each request. | FRM-IT-03 §IV, §XIV (`/api/settings/holidays`: Admin IT); S1 BR2, BR14; S5 BR1; rbac BR1, BR8; OWASP API5 | guard | clear |
| BR2 | A holiday is one calendar date in Asia/Jakarta with a name. One date holds at most one holiday. | FRM-IT-03 §XIII (`date` PK); S2 BR18 | DB + service | clear |
| BR3 | The IT Admin adds holidays with a start date, an optional end date, and one name. Each date from the start to the end, both included, becomes one holiday with that name. Without an end date, only the start date is added. The end date is not before the start date. A range holds at most 14 dates. | user Q2 | shared schema + service | clear |
| BR4 | When one date of an add is already a holiday, the whole add is refused and the answer names every such date. No date of that add is saved. | user Q2 | service + DB | clear |
| BR5 | The name has 1 to 100 characters after the spaces at both ends are removed. | [Guessing] | shared schema | assumption (A1) |
| BR6 | A holiday date is in the years from the current year minus 1 to the current year plus 2, in Asia/Jakarta. | Zendesk (two years ahead) | shared schema + service | assumption (A2) |
| BR7 | A Saturday or a Sunday may be a holiday. It changes no calculation, because Saturday and Sunday are never working days. | FRM-IT-03 §VIII; S5 BR9 | service | assumption (A3) |
| BR8 | The IT Admin renames a holiday of any date, past or future. The date of a holiday never changes: a wrong date is deleted and added again. | user Q3 | shared schema + service | clear |
| BR9 | The IT Admin deletes a holiday of any date, past or future. The row is removed. | user Q3 | service | clear |
| BR10 | A change of the holiday list applies to every calculation made after the change. It applies to the target proposal (S5) and the end of the grace period (S6 BR22). It also applies to the move of the target at an answer (S6 BR13) and the waiting moments (S10 BR3). A time that a ticket already stores does not change because of the list. | FRM-IT-03 §VIII (`R`), §XI no. 16 (`K`); ADR 0015 decision 5; S6 BR13, BR22; S10 BR3 | service | clear |
| BR11 | When the proposed target falls on a Saturday, a Sunday, or a holiday, it moves to the next day that is none of them, at the same time of day. The day is the day in Asia/Jakarta. | FRM-IT-03 §VIII (`R`); SA BR-07; S5 BR9; user Q1 | server calculation | clear |
| BR12 | The list shows the holidays of one year, the earliest date first. The Year filter starts at the current year in Asia/Jakarta and offers the years of BR6. All holidays of the year show at once, with no pages. | user Q8; FRM-IT-03 §XVII | shared schema + service + screen | clear |
| BR13 | From 1 October in Asia/Jakarta, the screen warns when the next year has no holiday. On any day, it warns when the current year has no holiday. | user Q4; FRM-IT-03 §VIII, §XVII | service + screen | clear |
| BR14 | Each add, rename, and delete writes one activity log row with the actor, the dates, and the name. | user Q3; FRM-IT-03 §XVII; rule S02 | controller | clear |

## Acceptance criteria

"Today" in an example is Wednesday 16 Dec 2026 in Asia/Jakarta unless the row names another day. A1 is an IT Admin, S1 an IT Staff, P1 a Requester, Z an `is_system` account without a key (FRM-IT-03 §XXII). All times are Asia/Jakarta. Default hours: `high` 8, `medium` 24, `low` 48 (S5 BR10).

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given A1 is signed in, when A1 opens the holiday list, then the answer is 200. Given Z, the answer is 200 too. | holiday list | route test |
| AC2 | BR1 | Given S1, P1, or a person with the Requester key and the IT Staff key, when the person reads, adds, renames, or deletes a holiday, then the answer is 403 and nothing changes. Given no session, the answer is 401. | - | route test |
| AC3 | BR2, BR3 | Given December 2026 has no holiday, when A1 adds start 24 Dec 2026, end 25 Dec 2026, name "Cuti Bersama Natal", then two holidays exist: 24 Dec and 25 Dec 2026, both named "Cuti Bersama Natal". | add dialog | service test |
| AC4 | BR3 | Given no holiday on 1 Jan 2027, when A1 adds start 1 Jan 2027 with no end date and the name "Tahun Baru Masehi", then one holiday exists on 1 Jan 2027. | add dialog | service test |
| AC5 | BR3 | Given A1 adds start 25 Dec 2026 and end 24 Dec 2026, then the answer is 422 on the end date and nothing is saved. | add dialog | route test |
| AC6 | BR3 | Given A1 adds 1 Mar 2027 to 15 Mar 2027 (15 dates), then the answer is 422 and nothing is saved. Given 1 Mar 2027 to 14 Mar 2027 (14 dates), then 14 holidays exist. | add dialog | route test |
| AC7 | BR4 | Given 25 Dec 2026 is a holiday, when A1 adds 24 Dec 2026 to 26 Dec 2026, then the answer is 409, it names 25 Dec 2026, and 24 Dec and 26 Dec are not saved. | add dialog | service test |
| AC8 | BR2, BR4 | Given 1 Jan 2027 is not a holiday, when two IT Admins add 1 Jan 2027 at the same moment, then one gets success and the other gets 409. One holiday exists on 1 Jan 2027. | - | service test (parallel) |
| AC9 | BR5 | Given A1 adds a holiday with a name of only spaces, or of 101 characters, then the answer is 422 on the name. With 100 characters, the holiday is saved. With "  Nyepi  ", the name is saved as "Nyepi". | add dialog, rename dialog | route test |
| AC10 | BR6 | Given today is 16 Dec 2026, when A1 adds 31 Dec 2024 or 1 Jan 2029, then the answer is 422. When A1 adds 1 Jan 2025 or 31 Dec 2028, the holiday is saved. A date that does not exist (2027-02-30) or a date with a time gives 422. | add dialog | route test |
| AC11 | BR7, BR11 | Given Saturday 16 Jan 2027 is a holiday, when A1 asks the proposal at Friday 15 Jan 2027 10:00 with `medium`, then the proposal is Monday 18 Jan 2027 10:00, the same as without the holiday. | assign dialog | service test |
| AC12 | BR8 | Given 25 Dec 2026 is a holiday named "Cuti Bersama Natal", when A1 renames it to "Hari Raya Natal", then the holiday on 25 Dec 2026 has the new name. A rename request that carries a date gives 422. A rename of 27 Dec 2026, which is not a holiday, gives 404. | rename dialog | route test |
| AC13 | BR9 | Given 24 Dec 2026 is a holiday, when A1 deletes it, then 24 Dec 2026 is not a holiday. A second delete of the same date gives 404. Given 1 Jan 2025 is a holiday (a past date), its delete succeeds too. | holiday list | route test |
| AC14 | BR10 | Given a ticket was assigned on Wednesday 23 Dec 2026 10:00 with `low` and the target Friday 25 Dec 2026 10:00 (S5 AC26), when A1 then adds 24 Dec and 25 Dec 2026 as holidays, then the ticket keeps the target Friday 25 Dec 2026 10:00. | - | service test |
| AC15 | BR11 | Given 24 Dec and 25 Dec 2026 are holidays, when A1 asks the proposal at Wednesday 23 Dec 2026 10:00 with `low`, then the raw result Friday 25 Dec 10:00 is a holiday, Saturday and Sunday follow, and the proposal is Monday 28 Dec 2026 10:00. | assign dialog | service test (BB-17) |
| AC16 | BR11 | Given Monday 18 Jan 2027 is a holiday, when A1 asks the proposal at Friday 15 Jan 2027 20:00 with `high`, then the raw result Saturday 16 Jan 04:00 moves past Sunday and the holiday to Tuesday 19 Jan 2027 04:00. | assign dialog | service test (WB-05) |
| AC17 | BR11 | Given 24 Dec and 25 Dec 2026 are holidays, when A1 asks the proposal at Thursday 24 Dec 2026 10:00 (a holiday) with `high`, then the raw result Thursday 24 Dec 18:00 moves to Monday 28 Dec 2026 18:00. | assign dialog | service test |
| AC18 | BR11 | Given Friday 1 Jan 2027 is a holiday, when A1 asks the proposal at Thursday 31 Dec 2026 10:00 with `medium`, then the raw result Friday 1 Jan 2027 10:00 moves to Monday 4 Jan 2027 10:00 (across the change of year). | assign dialog | service test (WB-04 year case) |
| AC19 | BR10, BR11 | Given 24 Dec and 25 Dec 2026 were holidays and A1 deletes 25 Dec, when A1 asks the proposal at Wednesday 23 Dec 2026 10:00 with `low`, then the proposal is Friday 25 Dec 2026 10:00. | assign dialog | service test |
| AC20 | BR12 | Given holidays on 24 Dec 2026, 25 Dec 2026, and 1 Jan 2027, when A1 opens the list with no year, then it shows 24 Dec and 25 Dec 2026 in that order. With the year 2027, it shows 1 Jan 2027 only. With the year 2028 it shows the empty state. With the year 2030 the answer is 422. | holiday list | route test + QA black box |
| AC21 | BR13 | Given today is 16 Dec 2026, 2026 has holidays, and 2027 has none, when A1 opens the list, then the warning names the year 2027. After A1 adds 1 Jan 2027, the warning is gone. | holiday list | service test + QA black box |
| AC22 | BR13 | Given today is 30 Sep 2026, 2026 has holidays, and 2027 has none, then no warning shows. Given today is 15 Mar 2027 and 2027 has no holiday, then the warning names the year 2027. | holiday list | service test |
| AC23 | BR14 | Given A1 adds 24 Dec to 25 Dec 2026, renames 25 Dec, and deletes 24 Dec, then the activity log holds three rows with the actor A1: one create naming both dates and the name, one update naming 25 Dec and the new name, one delete naming 24 Dec. | - | route test |

QA scope: black box AC1 to AC23, white box BR1 to BR14 (with the category folder in one QA report for slice S8).

## Abuse cases

Permissions and a value that the target proposal of every ticket reads are in scope. Each row becomes one test.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Missing key | A person without `ticketing:holiday:read` (for example a Requester or an IT Staff preset) calls the list. A person without `ticketing:holiday:manage` calls add, rename, or delete | 403. No change. The key check runs before the holiday lookup | BR1 | route test | implemented |
| AB2 | Mass insert | One add asks a range of a year to fill the table | 422 above 14 dates. The global rate limiter caps repeats | BR3, BR6 | route test | implemented |
| AB3 | Tampered fields | An add or rename carries `id`, `created_at`, or a date on a rename | 422 for each unknown field | BR8 | route test | implemented |
| AB4 | Parallel add | Two adds of the same date at the same moment | One success, one 409. One row | BR2, BR4 | service test (parallel) | implemented |
| AB5 | Script in the name | The name holds `<script>` or HTML | Stored and returned as typed. The screen renders it as text | BR5 | route test + UI test | implemented |
| AB6 | Day shift by zone | A client sends a timestamp, or a server in another zone reads the date | 422 for a timestamp. The date shows the same calendar day on every layer | BR2, BR6 | route test + service test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Holiday`: hard delete (user Q3). No row references it | D11 | [data.md](data.md) → Delete strategy |
| Ownership scope | One list for the deployment. No row scope. Ticketing has no tenant | S05, S09 | [flow.md](flow.md) → Access gate and scope |
| Route gate | The key gate on every holiday endpoint: `ticketing:holiday:read` for the list, `ticketing:holiday:manage` for add, rename, and delete | S01, AB1 | [api.md](api.md) → Gate |
| Permission keys | `ticketing:holiday:read` and `ticketing:holiday:manage` (rbac BR2). No other key | S01, S1 BR11 | [api.md](api.md) → Gate |
| Key and path | The date is the PK and the path key `/holidays/:date`. No surrogate id | D13, L048 | [data.md](data.md) → Reference check |
| Calendar date | PostgreSQL `date`; a `YYYY-MM-DD` string on the wire through a new helper `zCalendarDate`; one UTC-parts mapping helper in `src/lib/calendar-date.ts` | H02, ADR 0017 | ADR 0017 decision 2 |
| Today | The server clock in Asia/Jakarta (`jakartaToday`). The list answer carries `year`, `years`, `missing_years`. The web computes no year rule | FA01, ADR 0017 | [api.md](api.md) → Year options and warning |
| Add guard | One transaction: read the taken dates, then `createMany`. The PK refuses a parallel add; P2002 maps to the same 409 with the dates | D13, D14, S11 | [flow.md](flow.md) → Add |
| Idempotency | No `idempotency_key`. The date is the natural key: a repeat gets 409 | S11 | [api.md](api.md) → Request and answer shapes |
| Rename and delete | One write each by the PK. P2025 → 404. Last write wins on a name | D03 | [flow.md](flow.md) → Rename, Delete |
| No-op rename | Same name after trim → 200, no write, no log | D12 (S5 "No-op change") | [flow.md](flow.md) → Rename |
| Proposal predicate | `workingDayPredicate(holidays)` in `src/lib/working-time.ts`, passed to the S5 `proposeTarget`. One read of a 400-day window per proposal, no cache | A08, ADR 0015, ADR 0017 | [flow.md](flow.md) → Target proposal |
| Guard exhaustion | `suggested_at: null` and a warning log, never a 500 | ADR 0017 decision 4 | [api.md](api.md) → Target proposal |
| Cross-module read | The ticket proposal service reads the `holidays` table through Prisma. No holiday service import | A02 | [flow.md](flow.md) → Jobs and cross-module calls |
| Body limit | 32 KiB on POST and PATCH | S06 | [api.md](api.md) → Error codes |
| Rate limit | The global limiter only | S15 | [api.md](api.md) → Rate limit |
| Plain text | The name is stored and returned as typed. The web renders it as text | AB5 | [ui.md](ui.md) |
| Activity log | Every POST, PATCH, and DELETE writes after the commit, when a value changed | S02, R002 | [flow.md](flow.md) |
| List mode | One bounded read per year, no pages (user Q8) | FD04, D10 | [ui.md](ui.md) → List loading mode |
| Contract compatibility | Four new endpoints and one new helper, additive. The S5 proposal keeps its shape | H06 | [api.md](api.md) → Contract changes |
| Migration | One migration `ticket_holiday_category` for the slice, `--create-only` with hand SQL (holiday CHECK, category CHECK and default) | D01 | [data.md](data.md) → Models |
| Contract lock order | The coordinator names the base branch before the lock (task brief). S8 touches no shared file of S1 to S5 except `boundary.ts` (one new export) and `index.ts` (new re-exports) | – | the plan |
| Decision record | ADR 0017 holds the calendar date, the predicate, and "today" | – | ADR 0017 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder, the category folder, ADR 0017, the plan, the review records, and the PRD rows. The `ARC` records step applies each change below after the slice merges.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/modules/ticket/assignment/README.md` | Business rules BR9; Acceptance criteria AC26; Weak points 9; Non-goals | BR9: replace "S5 has no holiday list. S8 adds the holidays to the same calculation." with "Holidays also are not working days (holiday BR11)." AC26: keep the example and add "With 24 and 25 Dec as holidays the proposal is Monday 28 Dec 2026 10:00 (holiday AC15)." |
| 2 | `docs/modules/ticket/assignment/flow.md` | Target proposal, step 4 | Add "or a holiday" after "Saturday or Sunday" |
| 3 | `docs/product-context.md` | Domain Vocabulary | Add "Holiday (Hari libur)": a date in the holiday list that the IT Admin keeps: national holiday, cuti bersama, or company leave |
| 4 | `docs/modules/README.md` | Module table | Add the row `holiday` |
| 5 | `docs/modules/ticket/assignment/api.md` | Target proposal, row Calculation; Contract changes | Calculation: add "or a holiday (S8, ADR 0017)" after "Saturday or Sunday". Add the S8 contract row of holiday api.md → Contract changes, row 2 |
| 6 | `docs/architecture/README.md` | ADR index | Add the row "0017 Holiday calendar date and the holiday-aware working day" (Proposed, then Accepted at the start bundle) |
| 7 | `docs/architecture/0015-working-time-and-assignment-validator.md` | Consequences | Add: "S8 added `workingDayPredicate` and `jakartaToday` (ADR 0017)." The record body stays (accepted history) |
| 8 | `docs/modules/department/ui.md`, `docs/modules/navigation.md` | Menu; Destinations | Add the IT Admin entry "Pengaturan → Hari Libur" (`/holiday`) after "Target Bawaan" |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S8; user Q1 (PG-03 in S10) |
| C2 | Actors, permissions, scope | Clear | IT Admin only: FRM-IT-03 §XIV; S1 BR14; S5 BR1. One list for the deployment, no organization scope (S09) |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`; user Q1, Q2 (no yearly repeat) |
| C4 | Rules and examples | Clear | BR1 to BR14 each have an example (AC1 to AC23). Open details are ASSUMPTION rows A1 to A3 |
| C5 | Data, lifecycle, delete strategy | Clear | One row per date (FRM §XIII). Hard delete of any date (user Q3). Rename only, no date change (user Q3). Year window: A2 |
| C6 | States and transitions | N/A | A holiday has no status. S8 has no ticket transition (PRD row S8) |
| C7 | UX flow and list mode | Clear | One screen, unpaged list by year (user Q8). Warning (user Q4). Add with a range (user Q2). `ui.md` comes in `feature-design` |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB6. Overlap of a range: user Q2. Zone shift: weak point 2 |
| C9 | Integrations and background work | N/A | No queue, no storage, no import, no notification. The proposal reads the list at each call (S5 flow.md → Default hours: no cache) |
| C10 | Non-functional, privacy, compliance | Clear | About 26 rows a year (SKB 2027). Range cap 14 (user Q2). Activity log (BR14). No personal data |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. New contract for holidays. The S5 proposal changes its predicate, not its answer shape |
| C12 | Terminology | Clear | "Hari kerja" exists in `docs/product-context.md:64`. "Holiday (Hari libur)" is new: Delta row 3 |
| C13 | Completion signal | Clear | AC1 to AC23 name their test or QA case |

## Clarifications

### Session 2026-12-16

- Q1 (scope of the working-day calculator in S8) → A: option 1. S8 makes the target proposal skip holidays. `addWorkingDays` stays in S10 (ADR 0015). PG-03 is tested in S10. (user) Applied to Problem and impact, Non-goals, BR11, weak point 1.
- Q2 (how to add a holiday) → A: option 1. A range: start date, optional end date (at most 14 days), and a name. One row per date. When one date exists, the whole add is refused and the answer names the dates. (user) Applied to BR3, BR4, AC3 to AC8.
- Q3 (what to do with a recorded holiday) → A: option 1. Rename and delete a holiday of any date. The date does not change: delete and add again. Each change is in the activity log. (user) Applied to BR8, BR9, BR14.
- Q4 (when the "next year not entered" mark shows) → A: option 1. From 1 October, the screen warns when the next year has no holiday. It also warns when the current year has none. (user) Applied to BR13, AC21, AC22.
- Q8 (list mode, asked with the category screen) → A: option 1. No pages. The Year filter shows every holiday of that year (at most 366). (user) Applied to BR12, AC20.
- ASSUMPTION A1: the holiday name has 1 to 100 characters after trim → BR5. [Guessing]
- ASSUMPTION A2: a holiday date is in the current year minus 1 to the current year plus 2 → BR6. Zendesk allows holidays up to two years ahead (Practice). [Likely]
- ASSUMPTION A3: a Saturday or a Sunday may be a holiday, and it has no effect on a calculation → BR7. A national holiday on a Sunday stays visible for the S11 calendar. [Likely]

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary of slice S8 with every ASSUMPTION row. The Ready stop covers this folder and [`../category/README.md`](../category/README.md). SA wrote `ui.md` (hand-off below).


### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README. Next: `ARC` writes `api.md`, `data.md`, `flow.md`, `SOP decisions`, ADR 0017, and fills the endpoint cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 in the screen text and the S5 dialog row (proposal only). Q2 in the add dialog (range, 14 dates, 409 names the dates). Q3 in the row actions (rename, delete, no date change). Q4 in the warning `Alert`. Q8 in the list mode (one read per year).
- [x] No business rule or term is invented. New UI text only: labels, helper text, toasts, and empty states, written with `docs/DESIGN.md` wording. Assumptions stay ASSUMPTION rows.
- [x] Each AC names its screen or `-` and stays testable. Every AC with a screen appears in an `Elements` row of `ui.md`.
- [x] Every screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Keep the holiday date a calendar date on every layer: the column type, the wire format, and the mapping (weak point 2, AB6). `zDate` turns a date-only string into a `Date`.
2. Decide the predicate that `proposeTarget` gets, how the proposal service loads the holiday dates, and what the proposal answers when no working day exists inside the guard of ADR 0015.
3. Decide where the warning years and the Year options come from, so the web copies no date rule (FA01).
4. Guard the add of a range against a parallel add of the same date (AC8, D13, D14).


### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, `Delta to module-level docs`, this note, and ADR 0017. The DESIGN review (step 7) and the plan are next.

Approach: one row per calendar date, a date-only string on every layer outside the database, and a holiday-aware predicate passed to the unchanged `proposeTarget` of ADR 0015. The server decides "today" and sends the Year options and the warning years.

Answers to the SA questions: 1. ADR 0017 decision 2. 2. ADR 0017 decisions 3 and 4; flow.md → Target proposal (400-day window). 3. api.md → Year options and warning. 4. flow.md → Add (PK and P2002).

Self-review of part B, run on the files at this commit:

- [x] Permission keys (none), delete strategy (hard), and contract compatibility (additive) are decided.
- [x] The Consumer rule holds. Every endpoint names its `ui.md` consumer. Every `ui.md` data name has a source in `api.md`.
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist passes: every file exists, items have a status, no Zod fields or column types are copied beyond names, the Permission matrix has no empty cell, `data.md` has `Normalization` and `Reference check`.
- [x] L137: the grep found no holiday writer. `resetDatabase()` is named in `data.md`.
- [x] L062: the docs name rules and contracts. No per-AC test list and no lock step list.

Open items for the plan (not user questions): the migration `ticket_holiday_category` by `--create-only`; a test of the date mapping with the process zone west of UTC; the S5 proposal tests with holidays (AC11, AC14 to AC19) in the `be` track after the S5 `be` merge; the update of `apps/api/docs/DATABASE.md` and the Postman collection in the records step.

## Open questions

None. Q1 to Q4 and Q8 are answered. A1 to A3 are shown at the Ready stop.
