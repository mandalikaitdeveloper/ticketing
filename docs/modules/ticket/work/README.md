# Ticket work and close

Status: implemented (contract `a215e97`, [plan](../../../plans/2026-12-16-ticket-work-close.md); BE merged in PR #112, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18). Files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md).
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Base path: `/api/app/tickets` (web routes `/ticket/...`)
Plans: [2026-12-16-ticket-work-close](../../../plans/2026-12-16-ticket-work-close.md)
Decision record: [ADR 0016](../../../architecture/0016-ticket-work-and-close.md)
Slice: S6 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-work-close`](https://github.com/mandalikaitdeveloper/ticketing/milestone/6))

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A rule of another slice is named with its slice: "S2 BR14", "S3 BR4", "S5 BR17". The IT Staff accounts of the FRM test data are S1 and S2. The text says "IT Staff S1" to tell them from the slices.

## Purpose

An IT Staff works on the tickets that the IT Admin assigned. Slice S6 gives the IT Staff a queue ("Antrean Saya") and the work actions: start, request information, resolve, and close. The Requester answers a question and says "Masih bermasalah" when a solution fails. The IT Staff and the IT Admin reply on a ticket. The system marks a late ticket.

## Problem and impact

- **Problem.** After S5 a ticket has an assignee, a priority, and a target. Nobody can work on it. The IT Staff has no queue and no action. The ticket never leaves `new`. The Requester cannot read an answer from IT. Waiting time for the Requester counts as IT lateness (FRM-IT-03 §XI no. 1, 2, 7, 11, 17; SA draft §1 problems 3 and 4).
- **Who has it.** The IT Staff cannot start, ask, or finish. The IT Admin cannot close a finished ticket. The Requester cannot answer a question or refuse a bad solution. Management cannot see lateness.
- **Outcome.**
  1. The IT Staff opens "Antrean Saya" with three tabs and sees only own assigned tickets.
  2. The IT Staff starts a ticket (T7), asks the Requester a question (T9), and resolves it with a solution (T12).
  3. The Requester answers a question by a reply (T10), and the target moves by the waiting time.
  4. The Requester refuses a solution with "Masih bermasalah" (T13).
  5. The assigned IT Staff or the IT Admin closes a resolved ticket after a grace period of 5 working days (T14).
  6. The IT Staff and the IT Admin reply on a ticket with attachments.
  7. The ticket shows "Lewat target" or "Tepat waktu", and records the time of the first IT response.
- **Success signal.** QA cases PR-01 to PR-10, TP-01 to TP-03, TP-05 to TP-07, KM-07, HK-07, LG-02, the IT part of PR-02 and PR-06, the "Antrean saya" part of TG-01, TG-05, and TG-06, and BB-U1 (now W) of FRM-IT-03 §XXIII and the SA draft §9.2 pass.
- **Non-goals.** Priority drop, reminder, and close without a response (T11, T15, F-20, F-21: S10). The holiday list and its screen (S8; S6 reads the list, Q8). The bell and its calls in the S6 actions (S9 T11, ADR 0018). Counters in the menu and the dashboard numbers (S7). Dashboard cards for lateness, workload, and the mean first response (S12). The IT work calendar (S11). Approval: removed (S1 Q11). Delete of a reply by IT (Q7). Reopen of a `closed` ticket (FRM-IT-03 §VII, `K`). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** The ticket data of S2 and S5 gets work times and the solution. The reply data of S3 gets IT senders and new entry kinds. The history gets new change types (ADR 0013). The S2 list order changes (BR29). The S3 reply rule "only while `new`" changes (BR17). The ticket reader gate of S5 adds the IT Staff. The working-time module of ADR 0015 gets a working-day count before S10. The sidebar gets an IT Staff entry. The `@ticketing/shared` contract grows.

## Decided before S6 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 Q11, ADR 0012 | No approval step. T2, T3, T16, and the status `pending_approval` do not exist. |
| S1 BR2, BR14 (history, replaced by rbac BR1, BR7, BR8, 2026-12-17) | The keys come from ERP at each request. No role order and no role of an `is_system` account exists. |
| S2 BR11, BR21 | No key deletes a ticket. `cancelled` is final. |
| S2 BR22 to BR24, ADR 0013 | One validator. A `version` on each change. 409 `STALE_VERSION` wins over 409 `INVALID_STATUS_TRANSITION`. One locked transaction with one history row. |
| S3 BR3, BR13 to BR16, ADR 0014 | A reply text is 1 to 2000 characters. At most 3 files of 1 byte to 5 MB, PDF, JPG, PNG, or TXT, checked by content. Private storage, download by a short link. |
| S3 BR25, Q5 | A Requester deletes own replies and own files while the ticket is `new`, `in_progress`, or `waiting_requester`. A Requester never deletes an item of another sender. |
| S3 Forward notes (Q2) | The IT reply (IT Staff on the assigned ticket, IT Admin on all), T10, and T13 belong to S6. |
| S5 BR4, BR5, BR12, BR13, BR17 | The assignee holds the IT Staff key. An IT Admin with the IT Staff key is a valid assignee (S5 AC16). Reassign works in `new`, `in_progress`, and `waiting_requester`. The target cannot change while `waiting_requester`. The Requester edits and cancels only while `new` with no assignee. |
| S5 BR8, BR9, ADR 0015 | A target is a stored value. A proposal that falls on Saturday or Sunday moves to Monday at the same time. The day is the day in Asia/Jakarta. Holidays come with S8. |
| PRD → Delivery slices | S6 holds F-15 to F-19 and T7, T9, T10, T12, T13, T14. The open decision of S6 was issue 3, the grace period (answered: Q1). |
| S8 contract (ADR 0017, locked before the S6 lock) | The table `holidays` (one calendar date per row) and `workingDayPredicate(holidays)` in `src/lib/working-time.ts`: Monday to Friday and not in the holiday set. S8 says that `addWorkingDays` waits for S10; S6 adds it first (ADR 0016). |
| S9 contract (ADR 0018, locked before the S6 lock) | Every ticket action calls `notifyTicketEvent(tx, event)` in its own transaction. S9 T11 adds the calls in the S6 services after the S6 merge: start → event 6, request info → 7, a Requester reply and T10 → 8, an IT reply → 9, resolve → 11, reopen → 12, close → 13. S6 builds no call and no bell. |

## Actors and permissions

Key names come from the registry ([rbac README](../../rbac/README.md), ADR 0023). No role exists. The keys come from the session snapshot at each request. Status: implemented (rbac, 2026-12-17). Rule 1: a missing key answers 403 before any row read. Rule 2: a ticket outside the key scope answers 404 (rbac BR5). Rule 3: a non-assignee with `ticket:work` gets 404 on start.

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| IT Staff | Open "Antrean Saya". Read, reply, start, request info, resolve, and close own assigned tickets | `ticket:read-assigned`, `ticket:reply-assigned`, `ticket:work`, `ticket:close-assigned` | tickets assigned to this person now | implemented (rbac) |
| Holder of the IT Admin keys | Read and reply on any ticket. Close any resolved ticket after the grace period. No start, request info, or resolve, unless the person also holds `ticket:work` and is the assignee (next row) | `ticket:read-all`, `ticket:reply-all`, `ticket:close-all` | all tickets | implemented (rbac) |
| IT Admin keys and `ticket:work`, as the assignee | Everything of the IT Admin. Also the IT Staff work on the tickets assigned to this person, and "Antrean Saya" (Q2) | IT Admin keys and `ticket:work` | all tickets; work actions on own assigned tickets | implemented (rbac) |
| `is_system` account | Passes non-actor keys (`ticket:read-all`, `ticket:close-all`). `ticket:work` and `ticket:reply-all` are actor keys: no bypass (rbac BR8). Never an assignee without `ticket:work` (S5 BR23) | none (bypass of non-actor keys) | per key | implemented (rbac) |
| Holder of the Requester keys | Reply on own ticket while `new`, `in_progress`, or `waiting_requester`. Answer a question (T10). "Masih bermasalah" on own `resolved` ticket (T13) | `ticket:reply-own`, `ticket:reopen-own` | own tickets | implemented (rbac) |
| Person with Requester keys and IT Staff keys (Eka) | The union of both presets (rbac BR7). Works on own assigned tickets; Requester routes work with the Requester keys | both key sets | own and assigned tickets | implemented (rbac) |

## Scope

In scope:
- "Antrean Saya" for the IT Staff with the tabs Aktif, Perlu Ditutup, and Riwayat (F-15).
- Start (T7), request info (T9), resolve (T12) (F-16).
- The Requester answer (T10) with the target shift (FRM-IT-03 §VIII point 8).
- "Masih bermasalah" (T13) (F-17).
- Close (T14) with a grace period of 5 working days (F-18, Q1).
- IT replies with attachments (S3 Forward notes).
- The marks "Lewat target" and "Tepat waktu" (F-19), and the first response time (FRM-IT-03 §VIII).
- The order of "Tiket Saya": tickets that wait for the Requester come first (Q4).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: this worktree has no `.codegraph/` index. The findings come from file reads of this worktree at `7ef1571` (the S5 contract lock on top of the S1, S2, and S3 contracts). [Certain]

### Exists

- The S1, S2, S3, and S5 contracts are locked. No backend service or route of the ticket module is built yet: `apps/api/src/modules/application/` holds only `activity-log`, `integration-client`, and `me`. [Certain]
- `Ticket` has `status`, `assignee_id`, `priority`, `target_at`, `version`, and no work time, no solution, and no first response time (`apps/api/prisma/schema.prisma`, model `Ticket`). A CHECK keeps the assignee, the priority, and the target all set or all empty (`apps/api/prisma/migrations/20261216151533_ticket_assignment/migration.sql:39`).
- `TicketStatus` already holds all 7 statuses, including `in_progress`, `waiting_requester`, `resolved`, and `closed` (`packages/shared/src/enums.ts:8`). `TICKET_OPEN_STATUSES` is `new`, `in_progress`, `waiting_requester` (`packages/shared/src/enums.ts:10`).
- `TicketChangeType` has 11 values and none for start, request info, answer, resolve, reopen, or close (`packages/shared/src/enums.ts:13`).
- `TICKET_ACTIONS` has 10 actions and none for the work of S6 (`packages/shared/src/ticket/ticket.schema.ts:8`).
- `TicketReply` has `sender_role` with the values `requester`, `it_staff`, `it_admin`, a body of at most 2000 characters, a `version`, and an idempotency key per sender. It has no kind (`apps/api/prisma/schema.prisma`, model `TicketReply`; `packages/shared/src/enums.ts:15`). So S3 already stores an IT sender label, and a question, a solution, or an explanation has no kind to tell it from a reply.
- `ResponseTicketSchema` is `.strict()` and has no work time, no solution, no first response, and no mark (`packages/shared/src/ticket/ticket.schema.ts:213-233`). `ResponseTicketItemSchema` and `ResponseTicketAssignmentItemSchema` are `.strict()` too (`:239`, `:250`).
- The reply request is multipart with `body`, `version`, and `idempotency_key` (`packages/shared/src/ticket/reply/reply.schema.ts:12-21`).
- The S3 validator allows `reply` only from `new`, and `remove` from `new`, `in_progress`, and `waiting_requester` (`docs/modules/ticket/reply/flow.md:23-24`).
- The S5 validator key is `(status, assigned)`. `change_target` is refused while `waiting_requester` (`docs/modules/ticket/assignment/flow.md:47-59`).
- ADR 0015 puts the working-time rules in `apps/api/src/lib/working-time.ts` with a working-day predicate as an argument. It says S10 adds `addWorkingDays` (`docs/architecture/0015-working-time-and-assignment-validator.md:13-15`).
- The S5 ticket reader gate admitted the Requester and the IT Admin only (history; `docs/modules/ticket/assignment/api.md` → Gates). The gate now admits `ticketing:ticket:read-own`, `ticketing:ticket:read-assigned`, and `ticketing:ticket:read-all`.

### Reuse

- The S2 write shape for every S6 write (ADR 0013 decision 2). The S3 reply flow, its file checks, and its storage for every text entry with files. The S5 validator table with new rows. the key guards, the reader gate, `GetPagination`, and the strict list-query helpers. The working-time module of ADR 0015.

### Affected

- The S3 reply validator gains rows for `in_progress` and `waiting_requester`, and IT senders (BR17, BR18).
- The S2 list order changes (BR29, user Q4). The S2 detail text for who acts next gains texts for the S6 statuses.
- The S5 reader gate gains `ticketing:ticket:read-assigned`, with a scope by assignee (BR3).
- ADR 0015: S6 needs a count of working days before S10 (BR26). A new decision record (ADR 0016) names it.
- The S5 queue rows and the S2 list rows may show the lateness mark (BR24, A3). Their response schemas are `.strict()`.
- The blast radius in code is small: no ticket service exists yet. The blast radius in documents is large: S2, S3, and S5 docs change (see `Delta to module-level docs` in the design). [Certain]

### Not found

- Any work action, any IT Staff queue, any target shift, any lateness mark, any first response time, any grace period. Any working-day count (only the weekend skip of a proposal is designed).
- A definition of the FRM comment kinds `info_request`, `solution`, and `reopen` in the repo. FRM-IT-03 §XIII names them on `ticket_comments`.

### Practice

- Practice: a service desk keeps a resolved ticket open for a short period so that the user can reopen it, then closes it. Zendesk: the default automation "Close ticket 4 days after status is set to solved" gives end users 4 days to respond; it cannot be removed. Source: Zendesk, "Why do solved tickets change to a closed status", <https://support.zendesk.com/hc/en-us/articles/4408883475354-Why-do-solved-tickets-change-to-a-closed-status> (search result, 2026-12-16). [Likely]
- Practice: ServiceNow closes a resolved incident after the number of days in `glide.ui.autoclose.time`. The official page says 7 business days by default; a community article says newer releases count 5 business days. Source: ServiceNow, "Configure incidents to close automatically", <https://www.servicenow.com/docs/r/it-service-management/incident-management/configure-incident-auto-close.html> (search result, 2026-12-16). [Likely] Both tools close automatically. FRM-IT-03 has no automatic close in V1: the IT Staff or the IT Admin closes. The user chose 5 working days (Q1).
- Practice: an SLA clock pauses while the ticket waits for the customer. Jira Service Management adds a pause condition such as "Status: Waiting for customer". Source: Atlassian, "Setting up SLAs", <https://confluence.atlassian.com/servicemanagementserver0417/setting-up-slas-1072468217.html> (search result, 2026-12-16). ServiceNow has pause conditions too (cited in S5). FRM-IT-03 §VIII point 8 does the same with a stored target: the target moves by the waiting time. [Likely]
- Practice: a pause condition is a known way to hide lateness. An agent who asks a needless question stops the clock. Source: [Guessing]; FRM-IT-03 §VIII answers it in V2 with the priority drop (S10). AB12.
- Practice: an object-level check on every request. An IT Staff must read only the tickets assigned to that person; the ticket number is guessable. OWASP API Security Top 10 2023, API1 Broken Object Level Authorization, <https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization> (cited in S2). [Certain]
- Practice: a function for one actor needs its own key check. OWASP API5 Broken Function Level Authorization (cited in S5). Start, request info, and resolve need the assignee check, not the key alone. [Certain]
- Practice: user text shows as text. OWASP Cross Site Scripting Prevention Cheat Sheet (cited in S2). A question, a solution, and an explanation are user text. [Certain]
- Practice: FRM-IT-03 §IV, §VI, §VII (T7, T9, T10, T12, T13, T14), §VIII (target, lateness, first response, point 8), §XI no. 1, 2, 7, 11, 17, §XIII, §XIV, §XV, §XVI, §XVII (Antrean saya, detail table, Tiket saya), §XXIII (PR, TP, KM-07, HK-07), §XXVI no. 3, 9, 10, and the SA draft (F-15 to F-19, BR-09, BR-10, BR-17, WB-06, WB-08, WB-09, issue 3) hold the company rules for this slice. The marks `K` and `R` are those of the FRM.

### Recommendation

1. Build T7, T9, T10, T12, T13, and T14 on the S2 write shape, as new rows of the one validator. The actor check uses the assignee, not the key alone.
2. Extend the S3 reply to IT senders and to the statuses `in_progress` and `waiting_requester`. Keep one thread for replies and the texts of T9, T12, and T13.
3. Compute the grace period with a working-day count in the ADR 0015 module, before S10.
4. Keep S6 as one slice. It has 31 rules and 70 examples, close to S5 (23 rules, 71 examples) [Likely].

### Weak points of the request

1. **Issue 3 was open: a resolved ticket could close at once. Resolved by Q1.** FRM T14 says "Syarat: Tidak ada", and §XXVI no. 9 lets the Requester reopen until the close. With no wait, the IT Staff could close a ticket one second after the resolve, and the Requester could never say "Masih bermasalah". The user chose 5 working days. This is a deviation from T14 (table below). Evidence: SA draft issue 3, BB-U1; FRM-IT-03 T14.
2. **The grace period needs a working-day count before S10. Holidays resolved by Q8.** ADR 0015 and ADR 0017 assign `addWorkingDays` to S10. S6 needs it first. The S8 contract (holidays) was locked before the S6 lock, so the count and the target move skip the dates of the holiday list (user Q8, FRM-IT-03 §VIII). The S6 `be` track needs the S8 function `workingDayPredicate` first. Evidence: ADR 0015 decisions 1 and 3; ADR 0017 decision 3.
3. **An IT Admin assignee could not work. Resolved by Q2.** S5 AC16 lets an IT Admin with the IT Staff key be the assignee. FRM §IV says the IT Admin does not start, ask, or resolve. With the IT Admin keys only, the ticket would be stuck. The user chose: the assignee works on own tickets. This is a deviation from FRM §IV (table below). Evidence: S5 AC16; FRM-IT-03 §IV, T7, T9, T12 ("Staf yang ditugaskan").
4. **No exit from `waiting_requester` in V1 when the Requester stays silent. Resolved by S10** ([automation](../automation/README.md): T11, T15). T15 (close without a response) and T11 (priority drop) are S10. In V1 the ticket waits until the Requester replies. The IT Admin can only reassign it or change its priority. No question: FRM-IT-03 §XXV splits the release this way. The detail text says only "IT membutuhkan jawaban Anda." (A6). Evidence: PRD S10; FRM-IT-03 §XVII.
5. **A question can hide lateness.** The target moves by the whole waiting time (BR13). An IT Staff can send a needless question to buy time. FRM answers this in V2 with the priority drop. In V1 the history shows each question with its actor and time (AB12, A7). Evidence: FRM-IT-03 §VIII.
6. **The S3 thread has no kind for a question, a solution, or an explanation.** FRM §XIII stores them as comments with a kind. The Requester must read the question to answer it. Each text can carry files (Q6). The design decides the storage. The rule: each text shows in the thread with its kind, its sender, and its sender label (BR19). Evidence: `TicketReply` has no kind; FRM-IT-03 §XIII.
7. **The reader gate widens to the IT Staff.** The ticket number is guessable. An IT Staff reads only the tickets assigned to that person now. Any other ticket gives 404, as a missing one. After a reassign the old staff gets 404 (TG-06). Evidence: OWASP API1; FRM-IT-03 TP-03, WB-02.
8. **The lateness mark depends on the time of the read.** A ticket becomes late without any write. The mark must not need a job in V1. Whether it is computed at the read or stored is an `ARC` choice. The rule fixes only the result (BR23, BR24). Evidence: FRM-IT-03 §VIII "Penanda keterlambatan"; WB-08.
9. **S6 changes rules of three locked slices.** S2 BR14 (list order), S3 BR4 (reply statuses), S5 reader gate (`ticketing:ticket:read-assigned`). Their contracts are locked and their code is not built. Each change goes in the `Delta to module-level docs` of the design. Other slices write the same files at the same time (parallel rule).
10. **A reopen after the grace period.** The Requester may say "Masih bermasalah" until the close, also weeks after the resolve (FRM §XXVI no. 9). A ticket that IT never closes stays open to a reopen. This is the rule of the FRM, so no question. Evidence: FRM-IT-03 §XXVI no. 9; SA draft BR-17.

Conflicts with S1, S2, S3, or S5 decisions: weak points 3 (S5 AC16 now has a purpose), 6 (S3 thread), and 9 (S2, S3, S5 rules change). No other weak point found.

## Deviation from FRM-IT-03

The start bundle must show these rows.

| FRM-IT-03 text | Mark | S6 rule |
|---|---|---|
| T14 "Tutup tiket", condition "Tidak ada" | none on the row; §III "Penutupan" is `K` | A close needs 5 working days after the resolve (BR21). Decided by the user (Q1), from SA issue 3 |
| §IV matrix: "Mulai proses, minta info, tandai selesai": Admin IT "Tidak" | none (matrix row) | An IT Admin who is the assignee does the work actions on own assigned tickets (BR4). Decided by the user (Q2). T7, T9, and T12 name the actor "Staf yang ditugaskan" |

## Business rules

Status `draft` means the rule rests on the FRM or on a decision of an earlier slice. `clear` means the user decided it. `assumption (An)` means it rests on an ASSUMPTION row of `Clarifications`.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | "Antrean Saya" lists the tickets whose assignee is the logged-in person. It needs `ticket:read-assigned`. The tab Aktif holds `new`, `in_progress`, and `waiting_requester`. The tab Perlu Ditutup holds `resolved`. The tab Riwayat holds `closed`, `rejected`, and `cancelled`. No tab lists an unassigned ticket, and no action takes a ticket. | FRM-IT-03 §XVI, §XVII (Antrean saya), TG-05; user Q2 | guard + service | implemented |
| BR2 | Each tab of "Antrean Saya" is paged from the server: `page` from 1, `take` from 1 to 100, default 20. The list searches the number and the title, and filters by a status of the tab and by priority (D3). The tab Aktif orders by the nearest target first. The tabs Perlu Ditutup and Riwayat order by the latest change first. The number breaks a tie. | user Q3, D3; FRM-IT-03 §XVII, §XI no. 21; S2 BR14 | shared schema + service | clear |
| BR3 | An IT Staff reads a ticket, its history, its thread, and its files only while the person is its assignee. Any other ticket gives 404, the same answer as a missing ticket. After a reassign the old assignee gets 404. The IT Admin reads any ticket. | FRM-IT-03 §IV ("Tugasnya"), TP-03, TG-06, WB-02; OWASP API1; S5 BR22 | service | implemented |
| BR4 | Start, request info, and resolve are done only by the assignee of the ticket, who holds `ticket:work` at the request. A holder of `ticket:work` who is not the assignee gets 404 on start (rbac BR5). A person without `ticket:work` gets 403 before any row read, whatever other keys the person holds. | FRM-IT-03 T7, T9, T12, §IV; user Q2; S5 AC16 | guard + service | clear |
| BR5 | The assignee starts a ticket that has the status `new` and an assignee (T7). The status becomes `in_progress`. No text is needed. | FRM-IT-03 T7, PR-01 | validator + service | implemented |
| BR6 | The assignee requests information on a ticket with the status `in_progress` (T9). A question of 1 to 2000 characters after trim is required. The status becomes `waiting_requester`. The waiting time starts at the request. | FRM-IT-03 T9, PR-03, §XIII (`body varchar(2000)`), §XV | validator + service + shared schema | implemented |
| BR7 | The assignee resolves a ticket with the status `in_progress` (T12). A solution of 1 to 2000 characters after trim is required. The status becomes `resolved`, and the time of the resolve is kept. A ticket that waits for the Requester cannot be resolved. | FRM-IT-03 T12, PR-05, §XI no. 11, §XV | validator + service + shared schema | implemented |
| BR8 | The Requester of a ticket with the status `resolved` chooses "Masih bermasalah" (T13). An explanation of 1 to 2000 characters after trim is required. The status becomes `in_progress`. The time of the resolve is cleared. The assignee, the priority, and the target do not change. | FRM-IT-03 T13, TP-05, §VIII ("target lama berlaku"), §XV, §XXVI no. 9 | validator + service + shared schema | implemented |
| BR9 | The question, the solution, and the explanation may carry files with the rules of a reply: at most 3 files of 1 byte to 5 MB, PDF, JPG, PNG, or TXT, checked by content. A file without the text is refused. | user Q6; S3 BR13 to BR16; FRM-IT-03 §XIII | shared schema + service | clear |
| BR10 | The assignee and the IT Admin reply on a ticket with the status `new`, `in_progress`, or `waiting_requester`. The IT Admin replies also on a `new` ticket with no assignee. The reply rules of S3 apply: text 1 to 2000 characters, files as BR9, one effect for a repeated key. | FRM-IT-03 §IV ("Membalas tiket": Tugasnya, Semua), §XVII detail table, PR-02, PR-06; S3 BR3, BR10 | validator + service | implemented |
| BR11 | The Requester replies on an own ticket with the status `new`, `in_progress`, or `waiting_requester`. This replaces "only while `new`" of S3 BR4. In `resolved` the Requester has "Masih bermasalah" and no reply. | FRM-IT-03 §XVII detail table (Pemohon: Balas, Kirim tanggapan, Masih bermasalah), TP-07 | validator | implemented |
| BR12 | A reply of the Requester on a ticket with the status `waiting_requester` is the answer (T10). It changes the status to `in_progress` in the same change. A reply of IT on a `waiting_requester` ticket changes no status. A reply on another status changes no status. | FRM-IT-03 T10, PR-04, HK-08, §VIII point 6 | validator + service | implemented |
| BR13 | At the answer (T10) the target moves later by the waiting time: the time from the request of information to the answer, counted in calendar time. When the new target falls on a day that is not a working day (BR22) in Asia/Jakarta, it moves to the next working day at the same time. Each waiting period adds its own time. | FRM-IT-03 §VIII point 8 (`R`), §XV, HK-07, WB-06; SA draft BR-10; S5 BR9; user Q8 | service + working-time module | implemented |
| BR14 | No reply and no action restarts the waiting time. The answer of the Requester (T10) ends it. A close without a response (T15) also ends it (S10 BR15). A reassign or a change of priority while `waiting_requester` keeps the waiting time. | FRM-IT-03 §VIII point 6, HK-08; S5 BR12, BR13; S10 BR15 | service | implemented |
| BR15 | Each text of BR6, BR7, BR8, and BR10, and each reply of the Requester, shows in one thread of the ticket for every reader of the ticket. Each entry shows its kind (reply, question, solution, or explanation), the sender name, the sender label, and the time. The sender shows the current name. | FRM-IT-03 §XVII ("Komentar menampilkan nama dan peran pengirim"), §XIII (`kind`), PR-02, §XI no. 13; S1 A6 | service + web | implemented |
| BR16 | While the ticket is `resolved`, or `closed` after a resolve, the detail shows the latest solution above the description. A ticket that closes without a response (S10 T15) shows none: the Requester refused its solution with "Masih bermasalah" before the wait (gap C4). The rule in the service: the status is `resolved` or `closed` and the ticket holds a time of resolve (`resolved_at`). | FRM-IT-03 §XVII ("Alasan atau solusi tampil di atas deskripsi"), PR-05; gap C4 (`docs/prd/frm-it-03-rev01.md` §3.4) | web + service | assumption (A4) |
| BR17 | No key deletes an IT reply, a question, a solution, or an explanation. The Requester keeps the S3 delete only for an own plain reply and its files, and for the files of the create request. | user Q7; FRM-IT-03 §IV, §XIV; S3 BR25, BR27 | validator + service | clear |
| BR18 | The first response time is the time of the first reply or question by an IT sender (IT Staff or IT Admin). When the ticket is resolved with no such entry, it is the time of the resolve. It is set once and never changes. A reply of the Requester never sets it. A start does not set it. | FRM-IT-03 §VIII (`K`), §XI no. 11, §XV, PR-07, WB-09; §XXVI no. 10 | service | implemented |
| BR19 | The detail shows the first response time to every reader of the ticket. No target applies to it. | user Q5; FRM-IT-03 §VIII ("Respons pertama dicatat, tetapi tidak memiliki target") | web + service | clear |
| BR20 | The assignee or any IT Admin closes a ticket with the status `resolved` (T14). No reason is needed. The status becomes `closed`. Another IT Staff gets 404. A Requester gets 403. A close from any other status gives 409. | FRM-IT-03 T14, TP-01 to TP-03, KM-07, §IV ("Menutup tiket": Tugasnya, Semua) | validator + service | implemented |
| BR21 | A close is allowed only from the moment that is 5 working days after the resolve, at the same time of day. Before that moment the close gives 409, and the detail shows the date and the time from which the close is allowed. A new resolve after "Masih bermasalah" starts a new grace period. | user Q1 (deviation from FRM-IT-03 T14); SA draft issue 3, BB-U1 | validator + service + working-time module | clear |
| BR22 | A working day is Monday to Friday in Asia/Jakarta and not a date of the holiday list (S8). The count starts on the first working day after the day of the resolve. The fifth working day at the time of the resolve is the end. The list at the time of the resolve decides; a later change of the list does not move a stored moment. | FRM-IT-03 §VIII "Cara menghitung hari kerja" (`R`), HK-04, HK-05, HK-06; S5 BR9, Q3; ADR 0017; user Q8 | working-time module | implemented |
| BR23 | A ticket is "Lewat target" when its status is `new` with an assignee or `in_progress`, and the current time is later than the target. A ticket with the status `waiting_requester` never shows "Lewat target". | FRM-IT-03 §VIII "Penanda keterlambatan" (`R`), PR-08, WB-08; SA draft BR-09 | service | implemented |
| BR24 | A ticket with the status `resolved` or `closed` shows "Tepat waktu" when its time of resolve is at or before the target, and "Lewat target" otherwise. A `rejected` or `cancelled` ticket shows no mark. A ticket closed without a response (S10 T15) has no time of resolve, so it shows no mark (flow.md → Lateness mark). The mark shows wherever the target shows: the detail, "Antrean Saya", "Penugasan Tiket", and "Tiket Saya". | FRM-IT-03 §VIII, §X (the Requester sees the mark), PR-09, WB-08 | service + web | assumption (A3) |
| BR25 | After "Masih bermasalah" the old target stays until the IT Admin changes it (S5 change priority). A ticket whose target passed shows "Lewat target" at once. | FRM-IT-03 §VIII ("Jika tiket dibuka kembali, target lama berlaku"), WB-08 | service | implemented |
| BR26 | Every S6 change carries the `version` that the client read. A different version gives 409 `STALE_VERSION` and changes nothing. A wrong status gives 409 `INVALID_STATUS_TRANSITION`. The stale version wins. Two changes on one version: one succeeds, the other gets 409. | FRM-IT-03 NF-06, §XV; ADR 0013; S2 BR23, BR24 | conditional write + lock | implemented |
| BR27 | Each S6 change writes one history row in the same transaction as the change. The row holds the actor, the time, and the old and the new status. A target move (BR13) is in the row. The row of "Masih bermasalah" does not hold the cleared time of resolve (BR8): the time of the earlier `resolved` row is that time. If one write fails, nothing stays. | FRM-IT-03 §XV, NF-05, PR-10, §XI no. 18; ADR 0013; rule S17; user Q9 | service transaction | implemented |
| BR28 | A repeated request of one action (a double click, a retry) has one effect. A second request with the old version gets 409 `STALE_VERSION`, or the replay of S3 for a request with an idempotency key. No second history row, thread entry, or file exists. | FRM-IT-03 NF-06; S3 BR10; S5 BR15; rule S11 | service + DB constraint | implemented |
| BR29 | In "Tiket Saya" the tickets with the status `waiting_requester` come first, with the mark "Perlu tanggapan Anda". Inside each group the order of S2 BR14 stays: the latest change first, then the number. | user Q4; FRM-IT-03 §XVII (Tiket saya); S2 BR14 | service + web | clear |
| BR30 | The question, the solution, the explanation, and every reply are plain text. A script or an HTML tag shows as text. | FRM-IT-03 NF-03, KM-04; S2 BR10; OWASP XSS Cheat Sheet | web + shared schema | implemented |
| BR31 | The IT Staff home page after login is "Antrean Saya". The menu of the IT Staff has no "Tiket Saya". An IT Admin who holds the IT Staff key also gets "Antrean Saya" in the menu, and keeps the S5 home page. | FRM-IT-03 §XVI, LG-02; user Q2; S5 D1 | web | implemented |

## Acceptance criteria

QA scope: black box AC1 to AC70, white box BR1 to BR31. Persons: Rina and Dani (Requester), IT Admin A1, A2 (IT Admin key and IT Staff key), IT Staff S1 and S2, Eka (Requester keys and IT Staff keys), Z (`is_system`, no Ticketing key). All times are Asia/Jakarta (UTC+7) unless a row says UTC. Dates: Monday 11 Jan 2027, Friday 15 Jan 2027, Saturday 16 Jan 2027, Monday 18 Jan 2027, Friday 22 Jan 2027. "T-n" is the ticket number n in a row. A fixture sets a status that S6 cannot reach yet in that test.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given T-1 (`new`), T-2 (`in_progress`), T-3 (`waiting_requester`), T-4 (`resolved`), T-5 (`closed`), T-6 (`rejected`, assigned), and T-7 (`cancelled`, fixture) are assigned to S1, and T-8 is assigned to S2, when S1 opens each tab, then Aktif shows T-1, T-2, T-3; Perlu Ditutup shows T-4; Riwayat shows T-5, T-6, T-7. T-8 shows in no tab. | Antrean Saya | route test + QA black box (TG-01, TG-05) |
| AC2 | BR1 | Given a `new` ticket has no assignee, when S1 opens every tab, then the ticket shows in none, and the screen has no "Ambil tiket" action. | Antrean Saya | QA black box (TG-05) |
| AC3 | BR1 | Given Rina, or A1 who has no IT Staff key, requests "Antrean Saya", then the answer is 403. Given no session, the answer is 401. | - | route test |
| AC4 | BR2 | Given S1 has three Aktif tickets with targets Tue 12 Jan 10:00, Mon 11 Jan 18:00, and Wed 13 Jan 10:00, when S1 opens Aktif, then the order is Mon 11 Jan 18:00, Tue 12 Jan 10:00, Wed 13 Jan 10:00. | Antrean Saya | route test |
| AC5 | BR2 | Given S1 has 25 Aktif tickets, when S1 opens Aktif with the default `take`, then 20 rows show and the total is 25. Page 2 shows 5 rows. Given `take=101`, `page=0`, or an unknown key, the answer is 422. | Antrean Saya | route test |
| AC6 | BR2 | Given S1 closed T-5 on Monday and T-9 on Tuesday, when S1 opens Riwayat, then T-9 shows above T-5. | Antrean Saya | route test |
| AC7 | BR3 | Given T-8 is assigned to S2, when S1 opens it, its history, its thread, or a file of it, then each answer is 404, the same as for a missing number. | - | route test (TP-03, KM-01) |
| AC8 | BR3 | Given T-1 is assigned to S1, when A1 reassigns it to S2, then S1 gets 404 on T-1 and T-1 leaves the tabs of S1. S2 reads T-1 and sees it in Aktif. | Antrean Saya, ticket detail | route test + QA black box (TG-06) |
| AC9 | BR3 | Given T-8 is assigned to S2, when A1 opens it, then the answer is 200. | ticket detail | route test |
| AC10 | BR4, BR5 | Given T-1 is `new` and assigned to S1 with version 2, when S1 starts it with version 2, then the status is `in_progress`, the version is 3, and the history has one more row with S1 as actor. | ticket detail, start confirm | route test + QA black box (PR-01) |
| AC11 | BR4 | Given T-1 of AC10 before the start, when S2 starts it, then 404. When A1 (not the assignee) starts it, then 403. When Rina starts it, then 403. The status stays `new`. | - | route test |
| AC12 | BR4 | Given T-10 is `new` and assigned to A2, when A2 starts it, then the status is `in_progress`. A2 sees T-10 in "Antrean Saya". | Antrean Saya, ticket detail | route test (Q2) |
| AC13 | BR4 | Given T-1 is assigned to Eka, when Eka starts it, then 200. When Eka calls `GET /tickets` (Tiket Saya), then 200 with her own tickets, because she also holds the Requester keys (rbac BR7). When S1 calls it, then 403. | - | route test |
| AC14 | BR4 | Given T-1 is assigned to S1 and ERP removed the IT Staff key of S1 at the last login, when S1 starts T-1, then 403 and the status stays `new`. | - | route test |
| AC15 | BR5 | Given one assigned ticket in each of the 7 statuses (fixtures), when the assignee starts each, then only the `new` ticket changes and 6 give 409. Given a `new` ticket with no assignee, when A1 starts it, then 403. | - | service test (WB-01) |
| AC16 | BR6 | Given T-2 is `in_progress`, assigned to S1, when S1 requests info with no question or a question of only spaces, then 422 and the status stays. With the question "Mohon kirim foto layar error", then the status is `waiting_requester` and Rina reads the question in the thread. | request info dialog, ticket detail | route test + QA black box (PR-03) |
| AC17 | BR6 | Given S1 sends a question of 2000 characters, then 200. With 2001 characters, then 422. | request info dialog | route test |
| AC18 | BR6 | Given one assigned ticket in each of the 7 statuses, when the assignee requests info on each, then only `in_progress` changes and 6 give 409. | - | service test (WB-01) |
| AC19 | BR7 | Given T-2 is `in_progress`, when S1 resolves it with no solution, then 422. With the solution "Driver printer dipasang ulang", then the status is `resolved`, and Rina reads the solution above the description. | resolve dialog, ticket detail | route test + QA black box (PR-05) |
| AC20 | BR7 | Given one assigned ticket in each of the 7 statuses, when the assignee resolves each, then only `in_progress` changes and 6 give 409. A `waiting_requester` ticket gives 409. | - | service test (WB-01) |
| AC21 | BR8 | Given Rina's T-4 is `resolved`, when Rina chooses "Masih bermasalah" with the explanation "Printer masih tidak mencetak", then the status is `in_progress`, the assignee is still S1, and the time of resolve is empty. | still broken dialog, ticket detail | route test + QA black box (TP-05) |
| AC22 | BR8 | Given T-4 of AC21, when Rina sends no explanation, then 422 and the status stays `resolved`. When Dani sends it on Rina's T-4, then 404. When S1 or A1 sends it, then 403. | still broken dialog | route test |
| AC23 | BR8 | Given one ticket of Rina in each of the 7 statuses, when Rina chooses "Masih bermasalah" on each, then only `resolved` changes and 6 give 409. A `closed` ticket gives 409 and the detail shows no button. | ticket detail | service test (WB-01) + QA black box (TP-06) |
| AC24 | BR9 | Given S1 resolves T-2 with the solution text and 2 PNG files, then the files show under the solution and Rina downloads them. Given 4 files, or one file of 5 MB + 1 byte, or a `.exe` renamed to `.pdf`, then 422 and the status stays. | resolve dialog | route test |
| AC25 | BR9 | Given Rina chooses "Masih bermasalah" with 1 JPG file and the text, then S1 downloads the file. Given the file and no text, then 422. | still broken dialog | route test |
| AC26 | BR10 | Given T-2 is `in_progress` and assigned to S1, when S1 replies "Sedang dicek" with a PDF file, then the thread shows the reply with S1 as sender, the sender label "Staf IT", and the file. Rina downloads the file. | ticket detail | route test + QA black box (PR-02, PR-06) |
| AC27 | BR10 | Given T-11 is `new` with no assignee, when A1 replies on it, then 200 and the sender label is "Admin IT". When S1 replies on T-11, then 404. | ticket detail | route test |
| AC28 | BR10 | Given an assigned ticket in each status `resolved`, `closed`, `rejected`, and `cancelled`, when S1 or A1 replies, then each answer is 409 and no reply exists. | ticket detail | service test (TP-07) |
| AC29 | BR11 | Given Rina's T-2 is `in_progress`, when Rina replies, then 201 Created (a replay of the same key gives 200) and the status stays `in_progress`. Given Rina's T-4 is `resolved`, when Rina replies, then 409. | ticket detail | route test |
| AC30 | BR12 | Given Rina's T-3 is `waiting_requester` since Mon 11 Jan 10:00, when Rina replies "Ini fotonya" on Wed 13 Jan 10:00, then the status is `in_progress`, the reply is in the thread, and the history has one row for the answer. | ticket detail | route test + QA black box (PR-04) |
| AC31 | BR12, BR14 | Given T-3 is `waiting_requester`, when S1 or A1 replies on it, then the status stays `waiting_requester` and the waiting time does not change. | ticket detail | route test (HK-08) |
| AC32 | BR13 | Given T-3 has the target Tue 12 Jan 2027 18:00, S1 requested info on Mon 11 Jan 10:00, when Rina answers on Wed 13 Jan 10:00 (48 hours later), then the target is Thu 14 Jan 2027 18:00. | ticket detail | service test (HK-07, WB-06, frozen clock) |
| AC33 | BR13 | Given the target is Fri 15 Jan 2027 16:00, info was requested on Thu 14 Jan 10:00, when Rina answers on Fri 15 Jan 10:00 (24 hours), then the target is Mon 18 Jan 2027 16:00 (Sat 16 Jan 16:00 moves to Monday).  Given the holiday list holds Mon 18 Jan 2027, then the target is Tue 19 Jan 2027 16:00. | ticket detail | service test (WB-06) |
| AC34 | BR13 | Given the target is Wed 20 Jan 2027 10:00, when one wait runs from Mon 11 Jan 10:00 to Tue 12 Jan 10:00 and a second wait runs from Wed 13 Jan 10:00 to Sat 16 Jan 10:00, then the target is Thu 21 Jan 10:00 after the first answer and Mon 25 Jan 2027 10:00 after the second (Sun 24 Jan moves to Monday). | - | service test (WB-06, two cycles) |
| AC35 | BR13 | Given info was requested at 2027-01-14 17:30 UTC (Fri 15 Jan 00:30 in Asia/Jakarta) with the target Fri 15 Jan 2027 00:30, when Rina answers 24 hours later, then the new target is Mon 18 Jan 2027 00:30 in Asia/Jakarta. The weekday is that of Asia/Jakarta. | - | service test |
| AC36 | BR14 | Given T-3 is `waiting_requester` since Mon 11 Jan 10:00 with the target Tue 12 Jan 18:00, when A1 reassigns it to S2 on Tue 12 Jan 09:00 and Rina answers on Wed 13 Jan 10:00, then the target is Thu 14 Jan 18:00. | - | service test |
| AC37 | BR15 | Given T-2 holds a reply of Rina, a question of S1, an answer of Rina, a reply of A1, and a solution of S1, when Rina, S1, and A1 open the thread, then each sees the 5 entries in time order, each with its kind, sender name, and sender label. | ticket detail | QA black box (PR-02) |
| AC38 | BR15 | Given ERP renames S1 and S1 logs in, when Rina opens the thread, then the entries of S1 show the new name. | ticket detail | service test |
| AC39 | BR16 | Given T-4 is `resolved` with a solution, when Rina opens it, then the solution shows above the description. After A1 closes T-4, the solution still shows. Given T-2 is `in_progress` after "Masih bermasalah", then no solution block shows above the description, and the old solution stays in the thread. Given T-2 then waits for the Requester and A1 closes it without a response, then the ticket is `closed` and no solution block shows. | ticket detail | QA black box (A4); service test `work.solution.service.test.ts` |
| AC40 | BR17 | Given S1 wrote a reply, a question, and a solution on T-2, when Rina sends a delete for each, then each answer is 404, as for an item of another sender (S3 AB26). When S1 or A1 sends a delete, then 403: a delete is a Requester action. Nothing changes, and the detail shows no delete control on them. | ticket detail | route test |
| AC41 | BR17 | Given Rina wrote a plain reply on her `in_progress` T-2 and an explanation for "Masih bermasalah", when she deletes the plain reply, then 200 as in S3. When she deletes the explanation, then the answer is 409 and nothing changes. The same holds for a file of the explanation: a file delete gives 409 `INVALID_STATUS_TRANSITION`, the file stays live, and no object is deleted. A file of the plain reply and a file of the create request still give 200. | ticket detail | route test (A5) |
| AC42 | BR18 | Given T-2 has no IT entry, when Rina replies at 09:00 and S1 replies at 10:00 and A1 replies at 11:00, then the first response time is 10:00. | ticket detail | service test (WB-09) |
| AC43 | BR18 | Given T-2 has no IT entry, when S1 requests info at 10:00, then the first response time is 10:00. | - | service test (WB-09) |
| AC44 | BR18 | Given T-2 has no IT entry, when S1 starts at 08:00 and resolves at 14:00 with a solution, then the first response time is 14:00. | ticket detail | service test (PR-07) |
| AC45 | BR18 | Given T-2 has the first response time 10:00, when S1 replies again at 12:00 and resolves at 14:00, then it stays 10:00. | - | service test (WB-09) |
| AC46 | BR19 | Given T-2 has the first response time Mon 11 Jan 2027 10:00, when Rina, S1, or A1 opens the detail, then each sees "Respons pertama: Senin, 11 Jan 2027, 10.00". Given no IT entry, the field reads "Belum ada". | ticket detail | QA black box |
| AC47 | BR20 | Given T-4 is `resolved` and its grace period ended, when S1 closes it with the version, then the status is `closed` and no reason was needed. | ticket detail, close confirm | route test + QA black box (TP-01) |
| AC48 | BR20 | Given T-4 of AC47, when A1 closes it, then the status is `closed`. When Z closes another such ticket, then the status is `closed`. | ticket detail, close confirm | route test (TP-02) |
| AC49 | BR20 | Given T-4 is assigned to S1, when S2 closes it, then 404. When Rina closes it, then 403. The status stays. | - | route test (TP-03) |
| AC50 | BR20 | Given one assigned ticket in each of the 7 statuses, with any grace period ended, when A1 closes each, then only `resolved` changes and 6 give 409. A `new` ticket gives 409 and does not change. | - | service test (KM-07, WB-01) |
| AC51 | BR21, BR22 | Given T-4 was resolved on Mon 11 Jan 2027 10:00, when S1 closes it on Mon 18 Jan 09:59, then 409 and the detail says "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00". When S1 closes it on Mon 18 Jan 10:00, then 200. | ticket detail | service test (BB-U1, frozen clock) |
| AC52 | BR21, BR22 | Given a resolve on Fri 15 Jan 2027 10:00, then the close is allowed from Fri 22 Jan 2027 10:00. Given a resolve on Sat 16 Jan 2027 10:00, then from Fri 22 Jan 2027 10:00. | ticket detail | service test (HK-04, HK-06 count) |
| AC53 | BR21, BR22 | Given the holiday list holds 24 and 25 Dec 2026, when a ticket is resolved on Wed 23 Dec 2026 10:00, then the close is allowed from Fri 1 Jan 2027 10:00 (28, 29, 30, 31 Dec and 1 Jan). Given the list also holds 1 Jan 2027, then from Mon 4 Jan 2027 10:00. Given a holiday is added after the resolve, then the stored moment stays. | ticket detail | service test (HK-05 count) |
| AC54 | BR21 | Given T-4 was resolved on Mon 11 Jan 10:00, Rina chose "Masih bermasalah" on Tue 12 Jan, and S1 resolved it again on Wed 13 Jan 10:00, then the close is allowed from Wed 20 Jan 2027 10:00. | ticket detail | service test |
| AC55 | BR21 | Given A1 closes T-4 during its grace period, then 409, the same as for S1. | - | route test |
| AC56 | BR23 | Given T-2 is `in_progress` with the target Mon 11 Jan 18:00, when anyone reads it at 18:00, then no "Lewat target" shows. At 18:01, then "Lewat target" shows. | ticket detail, Antrean Saya | service test (WB-08, frozen clock) |
| AC57 | BR23 | Given T-1 is `new`, assigned, with the target Mon 11 Jan 18:00, at 18:01 then "Lewat target" shows. Given T-3 is `waiting_requester` with the target Mon 11 Jan 18:00, at 18:01 then no mark shows. | ticket detail, Antrean Saya | service test + QA black box (PR-08) |
| AC58 | BR24 | Given T-4 has the target Mon 11 Jan 18:00 and was resolved at 18:00, then it shows "Tepat waktu". Given T-12 was resolved at 18:01 with the same target, then it shows "Lewat target". After A1 closes both, the marks stay. | ticket detail | service test + QA black box (PR-09) |
| AC59 | BR24 | Given T-6 is `rejected` and T-7 is `cancelled`, then neither shows a mark. Given Rina's `in_progress` ticket passed its target, when Rina opens "Tiket Saya", then the row shows "Lewat target". | Tiket Saya, ticket detail | QA black box (A3) |
| AC60 | BR25 | Given T-4 has the target Mon 11 Jan 18:00, was resolved at 17:00 ("Tepat waktu"), and Rina chooses "Masih bermasalah" on Tue 12 Jan 09:00, then T-4 is `in_progress` with the target Mon 11 Jan 18:00 and shows "Lewat target". When A1 changes the target to Wed 13 Jan 10:00, then the mark goes. | ticket detail | service test (WB-08) |
| AC61 | BR26 | Given T-2 has version 5, when S1 resolves with version 4, then 409 `STALE_VERSION`. Given T-4 is `closed` with version 9, when S1 closes it with version 8, then 409 `STALE_VERSION` (the stale version wins). | - | service test (WB-11) |
| AC62 | BR26 | Given T-4 is `resolved` with version 7 after its grace period, when Rina chooses "Masih bermasalah" and A1 closes it at the same moment with version 7, then one answer is 200 and the other 409. The history has exactly one new row. | - | service test (parallel) |
| AC63 | BR26 | Given T-3 is `waiting_requester` with version 4, when Rina answers and A1 reassigns at the same moment with version 4, then one answer is 200 and the other 409. | - | service test (parallel) |
| AC64 | BR27 | Given the write of the history row fails, when S1 starts, requests info, resolves, or closes, or Rina answers or chooses "Masih bermasalah", then the answer is an error, the ticket keeps its status, target, and version, and no thread entry or file stays. | - | service test (forced failure) |
| AC65 | BR27 | Given T-2 went through start, request info, answer, resolve, "Masih bermasalah", resolve, and close, when Rina opens the history, then 7 rows show in time order, each with actor and time. The answer row shows the old and the new target. | ticket detail | QA black box (PR-10) |
| AC66 | BR28 | Given S1 double-clicks "Tandai Selesai", so two requests with version 5 arrive. With two different idempotency keys, one is 200 and the other is 409 `STALE_VERSION`. With the same idempotency key, both are 200: the second is the replay of the first. In each case one solution exists in the thread. | resolve dialog | service test (parallel) |
| AC67 | BR28 | Given S1 sent a reply with key K1 and it succeeded, when the same request arrives again, then the answer is the same reply and no second reply exists (S3 replay). | - | service test |
| AC68 | BR29 | Given Rina has T-20 `in_progress` changed Tuesday, T-21 `waiting_requester` changed Monday, and T-22 `new` changed Wednesday, when she opens "Tiket Saya", then the order is T-21, T-22, T-20, and T-21 shows "Perlu tanggapan Anda". | Tiket Saya | route test |
| AC69 | BR30 | Given S1 requests info with `<script>alert(1)</script>`, and Rina answers with `<b>x</b>`, when both open the thread, then the text shows as typed and no script runs. | ticket detail | QA black box (KM-04) |
| AC70 | BR31 | Given S1 logs in, then "Antrean Saya" opens, and the menu has no "Tiket Saya". Given A2 logs in, then "Penugasan Tiket" opens and the menu has "Antrean Saya". Given A1 logs in, the menu has no "Antrean Saya". | Antrean Saya, menu | QA black box (LG-02) |

## Abuse cases

Permissions, scoped data, status changes, uploads, and a lateness measure are in scope.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Cross-staff read | S2 opens or lists T-1 of S1 by number, history, thread, or file | 404, the same as a missing ticket | BR3 | route test | implemented |
| AB2 | Cross-staff work | S2 starts, asks, resolves, replies on, or closes T-1 of S1 | 404. No change | BR3, BR4, BR20 | route test | implemented |
| AB3 | Stale access after reassign | S1 keeps the tab open and acts on T-1 after A1 moved it to S2 | 404. No change | BR3 | route test | implemented |
| AB4 | Wrong key | A Requester starts, asks, resolves, or closes; an IT Admin who is not the assignee starts, asks, or resolves; IT Staff chooses "Masih bermasalah" | 403. No change. The key check runs before the ticket lookup | BR4, BR8, BR20 | route test | implemented |
| AB5 | Cross-owner reopen | Dani chooses "Masih bermasalah" on Rina's ticket | 404. No change | BR8 | route test | implemented |
| AB6 | Wrong state | Close a `new` ticket; resolve a `waiting_requester` ticket; reopen a `closed` ticket; reply on a `resolved` ticket | 409. No change | BR5 to BR8, BR11, BR20 | service test | implemented |
| AB7 | Early close | IT closes a `resolved` ticket before the grace period ends, by the screen or the API | 409. No change | BR21 | service test | implemented |
| AB8 | Tampered authority fields | A request carries `status`, `target_at`, `resolved_at`, `first_responded_at`, `assignee_id`, `sender_role`, or a mark | 422. The server sets all of them | BR13, BR18, BR26 | route test | implemented |
| AB9 | Stale version | Any S6 change with an old version | 409 `STALE_VERSION`. No change | BR26 | service test | implemented |
| AB10 | Race on resolve and reopen, close and reopen, answer and reassign | Two actors change one ticket on one version | One 200, one 409. One history row | BR26 | service test (parallel) | implemented |
| AB11 | Double submit | The same start, request info, resolve, close, or reply is sent twice | One effect. One thread entry, one history row, one set of files | BR28 | service test (parallel) | implemented |
| AB12 | Clock stop by a needless question | An IT Staff requests info to move the target | Allowed. Each question writes a thread entry and a history row with the actor and the time. No cap in V1. The priority drops while the Requester is silent (S10 BR5) | BR6, BR13, BR27 | QA black box | assumption (A7) |
| AB13 | Lateness wash by resolve | An IT Staff resolves a late ticket to hide the mark; the Requester refuses the solution | The resolve keeps "Lewat target" when the resolve is after the target. After "Masih bermasalah" the old target applies and the mark shows at once | BR24, BR25 | service test | implemented |
| AB14 | Hidden evidence | IT deletes a question or a solution after the Requester read it | No delete exists for IT: 403. The Requester gets 404 on an IT item | BR17 | route test | implemented |
| AB15 | Stored script | HTML or script in a question, solution, explanation, or reply | Shown as text in the thread, the detail, and the solution block | BR30 | UI test + QA black box | implemented |
| AB16 | Oversized input | A text of 2001 characters, a fourth file, a file over 5 MB, a fake extension, a body over the limit, `take=10000` | 422, or 413 for the body, before any write or storage | BR2, BR6 to BR10 | route test | implemented |
| AB17 | Lost key | An assignee who lost the IT Staff key keeps acting through an old tab | 403 at the next request. The IT Admin reassigns the ticket | BR4 | route test | implemented |
| AB18 | Time zone slip | An answer at 17:30 UTC on Friday moves a target onto Saturday in Asia/Jakarta | The weekday follows Asia/Jakarta | BR13, BR22 | service test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Ticket`, `TicketChange`: never (S2). `TicketReply`: soft delete only for a Requester `reply` (S3); never for `question`, `solution`, `explanation`, or an IT reply. A CHECK holds it | D11, S17 | [data.md](data.md) → Delete strategy |
| Ownership scope | Requester: own tickets. IT Staff: the tickets assigned to the person now. IT Admin: any ticket. Out of scope is 404. Ticketing has no tenant | S05, S09 | [flow.md](flow.md) → Access gate and scope |
| Permission keys | Per-action keys (ADR 0023, rbac 2026-12-17). Three gates: the reader gate (`ticket:read-*`); the worker gate (`ticket:work`); the close gate (`ticket:close-assigned`, `ticket:close-all`). `ticket:reopen-own` serves reopen | S01, S1 BR11 | [api.md](api.md) → Gates |
| Worker check | The assignee who holds `ticket:work` at the request (user Q2). `ticket:work` is an actor key, so the `is_system` bypass does not pass it (rbac BR8). History: replaced `holdsItStaffKey(session)` (rbac, 2026-12-17) | S01, S20, AB4 | ADR 0016 decision 1 |
| Validator key | `(status, assigned)` of ADR 0015 plus the set of actor kinds of the caller. Six rows added; the S3 rows `reply` and `remove` widen | D12, T07 | [flow.md](flow.md) → Validator |
| Grace period | `close_allowed_at` = `addWorkingDays(resolved_at, 5, workingDayPredicate(holidays))`, stored at the resolve. 409 `GRACE_PERIOD_ACTIVE` before it | D12, D13 | ADR 0016 decisions 4, 5; ADR 0017 |
| Which 409 wins | `STALE_VERSION`, then `INVALID_STATUS_TRANSITION`, then `GRACE_PERIOD_ACTIVE` | D12 | [flow.md](flow.md) → Order of checks |
| Write shape | The S2 shape: one transaction, `FOR UPDATE`, checks in a fixed order, version +1, one history row, activity log after the commit. The text actions add the S3 storage sequence | D03, D08, D12, D14, S02 | [flow.md](flow.md) → Write shape |
| Thread | One thread (`ticket_replies`) with a new `kind`. T9, T12, T13 post an entry of their kind on their own route | D13, S17 | ADR 0016 decision 2 |
| Answer (T10) | The S3 reply post of the Requester on `waiting_requester`. One `answered` change. The target moves by the exact waiting time, then off a weekend | D12, S10 | [flow.md](flow.md) → Answer |
| Idempotency | The three text actions and the reply carry `idempotency_key` (S3 record, hash with the kind). Start and close: the version is the guard | S11, T08 | [flow.md](flow.md) → Idempotency |
| Lateness mark | Computed at the read by `targetMark(ticket, now)`. No column, no job | D13 | ADR 0016 decision 6 |
| First response | `first_responded_at`, written once with `COALESCE` in the locked write | D13, D14 | [data.md](data.md) → Data rules |
| Solution | No column. The latest `solution` entry is the source | D13 | [data.md](data.md) → Normalization |
| New columns | `waiting_since`, `resolved_at`, `close_allowed_at`, `first_responded_at`, each with a CHECK that ties it to the status | D13, D02 | [data.md](data.md) → Models |
| Indexes | None added. The worklist uses `(assignee_id, status)`. The plan runs one `EXPLAIN` for the worklist and the "Tiket Saya" order | D02, S22 | [data.md](data.md) → Reference check |
| Worklist | `GET /tickets/worklist`, three tabs, paged 20, take max 100, fixed order per tab | D10, D05, FD04 | [api.md](api.md) → List query |
| "Tiket Saya" order | `waiting_requester` first by a tagged `$queryRaw` for the page numbers, then one `findMany` | D09, D10 | [flow.md](flow.md) → Lists |
| Body limit | 32 KiB on the JSON routes. The multipart routes use the limit of the S3 reply post | S06, S22 | [api.md](api.md) → Error codes |
| Rate limit | The global limiter only | S15 | [api.md](api.md) → Rate limit |
| Plain text | Every text is stored and returned as typed. The web renders it as text | BR30 | [ui.md](ui.md) |
| Activity log | `UPDATE` for each status action; `CREATE` for a reply (S3) | S02, R002 | [flow.md](flow.md) → Status lifecycle |
| Contract compatibility | Six new endpoints, additive enums and constants, five `TICKET_ACTIONS`, new fields in four `.strict()` answers, three gates widened. No release exists before S7 and each slice ships its web in the same slice | H06, L034, L115 | [api.md](api.md) → Contract changes |
| Shared code | `addWorkingDays` and `shiftTarget` in `src/lib/working-time.ts` (second and third users known). `targetMark` and the validator stay in the ticket module. The holder reads use `holdersOf` in `src/lib/persons-holding.ts` (rbac) | A02, A08 | [flow.md](flow.md) → Jobs and cross-module calls |
| Contract lock order | S6 asks the coordinator before the lock and rebases on the branch that it names (the latest locked contract) | – | plan |
| Decision record | ADR 0016 | – | ADR 0016 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder. The `ARC` records step applies each change below after the slice merges. Other slices may change the same sections: merge the deltas by hand.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/modules/ticket/README.md` | Business rules, BR13 | Add: "From S6 the IT Staff reads the tickets assigned to that person, through the ticket reader gate (S6 BR3)." |
| 2 | `docs/modules/ticket/README.md` | Business rules, BR14 | Add: "From S6 the tickets with the status `waiting_requester` come first (S6 BR29)." |
| 3 | `docs/modules/ticket/README.md` | Business rules, BR22 | Add: "S6 adds T7, T9, T10, T12, T13, T14 and the actor kinds of ADR 0016." |
| 4 | `docs/modules/ticket/README.md` | Non-goals, Scope ("T7, T9, T10, T12, T13, T14 (S6)") | Point to `work/README.md` |
| 5 | `docs/modules/ticket/ui.md` | Screens (ticket list, ticket detail), Permission matrix | The list order and the mark (S6 ui.md → Tiket Saya). The detail read permission adds the IT Staff (assigned tickets) |
| 6 | `docs/modules/ticket/api.md` | Endpoints, Gate of every endpoint | `GET /tickets` order and `target_mark`. The detail fields of S6. The reader gate with three read keys |
| 7 | `docs/modules/ticket/flow.md` | Validator, Access gate, History rows | The actor kinds and the six rows; the reader gate scope of the IT Staff; the six history types |
| 8 | `docs/modules/ticket/data.md` | Models, Enums | `Ticket` gains four columns and four CHECKs. `TicketChangeType` gains six values |
| 9 | `docs/modules/ticket/reply/README.md` | BR1, BR2, BR4, BR5, BR18, Forward notes | Senders: the Requester, the worker, the IT Admin. Statuses: `new`, `in_progress`, `waiting_requester` (S6 BR10, BR11). BR5: a Requester reply on `waiting_requester` is T10 (S6 BR12). BR18: the holders of IT keys read files in their scope. Forward note S6: resolved |
| 10 | `docs/modules/ticket/reply/api.md` | Gate of every endpoint, Endpoints, shapes | The read, the post, and the link move to the reader gate. The deletes keep the Requester gate. An item names `kind` |
| 11 | `docs/modules/ticket/reply/flow.md` | Validator, post sequence | The rows `reply` and `remove` of S6 flow.md. The answer branch |
| 12 | `docs/modules/ticket/reply/data.md` | Models, Enums, Delete strategy | `TicketReply.kind`, `TicketReplyKind`, the two CHECKs |
| 13 | `docs/modules/ticket/assignment/README.md` | BR22, AB18, Non-goals | The reader gate admits the IT Staff with an assignee scope. The S6 non-goals are built |
| 14 | `docs/modules/ticket/assignment/api.md`, `ui.md` | Gates, queue item, row menu | Reader gate with three read keys. The queue item gains `target_mark` and `close_allowed_at`; the row menu gains "Tutup Tiket" |
| 15 | `docs/modules/ticket/assignment/flow.md` | Validator | Point to S6 flow.md for the actor kinds and the S6 rows |
| 16 | `docs/modules/department/ui.md` | Menu, Dashboard | The IT Staff home page `/` redirects to `/ticket/worklist`. The entry "Antrean Saya" for a session with the IT Staff key |
| 17 | `docs/modules/README.md` | Table row `ticket` | Add to the purpose: "work and close by the IT Staff (S6)". Add the link `ticket/work/` |
| 18 | `docs/product-context.md` | Domain Vocabulary | Add the terms of A1 ("Antrean Saya", "Mulai Proses", "Minta Info", "Tandai Selesai", "Masih Bermasalah", "Tutup Tiket", "Lewat target", "Tepat waktu", "Perlu tanggapan Anda", "Respons pertama") and "masa tenggang" (5 working days, Q1) |
| 19 | `docs/architecture/README.md` | ADR index | Add the row "0016 Ticket work and close" (Accepted at the start bundle). Note in the 0015 and 0017 rows: "Amended by 0016 (`addWorkingDays` and `shiftTarget` added by S6)". The text of 0015 and 0017 stays as approved |
| 20 | `docs/prd/README.md` | Feature row of S6 | The session that talks to the user writes the status |
| 21 | `docs/modules/notification/README.md`, `ui.md`, `flow.md` | Events and recipients; Link per recipient; Writers | Map the S6 action names to the events: start (`POST /tickets/:number/start`) → 6, request info (`/request-info`) → 7, a Requester reply and T10 (`POST /tickets/:number/replies`) → 8, an IT reply (same route) → 9, resolve (`/resolve`) → 11, reopen (`/reopen`) → 12, close (`/close`) → 13. The link of the IT Staff audiences is `/ticket/worklist` (S9 N8) |
| 22 | `docs/modules/holiday/README.md` | Codebase findings or Forward notes | `addWorkingDays` is added by S6 (ADR 0016), not by S10. S6 is a second consumer of `workingDayPredicate` (grace period, target move) |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S6; FRM-IT-03 §XI |
| C2 | Actors, permissions, scope | Clear | FRM-IT-03 §IV; IT Admin assignee: user Q2; scope by assignee: BR3 (OWASP API1, TP-03) |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`; PRD slices S7 to S12 |
| C4 | Rules and examples | Clear | BR1 to BR31 each have an example in AC1 to AC70. Open details are ASSUMPTION rows A1 to A7 |
| C5 | Data, lifecycle, delete strategy | Clear | No delete of a ticket (S2 BR11). No delete of IT entries (user Q7, BR17). Explanation not removable (A5) |
| C6 | States and transitions | Clear | T7, T9, T10, T12, T13, T14 (FRM-IT-03 §VII). Grace period: user Q1. T11, T15: S10 |
| C7 | UX flow and list mode | Clear | "Antrean Saya" list mode and order: user Q3. "Tiket Saya" order: user Q4. Home page: FRM-IT-03 §XVI. The screens come in `ui.md` |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB18. Needless question: A7 |
| C9 | Integrations and background work | Clear | The S3 storage for files (ADR 0014). No job: the mark is read at the time of the read (weak point 8). Notifications: S9 T11 adds the calls in the S6 actions (ADR 0018). Holidays: one bounded read of the S8 table (ADR 0017). Automation S10 |
| C10 | Non-functional, privacy, compliance | Clear | Text 2000, files as S3, body limit and the global limiter as S2 and S3. First response is not personal data beyond the sender name (S1 A6) |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. S2 BR14, S3 BR4, the S5 reader gate, ADR 0015 change |
| C12 | Terminology | Clear | New UI terms come from FRM-IT-03 §XVII: "Antrean Saya", "Mulai Proses", "Minta Info", "Tandai Selesai", "Masih Bermasalah", "Tutup Tiket", "Lewat target", "Tepat waktu", "Perlu tanggapan Anda", "Respons pertama". They enter `docs/product-context.md` at the records step (A1) |
| C13 | Completion signal | Clear | AC1 to AC70 name their test or QA case |

## Clarifications

### Session 2026-12-16

Round 1 (user answers):

- Q1 (SA issue 3: when may IT close a `resolved` ticket) → A: "5 hari kerja". A close is allowed 5 working days after the resolve, at the same time of day. Before that the close button is off and the API answers 409. Saturday and Sunday are not working days; holidays count from S8. (user) Applied to BR21, BR22, AC51 to AC55, AB7, `Deviation from FRM-IT-03`, weak points 1 and 2.
- Q2 (may an IT Admin who is the assignee do the work actions) → A: option 1, "Boleh, pada tugasnya". The assignee who holds the IT Staff key starts, asks, and resolves own assigned tickets, also with the derived role IT Admin, and sees "Antrean Saya". The S5 assignment stays valid. (user) Applied to BR4, BR31, AC12, AC70, `Actors and permissions`, `Deviation from FRM-IT-03`, weak point 3. History: this answer used the S1 derived role; rbac removed it, and the rights come from the keys only (rbac BR1).
- Q3 ("Antrean Saya" list mode and order) → A: option 1. Paged from the server, 20 rows. Aktif: the nearest target first (FRM-IT-03 §XVII). Perlu Ditutup and Riwayat: the latest change first. (user) Applied to BR2, AC4 to AC6.
- Q4 (does S6 change "Tiket Saya") → A: option 1. Tickets in `waiting_requester` come first with the mark "Perlu tanggapan Anda". The rest keeps the S2 order. (user) Applied to BR29, AC68.

Round 2 (user answers):

- Q5 (who sees the first response time in S6) → A: option 1. The detail shows "Respons pertama" to every reader of the ticket. (user) Applied to BR19, AC46.
- Q6 (may a question, a solution, and an explanation carry files) → A: option 1. Yes, with the rules of a reply (at most 3 files, 5 MB, PDF, JPG, PNG, TXT). (user) Applied to BR9, AC24, AC25.
- Q7 (may IT delete own replies or files) → A: option 1. No. IT replies, questions, and solutions are the work record of IT. (user) Applied to BR17, AC40, AB14.

Candidates closed without a question:

| Candidate | Closed as |
|---|---|
| Who closes | Clear: the assignee or any IT Admin (FRM-IT-03 T14, §IV, §XXVI no. 3). BR20 |
| Reopen of a `closed` ticket | Clear: never (FRM-IT-03 §VII `K`, TP-06). AC23 |
| Text limits of the question, solution, and explanation | Clear: 2000 characters (FRM-IT-03 §XIII `body varchar(2000)`; S3 BR3) |
| Target shift rule | Clear: FRM-IT-03 §VIII point 8 and §XV (`R`). BR13 |
| Lateness while waiting | Clear: never counted (FRM-IT-03 §VIII). BR23 |
| IT Staff home page | Clear: "Antrean Saya" (FRM-IT-03 §XVI, LG-02). BR31 |
| Close without a response, priority drop | Clear: S10 (PRD). Non-goals |

Round 3 (after the rebase on the S8 and S9 contracts, user answer 2026-12-16):

- Q8 (does S6 skip the holidays of the S8 list in the grace period and in the target move) → A: option 1, "Ya, pakai daftar libur S8". A date of the holiday list is not a working day for both counts (FRM-IT-03 §VIII). The S6 `be` track starts after the S8 function `workingDayPredicate` exists. (user) Applied to BR13, BR22, AC33, AC53, weak point 2, `Decided before S6`, Non-goals. The example in the question named Thu 31 Dec; the correct moment is Fri 1 Jan 2027 10:00 (AC53).

Round 4 (2026-12-17, user, SA Epheyy; BR27 and `flow.md` disagreed):

- Q9 (does the history row of "Masih bermasalah" hold the cleared time of resolve) → A: no. The earlier `resolved` row already holds that time. (user) Applied to BR27.

Design choices (asked by the design session, 2026-12-16; user answers):

- D1 (row actions in "Antrean Saya") → A: option 1. The row menu holds "Mulai Proses" and "Tutup Tiket". "Minta Info" and "Tandai Selesai" are only on the detail, because the worker reads the thread first. Applied to `ui.md` → Antrean Saya.
- D2 (confirm before "Mulai Proses") → A: option 2, with a confirm dialog "Mulai proses TKT-n?". The start cannot be undone. Applied to `ui.md` → Start confirm.
- D3 (search tools of "Antrean Saya") → A: option 2. Search by number and title, plus a status filter (within the tab) and a priority filter. Applied to `ui.md` → Antrean Saya; BR2.
- D4 (how the IT Admin finds tickets to close) → A: option 1. The S5 filter "Selesai" in "Sudah Ditugaskan", and the row menu gets "Tutup Tiket". Applied to `ui.md` → Penugasan Tiket.

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1 (terms): "Antrean Saya", "Mulai Proses", "Minta Info", "Tandai Selesai", "Masih Bermasalah", "Tutup Tiket", "Lewat target", "Tepat waktu", "Perlu tanggapan Anda", and "Respons pertama" enter `docs/product-context.md` at the records step. Source: FRM-IT-03 §XVII, §VIII. Applied to C12.
- ASSUMPTION A2 (Riwayat holds rejected and cancelled tickets of the assignee): a ticket that the IT Admin rejected after an assignment is in the Riwayat tab of its assignee. A `cancelled` ticket can have an assignee only through a fixture, because S5 blocks a cancel after an assignment. Source: FRM-IT-03 §XVII ("Riwayat (Ditutup, Ditolak, Dibatalkan)"); S5 A9. Applied to BR1, AC1.
- ASSUMPTION A3 (where the mark shows): the mark shows wherever the target shows: the detail, "Antrean Saya", "Penugasan Tiket", and "Tiket Saya". Source: FRM-IT-03 §X (the Requester of the ticket sees "Lewat target"); the lists are [Guessing]. Applied to BR24, AC59.
- ASSUMPTION A4 (solution block): the latest solution shows above the description while `resolved` and `closed`, when the ticket holds a time of resolve. After "Masih bermasalah" the block goes, and the solution stays in the thread. A close without a response never shows it (C4). Source: FRM-IT-03 §XVII names `resolved` only; `closed` is [Guessing]. Applied to BR16, AC39.
- ASSUMPTION A5 (explanation not removable): the explanation of "Masih bermasalah" and its files are not removable, because they are the reason for a status change. Only a plain reply of the Requester keeps the S3 delete. Source: [Guessing]; user Q7 keeps the IT side the same. Applied to BR17, AC41.
- ASSUMPTION A6 (waiting text in V1): the detail of a `waiting_requester` ticket shows "IT membutuhkan jawaban Anda." The sentence about the priority drop of FRM-IT-03 §XVII comes with S10. Source: FRM-IT-03 §XVII; PRD S10. Applied to weak point 4.
- ASSUMPTION A7 (no cap on questions): S6 sets no limit on the count of questions or on the waiting time. The history is the control in V1. Source: [Guessing]; FRM-IT-03 §VIII (V2 priority drop). Applied to AB12.

## Ready

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with every ASSUMPTION row (A1 to A7).

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (Clarifications D1 to D4, BR2, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, `SOP decisions`, `Delta to module-level docs`, and ADR 0016, and fills the endpoint cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 in the close confirm and the "Dapat ditutup mulai" text. Q2 in the worker column of the matrix and the menu. Q3 and D3 in the worklist list mode and filters. Q4 in "Tiket Saya". Q5 in "Respons pertama". Q6 in the dropzones of three dialogs. Q7 in the thread delete rule. D1 to D4 in the row menus and the start confirm.
- [x] No business rule or term is invented. New UI text only: labels, tab names, confirm questions, and messages. The terms come from FRM-IT-03 §XVII (A1).
- [x] Each AC names its screen or `-`, and each stays testable.
- [x] Every screen is in the Screen flow. Every `Elements` row names its data. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Decide where the question, the solution, and the explanation live, so that one thread shows them with a kind (weak point 6).
2. Decide whether the mark is computed at the read or stored (weak point 8), and where the close moment of the grace period comes from.
3. Decide the endpoint of the answer (T10): a reply on `waiting_requester`, or a separate action.
4. Widen the reader gate to the IT Staff with a scope by assignee, and define the "worker" check (BR4).
5. Name every change to the locked S2, S3, and S5 contracts (H06), and add the working-day count to ADR 0015 or a new ADR.

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, `Delta to module-level docs`, this note, and ADR 0016. The DESIGN review (step 7) and the plan are next.

Approach: S6 reuses the S2 write shape, the S3 post flow, and the S5 validator key. It adds the actor kind as a validator input, a kind on the thread, four time columns, and the working-day count. Answers to the SA questions: 1 one thread with `kind` (ADR 0016 decision 2); 2 the mark is computed at the read and the grace moment is stored at the resolve (decisions 5, 6); 3 the answer is the reply post (decision 3); 4 the reader gate admits the IT Staff with an assignee scope, and the worker is the assignee with a real IT Staff key (decisions 1, 7); 5 the contract changes are in `api.md` → Contract changes, and the working-day count is in ADR 0016.

Self-review of part B, run on the files at this commit:

- [x] Permission keys (none), delete strategy, and contract compatibility are decided (`SOP decisions`).
- [x] The Consumer rule holds. Every new endpoint of `api.md` names its `ui.md` consumer. Every `ui.md` data name (`target_mark`, `first_responded_at`, `resolved_at`, `close_allowed_at`, `solution`, `kind`, `tab`) has a source in `api.md`.
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist: no Zod fields or column types copied; the matrix has no empty cell; `data.md` has the `Normalization` table, the `Reference check`, and the writers table.
- [x] L137: the grep of `scripts/`, seeds, and fixtures found no writer of the new columns. The fixtures of S2, S3, and S5 that set `waiting_requester` or `resolved` are named in `data.md` → Reference check.
- [x] L062: the module docs name rules and contracts. Error tables per endpoint and per-AC test lists go to the plan.

Open items for the plan (not user questions): the migration `ticket_work_close` by `--create-only` with hand SQL; the `EXPLAIN` of the worklist and the "Tiket Saya" order; the change of the S2, S3, and S5 tests that fix the old behavior; the grep of the web narrowings of `TICKET_ACTIONS` and `TICKET_CHANGE_TYPE` (L115); the update of `apps/api/docs/ERROR_HANDLING.md`, `apps/api/docs/DATABASE.md`, and the Postman collection.

## Open questions

None. Q1 to Q8 are answered.
