# Ticket waiting automation

Status: implemented (contract `5937131`, [plan](../../../plans/2026-12-16-ticket-waiting-automation.md); BE merged in PR #120, `0ff5d71`; FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18). Files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md).
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Base path: `/api/app/tickets` (web routes `/ticket/...`)
Plans: [2026-12-16-ticket-waiting-automation](../../../plans/2026-12-16-ticket-waiting-automation.md)
Decision record: [ADR 0021](../../../architecture/0021-ticket-waiting-automation.md)
Slice: S10 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-waiting-automation`](https://github.com/mandalikaitdeveloper/ticketing/milestone/10))

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A rule of another slice is named with its slice: "S5 BR13", "S6 BR14", "S9 BR22". The IT Staff accounts of the FRM test data are S1 and S2. The text says "IT Staff S1" to tell them from the slices.

## Purpose

A ticket in `waiting_requester` waits for an answer of the Requester. When the Requester stays silent, the ticket blocks the queue of IT. Slice S10 lowers the priority of a silent ticket every 5 working days, reminds the Requester one working day before each drop, and lets IT close a silent ticket with a reason (FRM-IT-03 §VIII, F-20, F-21, T11, T15).

## Problem and impact

- **Problem.** After S6 a ticket can wait for the Requester without an end. The target stops while it waits (S6 BR13). In V1 IT can only reassign the ticket or change its priority (S6 weak point 4). A silent ticket keeps a high priority and stays open (FRM-IT-03 §VIII; SA draft §2.2 "Tiket yang menunggu pemohon tidak menahan antrean").
- **Who has it.** The IT Staff and the IT Admin: a silent ticket stays in "Antrean Saya" and in the IT queue with its first priority. The Requester: gets no warning before the ticket loses priority or closes.
- **Outcome.**
  1. One working day before a drop, the Requester gets a reminder in the bell.
  2. After 5 working days without an answer, the priority drops one level (Tinggi to Sedang, Sedang to Rendah) (T11). It drops again every 5 working days until Rendah.
  3. After the first 5 working days of a wait, the assigned IT Staff or the IT Admin closes the ticket without a response, with a reason (T15).
  4. The answer of the Requester stops the count. A dropped priority does not rise by itself. The IT Admin learns that the Requester answered.
  5. QA tests the 5-working-day rule on the test server with a test clock.
- **Success signal.** QA cases HK-01 to HK-06, HK-08 to HK-11, HK-13, TP-04, the S10 part of NT-01 (reminder, drop, close without response), and the SA draft BB-27 to BB-30 of FRM-IT-03 §XXIII pass.
- **Non-goals.** A close by the job: the job never closes a ticket (FRM-IT-03 §VIII point 4, HK-03). An automatic rise of the priority (§VIII point 7). Email or WhatsApp (S9 non-goal). A setting for the 5-day limit: the limit is fixed (FRM-IT-03 §XXVI no. 5, decided 15 Dec). The counters (S7), the calendar (S11), the dashboard cards (S12). Approval: removed (S1 Q11). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** The ticket data of S6 gets the schedule of the wait. The writers of S6 (request info T9, answer T10) and of S5 (change priority) set or clear the schedule. A new BullMQ job. The notification types and the recipient rule of S9 grow. The history gets a system actor. The working-time module of ADR 0015 and ADR 0016 is reused. The `@ticketing/shared` contract grows.

## Decided before S10 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 Q11, ADR 0012 | No approval step. The Penyetuju column of FRM-IT-03 §IX does not exist. |
| S1 BR2, BR14 | The keys come from ERP at each request. No role order and no role of an `is_system` account exists (history, replaced by rbac BR1, BR7, BR8, 2026-12-17). |
| ADR 0013 | One validator. A `version` on each change. 409 `STALE_VERSION` wins over 409 `INVALID_STATUS_TRANSITION`. One locked transaction with one history row. |
| S5 BR13, ADR 0015 decision 8 | While `waiting_requester` the IT Admin can change the priority, not the target. |
| ADR 0015, ADR 0017 | Working time lives in `apps/api/src/lib/working-time.ts`. Asia/Jakarta. A holiday-aware predicate `workingDayPredicate`. A later holiday list never moves a stored time. |
| ADR 0016 (S6, plan approved, contract not locked) | `waiting_since` is set at T9 and cleared at T10, tied to the status by a CHECK. `addWorkingDays` counts from the first working day after the day of `from` and keeps the time of day. The worker of a ticket is its assignee with the real IT Staff key. T15 must clear `waiting_since` in the same `UPDATE`. |
| S9 BR2, BR4, BR7, BR22, Q8 | The actor gets no notification. "Every IT Admin" is each holder of the IT Admin key at the last login. A `dedupe_key` stops a second notification. S10 adds the reminder, the drop, and the branch "prioritas pernah turun" of event 8. |
| PRD → Delivery slices | S10 holds F-20, F-21, T11, T15. It depends on S8 (holidays) and S9 (bell). |

## Actors and permissions

S10 adds no key (S1 BR11).

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| Requester | Gets the reminder and the drop notice. Reads the waiting text and the close reason on own tickets. Stops the count with an answer (S6 T10) | `ticket:read-own`, `ticket:reply-own` | own tickets | implemented (rbac) |
| IT Staff (worker) | Close without a response (T15) on own assigned `waiting_requester` tickets | `ticket:close-assigned` and the assignee rule of ADR 0016 | tickets assigned to this person | implemented (rbac) |
| Holder of `ticket:close-all` | Close without a response (T15) on any `waiting_requester` ticket. A holder of `ticket:assign` gets the drop notice and the answer notice after a drop | `ticket:close-all`, `ticket:assign` | all tickets | implemented (rbac) |
| `is_system` account | Passes `ticket:close-all` (non-actor key): T15 like an IT Admin. Gets no IT Admin notification (S9 BR4; it holds no `person_permissions` row) | none (bypass of non-actor keys) | all tickets | implemented (rbac) |
| System (job) | Sends reminders and drops the priority. The history names it "Sistem". It is never a recipient | none | all `waiting_requester` tickets | implemented |

## Scope

- T11 priority drop by the job, with the reminder before each drop (F-20).
- T15 close without a response (F-21), with its button, dialog, and reason.
- The schedule set by T9, cleared by T10 and T15, and changed by a change of priority.
- The waiting text of the Requester (FRM-IT-03 §XVII).
- The answer notice to every IT Admin after a drop (S9 Q8).
- The schedule for tickets that already wait at the release (Q3, Q7).
- The test clock of the test server (Q1, Q8, D1, D2), and the open flags that replace a browser time compare (BR24).

## Codebase findings

CodeGraph: this worktree has no `.codegraph/`. The findings come from file reads of this worktree at `93eee44` (S1, S2, S3, S5, S8, S9 contracts locked) and of the S6 worktree `ticket-work-close` at `51f90dd` (plan approved, not locked). [Certain]

### Exists

- `Ticket` has `status`, `priority`, `target_at`, `assignee_id`, `version` (`apps/api/prisma/schema.prisma:268-303`). It has no `waiting_since` and no schedule column. `TicketStatus` holds `waiting_requester` (`schema.prisma:185-193`).
- `TicketChange.actor_id` is a required reference to `Person` (`schema.prisma:306-320`). A change by the system has no person.
- `TicketChangeType` holds `reprioritized` (S5) and no system type (`schema.prisma:208-220`).
- `NotificationType` has 13 values and no reminder or drop (`schema.prisma:240-254`). `Notification` has a unique `(recipient_id, dedupe_key)` (`schema.prisma:328`).
- The S5 reject reason is 1 to 1000 characters after trim (`packages/shared/src/ticket/ticket.schema.ts:99`, test `ticket.schema.test.ts:367`).
- `env.ts` knows only `NODE_ENV` `development`, `test`, `production` (`apps/api/src/config/env.ts:24`). No deployment name and no clock setting exist.
- The working-time module does not exist yet in code (`apps/api/src/lib/` has no `working-time.ts`). ADR 0015, 0016, and 0017 define it.

### Reuse

- `addWorkingDays(from, days, isWorkingDay?)` of ADR 0016 decision 4 and `workingDayPredicate` of ADR 0017 decision 3. S10 adds no copy (ADR 0016 → Consequences).
- The S9 target job pattern: a Job Scheduler with a fixed id, a `SET NX` lock, one set-based statement, `now` as an argument (`docs/modules/notification/README.md` → SOP decisions; `flow.md:112`).
- The S6 close gate (worker or IT Admin) and the stored grace moment `close_allowed_at` (ADR 0016 decisions 1, 5).
- The S5 reject reason schema and its display above the description (S5 BR11).

### Affected

- S6 T9 (request info) sets the schedule. S6 T10 (answer) clears it and adds the IT Admin notice. Both are S6 writers in the table of `docs/modules/ticket/work/data.md` → Writers (S6 worktree).
- S5 change priority (S5 BR13) changes the schedule while `waiting_requester`.
- S9 recipient resolver and event text table (`docs/modules/notification/ui.md` → Event text, `README.md` → BR22).
- The ticket detail of the Requester (waiting text, close reason) and of IT (T15 button and dialog).
- The history display: an automatic change shows "Sistem".

### Not found

- No test clock and no "now" helper shared by all ticket services.
- No system person or system actor in the history.

### Practice

- Practice: a service desk reminds a silent customer, then closes the ticket after a fixed number of days. The Zendesk recipe "bump, bump, solve" reminds after 4 and 6 days and solves after 7. Source: Zendesk, "Workflow recipe: Sending automated ticket reminders to customers", <https://support.zendesk.com/hc/en-us/articles/4408832749210> (search result, 2026-12-16). FRM-IT-03 lowers the priority instead and leaves the close to IT. [Likely]
- Practice: Jira Service Management builds the same with scheduled automation rules on the status "Waiting for customer", with business-day conditions and a reminder flag. A comment that counts as an update can reset a "time in status" rule. Source: Atlassian, "Implement automated issue inactivity follow-ups and closure in Jira Service Management Cloud", <https://support.atlassian.com/jira/kb/implement-automated-issue-inactivity-follow-ups-and-closure-in-jira-service-management-cloud/> (search result, 2026-12-16). FRM-IT-03 §VIII point 6 avoids the reset: only the answer of the Requester stops the count. [Likely]
- Practice: BullMQ 6 runs recurring work with `upsertJobScheduler(id, { every | pattern, tz })`. A second call with the same id updates the scheduler. Under load a tick can come later than the interval. Source: BullMQ, "Job Schedulers", <https://docs.bullmq.io/guide/job-schedulers> (search result, 2026-12-16); ADR 0009. [Likely]
- Practice: FRM-IT-03 §XV gives the reference SQL: the drop selects `waiting_requester`, priority `high` or `medium`, and `next_priority_drop_at <= now()`, and computes the next schedule from the old drop time. The history and the notifications are in the same transaction, and a `dedupe_key` with the schedule time stops a second notification. [Certain]
- Practice: a test clock must never run in production (FRM-IT-03 §XV "Jam uji", `R`). OWASP lists a debug feature left on in production as a security misconfiguration. Source: OWASP Top 10:2025 A02 Security Misconfiguration, <https://owasp.org/Top10/2025/> (from memory, not opened). [Guessing]

### Recommendation

1. Store the reminder moment, the drop moment, and the close moment on the ticket at T9. Never recompute them at a read. A later holiday list moves no stored moment (FRM-IT-03 §VIII; ADR 0016 decision 5).
2. Run one job every 5 minutes for the reminder and the drop. Use the S9 job pattern.
3. Close without a response through the S6 close gate, with the S5 reason schema.
4. Lock the S10 contract after the S6 contract: S10 adds columns beside `waiting_since` and changes the S6 writers.

### Weak points of the request

1. **S6 is not locked.** S10 reads `waiting_since` and the S6 writers T9 and T10. A change of S6 before its lock changes S10. Evidence: ADR 0016 status; S6 plan `51f90dd`. The S10 lock waits for the S6 lock (coordinator).
2. **The history has no system actor.** `ticket_changes.actor_id` is required (`schema.prisma:311`). FRM-IT-03 §XVII and HK-02 want "Sistem" as the actor. ARC chooses the data shape in the design. No user question: the user-visible result is fixed (BR19).
3. **The production guard of the test clock has no signal.** `NODE_ENV` has three values (`env.ts:24`). A test server that runs with `production` cannot tell itself from the production server. ARC must name the signal in the design, and DevOps must set it. Evidence: `env.ts:24,83`.
4. **The test clock touches every ticket service.** T9 (S6), T10 (S6), change priority (S5), the S9 target job, and T15 compare times. A clock that only the job reads would mix shifted and real times in one wait. The history and notification rows take `created_at` from the database clock, which the offset does not move. ARC decides which writers read the shifted time. Evidence: S5 `flow.md:113`, S9 `flow.md:112`.
5. **S10 changes the code of S5, S6, and S9.** Each change needs a route-level test in S10. Evidence: Affected list above.
6. **The close right does not follow the drop schedule.** A change to Rendah clears the schedule (Q2), but the close right stays "5 working days after the wait started" (FRM-IT-03 §VIII point 4). So the close moment needs its own stored value.
7. **A long worker outage drops twice without a reminder.** The next schedule counts from the old drop time (FRM §XV SQL). After an outage of more than 5 working days, two runs in a row each drop one level. A1 records the rule.
8. **The draft SA and the FRM disagree on a priority change while waiting** (SA BR-16 vs FRM-IT-03 §XV). Resolved by Q2: FRM §XV.

## Deviation from FRM-IT-03

| FRM text | Ticketing | Reason |
|---|---|---|
| §XV "Jalankan setiap 15 menit" | Every 5 minutes | User Q4: one interval with the S9 target job |
| §IX "Prioritas turun otomatis: Ya, Ya, Ya" over four columns | Requester, assigned IT Staff, every IT Admin | The Penyetuju column does not exist (S1 Q11). A3 |
| SA draft BR-16 (any priority change resets the schedule) | Not taken | User Q2: FRM §XV and HK-11 |
| §XIII `closed_reason` column | The reason of T15 is a value the Requester reads; ARC decides the column | User Q6. S5 keeps the reject reason in the history |
| §XV "Isi closed_at" at T15 | Not taken by S6; S10 follows S6 | ADR 0016 data.md → Reference check (`closed_at` not taken) |

## Business rules

Times are Asia/Jakarta. "Working day" and the count follow BR3.

| ID | Rule | Source | Enforced by | Status |
|---|---|---|---|---|
| BR1 | The reminder, the drop, and the close without a response apply only while the status is `waiting_requester`. | FRM-IT-03 §VIII | job + validator | clear |
| BR2 | When IT requests information (S6 T9) and the priority is `high` or `medium`, the server stores a reminder moment of T9 + 4 working days and a drop moment of T9 + 5 working days. When the priority is `low`, it stores neither. | FRM-IT-03 §VIII points 1, 5; §XV (T9 row) | service (S6 T9 writer) | clear |
| BR3 | The count of N working days starts on the first working day after the calendar day of the start moment. The result keeps the time of day of the start. A working day is Monday to Friday and not in the holiday list. The holiday list at the time of the count applies; a later change of the list moves no stored moment. | FRM-IT-03 §VIII "Cara menghitung hari kerja"; ADR 0016 decision 4; ADR 0017 | `addWorkingDays` + stored moments | clear |
| BR4 | When the reminder moment has passed and the ticket still waits, the Requester gets one reminder for that moment. The priority does not change. | FRM-IT-03 §VIII point 5, HK-01 | job | clear |
| BR5 | When the drop moment has passed and the ticket still waits with priority `high` or `medium`, the priority drops one level: `high` to `medium`, `medium` to `low` (T11). The status does not change. The version rises by 1. One history row holds the old and the new priority. After a drop to `medium`, the next reminder is the old drop moment + 4 working days and the next drop is the old drop moment + 5 working days. After a drop to `low`, both are cleared. | FRM-IT-03 §VIII points 2, 3, T11, §XV SQL, HK-02, HK-03 | job | clear |
| BR6 | A `low` priority stays `low`. The job never closes a ticket. | FRM-IT-03 §VIII point 4 (`K`), HK-03 | job | clear |
| BR7 | Each drop notifies the Requester, the assigned IT Staff, and every IT Admin once. | FRM-IT-03 §IX; S9 BR4; A3 | job + recipient resolver | assumption (A3) |
| BR8 | A second run, two runs at the same time, or a retry of the job gives no second drop and no second notification for the same moment. | FRM-IT-03 §XV, NF-07, HK-10; S9 BR7 | job + DB constraint | clear |
| BR9 | The answer of the Requester (S6 T10) ends the wait. The same write clears the reminder moment, the drop moment, and the close moment. The priority does not rise. When the answer and a due drop meet, the first write wins under the row lock: after the answer, no drop happens. | FRM-IT-03 §VIII points 6, 7, §XV (T10 row); WB-07 | service (S6 T10 writer) + job | clear |
| BR10 | An IT reply and a reassign keep the reminder moment, the drop moment, and the close moment. | FRM-IT-03 §VIII point 6, HK-08; S6 BR14 | service | clear |
| BR11 | A change of priority by the IT Admin while waiting: from `high` or `medium` to `high` or `medium` keeps both moments. A change to `low` clears both. A change from `low` to `high` or `medium` sets the reminder to the change + 4 working days and the drop to the change + 5 working days. The close moment never changes. | user Q2; FRM-IT-03 §XV; HK-11 | service (S5 change priority writer) | clear |
| BR12 | When the answer of the Requester (S6 T10) ends a wait in which at least one drop happened, every IT Admin also gets "Pemohon membalas". A drop in an earlier wait does not count. | user Q5; FRM-IT-03 §VIII point 7, §IX; HK-09; S9 BR22 | recipient resolver | clear |
| BR13 | The assigned IT Staff (the worker of ADR 0016) or the IT Admin closes a `waiting_requester` ticket without a response (T15). The status becomes `closed`. It is allowed from the close moment: the start of the wait + 5 working days, stored when the wait starts. Before that moment the answer is 409. | FRM-IT-03 T15, §VIII point 4, HK-13, TP-04; ADR 0016 decision 1 | validator + service | clear |
| BR14 | The close without a response needs a reason of 1 to 1000 characters after trim. The reason is plain text. The Requester reads it above the description in the detail. The history row holds it. | user Q6; S5 BR11, BR20; FRM-IT-03 T15 | shared schema + service + web | clear |
| BR15 | The close without a response clears `waiting_since`, the reminder moment, the drop moment, and the close moment in the same write. It does not move the target. A `closed` ticket is final. | FRM-IT-03 §XV (T14, T15 row); ADR 0016 → Consequences; S2 `closed` final | service + DB CHECK | clear |
| BR16 | The close without a response notifies the Requester. It notifies the assigned IT Staff when an IT Admin closed. The actor gets nothing. | FRM-IT-03 §IX "Tiket ditutup"; S9 BR2, event 13 | recipient resolver | clear |
| BR17 | While a ticket waits, the detail of the Requester shows: with priority `high` or `medium`, "IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai {drop moment}, prioritas tiket akan turun."; with priority `low`, "IT membutuhkan jawaban Anda. Tiket dapat ditutup jika tidak ada tanggapan." This text replaces S6 A6. | FRM-IT-03 §XVII | web + detail answer | clear |
| BR18 | While a ticket waits, the detail, the row menu of "Antrean Saya", and the row menu of "Penugasan Tiket" show "Tutup Tanpa Tanggapan" to the worker and the IT Admin. Before the close moment the action is off, with the text "Dapat ditutup mulai {close moment}". | FRM-IT-03 §XVII, HK-13; user D3 | web + `allowed_actions` | clear |
| BR19 | The history shows "Sistem" as the actor of a drop. | FRM-IT-03 §XVII ("Perubahan otomatis ditulis atas nama Sistem"), HK-02 | service + web | clear |
| BR20 | The job runs every 5 minutes. A moment that passed is handled by the next run. | user Q4 | job scheduler | clear |
| BR21 | A ticket that waits at the release of S10 gets its moments from the first job run after the release. That run comes at most 5 minutes after the release (BR20). With priority `high` or `medium`, the reminder is at that run + 4 working days and the drop is at that run + 5 working days. The close moment is at that run + 5 working days for every priority. | user Q3, Q7; ADR 0021 decision 3 (adopt step) | release step | clear |
| BR22 | The test server reads a test time (an instant such as `2027-01-15T10:00+07:00`) from the environment of the API and the worker. At the start the process takes the difference to the real clock, and the business clock then runs on from the test time. A restart applies a new value. The test clock moves every "now" that a ticket service or a ticket job writes or compares. It never moves sessions, tokens, rate limits, or download links. The environment names the stage of the deployment (`local`, `test`, `production`). In the production mode the stage is required. The server refuses to start when the stage is `production` and a test time is set. The stage is the only signal (D1): a test server may run in the production mode, so the production mode alone never refuses a test time. While a test time is set, the API and the worker log a warning at the start. Six sites keep the real clock because none of them decides a ticket rule: reply and file `deleted_at`, the download link `expires_at`, the bell marks `seen_at` and `read_at`, the notification retention job, and the storage sweep (ADR 0021 → Exceptions). The database default `created_at` of a reply, a file, and a notification also keeps the real clock (same section, Residual risk). | user Q1, Q8, D1, D2; FRM-IT-03 §XV "Jam uji" (`R`); user, 2026-12-17 (ADR 0021 → Exceptions) | config + clock helper | clear |
| BR23 | A close-without-response request carries only the reason and the version. The status, the priority, the moments, and the actor are server values. Any other field gives 422. A stale version gives 409 `STALE_VERSION`. | ADR 0013; rule S10 | shared schema (strict) + service | clear |
| BR24 | The server tells the web whether a close is open now (`no_response_close_open` for T15, `close_open` for the S6 close). The web compares no time, because the browser clock differs from a test clock. | BR22; S6 BR21; FA01 | detail and list answers | clear |
| BR25 | Every history row (`ticket_changes`) takes its time from the business clock of BR22, not from the database default. Under a test time, the history, the first-response card, and the calendar bars agree with the list and the detail. Rows written before this rule keep the real clock; a test time must be later than the newest stored row (or the test data starts fresh). In production the offset is 0, so the times do not change | BR22; FRM-IT-03 §XV "Jam uji"; `docs/prd/frm-it-03-rev01.md` section 2 item 1 (user, 2026-12-17); amends ADR 0021 decision 4 | service | implemented |
| BR26 | One late predicate for every site: the status is in `TICKET_LATE_STATUSES` and `target_at < now`. A target equal to `now` is not late (FRM WB-08, ADR 0020 decision 3). Two sites state it in SQL with `target_at < now`: the target job and the dashboard. Two sites call `isTicketLate` of `@ticketing/shared`: `targetMark` (for a live ticket) and the calendar bar. | Rev.01 gap C10; ADR 0020 decision 3 | job + service | implemented |

## Acceptance criteria

Persons: Rina is a Requester. IT Staff S1 and S2 hold the IT Staff key. A1 and A2 are IT Admins. Holidays are empty unless named. T-1 is Rina's ticket, assigned to S1, priority `high`. "The job runs at X" means the job runs with the clock at X.

| ID | Rule | Example (Given/When/Then) | Screen | Verified by |
|---|---|---|---|---|
| AC1 | BR2, BR3, BR13 | Given T-1 is `in_progress`, when S1 requests information on Mon 11 Jan 2027 10:00, then the reminder moment is Fri 15 Jan 10:00, the drop moment is Mon 18 Jan 10:00, and the close moment is Mon 18 Jan 10:00. | ticket detail | service test (HK-01) |
| AC2 | BR2, BR13 | Given T-2 has priority `low`, when S1 requests information on Mon 11 Jan 2027 10:00, then no reminder moment and no drop moment exist, and the close moment is Mon 18 Jan 10:00. | - | service test |
| AC3 | BR3 | Given T-1, when S1 requests information on Fri 15 Jan 2027 10:00, then the reminder moment is Thu 21 Jan 10:00 and the drop moment is Fri 22 Jan 10:00. | - | service test (HK-04) |
| AC4 | BR3 | Given 24 and 25 Dec 2026 are holidays, when S1 requests information on Mon 21 Dec 2026 10:00, then the reminder moment is Tue 29 Dec 10:00 and the drop moment is Wed 30 Dec 2026 10:00. | - | service test (HK-05) |
| AC5 | BR3 | Given T-1, when S1 requests information on Sat 16 Jan 2027 10:00, then the drop moment is Fri 22 Jan 10:00. | - | service test (HK-06) |
| AC6 | BR3 | Given AC1 happened, when A1 adds the holiday Thu 14 Jan 2027 on Tue 12 Jan, then the reminder moment stays Fri 15 Jan 10:00 and the drop moment stays Mon 18 Jan 10:00. | - | service test |
| AC7 | BR4, BR20 | Given AC1, when the job runs at Fri 15 Jan 10:05, then Rina has one reminder and the priority is `high`. When the job runs at Fri 15 Jan 09:55 instead, then nobody gets a reminder. | bell | job test (HK-01) |
| AC8 | BR5, BR7, BR19 | Given AC7, when the job runs at Mon 18 Jan 10:05, then the priority is `medium`, the version rises by 1, and one history row shows "Sistem", `high` to `medium`. Rina, S1, A1, and A2 each have one drop notice. The reminder moment is Fri 22 Jan 10:00 and the drop moment is Mon 25 Jan 10:00. | bell, ticket detail | job test (HK-02) |
| AC9 | BR5, BR6 | Given AC8, when the job runs at Fri 22 Jan 10:05, then Rina has a second reminder. When it runs at Mon 25 Jan 10:05, then the priority is `low` and no moment for a reminder or a drop exists. When it runs at Mon 1 Feb 10:05, then nothing changes and the status is still `waiting_requester`. | ticket detail | job test (HK-03) |
| AC10 | BR8 | Given AC8 happened at 10:05, when the job runs again at 10:10, then no new drop and no new notification exist. When two runs start at 10:05 at the same moment, then the priority drops once and each recipient has one drop notice. | - | job test (HK-10, parallel) |
| AC11 | BR9 | Given AC1, when Rina answers on Tue 12 Jan 10:00, then the status is `in_progress`, the three moments are empty, and the priority is `high`. When the job runs at Mon 18 Jan 10:05, then nothing changes. | ticket detail | service test (HK-07) |
| AC12 | BR9 | Given AC1 and the clock at Mon 18 Jan 10:05, when Rina's answer holds the row lock and the job runs, then the job drops nothing after the answer commits. | - | job test (held lock) |
| AC13 | BR9, BR12 | Given AC8 (priority `medium` after a drop), when Rina answers on Tue 19 Jan 10:00, then the priority stays `medium`, and S1, A1, and A2 each get "Pemohon membalas". | bell | route test (HK-09) |
| AC14 | BR12 | Given AC1 and no drop, when Rina answers on Tue 12 Jan, then only S1 gets "Pemohon membalas". | - | route test |
| AC15 | BR12 | Given AC13 happened, when S1 requests information again on Wed 20 Jan 10:00 and Rina answers on Thu 21 Jan 10:00, then only S1 gets "Pemohon membalas". | - | route test |
| AC16 | BR10 | Given AC1, when S1 replies on Wed 13 Jan and A1 reassigns T-1 to S2 on Thu 14 Jan, then the three moments do not change. | - | route test (HK-08) |
| AC17 | BR11 | Given T-3 waits with priority `medium` and the drop moment Mon 18 Jan 10:00, when A1 changes the priority to `high` on Wed 13 Jan, then both moments stay. When the job runs at Mon 18 Jan 10:05, then the priority is `medium`. | edit priority dialog | route test |
| AC18 | BR11 | Given AC1, when A1 changes the priority to `low` on Tue 12 Jan 14:00, then no reminder moment and no drop moment exist, and the close moment stays Mon 18 Jan 10:00. When A1 changes it to `high` on Wed 13 Jan 09:00, then the reminder moment is Tue 19 Jan 09:00 and the drop moment is Wed 20 Jan 09:00. | edit priority dialog | route test (HK-11) |
| AC19 | BR13 | Given AC1, when S1 closes T-1 without a response on Mon 18 Jan 09:59, then the answer is 409 and the status stays `waiting_requester`. | ticket detail | route test (HK-13) |
| AC20 | BR13, BR14, BR15 | Given AC1, when S1 closes T-1 on Mon 18 Jan 10:00 with the reason "Tidak ada jawaban 5 hari kerja" and the current version, then the status is `closed`, `waiting_since` and the three moments are empty, the version rises by 1, and the history row holds the reason. Rina reads the reason above the description. | close dialog, ticket detail | route test + QA black box (TP-04) |
| AC21 | BR13 | Given AC1 at Mon 18 Jan 10:00, when A1 closes T-1 without a response, then the answer is 200. When S2 (not the assignee) closes it, then the answer is 404. When Rina calls the route, then the answer is 403. | - | route test |
| AC22 | BR13, BR1 | Given T-4 is `in_progress`, when S1 closes it without a response, then the answer is 409. | - | route test (WB-01) |
| AC23 | BR14 | Given AC1 at Mon 18 Jan 10:00, when S1 sends an empty reason, a reason of only spaces, or 1001 characters, then the answer is 422 and the ticket does not change. With 1000 characters, then the answer is 200. | close dialog | route test (BVA) |
| AC24 | BR14 | Given S1 closes T-1 with the reason `<script>alert(1)</script>`, when Rina opens the detail, then the text shows as typed and no script runs. | ticket detail | QA black box (KM-04) |
| AC25 | BR16 | Given AC1 at Mon 18 Jan 10:00, when S1 closes T-1 without a response, then Rina gets one "ditutup tanpa tanggapan" and S1 gets nothing. When A1 closes T-5 (assigned to S1) instead, then Rina and S1 each get one and A1 gets nothing. | bell | route test (NT-01) |
| AC26 | BR17 | Given AC1, when Rina opens T-1 on Tue 12 Jan, then the detail says "IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai 18 Jan 2027, 10.00, prioritas tiket akan turun." Given T-2 of AC2, then the detail says "IT membutuhkan jawaban Anda. Tiket dapat ditutup jika tidak ada tanggapan." | ticket detail | QA black box |
| AC27 | BR18 | Given AC1, when S1 opens T-1 on Fri 15 Jan, then "Tutup tanpa tanggapan" is off with "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00". On Mon 18 Jan 10:00 the button is on. | ticket detail | QA black box (HK-13) |
| AC28 | BR21 | Given the first job run after the release of S10 is on Wed 3 Feb 2027 09:00 and T-9 (priority `high`) has waited since Mon 11 Jan 2027, then the reminder moment is Tue 9 Feb 09:00, the drop moment is Wed 10 Feb 09:00, and the close moment is Wed 10 Feb 09:00. That run drops nothing. | - | migration or release test |
| AC29 | BR21 | Given the release of AC28 and T-10 (priority `low`) waiting since Mon 11 Jan, then no reminder or drop moment exists and the close moment is Wed 10 Feb 09:00. | - | migration or release test |
| AC30 | BR22 | Given the test server has an offset that puts the clock at Mon 11 Jan 2027 10:00, when S1 requests information, then the moments of AC1 are stored. When QA moves the offset to Mon 18 Jan 10:05 and restarts, then the next job run drops the priority. | - | QA black box (HK-01 to HK-03) |
| AC31 | BR22 | Given the stage `production` and a test time set, when the API or the worker starts, then it stops with an error and serves nothing. Given the production mode and no stage, then it stops with an error too. Given the stage `test` and a test time, then it starts. | - | config test |
| AC32 | BR23 | Given AC1 at Mon 18 Jan 10:00, when S1 adds `status` or `priority` to the close request, then 422. When S1 sends an old version, then 409 `STALE_VERSION`. | - | route test (AB4) |
| AC33 | BR5 | Given A1 opened the priority dialog of T-1 at version 3, when the drop makes version 4 and A1 then saves, then the answer is 409 `STALE_VERSION`. | edit priority dialog | route test |
| AC34 | BR24 | Given the test clock reads Mon 18 Jan 2027 10:00 and the browser clock reads 16 Dec 2026, when S1 opens T-1 of AC1, then `no_response_close_open` is true and "Tutup Tanpa Tanggapan" is on. Given T-4 was resolved with `close_allowed_at` Mon 18 Jan 10:00, then `close_open` is true and "Tutup Tiket" is on. | ticket detail | route test + QA black box |
| AC35 | BR18, BR24 | Given AC1 and the clock at Fri 15 Jan 10:00, when S1 opens "Antrean Saya" and A1 opens "Penugasan Tiket", then the row of T-1 has "Tutup Tanpa Tanggapan" off with "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00". At Mon 18 Jan 10:00 the item is on and opens the dialog. | Antrean Saya, Penugasan Tiket | QA black box |
| AC36 | BR22 | Given the test clock reads Mon 18 Jan 2027 10:00 and the real clock reads an earlier day, when the menu counters (S7), the summary and dashboard cards (S7, S12), and the IT calendar (S11) are read, then each compares the targets and the windows with the test time, as the list and the detail do. | menu, `/ticket/dashboard`, Kalender IT | route test + QA black box (DB-02, DB-03, KL) |
| AC37 | BR25 | Given the test clock reads Mon 18 Jan 2027 10:00 and the real clock an earlier day, when A1 assigns T-1 and S1 replies 2 hours later (test time), then the history rows show the test times, and the first-response card counts 2 hours for T-1. The calendar bar of T-1 starts at the assignment (test time) | ticket detail, `/ticket/dashboard`, Kalender IT | route test + QA black box (DB-03, PR-10, KL) |
| AC38 | BR26 | Given an `in_progress` ticket with a target, when `now` equals the target or is one millisecond before it, then the target job writes no `target_missed` row, `targetMark` has no mark, the dashboard does not count it, and the calendar bar is not overdue. When `now` is one millisecond after the target, all four say late. In the test, the target is `now` + 0 ms or + 1 ms (not late) or `now` − 1 ms (late). A `waiting_requester` ticket is late at none of them. | dashboard, Kalender IT, bell | service test (`late-predicate.test.ts`) |

## Abuse cases

| ID | Threat | Attack | Expected result | Rule | Verified by | Status |
|---|---|---|---|---|---|---|
| AB1 | Duplicate job run | Two runs at once, or a retry after a crash | One drop and one notification per recipient and moment | BR8 | job test (parallel) | implemented |
| AB2 | Early close to clear the queue | The worker calls T15 before the close moment through the API | 409. The ticket stays `waiting_requester` | BR13 | route test | implemented |
| AB3 | Close of another staff's ticket | S2 calls T15 on a ticket of S1 | 404, the same as a missing ticket | BR13 | route test | implemented |
| AB4 | Tampered fields | The close request carries `status`, `priority`, a moment, or an actor | 422 | BR23 | route test | implemented |
| AB5 | Delay of the drop by priority changes | The IT Admin sets `low` and then `high` to restart the count | Allowed by Q2. Each change writes a history row with the actor and the time | BR11 | QA black box | accepted (Q2) |
| AB6 | Test clock in production | A test time is set on the production server, or the stage is missing | The server refuses to start. Residual risk: a production server with the stage `test` and a test time starts with the warning log line; it needs two wrong values (ADR 0021 → Consequences) | BR22 | config test | implemented |
| AB7 | Race of the answer and the job | The answer and a due drop arrive together | The row lock orders them. No drop after the answer | BR9 | job test (held lock) | implemented |
| AB8 | Stop of the count by an empty answer | The Requester sends a meaningless reply | Allowed: any answer ends the wait (FRM §VIII point 6). IT can request information again, which starts a new wait | BR9 | QA black box | accepted |

## Delta to module-level docs

The ARC records step applies these after the parallel slices merge. S10 does not edit them now.

| File | Change |
|---|---|
| `docs/modules/ticket/README.md` | Scope line: T11, T15 built by S10. Link the feature folder `automation/` |
| `docs/modules/ticket/flow.md` | State diagram: T15 `waiting_requester` → `closed`; T11 without a status change |
| `docs/modules/ticket/data.md` | The new ticket columns of S10 and the system actor of the history |
| `docs/modules/ticket/api.md` | The close-without-response route; the new detail fields |
| `docs/modules/ticket/ui.md` | The waiting text, the T15 button and dialog, the close reason block, "Sistem" in the history |
| `docs/modules/notification/README.md`, `ui.md` | The S10 events, recipients, and text; the BR22 branch |
| `docs/product-context.md` | Vocabulary: "Tutup tanpa tanggapan", "Pengingat", "Sistem" as a history actor, "Jam uji" |
| `docs/modules/README.md` | The feature folder `ticket/automation/` |
| `docs/architecture/README.md` | ADR 0021 |
| `docs/modules/ticket/work/` (S6) `api.md`, `flow.md`, `ui.md`, `data.md` | `close_open` in the detail, worklist, and assignment answers; the web reads it instead of the browser clock; the T9 and T10 writer rows of data.md gain the S10 columns |
| `docs/modules/ticket/assignment/` (S5) `flow.md`, `ui.md` | Change priority and reassign while `waiting_requester` keep, clear, or set the moments; the row menu of "Penugasan Tiket" gains "Tutup Tanpa Tanggapan" |
| `docs/modules/holiday/README.md` | "Today" and the counts read `businessNow()` |
| `apps/api/docs/DATABASE.md` | The S10 columns, the nullable actor, the CHECKs |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | FRM-IT-03 §VIII; SA draft §2.2; Problem and impact |
| C2 | Actors, permissions, scope | Clear | FRM-IT-03 T15, §XVII; ADR 0016 decision 1; S1 BR14 |
| C3 | Scope and non-goals | Clear | PRD S10; FRM §VIII point 4, 7 |
| C4 | Rules and examples | Clear | BR1 to BR24, AC1 to AC35; numbers checked against BR3 |
| C5 | Data, lifecycle, delete strategy | Clear | Stored moments (BR2, BR3); no new entity to delete; tickets never deleted (S2) |
| C6 | States and transitions | Clear | T11 (no status change), T15 (`waiting_requester` → `closed`) |
| C7 | UX flow and list mode | Clear | FRM-IT-03 §XVII texts (BR17, BR18). No new list screen, so no list mode question |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB8; A1 for an outage |
| C9 | Integrations and background work | Clear | One job every 5 minutes (Q4), S9 pattern, BullMQ |
| C10 | Non-functional, privacy, compliance | Clear | No new personal data. Test clock off in production (Q1, Q8). Audit: history rows (BR5, BR14) |
| C11 | Impact on modules and the contract | Clear | Affected list: S5, S6, S9 writers; contract grows; lock after S6 |
| C12 | Terminology | Clear | "Prioritas turun", "Menunggu pemohon", "Hari kerja" in `docs/product-context.md:64-66`. New: "Tutup tanpa tanggapan", "Pengingat", "Jam uji" from FRM-IT-03 (Delta) |
| C13 | Completion signal | Clear | AC1 to AC33; each names a test or a QA case |

## Clarifications

### Session 2026-12-16

- Q1 (how QA tests the 5-day rule) → A: a test clock on the test server only. The server reads an offset from the environment; the production server refuses to start when it is set. (user) Applied to BR22, AC30, AC31, AB6, weak points 3 and 4.
- Q2 (priority change while waiting) → A: follow FRM-IT-03 §XV: the moments stay; a change to `low` clears both; a rise from `low` counts from the change. (user) Applied to BR11, AC17, AC18, AB5, Deviation.
- Q3 (tickets that wait at the release) → A: the count starts at the release. (user) Applied to BR21, AC28.
- Q4 (job interval) → A: 5 minutes, as the S9 target job. (user) Applied to BR20, Deviation.
- Q5 (meaning of "prioritas pernah turun") → A: a drop in the wait that the answer ends. (user) Applied to BR12, AC13 to AC15.
- Q6 (reason of T15) → A: the Requester reads it in the detail; 1 to 1000 characters, as the S5 reject reason. (user) Applied to BR14, AC20, AC23, AC24.
- Q7 (close moment of a ticket that waits at the release) → A: the release + 5 working days. (user) Applied to BR21, AC28, AC29.
- Q8 (how QA moves the test clock) → A: environment value and a restart, on the API and the worker. No endpoint. The clock moves business time only, not session time. (user) Applied to BR22.
- ASSUMPTION A1 (outage): after an outage, the job follows the stored moments. Each run drops at most one level per ticket, and the next moments count from the old drop moment (FRM §XV SQL). A reminder whose drop is due in the same run is not sent. [Guessing] The FRM does not name the case.
- ASSUMPTION A2 (event text): the reminder says "Jawab TKT-{n} agar prioritasnya tidak turun". The drop says "Prioritas TKT-{n} turun otomatis". The close without a response says "TKT-{n} ditutup tanpa tanggapan". The FRM example "Prioritas TKT-1048 turun menjadi Sedang" names the level, but a notification stores no ticket data (S9 BR15), so the text names no level and no time; the detail shows both. [Guessing]
- ASSUMPTION A3 (drop recipients): the three "Ya" of FRM §IX for the drop are the Requester, the assigned IT Staff, and the IT Admin. The Penyetuju column is gone (S1 Q11). [Likely]

### Session 2026-12-16, design choices

- D1 (production signal of the test clock) → A: a stage value `DEPLOYMENT_STAGE` (`local`, `test`, `production`), required in the production mode; a test time with the stage `production` stops the start. (user) Applied to BR22, AC31, AB6.
- D2 (how QA sets the test clock) → A: the target instant, for example `2027-01-15T10:00+07:00`; the process derives the difference at the start. (user) Applied to BR22.
- D3 (where "Tutup Tanpa Tanggapan" shows) → A: the detail and the row menus of "Antrean Saya" and "Penugasan Tiket". (user) Applied to BR18, AC35, `ui.md`.
- Design consequence of Q1 and D2 (ARC): a disabled state that depends on a moment comes from the server, also for the S6 close. Added BR24, AC34. No business rule changed.

## SOP decisions

| Decision | Choice | Rule | Where |
|---|---|---|---|
| Stored moments | `priority_reminder_at`, `next_priority_drop_at`, `no_response_close_at` on `tickets`, set at the start of a wait and never recomputed at a read | FRM §VIII, ADR 0016 decision 5 | [data.md](data.md), ADR 0021 |
| Drop in this wait | a boolean `wait_priority_dropped`, set by the drop, cleared when the wait ends | BR12, D07 | [data.md](data.md) |
| System actor | `ticket_changes.actor_id` nullable; a CHECK allows null only for `priority_dropped` | BR19, D13 | [data.md](data.md), ADR 0021 |
| Close reason | stored in the `closed_no_response` history row; the detail reads it as `close_reason` (the S5 reject pattern) | BR14, S17 | [flow.md](flow.md) |
| Job | one Job Scheduler every 5 minutes, `SET NX` lock, set-based statements with a guarded `UPDATE`, `dedupe_key` per moment | BR8, BR20, J01, J03, J05, J07, J09, D09 | [flow.md](flow.md) → Waiting job |
| Release adoption | the job gives moments to a waiting ticket without `no_response_close_at`, from the time of its run | BR21 | [flow.md](flow.md) |
| Business clock | `businessNow()` in `src/lib/clock.ts`; every ticket service and job takes it as the default `now` | BR22, A08 | ADR 0021 |
| Close route | `POST /tickets/:number/close-without-response`, the S6 close gate, strict JSON `{ reason, version }` | S01, S05, BR23 | [api.md](api.md) |
| Error code | 409 `RESPONSE_WAIT_ACTIVE` before the close moment | E01 | [api.md](api.md) |
| Open flags | `no_response_close_open`, `close_open` computed with `businessNow()` at the read | BR24, FA01 | [api.md](api.md) |
| Delete strategy | no new entity; tickets and history rows are never deleted | D11, S17 | [data.md](data.md) |

## Ready

Ready: 2026-12-16, user (SA Mikael).

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

`ui.md` requirements written: Screen flow, Elements of the changed detail, the two row menus, the new dialog, the bell texts, and the full permission matrix. Self-review part A: pass. Every answer Q1 to Q8 and D1 to D3 appears in the docs. No rule or term is invented: A1 to A3 are ASSUMPTION rows. Each AC names a test or a QA case. Open questions for `ARC`: the items of `## Open questions`. Next: ARC.

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

`api.md`, `data.md`, `flow.md`, and ADR 0021 written. Self-review part B: pass. No new permission key (S1 BR11). Delete strategy: none new. Contract changes are additive or widen a field to nullable (`actor`), listed in api.md → Contract changes. Every `Elements` data name has a source in api.md. The S10 migration depends on the S6 migration (`waiting_since`), so the lock waits for the S6 lock.

## Open questions

None. The ARC items of discovery are decided in ADR 0021 and `## SOP decisions`.
