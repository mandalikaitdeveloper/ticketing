# Ticket assignment

Status: implemented (contract `401871c`, [plan](../../../plans/2026-12-16-ticket-assignment.md); BE merged in PR #109, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).
Owner modules: backend `apps/api/src/modules/application/ticket/`, contract `packages/shared/src/ticket/`, frontend `apps/web/src/features/ticket/`
Base path: `/api/app/tickets` and `/api/app/target-defaults` (web routes `/ticket/assignment`, `/ticket/$number`, `/ticket/target-default`)
Decision record: [ADR 0015](../../../architecture/0015-working-time-and-assignment-validator.md)
Plans: none yet
Slice: S5 of `docs/prd/README.md` → Delivery slices (milestone [`ticket-assignment`](https://github.com/mandalikaitdeveloper/ticketing/milestone/5), issue #24)

Rule IDs in this file (BR, AC, AB, A, Q) belong to this feature folder. A reference to a rule of slice S2 says "S2 BR19" and so on. A reference to S1 says "S1 BR7". The IT Staff accounts of the FRM test data are named S1, S2, and S3. The text says "IT Staff S1" to tell them from the slices.

## Purpose

An IT Admin reads every new ticket, decides who works on it, and sets its priority and target time. Slice S5 gives the IT Admin a queue and the actions assign, reassign, reject, and change. Later slices add the work of the IT Staff (S6).

## Problem and impact

- **Problem.** After slice S2, a ticket is created and nobody in IT can read it. The IT Admin has no queue, no way to name the person who works on it, and no priority or target time. The Requester cannot know who acts next (FRM-IT-03 §XI no. 4, 5, 9, 16; SA draft §1).
- **Who has it.** The IT Admin controls the queue and has no tool. The IT Staff cannot start work on a ticket that nobody assigned (S6 needs S5). The Requester sees "Belum ditetapkan" for ever.
- **Outcome.**
  1. The IT Admin opens a queue of all tickets, split into unassigned and assigned, with filters.
  2. The IT Admin assigns a `new` ticket with an IT Staff, a priority, and a target time in one dialog (T6). The three values are required.
  3. The IT Admin reassigns a ticket to another IT Staff (T8), and rejects a `new` ticket with a reason (T5).
  4. The IT Admin changes the type and category (F-13) and the priority and target time (F-14).
  5. The default target hours per priority fill the suggestion of the dialog (F-28).
  6. The Requester loses edit and cancel after the assignment (S2 Q8). The Requester sees the priority, the target time, and the name of the IT Staff. A ticket that must be withdrawn after the assignment goes to the IT Admin, who rejects it (T5).
- **Channel after an assignment.** The Requester has no edit and no cancel. The channel is a reply (S3 BR4, S6 BR11).
- **Success signal.** QA cases TG-01 to TG-03, TG-06 to TG-08 (W), TG-04, TG-09, TG-10 (L), and the "masuk daftar Admin IT" part of TK-01 of FRM-IT-03 §XXIII pass for the S5 part. The parts of TG-01 and TG-05 that read "Antrean saya" belong to S6. PG-01 passes for the settings screen of S5 (Q5). TG-09 needs a fixture for `in_progress` because S6 does not exist yet.
- **Non-goals.** Work actions of the IT Staff: start, ask info, resolve, close (S6). The IT Staff queue "Antrean saya" (S6). Counters and dashboard (S7). Holidays (S8). Bell notifications (S9). Priority drop and the automatic target move (S10). Calendar (S11). Replies and attachments (S3). IT replies by the IT Admin and the IT Staff (S6, which depends on S3 and S5). S5 builds no reply. Approval: removed (S1 Q11). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** The ticket data of S2 gets an assignee, and the history gets new change types (ADR 0013). The S2 rules for edit and cancel change (BR17). The S2 detail text "Menunggu ditinjau tim IT." changes after an assignment (BR18). The person directory of S1 feeds the staff picker. New default-target data (BR10). The sidebar gets an IT Admin entry. The `@ticketing/shared` contract grows (enums and schemas).

## Decided before S5 (binding, not asked again)

| Source | Decision |
|---|---|
| S1 Q11, ADR 0012 | No approval step. Every type starts as `new`. T2, T3, T16, and the status `pending_approval` do not exist. Only the IT Admin rejects (T5). |
| S1 BR2, BR14, `roles.ts:20-37` | History (replaced, rbac 2026-12-17): the derived role is gone. The keys come from ERP at each request. An `is_system` account passes non-actor keys only (rbac BR8). |
| S1 BR7, A1, Q12 | The IT Staff list holds every person with the IT Staff key at the last login. Nobody is hidden automatically. An IT Admin with the IT Staff key is in the list. |
| S1 Q14 | An `is_system` account without a Ticketing key has no person row. Superseded for `is_system` accounts by S5 Q4b: it gets a person row at its login. |
| S1 A6 | A screen shows the current name of a person. |
| S2 Q6, Q8 | The Requester edits and cancels while the ticket is `new`. After an assignment (S5) a change goes "melalui sub kanban". The meaning is open (Q1). |
| S2 BR22 to BR24, ADR 0013 | One validator. A `version` on each change. 409 `STALE_VERSION` wins over 409 `INVALID_STATUS_TRANSITION`. One locked transaction with a history row. |
| S2 BR11 | No key deletes a ticket. |
| S2 BR17, BR18 | Priority and target are empty until S5. Times are stored in UTC and shown in Asia/Jakarta. |
| S2 BR31, Q9 | Only the global rate limiter applies. |
| S3 answers (relayed 2026-12-16) | Replies are a feature of S3. IT replies (IT Admin and IT Staff) come in S6, which depends on S3 and S5. S5 builds no reply. |
| PRD → Delivery slices | S5 holds F-10 to F-14 and F-28, and the transitions T5, T6, T8. Holidays are S8. |

## Actors and permissions

Key names come from the registry ([rbac README](../../rbac/README.md), ADR 0023). No role exists; the actors below are the three Jabatan presets, and a person with several presets gets the union (rbac BR7). Status: implemented (rbac, 2026-12-17).

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of the IT Admin keys | Open the queue. Assign, reassign, reject, change type and category, change priority and target, set the default hours (Q5) | `ticket:read-all`, `ticket:assign`, `ticket:reject`, `ticket:reclassify`, `target-default:read`, `target-default:manage` | all tickets | implemented |
| `is_system` account | Passes every non-actor key, so it opens the queue and acts (Q4). It has a person row from its login, so it is a normal history actor (Q4b). It gets 403 on actor keys such as `ticket:create` (rbac BR8, Q4c). It is not in the IT Staff picker | none (bypass of non-actor keys) | all tickets | implemented |
| Holder of the IT Staff keys only | 403 on every S5 action. Opens the assigned tickets (S6 BR3) and works in "Antrean Saya" (S6) | `ticket:read-assigned`, `ticket:work` | assigned tickets | implemented |
| Holder of the Requester keys only | Nothing new. Loses edit and cancel after assignment (BR17). Sees priority, target, and the IT Staff name (BR18) | `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own` | own tickets | implemented |
| Person with Requester and IT Staff keys | The union of both presets (rbac BR7) | both key sets | own and assigned tickets | implemented |

## Scope

In scope:
- IT Admin queue with two views and filters (FRM §XVI, §XVII).
- Assign (T6), reassign (T8), reject (T5).
- Change type and category (F-13). Change priority and target (F-14).
- Default target hours per priority and the suggestion of the dialog (F-28; screen in S5, user Q5).
- The lock of Requester edit and cancel after assignment (S2 Q8).

Out of scope: see Non-goals.

## Codebase findings

CodeGraph: the index of the main checkout is at `main` 5de74ce and has no S1 or S2 files. This worktree has no `.codegraph/`. The findings come from file reads of this worktree at `c27b0bf`. [Certain]

- Exists: `Ticket` has `priority` and `target_at` (both nullable), `status`, `version`, and no assignee (`apps/api/prisma/schema.prisma:211-239`). `TicketChange` has `actor_id` as a required reference to `Person` and a `type` enum (`apps/api/prisma/schema.prisma:241-257`).
- Exists: the enums `TicketStatus` (7 values), `TicketPriority` (`high`, `medium`, `low`), and `TicketChangeType` (`created`, `edited`, `cancelled`) (`apps/api/prisma/schema.prisma:179-209`; `packages/shared/src/enums.ts:8-19`). S5 needs new change types (ADR 0013 decision 3).
- History (replaced, rbac 2026-12-17): `deriveRole` and `requireRole` are removed. `requirePerm` lets `is_system` pass every non-actor key (`apps/api/src/middleware/permission.ts`).
- Exists: the S2 contract has the strict request schemas, the edit and cancel schemas with `version`, and `TICKET_ACTIONS = ["edit", "cancel"]` (`packages/shared/src/ticket/ticket.schema.ts:8-60`). The S2 detail answer carries `allowed_actions` (`docs/modules/ticket/flow.md` → Validator).
- Exists: the person directory API with the filter `it_staff=true`, IT Admin only, paged, take 1 to 100, default 20 (`docs/modules/department/api.md`, List query). The item names `id`, `name`, `email`, `position`, `department`, `last_login_at`. It has no ticket count.
- Exists: `zDate` accepts a date-only string such as `2027-01-15` and a full ISO timestamp with an offset (`packages/shared/src/lib/boundary.ts:19-51`). A date-only value becomes 00:00 UTC, which is 07:00 in Asia/Jakarta. The target time needs a date and a time (FRM-IT-03 §II), so the schema must refuse a date-only value.
- Exists: error classes with `code` (`apps/api/src/lib/errors.ts:13-52`). The rules D12 to D14, S11, and S17 hold the locking, version, and history pattern (`.agents/skills/backend-dev-flow/references/rules.md:116-119, 147, 153`).
- Reuse: the S2 write shape (one transaction, row lock, order of checks, history row) for every S5 write (ADR 0013). The S2 validator table gets new rows for T5, T6, and T8 (ADR 0013 decision 1). The per-action keys replace the role guard (rbac). The person list of S1 feeds the picker. `GetPagination` and the strict list-query helpers feed the queue.
- Affected: the S2 validator checks the status pair only (`docs/modules/ticket/flow.md` → Validator, row "Actor and owner"). T6 keeps the status `new` (FRM-IT-03 §VII). "Assigned" is therefore not visible in the status. The S2 rules for edit and cancel (S2 BR19, BR28, AC33, AC35) must add a guard "no assignee". ADR 0013 says "Revisit when a rule needs data outside the status pair". [Certain]
- Affected: S1 Q14 (no person row for an `is_system` account) is superseded by S5 Q4b. The S1 docs and plan change on the S1 branch, and S1 BE is not built yet. The login code of S1 writes a person row for every account, with the three key flags false when it has no Ticketing key.
- Affected: the S2 detail text "Menunggu ditinjau tim IT." (S2 AC30) is true only until the assignment.
- Affected: the S2 API strict list query has no filter by assignee or priority. The IT queue needs a separate list.
- Affected: the S1 person item has no count of open tickets. FRM-IT-03 §XVII says the dialog shows the staff "dengan jumlah tiket terbukanya". The count needs new data from S5 (A7).
- Not found: any assignee, any assignment code, any working-day or target calculation, any default-target data, any IT-side ticket read (at S5 design time). No second guard beside the key exists after rbac. No S1 backend code in `apps/api/src/modules/application/` (S1 and S2 are contract-locked, not built).
- Not found: a definition of "sub kanban" in the repo or in FRM-IT-03. FRM-IT-03 has the words "kanban" and "board" nowhere. [Certain]

### Practice

- Practice: a service desk derives priority from impact and urgency. Atlassian, "How impact and urgency are used to calculate priority", <https://support.atlassian.com/jira-service-management-cloud/docs/how-impact-and-urgency-are-used-to-calculate-priority> (search result only, page not opened, 2026-12-16). FRM-IT-03 §VIII (`K`) lets the IT Admin set the priority directly, so Ticketing has no impact or urgency field. This is a company choice, not a gap. [Likely]
- Practice: an SLA clock counts only the hours of a calendar. Jira Service Management has a default 24/7 calendar and a sample 9-5 calendar for Monday to Friday. A calendar can hold holidays. Atlassian, "Create and edit SLA calendars", <https://confluence.atlassian.com/servicemanagementserver112/create-and-edit-sla-calendars-1688901051.html> (search result only, 2026-12-16). So both ways of Q2 are normal in the market. [Likely]
- Practice: a pause condition stops the elapsed time of an SLA. ServiceNow, "SLA conditions", <https://www.servicenow.com/docs/bundle/zurich-it-service-management/page/product/service-level-management/concept/c_SLAConditions.html> (fetched 2026-12-16; the page covers pause and resume, not schedules). The same idea is FRM-IT-03 §VIII point 8: the target stops while the ticket waits for the Requester (S6, S10). [Certain]
- Practice: a function that only an administrator may call needs its own function-level check, with default deny. OWASP API Security Top 10 2023, API5 Broken Function Level Authorization, <https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization> (fetched 2026-12-16). Every S5 endpoint needs its own per-action key (`ticket:assign`, `ticket:reject`, `ticket:reclassify`), default deny. The S5 design asked for a second check too; replaced by these keys (rbac, 2026-12-17). [Certain]
- Practice: a kanban board shows the stages of a workflow as columns, and a status is a column. Atlassian, "Learn kanban with Jira", <https://www.atlassian.com/agile/how-to-do-kanban-with-jira-software> (search result only, 2026-12-16). This was option 2 of Q1. The user chose option 1 (replies), so no board is built. [Certain]
- Practice: concurrency control by a version, and the idempotency guard, are decided in S2. Sources: `docs/modules/ticket/README.md` → Codebase findings → Practice (MDN `If-Match`, OWASP API1, PostgreSQL sequence). S5 reuses them and adds no new source.
- Practice: personal data is collected and shown only as far as the purpose needs. UU 27/2022 Pasal 16 ayat (2), <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (article number from a secondary summary, as in S1 and S2). It bears on why a Requester sees the name of the IT Staff (BR18). [Likely]
- Practice: FRM-IT-03 §IV, §V, §VI, §VII (T5, T6, T8), §VIII, §X, §XI (no. 9, 16, 17), §XVI, §XVII, §XXIII (TG-01 to TG-10, PG-01), §XXVI (no. 14), and the SA draft (F-10 to F-14, F-28, issues 4, 7, 9) hold the company rules for this slice. The marks `K` and `R` are those of the FRM.

### Recommendation

1. Build T6, T8, T5, the two change actions, and the lock of the Requester on the S2 write shape, with new validator rows and one new guard "no assignee" (BR17).
2. Gate every endpoint with its per-action key. Return 403 to a person without the key (history: `requireRole("it_admin")`, replaced by rbac, 2026-12-17).
3. Keep the target a stored value that the IT Admin sends. The default hours only fill the suggestion (BR8, BR10).
4. Compute the suggestion in one working-day function that S8 and S10 reuse. Put it on the server so the web keeps no copy of the rule.
5. Keep S5 as one slice. It has 23 rules and 70 examples, close to S2 (32 rules, 63 examples) [Likely].

### Weak points of the request

1. **"Sub kanban" had no meaning. Resolved by Q1.** It means replies on the ticket (S3), and the IT Admin rejects a ticket that must be withdrawn (T5). A gap stays: replies are S3 and IT replies are S6, so until S3 merges the Requester has no channel after an assignment. Evidence: `docs/modules/ticket/README.md` Forward notes and Q8; FRM-IT-03 §XVII detail table (status Baru: "Balas").
2. **Q8 deviates from FRM-IT-03 T4.** T4 allows a cancel from `new` with the condition "Belum diproses" (§VII), and §IV says "Membatalkan sebelum dikerjakan". After T6 the status is still `new` and nobody works yet, so the FRM lets the Requester cancel. Q8 removes that. The user decided it (S2 Q8). The row is now in the table "Deviation from FRM-IT-03" below. Evidence: FRM-IT-03 T4 and T6.
3. **Conflict with the S2 design.** The S2 validator checks the status pair only, and T6 does not change the status. "Assigned" is data outside the status pair. S2 BR19, BR28, and AC35 say "while `new`". They stay true for S2 fixtures, but they are wrong for a `new` ticket with an assignee. This changes S2 documents and S2 code. Evidence: `docs/modules/ticket/flow.md` → Validator; `docs/architecture/0013-ticket-change-contract.md` → Revisit when.
4. **An `is_system` account without a key cannot be a history actor. Resolved by Q4b.** The user said it passes every RBAC check (Q4), so it acts. `ticket_changes.actor_id` is a required reference to `persons` (`schema.prisma:246`, `:252`), and S1 Q14 gave that account no person row. The user decided that every account that logs in has a person row ("dia login erp saja sudah dipastikan punya akun"). S1 Q14 is superseded for `is_system` accounts, and the S2 contract does not change. Evidence: `docs/modules/department/README.md` Q14, BR4, BR14.
4b. **"Pass semua RBAC" may also mean acting as a Requester. Resolved by Q4c.** No. S1 BR14 stands as the actor-key rule: `ticket:create` is an actor key, so `is_system` does not pass it (rbac BR8; history: the S2 gate `requireRole("requester")`, replaced by rbac, 2026-12-17) (`docs/modules/ticket/flow.md` → Access gate).
5. **The FRM gives no action to change priority or target of a `new` ticket with an assignee.** The detail table lists for status Baru: "Tugaskan atau Alihkan, Ubah jenis dan kategori, Balas, Tolak". "Ubah prioritas dan target" appears only for Diproses and Menunggu pemohon (§XVII). Before S6 only `new` tickets exist, so F-14 has no live use in S5. Evidence: FRM-IT-03 §XVII detail table; F-14 "setelah penugasan".
6. **FRM issue 4: no work hours. Resolved by Q2.** The suggestion counts calendar hours, 24 hours a day. An assignment on Monday at 17.00 with priority Tinggi suggests Tuesday at 01.00 (17 + 8 = 25). The IT Admin changes the date and time freely, so the night hour is a proposal and no error. Evidence: FRM-IT-03 §VIII; SA draft issue 4.
7. **FRM issue 9: Saturday. Resolved by Q3.** Saturday and Sunday are not working days (FRM §X, §XXVI no. 14). Holidays come with S8.
8. **Issue 7 is void.** The SA draft asks whether Admin IT can move a ticket from access or project back to a plain type. Approval is removed (S1 Q11) and T16 does not exist, so a change of type never changes the status. Any type can change to any type. No question is needed. Evidence: `docs/product-context.md` → Ticket Statuses.
9. **No holiday list in S5.** Holidays are S8. A suggestion can fall on a holiday. The IT Admin can change it (FRM §VIII). The stored target never moves after S8 (FRM §XI no. 16). So S5 computes with Monday to Friday only (BR9). [Certain]
10. **Two tickets are invisible in the two queue views.** FRM defines the tabs "Belum ditugaskan" and "Sudah ditugaskan" (§XVII). A `cancelled` ticket with no assignee, and a `rejected` ticket with no assignee, belong to neither tab. They show only through a status filter (AC7). Evidence: FRM-IT-03 §XVII; BR3.
11. **The target field accepts a date without a time.** `zDate` accepts `2027-01-15` and reads it as 00:00 UTC (07:00 WIB). The IT Admin would set a target by mistake. BR7 and AC18 close it. Evidence: `packages/shared/src/lib/boundary.ts:19-51`.
12. **The staff picker needs more data than S1 gives.** The FRM dialog shows the count of open tickets per staff. The S1 person item has no count. The list is paged at 20 and the picker may need all staff. Handled by A7. Evidence: `docs/modules/department/api.md`.
13. **The IT Admin can hide lateness.** The IT Admin sets the target and "bebas mengubah" it (Q2). No rule caps the distance, and the FRM has no cap. The history is the only control (BR16, AB9, A8).
14. **FRM text about approval is void.** The tab "Menunggu persetujuan", the action "Ganti penyetuju", the rule that a change of type to access or project needs approval (§V), and T16 must not reach the design. Evidence: S1 Q11.

Conflicts with S1 or S2 decisions: weak points 2 (recorded as a deviation), 3 (S2 documents change, BR17), and 4 (S1 Q14 superseded for `is_system`, Q4b). No other weak point found.

## Deviation from FRM-IT-03

The start bundle must show this row. S1 and S2 rows are in their own modules.

| FRM-IT-03 text | Mark | S5 rule |
|---|---|---|
| T4: the Requester cancels from `new` with the condition "Belum diproses". §IV: "Membatalkan sebelum dikerjakan". After T6 the status is still `new` and nobody works yet | none on the row | After an assignment the Requester cannot cancel and cannot edit (BR17). Decided by the user in S2 Q8. S5 Q1 says what replaces it: a reply (S3), and the IT Admin rejects the ticket (T5) when it must be withdrawn |

## Business rules

For the planned type `procurement` ("Pengadaan"), see [ticket BR35 to BR40](../README.md#software-request-types-and-categories). It extends BR3, BR8 and BR14: no proposed target, like `project`.

One rule per row, with its source. Status `draft` means the rule rests on the FRM or on a decision. Status `assumption (An)` means the rule rests on an ASSUMPTION row of `Clarifications`. Status `clear` means the user or a source decided it. Status `open (Qn)` means a question can change it.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | The IT Admin queue and every S5 action need the per-action keys of rbac api.md (`ticket:read-all`, `ticket:assign`, `ticket:reject`, `ticket:reclassify`, `target-default:*`). An `is_system` account passes these non-actor keys (user Q4). It never acts as a Requester (user Q4c; rbac BR8). A person without the key of the action gets 403, whatever other keys the person holds. The keys are read at each request. History: the derived role IT Admin, replaced (rbac, 2026-12-17). | FRM-IT-03 §IV, §XVI; S1 BR2, BR14; OWASP API5; user Q4, Q4c | guard | clear |
| BR2 | The queue lists the tickets of every Requester. The only scope is the key (`ticketing:ticket:read-all`). The department is never a condition. | FRM-IT-03 §IV ("Admin IT: Semua"); S1 BR3; S09 | service | implemented |
| BR3 | The queue has two views. "Belum ditugaskan" holds the tickets with the status `new` and no assignee. "Sudah ditugaskan" holds the tickets that have an assignee, in any status. The list filters by status, request type, priority, and IT Staff. The list is paged from the server. | FRM-IT-03 §XVI, §XVII, §XI no. 21 | shared schema + service | assumption (A5, A6) |
| BR4 | The IT Admin assigns a ticket that has the status `new` and no assignee (T6). The request carries the IT Staff, the priority, and the target time. All three are required. The status stays `new`. Before the assignment the priority is "Belum ditetapkan" and the target is empty. | FRM-IT-03 §VI step 3 (`K`), T6; S2 BR17 | validator + service | implemented |
| BR5 | The assignee is a person who holds the IT Staff key at the last login (the list of S1 BR7). A person who never logged in, who has no IT Staff key at the last login, or who does not exist is refused with 422. An IT Admin with the IT Staff key is a valid assignee. | S1 BR6, BR7, A1; FRM-IT-03 TG-10 | service | clear (A1 of S1) |
| BR6 | The priority is `high`, `medium`, or `low`. Only the IT Admin sets it by hand. The waiting job can lower it by one level (S10 BR5). | FRM-IT-03 §VIII (`K`), §XI no. 5; S10 BR5 | shared schema + guard | implemented |
| BR7 | The target time is a date and a time, stored for the ticket. It must be later than the time of the request. A value without a time, or without an offset, is refused. A change that keeps the stored target skips this check. | FRM-IT-03 §II, §VIII (`K`), TG-03; S2 BR18 | shared schema + service | implemented |
| BR8 | The dialog fills a proposed target: the time of the assignment plus the default hours of the priority, counted in calendar hours, 24 hours a day. A project ticket gets no proposal. The IT Admin changes the date and the time freely (A11). The server stores the target that the IT Admin sends and never recomputes the proposal. One rule moves a stored target: the answer of the Requester on a waiting ticket (S6 BR13). | user Q2 ("Usulan otomatis, bebas diubah"); FRM-IT-03 §VIII (`R`), TG-04; S6 BR13 | server calculation + stored value | clear |
| BR9 | When the proposed time falls on a day that is not a working day, it moves to the next working day at the same time of day. The working days are Monday to Friday. Saturday and Sunday are not working days. Holidays also are not working days (holiday BR11). The day is the day in Asia/Jakarta. | user Q3; FRM-IT-03 §VIII (`R`), §X, §XXVI no. 14, WB-05; PRD S8; S2 BR18 | server calculation | clear |
| BR10 | The default hours per priority are stored. The first values are 8 for `high`, 24 for `medium`, and 48 for `low`. Only the IT Admin changes them, on the screen "Pengaturan → Target bawaan" with three numbers. A value is a whole number of hours from 1 to 720 (A12). A change of a default never changes a ticket that has a target. | user Q5; FRM-IT-03 §VIII (`R`), §XI no. 16 (`K`), §XVII Pengaturan; PRD row `target-default` | DB + service + shared schema | clear (range A12) |
| BR11 | The IT Admin rejects a ticket that has the status `new`, with or without an assignee (T5). A reason is required. The status becomes `rejected`. The Requester reads the reason. A `rejected` ticket is final and read only. | FRM-IT-03 T5, TG-08 (W), §XVII; S1 Q11; `docs/product-context.md` | validator + service | assumption (A4) |
| BR12 | The IT Admin reassigns a ticket to another IT Staff (T8). The ticket must have an assignee, and its status must be `new`, `in_progress`, or `waiting_requester`. The new staff must differ from the current staff. The status does not change. The new staff must be eligible (BR5). | FRM-IT-03 T8, TG-06 (W), §XI no. 9 | validator + service | assumption (A2) |
| BR13 | The IT Admin changes the priority and the target of an assigned ticket (F-14). The statuses are `in_progress` and `waiting_requester`. While the status is `waiting_requester` the target cannot change and the priority can. The target rules of BR7 apply. For a `new` ticket with an assignee, the IT Admin may change both with a separate action (A1). | FRM-IT-03 F-14, §VIII point 8, §XVII detail table, TG-09, HK-12 | validator + service | assumption (A1) |
| BR14 | The IT Admin changes the request type and the category of a ticket that has the status `new` and no assignee (F-13, A3). Any type can change to any type, and the status does not change. The new category must be active. | FRM-IT-03 §IV, §V, §XVII; S1 Q11 (T16 void); `docs/product-context.md` | service | assumption (A3); clear (S2 A7) |
| BR15 | Each S5 change carries the `version` that the client read. A different version gives 409 `STALE_VERSION` and changes nothing. A wrong status gives 409 `INVALID_STATUS_TRANSITION`. The stale version wins. Two IT Admins who act on one version: one succeeds and one gets 409. | FRM-IT-03 NF-06, TG-07 (W); ADR 0013; rules D12, D14 | conditional write + lock | implemented |
| BR16 | Each S5 change writes one history row in the same transaction. The row holds the actor, the time, and the old and the new value. An assignment row names the staff, the priority, and the target. A reject row holds the reason. The actor and the staff show the current name. | FRM-IT-03 §XI no. 18, TG-06, TG-09, NF-05; ADR 0013; S1 A6; rule S17 | service transaction | implemented |
| BR17 | The Requester edits and cancels a ticket only while the status is `new` and the ticket has no assignee. After an assignment, edit and cancel give 409, and the detail hides both buttons. This replaces "while `new`" in S2 BR19 and S2 BR28. A later change goes through a reply (S3 BR4, S6 BR11). A ticket that must be withdrawn is rejected by the IT Admin (BR11). | S2 Q8 (user); user Q1; S2 BR19, BR28 | validator + service | clear |
| BR18 | The Requester sees the priority, the target time, and the name of the assigned IT Staff. The Requester also sees the history rows of S5 with the staff names. The detail says who acts next: the text "Menunggu ditinjau tim IT." shows only while the ticket has no assignee. | FRM-IT-03 §VIII (`R`), §X, §XVII, F-05; S2 AC30; SA draft §2.1 | web + service | clear |
| BR19 | No action removes an assignee. A ticket with an assignee keeps one until a reassign names another IT Staff. No S5 action deletes a ticket. | FRM-IT-03 §XI no. 9; S2 BR11 | service | implemented |
| BR20 | The reject reason and any text of an S5 action is plain text. A script or an HTML tag shows as text. | S2 BR10; OWASP XSS Cheat Sheet (cited in S2) | web + shared schema | implemented |
| BR21 | S5 adds the rows of T5, T6, and T8 to the S2 validator table. The S2 rows keep their meaning. Any other pair of status and action gets 409. | ADR 0013 decision 1; FRM-IT-03 NF-01, WB-01 | validator | implemented |
| BR22 | The IT Admin opens any ticket. From S6 the IT Staff opens the tickets assigned to that person, and any other ticket gives 404 (S6 BR3). A ticket number that does not exist gives 404. | FRM-IT-03 §IV; S2 BR12 (Requester scope only); S6 BR3 | service | implemented |
| BR23 | An `is_system` account has a person row from its login, like any person. Its action writes a history row with its own person as the actor. The IT Staff picker lists only holders of the IT Staff key, so the account is no assignee unless it holds that key. | user Q4b ("dia login erp saja sudah dipastikan punya akun"); S1 BR5, BR7 | service (login) + DB | clear |
| BR24 | The default hours keep the order of the priorities: `high` ≤ `medium` ≤ `low`. Equal values are allowed. A save that breaks the order gets 422, the message names the field that is too big, and no value changes. The shared request schema holds the rule, so the web form and the API refuse the same save. The PUT carries all three values, so no other check is needed. A database that already holds a broken order (a save before BR24) still reads and proposes from its stored values (A14). The next valid save repairs it. | user decision 2026-12-17 (QA browser report F7); BR10 | shared schema | clear |

## Acceptance criteria

QA scope: black box AC1 to AC76, white box BR1 to BR24. Persons: Rina and Dani (Requester, department `gudang`), IT Admin A1 and A2, IT Staff S1, S2, and S3 (S3 never logged in), Tono (IT Staff key removed at the last login), Eka (Requester key and IT Staff key), Z (`is_system`, no Ticketing key). All times are Asia/Jakarta (UTC+7) unless a row says UTC. Dates: Monday 11 Jan 2027, Friday 15 Jan 2027, Saturday 16 Jan 2027, Sunday 17 Jan 2027, Monday 18 Jan 2027. Rows that rest on an ASSUMPTION or an open question say "draft" in the last column.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1 | Given A1 is logged in, when A1 opens the queue, then the answer is 200. | queue | route test |
| AC2 | BR1 | Given Rina, IT Staff S1, or Eka is logged in, when the person calls the queue or any S5 action, then each answer is 403 and no ticket changes. | - | route test (KM-02) |
| AC3 | BR1 | Given no session, when a request calls the queue or an S5 action, then the answer is 401. | - | route test |
| AC4 | BR1 | Given Z (`is_system`, no Ticketing key) is logged in, when Z opens the queue, then the answer is 200. When Z assigns, reassigns, rejects, or changes a ticket, then the key guard passes. The history row has Z as its actor (BR23). | queue | route test |
| AC5 | BR2 | Given Rina has 2 `new` tickets and Dani has 3 `new` tickets, none assigned, when A1 opens "Belum ditugaskan", then 5 rows show. | queue | route test |
| AC6 | BR3 | Given T1 is `new` and unassigned, T2 is `new` and assigned to S1, and T3 is `cancelled` and unassigned, when A1 opens each view, then "Belum ditugaskan" shows only T1 and "Sudah ditugaskan" shows only T2. | queue | route test (A6) |
| AC7 | BR3 | Given the tickets of AC6, when A1 filters by status `cancelled`, then T3 shows. When A1 filters by staff S1, then T2 shows. When A1 filters by priority `high`, then only tickets with priority `high` show. | queue | route test |
| AC8 | BR3 | Given A1 sends an unknown query key, or `take=101`, or `page=0`, then the answer is 422. | - | route test |
| AC9 | BR3 | Given 25 unassigned `new` tickets exist, when A1 opens "Belum ditugaskan" with the default `take`, then 20 rows show and the total is 25. Page 2 shows 5 rows (A5). | queue | route test |
| AC10 | BR4 | Given Rina's ticket is `new`, unassigned, version 1, when A1 assigns IT Staff S1 with priority `high`, target Monday 11 Jan 2027 18:00, and version 1, then the status is `new`, the assignee is S1, the priority is `high`, the version is 2, and the history has 1 more row. | assign dialog | route test + QA black box (TG-01) |
| AC11 | BR4 | Given the ticket of AC10, when A1 leaves the staff, the priority, or the target empty, then the answer is 422 with a message on each empty field and the ticket does not change. | assign dialog | route test (TG-02) |
| AC12 | BR4 | Given the ticket of AC10 has an assignee, when A1 sends an assign request again, then the answer is 409 and the assignee does not change. | - | route test |
| AC13 | BR4, BR21 | Given one ticket in each of the 7 statuses, when A1 assigns an unassigned ticket, then only the `new` ticket changes and the 6 others give 409. | - | service test (WB-01) |
| AC14 | BR4 | Given Rina creates a ticket, when she opens it and her list before any assignment, then the priority shows "Belum ditetapkan" and the target is empty. | ticket detail, ticket list | QA black box |
| AC15 | BR5 | Given IT Staff S3 never logged in, Tono lost the IT Staff key at the last login, Dani has only the Requester key, and one id does not exist, when A1 assigns each of them, then each answer is 422 and the ticket does not change. | assign dialog | route test (TG-10) |
| AC16 | BR5 | Given A1 holds the IT Staff key and the IT Admin key, when A2 assigns A1, then the answer is 200 (S1 A1). | assign dialog | route test |
| AC17 | BR6 | Given A1 sends the priority "urgent", then the answer is 422 and the ticket does not change. | assign dialog | route test |
| AC18 | BR7 | Given the time of the request is Monday 11 Jan 2027 10:00, when A1 sends the target 09:59 the same day, then the answer is 422. With the target 10:01 the same day, then the answer is 200. | assign dialog | service test (TG-03, frozen clock) |
| AC19 | BR7 | Given A1 sends the target `2027-01-15` without a time, or `2027-01-15T10:00:00` without an offset, then the answer is 422. With `2027-01-15T10:00:00+07:00`, then the answer is 200. | - | shared schema test |
| AC20 | BR8 | Given the assignment time is Monday 11 Jan 2027 10:00 and the default hours are 8, 24, and 48, when A1 picks `high`, `medium`, and `low`, then the proposed targets are Monday 11 Jan 18:00, Tuesday 12 Jan 10:00, and Wednesday 13 Jan 10:00. | assign dialog | service test + QA black box (TG-04) |
| AC21 | BR8 | Given the ticket type is `project`, when A1 picks a priority, then no target is suggested. When A1 sends no target, then the answer is 422. | assign dialog | service test (TG-04) |
| AC22 | BR8 | Given the proposal is Tuesday 12 Jan 10:00 and A1 sets Tuesday 12 Jan 12:00, when A1 sends the assignment, then the stored target is Tuesday 12 Jan 12:00. Given A1 keeps the proposal, then the stored target is Tuesday 12 Jan 10:00. | assign dialog | route test |
| AC23 | BR9 | Given the assignment time is Friday 15 Jan 2027 10:00, when A1 picks `high`, `medium`, and `low`, then the proposals are Friday 15 Jan 18:00, Monday 18 Jan 10:00 (24 hours give Saturday 10:00), and Monday 18 Jan 10:00 (48 hours give Sunday 10:00). | assign dialog | service test (TG-04) |
| AC24 | BR9 | Given the assignment time is Friday 15 Jan 2027 20:00 and the priority is `high`, then the suggestion is Monday 18 Jan 04:00 (Saturday 04:00 moves to Monday). | assign dialog | service test (WB-05) |
| AC25 | BR9, BR8 | Given the assignment time is 2027-01-15 17:30 UTC (Saturday 16 Jan 00:30 in Asia/Jakarta) and the priority is `high`, then the suggestion is Monday 18 Jan 08:30. The weekday is that of Asia/Jakarta, not of UTC. | assign dialog | service test |
| AC26 | BR9 | Given no holiday list exists, when the assignment time is Wednesday 23 Dec 2026 10:00 and the priority is `low`, then the suggestion is Friday 25 Dec 2026 10:00, although 25 Dec is a holiday. A1 can change it. With 24 and 25 Dec as holidays the proposal is Monday 28 Dec 2026 10:00 (holiday AC15). | assign dialog | service test (S8 adds holidays) |
| AC27 | BR10 | Given a new system, when the defaults are read, then `high` is 8, `medium` is 24, and `low` is 48. | settings | migration test or QA black box (PG-01) |
| AC28 | BR10 | Given a ticket has the target Monday 11 Jan 18:00 from the default 8, when A1 changes the default of `high` to 6, then the ticket keeps Monday 11 Jan 18:00. The next suggestion at Monday 11 Jan 10:00 is 16:00. | settings, assign dialog | service test + QA black box (PG-01) |
| AC29 | BR10 | Given A1 sets a default of 0, 721, or 1.5 hours, then the answer is 422 and the value does not change. With 1 and with 720, the answer is 200. Given S1 or Rina sets a default, then the answer is 403. | settings | route test (A12) |
| AC30 | BR11 | Given Rina's ticket is `new` and unassigned, when A1 rejects it with the reason "Duplikat TKT-40" and the current version, then the status is `rejected`, the version rises by 1, and Rina reads the reason in the detail. | reject dialog, ticket detail | route test + QA black box (TG-08) |
| AC31 | BR11 | Given a ticket assigned to S1 with the status `new`, when A1 rejects it with a reason, then the status is `rejected` (T5 starts from `new` with or without an assignee). | reject dialog | route test |
| AC32 | BR11 | Given A1 sends an empty reason, or a reason of only spaces, then the answer is 422 and the status stays `new`. | reject dialog | route test |
| AC33 | BR11, BR21 | Given one ticket in each of the 7 statuses, when A1 rejects each, then only the `new` ticket changes and the 6 others give 409. | - | service test (WB-01) |
| AC34 | BR11 | Given a ticket is `rejected`, when Rina edits or cancels it, or A1 rejects it again, then each answer is 409 and nothing changes. The ticket stays in Rina's list as "Ditolak". | ticket detail, ticket list | route test |
| AC35 | BR12 | Given a ticket is assigned to S1 and has the version 2, when A1 reassigns it to S2 with version 2, then the assignee is S2, the status is unchanged, the version is 3, and the history shows S1 and S2. | reassign dialog | route test + QA black box (TG-06) |
| AC36 | BR12 | Given the ticket of AC35, when A1 reassigns it to S1 (the current staff), then the answer is 422 and the version stays 2. | reassign dialog | route test |
| AC37 | BR12 | Given a ticket has no assignee, when A1 sends a reassign request, then the answer is 409. | - | route test |
| AC38 | BR12, BR21 | Given one assigned ticket in each of the 7 statuses (set by fixtures), when A1 reassigns each, then `new`, `in_progress`, and `waiting_requester` change (3 of 7) and `resolved`, `closed`, `rejected`, and `cancelled` give 409. | - | service test (WB-01) |
| AC39 | BR12, BR5 | Given the ticket of AC35, when A1 reassigns it to S3 (never logged in), then the answer is 422. | reassign dialog | route test |
| AC40 | BR13 | Given a ticket is `in_progress` (fixture), assigned to S1, with priority `high` and target Monday 11 Jan 18:00, when A1 changes the priority to `low` and the target to Wednesday 13 Jan 10:00 with the current version, then both values change, the version rises by 1, and the history keeps the old and the new values. | edit priority dialog | route test (TG-09) |
| AC41 | BR13 | Given a ticket is `waiting_requester` (fixture), when A1 changes the priority only, then the answer is 200. When A1 changes the target, then the answer is 409 and the target stays. | edit priority dialog | route test (HK-12) |
| AC42 | BR13, BR7 | Given the ticket of AC40 and the time of the request Monday 11 Jan 10:00, when A1 sends the target Monday 11 Jan 09:00, then the answer is 422. | edit priority dialog | route test |
| AC43 | BR13 | Given a ticket is `new` with an assignee, when A1 changes its priority without a reassign, then the answer is 200, the version rises by 1, and the history holds the old and the new values (A1). | edit priority dialog, ticket detail | route test (draft, A1) |
| AC44 | BR14 | Given Rina's ticket is `new` with type `incident`, when A1 changes the type to `access` and the category to "Akun dan akses", then the status stays `new`, the version rises by 1, and the history holds the old and the new values. | change type dialog | route test |
| AC45 | BR14 | Given the ticket of AC44 has type `access`, when A1 changes the type back to `incident`, then the answer is 200 and the status stays `new` (issue 7 is void). | change type dialog | route test |
| AC46 | BR14 | Given a category is inactive (set by a test), when A1 picks it, then the answer is 422. Given a ticket in `in_progress` (fixture), when A1 changes its type, then the answer is 409. | change type dialog | route test (A3; S2 A7) |
| AC47 | BR15 | Given a ticket is `new`, unassigned, version 1, when A1 assigns S1 and A2 assigns S2 at the same moment with version 1, then one answer is 200 and the other is 409 `STALE_VERSION`. The ticket has one assignee and the history has exactly 1 assignment row. | - | service test (parallel, TG-07, T07) |
| AC48 | BR15 | Given a ticket has version 3 and the status `rejected`, when A1 sends a reassign request with version 2, then the answer is 409 `STALE_VERSION` (the stale version wins). | - | service test |
| AC49 | BR15 | Given A1 sends an S5 request without a `version`, then the answer is 422 and the ticket does not change. | - | route test |
| AC50 | BR15 | Given A1 double-clicks Assign, so two identical requests with version 1 arrive, then one answer is 200 and the other is 409 `STALE_VERSION`. Only one assignment exists. | assign dialog | service test (parallel) |
| AC51 | BR16 | Given A1 assigns a ticket, then the history has one new row with A1 as actor, the time, the staff, the priority, and the target. | ticket detail | route test |
| AC52 | BR16 | Given the write of the history row fails, when A1 assigns, rejects, reassigns, or changes a ticket, then the answer is an error, the ticket keeps its old values, and the version does not change. | - | service test (forced failure) |
| AC53 | BR16 | Given ERP renames A1 and A1 logs in, when Rina opens the history, then the rows of A1 show the new name. | ticket detail | service test |
| AC54 | BR17 | Given Rina's ticket is `new` and A1 assigned it (version 2), when Rina edits it with version 2, then the answer is 409 `INVALID_STATUS_TRANSITION`. The detail shows no "Ubah" and no "Batalkan Tiket" button. | ticket detail | route test + QA black box |
| AC55 | BR17 | Given the ticket of AC54, when Rina cancels it with version 2, then the answer is 409 and the status stays `new`. | ticket detail | route test |
| AC56 | BR17, BR15 | Given Rina opened the ticket at version 1 and A1 then assigned it, when Rina edits it with version 1, then the answer is 409 `STALE_VERSION`. | - | route test |
| AC57 | BR17, BR15 | Given Rina edits and A1 assigns the same ticket at the same moment with version 1, then one answer is 200 and the other is 409. If the assignment wins, the edit does not apply. | - | service test (parallel) |
| AC58 | BR17 | Given a ticket is `new` and unassigned, when Rina edits and cancels it, then both work as in S2 (S2 AC32, AC46). | ticket detail | route test (regression of S2) |
| AC59 | BR18 | Given A1 assigned Rina's ticket with priority `high` and target Monday 11 Jan 18:00, when Rina opens the list and the detail, then both show "Tinggi" and "Senin, 11 Jan 2027, 18.00", and she has no control to change them. | ticket list, ticket detail | QA black box |
| AC60 | BR18 | Given Rina's ticket is unassigned, then the detail says "Menunggu ditinjau tim IT.". After A1 assigns it, the detail shows another text for who acts next. | ticket detail | QA black box (S2 AC30) |
| AC61 | BR18 | Given A1 assigned the ticket to S1, when Rina opens the detail, then the name of S1 shows. | ticket detail | QA black box |
| AC62 | BR19 | Given a ticket has an assignee, when a client sends a request that removes the assignee, or a delete request, then no route exists and the answer is 404. | - | route test |
| AC63 | BR20 | Given A1 rejects a ticket with the reason `<script>alert(1)</script>`, when Rina opens the detail, then the text shows as typed and no script runs. | ticket detail | QA black box (KM-04) |
| AC64 | BR22 | Given A1 opens the ticket of Rina by its number, then the answer is 200. For a number that does not exist, the answer is 404. | ticket detail | route test |
| AC65 | BR21 | Given the S2 validator has the rows of S2, when S5 adds T5, T6, and T8, then the S2 pairs (create, edit, cancel) give the same answers as before. | - | service test (WB-01) |
| AC66 | BR2 | Given a Requester Gita has no department and creates a ticket, when A1 opens the queue, then the ticket shows with "Tanpa departemen". | queue | route test |
| AC67 | BR17, BR11 | Given Rina's ticket is assigned to S1 and Rina wants to withdraw it, when she looks for a cancel action, then none shows. When A1 rejects the ticket with a reason, then the status is `rejected` and Rina reads the reason. No new screen or status is used (Q1). | ticket detail, reject dialog | QA black box |
| AC68 | BR1 | Given Z (`is_system`, no Ticketing key) is logged in, when Z lists tickets (`GET /tickets`), creates, edits, or cancels a ticket, then each of the four Requester endpoints answers 403 before any scope check, and no ticket changes (user Q4c). | - | route test |
| AC69 | BR23 | Given Z (`is_system`, no Ticketing key) logs in for the first time, then a person row exists for Z. When Z rejects Rina's `new` ticket with a reason, then the history row has Z as the actor and shows the name of Z. | ticket detail | service test |
| AC70 | BR23, BR5 | Given Z has a person row and no IT Staff key, when A1 requests the IT Staff list, then Z is not in it. When A1 assigns a ticket to Z, then the answer is 422. | assign dialog | route test |
| AC72 | BR24 | Given the defaults are 8, 24, and 48, when A1 saves `high` 100, `medium` 48, and `low` 24, then the answer is 422 with a message on `high_hours` and a message on `medium_hours`, and the values stay 8, 24, and 48. | settings | schema test + route test |
| AC73 | BR24 | Given A1 saves `high` 30, `medium` 24, and `low` 48, then the answer is 422 with one message on `high_hours`. Given A1 saves `high` 8, `medium` 60, and `low` 48, then the answer is 422 with one message on `medium_hours`. No value changes. | settings | schema test + route test |
| AC74 | BR24 | Given A1 saves `high` 24, `medium` 24, and `low` 24 (equal values), then the answer is 200 and the three values are stored. | settings | schema test + route test |
| AC75 | BR24 | Given A1 saves `high` 6, `medium` 24, and `low` 720 (a valid order), then the answer is 200. Given no token, or S1 or Rina with a broken order, then the answer is 401 or 403, not 422. | settings | route test |
| AC76 | BR24, A14 | Given the table holds `high` 100, `medium` 48, and `low` 24 (a save before BR24), when A1 reads the defaults, then the answer is 200 with those values. When A1 saves 8, 24, and 48, then the answer is 200 and the table holds the valid order. | settings | route test |
| AC71 | BR12, BR13 | Given a ticket is `waiting_requester` (fixture) and assigned to S1, when A1 reassigns it to S2 with a new `target_at`, then the answer is 409 `INVALID_STATUS_TRANSITION` and nothing changes. Without `target_at` the reassign answers 200 (A2). | - | route test |

## Abuse cases

Permissions, scoped data, status changes, and a priority that other parts of the product use are in scope. Each row becomes one test.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Missing key | A person without the key of the action (a Requester preset, an IT Staff preset, or Eka) calls an assign, reassign, reject, or change endpoint | 403 for each. No change. The key check runs before the ticket lookup | BR1 | route test | implemented |
| AB2 | Tampered authority fields | An S5 request carries `status`, `requester_id`, `version` of another value, `number`, or an assignee name in place of the staff | 422 for a field that the request does not own. The server sets the status and the history | BR4, BR15, BR21 | route test | implemented |
| AB3 | Ineligible assignee | An assignment names a person with no IT Staff key, a person who never logged in, or an id of another table | 422. No change | BR5 | route test | implemented |
| AB4 | Stale version | A change carries an old version | 409 `STALE_VERSION`. No change | BR15 | service test | implemented |
| AB5 | Parallel assignment | Two IT Admins assign one ticket at the same moment | One 200, one 409. One assignment row | BR15 | service test (parallel) | implemented |
| AB6 | Double submit | The same assign request is sent twice (a double click) | One effect. The second gets 409 `STALE_VERSION` | BR15 | service test (parallel) | implemented |
| AB7 | Wrong state | Assign, reassign, reject, or change on a status that the validator does not list | 409. No change | BR4, BR11, BR12, BR13, BR21 | service test | implemented |
| AB8 | Requester races the assignment | Rina edits or cancels at the moment of the assignment, or with a stale version | One wins. After the assignment the Requester gets 409 | BR17 | service test (parallel) | implemented |
| AB9 | Hidden lateness | The IT Admin moves the target of a late ticket again and again, or sets it far in the future | Each change writes a history row with the actor, the old value, and the new value. No cap in S5 (A8) | BR7, BR16 | route test | assumption (A8) |
| AB10 | Past target | A target in the past, a target without a time, or a target with a local time and no offset | 422. No change | BR7 | route test | implemented |
| AB11 | Silent rejection | The IT Admin rejects a ticket with no reason or a blank reason | 422. The reason is stored and the Requester reads it | BR11 | route test | implemented |
| AB12 | Reassign loop | The IT Admin moves a ticket back and forth between two staff | Each move writes a history row. The same staff is refused | BR12, BR16 | route test | implemented |
| AB13 | Stored script | HTML or script in the reason | Shown as text in the detail and the history | BR20 | UI test + QA black box | implemented |
| AB14 | Oversized input | A reason over its limit, a body of 1 MB, `take=10000` on the queue | 422, or 413 for the body, before any read or write | BR3, BR11 | route test | implemented (limit A4) |
| AB15 | Actor without a person row | An `is_system` account assigns or rejects before any person row exists (for example a session that began before the deploy) | The person row of the login exists, or the action answers 403 and the user logs in again. No history row with a missing actor | BR1, BR16, BR23 | service test | implemented |
| AB16 | Default settings by a non-admin | A Requester or an IT Staff changes the default hours | 403. No change | BR10 | route test | implemented |
| AB17 | Time zone slip | A client sends a target in local time without an offset, or an assignment at 17:30 UTC | 422 for no offset. The weekday follows Asia/Jakarta | BR7, BR9 | route test + service test | implemented |
| AB18 | Reader gate widening (added by the design) | A Requester reads or lists the history of another person's ticket by number, or an IT Staff or Eka opens a ticket of another assignee, through the shared detail and history reads that the IT Admin now uses | 404 in each case, the same as a missing ticket. The scope follows the read keys and the assignee at each request | BR22, S2 BR12, S2 BR13, S6 BR3 | route test | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. Each row names the rule ID of the choice.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Delete strategy | `Ticket` and `TicketChange`: never (S2). `TicketTargetDefault`: never, three fixed rows. A person who is an assignee cannot be deleted (FK `Restrict`) | D11, S17 | [data.md](data.md) → Delete strategy |
| Ownership scope | The IT Admin reads and writes any ticket. The Requester keeps own tickets only (404 for another). Ticketing has no tenant | S05, S09 | [flow.md](flow.md) → Access gate and scope |
| Route gates | The IT Admin gate for every new endpoint. The ticket reader gate (`requireAnyPerm` of the three read keys) for the S2 reads. The S2 write endpoints keep the Requester gate | S01, AB1 | [api.md](api.md) → Gates |
| Permission keys | The per-action keys of ADR 0023 replace the three role keys (rbac, 2026-12-17) | S01, S1 BR11 | [api.md](api.md) → Gates |
| Separation of duties | No dedicated key. The keys belong to ERP (S1 BR11). The reject action needs a reason and writes a before and after history row. An IT Admin may act on a ticket that the person created earlier as a Requester (ASSUMPTION A13, [Guessing]); the history shows the actor | S14 | [flow.md](flow.md) → Access gate and scope |
| One endpoint for each action | Assign, reassign, reject, change type, and change priority are separate POST routes. The FRM (§XIV) has one `assign` for T6 and T8 and one `PATCH`. S5 splits them because each action has its own validator row, history type, and required fields | D12, H01 | [api.md](api.md) → Endpoints |
| Shared detail | The IT Admin uses the S2 detail and history reads. One answer shape, one web query. `allowed_actions` depends on the viewer | S05, FA01 | [api.md](api.md) → Endpoints |
| Validator key | The key is `(status, assigned)`. Six rows are added: assign, reject, reassign, change_type, change_priority, change_target. The S2 rows edit and cancel get the guard "no assignee" | D12, T07 | [flow.md](flow.md) → Validator, ADR 0015 |
| Write shape | The S2 shape: one transaction, `FOR UPDATE` on the ticket, checks in a fixed order, version +1, one history row, activity log after the commit | D03, D08, D12, D14, S02 | [flow.md](flow.md) → Write shape, ADR 0013 |
| Which 409 wins | `STALE_VERSION` before `INVALID_STATUS_TRANSITION` | D12 | [flow.md](flow.md) → Order of checks |
| Idempotency | No `idempotency_key` on S5 writes. They create no document. The version is the guard, and a replay gets 409 `STALE_VERSION` | S11 | [flow.md](flow.md) → Idempotency |
| History | Five new `TicketChangeType` values and their `before` and `after` shapes. The assignee is stored as `{ id, name }` and the read shows the current name | S17, D03, D09 | [flow.md](flow.md) → History rows |
| Reject reason | Stored in the `rejected` history row only. The detail reads it. No column | D13 (one source of truth) | [data.md](data.md) → Normalization |
| Assignee storage | Nullable FK `assignee_id` with `Restrict`. A CHECK ties assignee, priority, and target together (all set or all empty) | D13, D02 | [data.md](data.md) → Models |
| Indexes | `(assignee_id, status)` and `(status, number)`. Other FRM indexes wait for an `EXPLAIN` in the plan | D02 | [data.md](data.md) → Reference check |
| Queue views and order | Two views by the assignee. `unassigned` defaults to status `new`. Oldest first in `unassigned`. Latest change first in `assigned`. Paged, 20 rows, `take` max 100 | D10, D05, FD04 | [api.md](api.md) → List query |
| Queue filters | `priority` and `assignee_id` only with the view `assigned`. A status that no unassigned ticket can hold gives 422 | H02, S22 | [api.md](api.md) → List query |
| Queue search | `contains` on the title and the number over all tickets. No trigram index in S5. The plan measures and decides | S22, D02 | [data.md](data.md) → Data rules |
| Staff options and count | `GET /persons?it_staff=true&take=100` with a new field `open_tickets`, one filtered relation count for the page. Open means new, in progress, or waiting for the Requester | D09, D10 | [flow.md](flow.md) → Open count and staff options |
| Proposal on the server | A read endpoint computes the proposal. The web keeps no copy of the rule | S10, FA01 | [api.md](api.md) → Target proposal |
| Working time | One pure module in `src/lib/` with a day predicate argument. Calendar hours, then a weekend skip in Asia/Jakarta. S8 and S10 reuse it | A08, ADR 0015 | ADR 0015 |
| Time zone | Stored in UTC. The weekday check uses the IANA zone Asia/Jakarta, not a fixed offset in code | S2 BR18, ADR 0015 | ADR 0015 |
| Target value | The server stores the target that the IT Admin sends, checks it is later than the time of the request, and never recomputes it | S10, BR8 | [api.md](api.md) → Target proposal |
| Target input type | A new boundary helper `zDateTime` accepts only a full timestamp with an offset. `zDate` stays for responses and date-only queries | H02, BR7 | [api.md](api.md) → Request and answer shapes |
| Default hours | A table of three rows, a PUT that replaces all three in one transaction, and a GET. Last write wins. The activity log records each change | D03, D11, S02 | [flow.md](flow.md) → Default hours |
| No-op change | Change type and change priority with no changed value answer 200 and write nothing. The version stays | D12 (S2 A1) | [flow.md](flow.md) → Write shape |
| Person row of `is_system` | The login writes it (user Q4b). S5 reads it for the history actor. A session with no row gets 403 | S10, S05 | [flow.md](flow.md) → Access gate and scope |
| Body limit | 32 KiB on every POST and PUT of S5 | S06, S22 | [api.md](api.md) → Error codes |
| Rate limit | The global limiter only. No S5 route skips it | S15 | [api.md](api.md) → Rate limit |
| Plain text | The reason is stored and returned as typed. The web renders it as text | BR20 | [ui.md](ui.md) |
| Activity log | Every POST and PUT writes `UPDATE` after the commit, when a value changed | S02, R002 | [flow.md](flow.md) |
| List mode | Paged for both queue views and the history (README A5, S2 D3) | FD04 | [ui.md](ui.md) → List loading mode |
| Contract compatibility | Nine new endpoints and one new helper are additive. Three S2 reads change their gate. Two `.strict()` response schemas gain a field (`ResponseTicketSchema`, `ResponsePersonSchema`). No release exists before S7 and the web casts answers, so no client breaks. The web changes in the same slice | H06, L034 | [api.md](api.md) → Contract changes |
| Shared code | The validator stays in the ticket module. The working-time module moves to `src/lib/` now, because S8 and S10 are known second users. The IT Staff predicate stays duplicated in two services, with one agreement test | A02, A08, AGENTS.md → Coding guidelines 3 | [flow.md](flow.md) → Jobs and cross-module calls |
| Contract lock order | S3 locks first; S5 rebases on the S3 contract before its own lock, because both change TICKET_ACTIONS, TICKET_CHANGE_TYPE, and ticket.schema.ts (orchestrator decision 2026-12-16). | – | [api.md](api.md) → Contract changes |
| Decision record | ADR 0015 holds the working time and the validator key | – | ADR 0015 |

## Delta to module-level docs

The slice rule of the parallel run forbids edits outside this folder. The `ARC` records step applies each change below after both slices (S3 and S5) merge. S3 may change the same S2 sections: merge the two deltas by hand.

| # | File | Section | Exact change |
|---|---|---|---|
| 1 | `docs/modules/ticket/README.md` | Business rules, BR19 | After "only when the status is `new`" add "and the ticket has no assignee (S5 BR17)" |
| 2 | `docs/modules/ticket/README.md` | Business rules, BR28 | After "while the status is `new`" add "and the ticket has no assignee (S5 BR17)" |
| 3 | `docs/modules/ticket/README.md` | Business rules, BR22 | Add: "S5 adds T5, T6, T8, F-13, and F-14. The validator key is the pair status and assignment (ADR 0015)." |
| 4 | `docs/modules/ticket/README.md` | Business rules, BR13 | Add: "From S5 the IT Admin also reads any ticket and its history, through the ticket reader gate (S5 BR22)." |
| 5 | `docs/modules/ticket/README.md` | Acceptance criteria, AC33 and AC35 | Say "with no assignee" for the fixtures. Add one example: an assigned `new` ticket gives 409 on edit and cancel (S5 AC54, AC55) |
| 6 | `docs/modules/ticket/README.md` | Forward notes, first item (S5, Q8) | Replace with: "Resolved by S5 BR17: edit and cancel need status `new` and no assignee. 'Sub kanban' means replies (S3) and a reject by the IT Admin (S5 Q1)." |
| 7 | `docs/modules/ticket/README.md` | SOP decisions, rows "Route gate", "Search index", "Contract compatibility", "Priority and target columns" | Route gate: add the ticket reader gate for three reads. Search index: replace "Revisit when S5 adds a search" with "S5 decided: no trigram index (assignment/data.md → Data rules)". Contract compatibility: add the S5 changes of [api.md](api.md) → Contract changes. Priority and target: add "S5 writes them with the assignee, and a CHECK ties the three values" |
| 8 | `docs/modules/ticket/ui.md` | Screens table, row "ticket detail" | Read permission: "`ticketing:ticket:read-own` (own tickets), or `ticketing:ticket:read-all` (any ticket)" |
| 9 | `docs/modules/ticket/ui.md` | Intro paragraph, Permission matrix | Intro: the detail is shared with the IT Admin from S5. Matrix rows "open an own ticket" and "open the ticket of another person": IT Admin and `is_system` cells become `allow` (S5 ui.md → Permission matrix) |
| 10 | `docs/modules/ticket/ui.md` | Ticket detail, Key facts | Group "Tiket": `type`, `category`, `department`. New group "Penanganan": `priority`, `target_at`, `assignee`. Reason: DS-F03 allows 5 pairs in a group. Add the sections "Alasan Penolakan" and the new Riwayat types, and the next-actor texts, as in [ui.md](ui.md) → Ticket detail |
| 11 | `docs/modules/ticket/api.md` | Gate of every endpoint, Endpoints, shapes, Contract changes | `GET /tickets/:number`, `GET /tickets/:number/changes`, and `GET /tickets/categories` move to the ticket reader gate. The detail answer gains `assignee` and `reject_reason`. Add the S5 contract rows. The sentence "the permission column holds one entry for all rows" ends |
| 12 | `docs/modules/ticket/flow.md` | Validator, Access gate, Order of checks, History rows | Validator: the key `(status, assigned)`, the added rows, and `allowed_actions` by grants (S5 flow.md → Validator). Access gate: the per-action keys and the reader gate. Order of checks: add the S5 field rules 4a to 4c. History rows: add the five new types |
| 13 | `docs/modules/ticket/data.md` | Models, Enums | `Ticket` gains `assignee_id`, two indexes, and the CHECK. `TicketChangeType` gains five values. Add the model `TicketTargetDefault`. Note the relation names of `Person` |
| 14 | `docs/modules/department/api.md` | Endpoints, List query, Contract changes | `GET /persons` item gains `open_tickets` (A7). Add one contract row. Change the consumer text: the IT Staff picker of S5 now exists |
| 15 | `docs/modules/department/ui.md` | Menu, Dashboard | The IT Admin entries "Penugasan Tiket" and "Pengaturan → Target Bawaan" come with S5. If D1 stands, the IT Admin home page `/` redirects to `/ticket/assignment` |
| 16 | `docs/modules/README.md` | Table row `ticket` | Add to the purpose: "assignment by the IT Admin (S5)". Add the link `ticket/assignment/` |
| 17 | `docs/product-context.md` | Domain Vocabulary | Add the terms "assign" (Tugaskan), "reassign" (Alihkan), "assignee" (Staf IT yang ditugaskan), "queue" (Penugasan Tiket), and "default target" (Target Bawaan) (A10). Note that the reject reason is part of the history |
| 18 | `docs/prd/README.md` | Feature row of S5 | Set the status to `designed` with `Next: ARC` after the DESIGN review closes. The orchestrator writes it |
| 19 | `docs/architecture/README.md` | ADR index | Add the row "0015 Working time and the assignment key of the validator" (Proposed, then Accepted at the start bundle). S3 adds its own row for 0014 |

## Coverage

| # | Category | Status | Source or gap |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; `docs/prd/README.md` → S5 |
| C2 | Actors, permissions, scope | Clear | IT Admin: FRM-IT-03 §IV; S1 BR2. `is_system`: user Q4, Q4b, Q4c; BR1, BR23. Requester sees the staff name: FRM-IT-03 §X, SA draft §2.1. IT Admin as assignee: S1 A1 |
| C3 | Scope and non-goals | Clear | `Scope` and `Non-goals`; user Q1 (no new screen or status; replies S3, IT replies S6); user Q5 (settings screen in S5) |
| C4 | Rules and examples | Clear | BR1 to BR24 each have an example (AC1 to AC76). Open details are ASSUMPTION rows A1 to A13 |
| C5 | Data, lifecycle, delete strategy | Clear | No deletion: S2 BR11, BR19. The assignee never goes empty: FRM-IT-03 §XI no. 9; a rejected ticket keeps it (A9). Reason limit 1000 (A4). Hours range 1 to 720 (A12). Person row of an `is_system` account: user Q4b |
| C6 | States and transitions | Clear | T5, T6, and T8: FRM-IT-03 §VII, T16 void. Priority and target of a `new` assigned ticket: A1. Reassign dialog: A2. Type and category: A3. Tickets in no queue view: A6 |
| C7 | UX flow and list mode | Clear | List mode, order, and search of the queue: ASSUMPTION A5, approved at Ready and recorded in `ui.md` → List loading mode. The order of the second tab is decided: latest change first (user D3, 2026-12-16). The screens are in `ui.md` |
| C8 | Edge, failure, and abuse cases | Clear | AB1 to AB17. Target cap: A8. Actor of an `is_system` action: user Q4b (AB15) |
| C9 | Integrations and background work | N/A | S5 has no queue, no storage, no Sheets, and no notification (bell S9, automation S10) |
| C10 | Non-functional, privacy, compliance | Clear | Body 32 KiB and the global limiter (S2). Reason limit (A4). Staff name shown to the Requester: FRM-IT-03 §X; UU 27/2022 Pasal 16 ayat (2), secondary source |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected. The S1 person list gets an additive count (A7). S1 Q14 is superseded for `is_system` (S1 docs and plan change on the S1 branch). The S2 contract keeps a required actor |
| C12 | Terminology | Clear | "Sub kanban" is not a term: it means replies (user Q1). New terms "assign", "reassign", "assignee", and "queue": ASSUMPTION A10 |
| C13 | Completion signal | Clear | AC1 to AC76 name their test or QA case |

## Clarifications

### Session 2026-12-16

Round 1 (user answers, relayed by the coordinator):

- Q1 (what does "sub kanban" mean) → A: option 1, replies on the ticket. The reply is a feature of S3, and the IT team reads it. When a ticket must be withdrawn after the assignment, the IT Admin rejects it (T5). No new screen and no new status. Until S3 merges, the Requester has no channel after an assignment. From the S3 answers: IT replies (IT Admin and IT Staff) come in S6, which depends on S3 and S5. S5 builds no reply. (user) Applied to BR17, AC67, `Problem and impact` (Known gap, Non-goals), `Decided before S5`, `Deviation from FRM-IT-03`, weak point 1, C3, C12.
- Q2 (how is the target time counted) → A: first answer, user: "Jam target ditentukan secara fleksible". Follow-up → "Usulan otomatis, bebas diubah". The Assign dialog fills a proposed target from the default hours of the priority, in calendar hours, 24 hours a day. A result on a weekend moves to Monday at the same time. The IT Admin changes the date and the time freely. (user) Applied to BR8, BR9, AC20 to AC26, weak point 6, C6. FRM issue 4 is closed: no work hours.
- Q3 (is Saturday a working day) → A: Saturday is not a working day (FRM-IT-03 §XXVI no. 14). Sunday is not either. Holidays come in S8. (user) Applied to BR9, AC23, AC24, weak point 7.
- Q4 (may an `is_system` account act) → A: user: "Is system pass semua rbac". An `is_system` account passes every RBAC check, so it may assign, reassign, reject, and change tickets, and not only view the queue. (user) Applied to `Actors and permissions`, BR1, AC4, AB15, weak point 4. Q4b and Q4c follow.

Round 2 (user answers, relayed by the coordinator):

- Q4b (the actor of an `is_system` action) → A: option 1. User: "Gak mungkin tidak punya data orang boss, dia login erp saja sudah dipastikan punya akun". An `is_system` account gets a person row at its login, like any person, so it is a normal history actor. This supersedes S1 Q14 for `is_system` accounts only. The orchestrator amends the S1 docs and plan on the S1 branch (S1 BE is not built yet). The IT Staff picker still lists only holders of the IT Staff key. (user) Applied to `Actors and permissions`, BR23, AC4, AC69, AC70, AB15, weak point 4, C2, C11.
- Q4c (may an `is_system` account act as a Requester) → A: option 1. It stays IT Admin and never acts as a Requester. The S1 and S2 decisions stand. (user) Applied to BR1, AC68, weak point 4b.
- Q5 (default hours settings screen) → A: option 1. A small screen "Pengaturan → Target bawaan" with three numbers (Tinggi 8, Sedang 24, Rendah 48), IT Admin only, in S5. (user) Applied to BR10, AC27 to AC29, AB16, C3.

Closed round-2 candidates (each was a candidate with a default; the numbers R2-n are the old labels):

| Old | Closed as |
|---|---|
| R2-5 (Requester sees the staff name) | Clear: SA draft §2.1; FRM-IT-03 §X shows the IT Staff to every employee. BR18, AC61 |
| R2-6 (history rows visible to the Requester) | Clear: FRM-IT-03 F-05 and §XVII "Riwayat menampilkan semua perubahan". BR18 |
| R2-11 (inactive category on an IT edit) | Clear: S2 A7 applies to the IT Admin edit too. BR14, AC46 |
| R2-12 (IT Admin assigns himself) | Clear: S1 A1 (an IT Admin with the IT Staff key is in the staff list). BR5, AC16 |
| R2-1, R2-2, R2-3, R2-4, R2-7, R2-8, R2-9, R2-10, R2-13, R2-14 | ASSUMPTION rows A1 to A10 below |
| R2-15 (range of the default hours) | ASSUMPTION A12 |

ASSUMPTION rows (the start bundle shows them):

- ASSUMPTION A1 (priority and target of a `new` ticket with an assignee): the IT Admin may change both with a separate action, so F-14 works before S6 exists. Source: [Guessing]; FRM-IT-03 §XVII gives no such action for status Baru (weak point 5). Applied to BR13, AC43.
- ASSUMPTION A2 (reassign dialog): it may also change the priority and the target, both optional. The target is read only while `waiting_requester`. Source: FRM-IT-03 §XVII ("Alihkan memakai dialog yang sama"). Applied to BR12.
- ASSUMPTION A3 (type and category after an assignment): the IT Admin changes them only while the ticket has the status `new` and no assignee. Source: FRM-IT-03 §V ("belum ditugaskan"); the §XVII table lists it under Baru without that condition. Applied to BR14, AC46.
- ASSUMPTION A4 (reject reason): at most 1000 characters after trim. Source: [Guessing]; S2 limits are 120 and 4000. Applied to BR11, AB14.
- ASSUMPTION A5 (queue list mode, order, search): paged from the server, 20 rows, oldest first in "Belum ditugaskan", search by number and title. Source: S1 Q9 and S2 Q3 (paged, 20); order and search [Guessing]. `AGENTS.md` → Open decisions asks the user for each list screen, so `ARC` confirms it in the design. Confirmed by `ARC` (2026-12-16): the user approved A5 at Ready, and `ui.md` → List loading mode records it. The order of the tab "Sudah Ditugaskan" is open (D3). Applied to BR3, AC9.
- ASSUMPTION A6 (tickets in no queue view): a `cancelled` or `rejected` ticket with no assignee shows only through the status filter. Source: FRM-IT-03 §XVII (tabs); weak point 10. Applied to BR3, AC6, AC7.
- ASSUMPTION A7 (staff picker count): the picker shows the count of open tickets per IT Staff, as an additive change to the S1 person list. Source: FRM-IT-03 §XVII. Applied to weak point 12.
- ASSUMPTION A8 (target cap): no cap on how far in the future a target may be. The history is the control. Source: [Guessing]. Applied to AB9.
- ASSUMPTION A9 (rejected ticket): it keeps its assignee, and the history shows it. Source: [Guessing]; FRM-IT-03 §XI no. 9. Applied to BR19.
- ASSUMPTION A10 (terms): "assign" ("Tugaskan"), "reassign" ("Alihkan"), "assignee", and "queue" ("Penugasan tiket") enter `docs/product-context.md` at the records step. Source: FRM-IT-03 §II, §XVII. Applied to C12.
- ASSUMPTION A14 (a stored order that is already broken): no data migration and no read-time repair. A database may hold a broken order from a save before BR24. The read returns the stored values and the proposal uses the stored hours of the chosen priority. No code reads two priorities together, so nothing breaks. The IT Admin repairs it with one valid save. Source: user decision 2026-12-17; code check of `target-default.service.ts` and `ticket.service.ts`. Applied to BR24, AC76.
- ASSUMPTION A12 (range of the default hours): a whole number of hours from 1 to 720. Source: [Guessing]; the FRM gives no range (§VIII). Applied to BR10, AC29.
- ASSUMPTION A11 ("bebas diubah", Q2): the IT Admin may change the proposed target to any time later than the time of the request. A past time stays refused. Source: FRM-IT-03 TG-03 (W: "Isi target yang sudah lewat → Ditolak"); user Q2. Applied to BR7, BR8, AC18.
- ASSUMPTION A13 (an IT Admin acts on a ticket that the same person created earlier as a Requester): allowed. The history shows the actor. FRM-IT-03 names no separation of duties. Source: [Guessing]. Applied to `SOP decisions` (Separation of duties).

Design choices (asked by the design session, 2026-12-16). The user answered all four on 2026-12-16 with the recommended option (option 1).

**D1 — Halaman awal: Setelah masuk, Admin IT langsung melihat halaman apa?**
Kenapa penting: Ini menentukan apakah Admin IT langsung melihat antrean tiket, atau masih melihat halaman sapaan dulu.
1. Antrean Penugasan Tiket (rekomendasi) — Admin IT langsung bekerja tanpa klik tambahan. Pemohon sudah dibuat begitu di S2. [FRM-IT-03 §XVI: halaman awal Admin IT adalah Penugasan tiket]
2. Halaman Dashboard sapaan seperti sekarang — Admin IT membuka antrean lewat menu. Halaman ini tidak berisi data tiket sampai Dasbor IT (S7) ada. [Menebak: tidak ada sumber]

**D2 — Aksi di tabel: Bisakah Admin IT menugaskan, mengalihkan, atau menolak tiket langsung dari baris tabel antrean?**
Kenapa penting: Ini menentukan kecepatan kerja saat antrean panjang dan risiko salah klik pada baris yang salah.
1. Ya, ada menu aksi di setiap baris, dan tombol yang sama di halaman detail (rekomendasi) — penugasan cepat tanpa membuka detail. Dialog tetap meminta isian sebelum menyimpan. [FRM-IT-03 §XVII: "Tugaskan membuka satu dialog" pada layar Penugasan tiket]
2. Tidak, aksi hanya ada di halaman detail — lebih aman dari salah klik, tetapi setiap penugasan butuh satu langkah tambahan. [Menebak: tidak ada sumber]

**D3 — Urutan: Tab "Sudah Ditugaskan" menampilkan tiket dengan urutan apa?**
Kenapa penting: Ini menentukan tiket mana yang muncul paling atas saat Admin IT memantau pekerjaan staf.
1. Yang terakhir berubah dulu (rekomendasi) — sama dengan daftar Tiket Saya (S2). Urutannya sederhana dan stabil. [Praktik S2: urutan terakhir diubah]
2. Target terdekat dulu untuk tiket yang masih terbuka — tiket yang hampir terlambat ada di atas. Tiket selesai ada di bawah. Aturan urutan lebih rumit. [FRM-IT-03 §XVII: antrean staf IT diurutkan dari target terdekat]

**D4 — Hitungan: Apa yang dihitung sebagai "tiket terbuka" di daftar pilihan staf IT?**
Kenapa penting: Angka ini membantu Admin IT membagi beban. Definisi yang berbeda menghasilkan angka yang berbeda.
1. Baru, Diproses, dan Menunggu Pemohon (rekomendasi) — sama dengan tab "Aktif" milik staf IT. Tiket yang sudah Selesai tidak dihitung. [FRM-IT-03 §XVII: tab Aktif dari "Antrean saya"]
2. Ditambah tiket Selesai — tiket yang menunggu penutupan ikut dihitung. Angka lebih besar. [Menebak: tidak ada sumber]

Answers (user, 2026-12-16):

- D1 → A: option 1. The IT Admin lands on the queue `/ticket/assignment`. Applied to `ui.md` → Screen flow, Menu and home.
- D2 → A: option 1. A row action menu on every queue row, and the same buttons on the detail. Applied to `ui.md` → Queue, Screen flow.
- D3 → A: option 1. The tab "Sudah Ditugaskan" orders by latest change first. Applied to `ui.md` → Queue, List loading mode; [api.md](api.md) → List query.
- D4 → A: option 1. "Open tickets" means `new`, `in_progress`, and `waiting_requester`. Applied to `ui.md` → Assign dialog; [api.md](api.md); [data.md](data.md); [flow.md](flow.md) → Open count and staff options.

## Ready

Ready: 2026-12-18, Kujangga (SA). The user approved [planned start and finish](#planned-start-and-finish), BR25–BR35 and AC77–AC92. Next: ARC (Mikael). See the [screen requirements](ui.md#planned-start-and-finish).

### SA hand-off for planned start and finish (2026-12-18)

Kujangga (SA) → Mikael (ARC) on `feature/ticket-target-start`. Discovery commit `142afbd`. Inline delivery, branch only, no PR.

- **Self-review SA passed.** All nine decisions map to BR25–BR35. AC77–AC92 name screens and checks. AB19–AB21 cover access, concurrent edits and calendar privacy.
- The [assignment screens](ui.md#planned-start-and-finish) and [calendar](../../it-calendar/ui.md#planned-start-and-finish) identify their data sources, actions and access rules.
- **Next for ARC.** Define the API, data, flow and plan. Include compatibility for existing assignments and clients, save-time starts, historical changes and calendar window selection.
- Check holiday coverage for a future planned start. Keep the actual start event independent. No business questions remain.
- Copy the SA self-review to the plan ledger. Mikael holds BE. Kujangga holds FE after the contract lock.

### Original assignment approval

Ready: 2026-12-16, user (Mikael, SA). The user approved the summary with every ASSUMPTION row.

### SA hand-off (2026-12-16, `SA` Mikael, `feature-design` step 6 part A)

Files: `ui.md` (new) and this README (status line, the `Screen` of AC43, Clarifications, this note). Next: `ARC` writes `api.md`, `data.md`, `flow.md`, `SOP decisions`, and ADR 0015, and fills the `ARC` cells of `ui.md`.

Self-review of part A, run on the files at this commit:

- [x] Every user answer appears. Q1 in the detail (no new screen, reject reason block, no edit and cancel after an assignment). Q2 and Q3 in the assign dialog helper text and the proposal. Q4, Q4b, and Q4c in the permission matrix (`is_system` allow for IT Admin actions, deny for Requester actions). Q5 in the settings screen. A5 in the queue list mode. A7 in the staff picker. A11 and A12 in the target field and the settings fields.
- [x] No business rule or term is invented. New UI text only: labels, tab names, confirm questions, and messages, written with `docs/DESIGN.md` wording. "Penugasan Tiket" and "Target Bawaan" are the FRM-IT-03 names in title case (DS-W02). Four design choices (D1 to D4) are open, each with a default.
- [x] Each AC names its screen or `-`. Each AC stays testable. Every AC with a screen appears in an `Elements` row of `ui.md`.
- [x] Every screen is in the Screen flow. Every `Elements` row names the data it shows or sends. The Permission matrix has no empty cell.

Questions for `ARC` (design tasks, not user questions):

1. Decide the endpoints. The queue, the detail for the IT Admin, the target proposal, the settings, the staff options with the open count, and the five actions need a consumer each (Consumer rule).
2. The detail answer needs `assignee` and `reject_reason`, and the action list needs five more actions. The S2 contract changes. Name each change (H06).
3. The history needs five new change types. Decide the `before` and `after` shape of each.
4. The validator checks the status pair only. A `new` ticket with an assignee needs a second key (ADR 0013 → Revisit when). Write the decision record (ADR 0015) with the working-time calculation.
5. The queue search covers all tickets. S2 left the search index open for this slice (S2 `SOP decisions`, "Search index").

### ARC design note (2026-12-16, `ARC` Mikael, `feature-design` step 6 part B)

Files: `api.md`, `data.md`, `flow.md`, `SOP decisions`, `Delta to module-level docs`, AB18, this note, the endpoint cells of `ui.md`, and ADR 0015. The DESIGN review (step 7) and the plan are next.

Approach: S5 reuses the S2 write shape and extends the one validator with a second key, the assignment. It adds nine endpoints (one for each action, a queue, a proposal, and the default hours) and changes three S2 reads and the S1 person list in an additive way. The working-time rule moves to one shared module (ADR 0015).

Self-review of part B, run on the files at this commit:

- [x] Permission keys, delete strategy, and contract compatibility are decided (`SOP decisions`: keys, delete strategy, contract compatibility).
- [x] The Consumer rule holds. Every endpoint of `api.md` names its `ui.md` consumer. Every `ui.md` data name has a source in `api.md` or `data.md`.
- [x] `SOP decisions` lists every choice with its rule ID.
- [x] The design part of the `module-documentation` checklist: every file is required; each item has a status; no Zod fields or column types are copied; the Permission matrix has no empty cell; the `Normalization` table and the `Reference check` exist in `data.md`; the `Abuse cases` table has AB18 added.
- [x] L137: the grep of `scripts/`, seeds, and fixtures found no writer of the new columns. The one writer, `resetDatabase()`, is named in `data.md` → Reference check.
- [x] L062: the module docs name rules and contracts. No per-AC test list and no step list of a lock appears. The write shape points to ADR 0013.

Open items for the plan (not user questions): the contract lock needs a Prisma migration `ticket_assignment` by `--create-only`; the `EXPLAIN` of the queue search on a seeded table; a test that the staff predicate of S1 and S5 agree; the update of `apps/api/docs/DATABASE.md` and the Postman collection.

## Open questions

None. Q1 to Q5 and the design choices D1 to D4 are answered (Clarifications).

## Planned start and finish

**Status** — Implemented, 2026-12-18 (plan `docs/plans/2026-12-18-ticket-target-start.md`); QA pending. The implemented S5 rules above remain in force until release.
This change extends S5 BR4, BR7, BR8, BR12, BR13, BR16 and BR18, and [S11 BR4](../../it-calendar/README.md#business-rules).

### Problem and impact

An IT Admin can assign a project today for work next week. Today the calendar shows work from the assignment day.
The staff member and Requester cannot tell when the IT Admin expects work to begin.
The assignment, ticket detail and IT work calendar must agree on the planned dates before work starts.
The actual start remains a separate event. This change adds no start deadline, automatic transition, notification or permission.

### Codebase findings

Paths below refer to dev commit `0e17175`.

- `apps/api/prisma/schema.prisma:302–317` stores the finish. The strict assignment input at `packages/shared/src/ticket/ticket.schema.ts:77–85` has no start.
- `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:71–125` shares one form across three actions. Its suggestion can arrive after a manual edit.
- `apps/web/src/features/ticket/assignment-form.schema.ts:35–46` validates WIB input. `apps/web/src/features/ticket/components/ticket-detail-page.tsx:181–192` shows one target.
- `apps/api/src/modules/application/ticket/ticket.service.ts:400–424` loads holidays from today and proposes from now. Future starts need holiday coverage from the planned date.
- `apps/api/src/lib/working-time.ts:79–84` adds elapsed hours and moves a nonworking finish to the next working day.
- `apps/api/src/modules/application/ticket/work/work.service.ts:193–204` records the actual start. `apps/api/src/modules/application/ticket/reply/reply.service.ts:316–340` shifts the finish after a wait.
- `apps/api/src/modules/application/it-calendar/it-calendar.service.ts:117–137` selects overlaps before `it-calendar.utils.ts:38–50` calculates bars. Both decisions must use the same start.
- Practice: [Scheduled Start](https://support.microsoft.com/en-us/project/scheduled-start-task-field) and [Actual Start](https://support.microsoft.com/en-us/project/actual-start-fields) distinguish planned and observed work. Q2 governs Ticketing.

### Business rules

All times below use Asia/Jakarta (WIB). The existing assignment, work and calendar permissions apply.

| ID | Rule | Source |
|---|---|---|
| BR25 | Every new assignment needs “Target Mulai” and “Target Selesai” alongside staff and priority. This includes all four request types. | Q1, S5 BR4 |
| BR26 | “Mulai sekarang” sets the planned start when the assignment succeeds. Otherwise the IT Admin supplies a future date and time. The finish must follow both the start and the save time. | Q5, S5 BR7 |
| BR27 | The planned start never changes status. The assigned staff member can select “Mulai Proses” early. Keep both the plan and the actual event. | Q2, S6 T7 |
| BR28 | For a type with a proposal, add the priority hours to the planned start. Apply the existing working-day adjustment. `project` and `procurement` require a manual finish (ticket BR40). | Q3, S5 BR8–BR10, ticket BR40 |
| BR29 | Show both targets in assignment and authorized ticket detail. Start a “Dijadwalkan” bar on the planned start day. Keep existing finish and overdue rules. | Q4, S11 BR4–BR9 |
| BR30 | Admins may change the planned start only before work starts, including on reassignment. Keep unchanged starts, even past starts. Reopening never unlocks a start. | Q6, S5 BR12–BR13 |
| BR31 | Recalculate suggestions when priority or start changes. Preserve a manual finish, flag invalid values and ignore stale proposals. A failed suggestion still permits manual entry. | Q7, S5 BR8 |
| BR32 | Keep the current permissions, version checks and history. Save both targets with the assignment. Record old and new values for changes. | S5 BR1, BR15–BR16, BR18 |
| BR33 | Only the finish controls lateness and the existing shift after a wait. Do not move the planned start or change a first response. | Q2, S6 BR13, ADR 0020 |
| BR34 | For older assignments without a planned start, show “Belum ditetapkan” in detail. Keep the latest assignment day for scheduled bars. Never invent a start. | Q8, S11 BR4 |
| BR35 | After work starts, the calendar uses the first actual start day. Detail keeps both targets. Completed bars retain the existing resolution rule. | Q9, S11 BR5–BR6 |

### Acceptance criteria

Use January 2027 and WIB. Each example starts with an independent ticket. The assigned staff member holds the work permission.

| ID | Rule | Example | Screen | Verification |
|---|---|---|---|---|
| AC77 | BR25, BR29 | Given any request type, when the admin assigns staff, priority, 12 Jan 13:00 and 13 Jan 15:00, then detail shows both targets after reload. | Assign, detail | Route and UI |
| AC78 | BR25 | Given a new assignment, when either target lacks a required date or time, then mark the missing input and save nothing. | Assign | Form and route |
| AC79 | BR26, BR27 | Given “Mulai sekarang”, when the admin saves at 09:02 with finish 17:00, then the start is 09:02 and status stays `new`. | Assign, detail | Service |
| AC80 | BR26 | Given a save at 09:00, when a scheduled start is 08:59 or 09:00, then reject it. A start at 09:01 permits a later finish. | Assign | Service |
| AC81 | BR26 | Given a start at 13:00, when finish is 12:59 or 13:00 that day, then reject the finish. Accept 13:01. | Assign | Form and route |
| AC82 | BR28 | Given an eight-hour default, when the admin schedules a nonproject at 13:00 on Monday 11 Jan, then suggest 21:00 that day. A project or a procurement ticket gets no suggestion. | Assign | Service and UI |
| AC83 | BR28 | Given a Friday 15 Jan 20:00 start and eight hours, when Monday is a holiday, then suggest Tuesday 19 Jan 04:00. | Assign | Service |
| AC84 | BR29 | Given assignment on 11 Jan and work planned for 12–13 Jan, when viewing only 11 Jan, then no bar appears. Both planned days show it. | Calendar | Calendar and UI |
| AC85 | BR27, BR35 | Given a 12 Jan planned start, when staff starts on 11 Jan, then the calendar starts on 11 Jan. Detail retains 12 Jan. | Detail, calendar | Work, calendar and UI |
| AC86 | BR30, BR32 | Given scheduled work, when the admin reassigns before work begins and changes the start, then history records both starts. Reassignment alone retains the start. | Reassign, history | Route and history |
| AC87 | BR30 | Given work already started, when the admin changes the start during reassignment, then reject the entire change. A permitted staff change alone succeeds. | Reassign | Route |
| AC88 | BR31 | Given manual finish 16:00, when the start moves to 17:00, then keep 16:00 and flag it. A late suggestion cannot overwrite it. | Schedule dialogs | UI |
| AC89 | BR31 | Given an automatic finish, when priority changes, then refresh the suggestion. If it fails, allow a valid manual finish. | Schedule dialogs | UI |
| AC90 | BR33 | Given targets 09:00 and 17:00 on 11 Jan, when the Requester answers after two hours, then only the finish shifts to 19:00. | Detail | Service |
| AC91 | BR34 | Given an older assignment on 11 Jan without a planned start, when viewing detail, then show “Belum ditetapkan”. Its scheduled bar starts on 11 Jan. | Detail, calendar | Calendar and UI |
| AC92 | BR32 | Given two admins editing one version, when both save different dates, then one schedule wins. Only the winning change enters history. | Schedule dialogs, history | Parallel service requests |

### Abuse cases

| Case | Attempt | Expected result | Verification |
|---|---|---|---|
| AB19 | A Requester with only own-ticket access submits valid targets. | Deny assignment. Keep both dates and history unchanged (BR32). | Route |
| AB20 | A stale form changes a start after the staff member starts work. | Refuse the stale version before changing any field (BR30, BR32). | Service |
| AB21 | A calendar viewer without ticket access opens a scheduled bar. | Keep S11 BR9–BR10 restrictions. Expose no extra detail or link (BR29). | Calendar and UI |

### Coverage

| Area | Status | Evidence |
|---|---|---|
| C1 Outcome | Clear | AC77, AC84 |
| C2 Access | Clear | S5 BR1, BR22, BR32 and S11 BR1, BR9 |
| C3 Scope | Clear | Q1–Q4. No new screens or list modes. |
| C4 Rules | Clear | BR25–BR35 and AC77–AC92 |
| C5 Lifecycle | Clear | BR30, BR34. Keep existing retention and history (S5 BR16, BR19). |
| C6 Transitions | Clear | BR27, BR30, BR35. No new transition. |
| C7 UX | Clear | Q4–Q9, AC78, AC88–AC89, AC91 |
| C8 Failures | Clear | AC80–AC81, AC87–AC89, AC92, AB19–AB21 |
| C9 Jobs | Clear | BR33. Existing late checks still use finish only. |
| C10 Privacy and audit | Clear | BR32, AB21. No new personal data. |
| C11 Impact | Clear | Assignment, ticket detail, history, suggestions and calendar. See codebase findings for the shared contract. |
| C12 Terminology | Clear | Q1–Q2, Q9. “Target Mulai” means the planned start. “Target Selesai” remains the resolution deadline. |
| C13 Completion | Clear | AC77–AC92 specify verification. |

### Clarifications for planned start and finish

#### Session 2026-12-18

| Question | User decision |
|---|---|
| Q1 Which tickets require a start? | Every new assignment, including projects. |
| Q2 Does it block early work? | No. Staff may start early. |
| Q3 What anchors suggestions? | Planned start. Projects stay manual. ARC 2026-12-18: `procurement` also stays manual, by ticket BR40 (PR #187). |
| Q4 Where do targets appear? | Assignment, ticket detail and the IT work calendar. |
| Q5 Which starts are valid? | Start now or schedule a future date and time. |
| Q6 When can the start change? | Only before staff starts work, including reassignment. |
| Q7 What happens to a manual finish? | Keep it and flag conflicts. |
| Q8 How do older assignments appear? | Show an unset start in detail. Keep the latest assignment day on scheduled bars. |
| Q9 What starts the bar after work begins? | Actual start. Keep the plan in detail. |
| Q10 (ARC design, user 2026-12-18) After an early start, may the finish move before the planned start? | Yes. After work begins, a finish change only needs to follow the save time. Before work begins, BR26 holds. |

## Multiple IT staff per ticket

**Status** — Ready, 2026-12-18 (user; SA Mikael). Designed by ARC, 2026-12-18 ([ADR 0025](../../../architecture/0025-ticket-helpers.md)). Implemented 2026-12-18 (plan `docs/plans/2026-12-18-ticket-multi-assignee.md`); QA pending. This change extends S5 BR4, BR5, BR12, BR16, S6 BR18, S9 BR2, S11 BR4 and BR11, and the S12 workload card.

Ready: 2026-12-18, user (Mikael, SA).

### Problem and impact

Some tickets need more than one IT Staff member, for example a project or a migration. Today a ticket has exactly one IT Staff member (`tickets.assignee_id`).
The IT Admin cannot record the helpers. Helpers cannot read or reply to the ticket, and their work does not show in the calendar or the workload card.
Outcome: the IT Admin assigns one PIC (penanggung jawab) and zero or more helpers (pendamping). The PIC keeps every work action. Helpers read and reply.
Success signal: a ticket with a PIC and two helpers shows in the queue, the calendar, and the workload of all three, and only the PIC can change its status.
Non-goals: no change to the Requester actions, the statuses, the target rules, or the permission keys. No shared ownership of status changes.

### Codebase findings

Paths refer to dev commit `e94a476`.

- `apps/api/prisma/schema.prisma` → `Ticket.assignee_id` (one person) and CHECK `tickets_assignment_complete` (assignee, priority, and target all set or all empty).
- One `TicketRowScope.assigned` flag serves the read, reply, and close families (`packages/shared/src/rbac/scope.ts:27–45`). The same "assignee" relation drives the detail link (`ticket/ticket-access.ts:11`) and every grant (`ticket.utils.ts:95–110`).
- Callers that pass `{ requester_id, assignee_id }` or filter `assignee_id`: the detail and the history read (`ticket.service.ts:354–369`, `:491–492`), the reply thread, the post, and the attachment link (`reply/reply.service.ts:61–72`, `:173–178`, `:220–224`, `:261–289`, `:363–367`), Antrean Saya (`work/work.service.ts:44–135`), the menu counter (`summary/summary.service.ts:45–46`), `open_tickets` (`department/person/person.service.ts:46–54`), the workload card (`dashboard/dashboard.service.ts:67–118`), the calendar (`it-calendar/it-calendar.service.ts`), notifications (`notification/notification.service.ts`, `jobs/target-missed.service.ts:10–41`), and the history names (`ticket.service.ts:467–519`).
- `remove` (delete a reply or file) is a Requester action only (`ticket.utils.ts:62`, `reply/reply.route.ts:36–51`).
- The web picks the IT view of the detail from the work actions (`apps/web/src/features/ticket/work/work-actions.ts:84–89`), so a viewer with both Requester and IT keys and no work action sees the Requester view.
- The notification link of `previous_assignee` opens Antrean Saya; the others open the ticket (`apps/web/src/features/ticket/notification/notification.labels.ts:78`).
- The first IT reply sets `first_responded_at` (`reply/reply.service.ts:317–330`).
- FRM-IT-03 §XIII defines one `tickets.assignee_id`. This change departs from the form by the user's decision (2026-12-18).
- Practice: ServiceNow keeps one "Assigned to" and an "Additional assignee list"; access and notifications for additional assignees are configured on top ([community thread](https://www.servicenow.com/community/itsm-forum/add-additional-assignee-to-incident-form/m-p/2375071), [SLA impact](https://www.servicenow.com/community/itsm-forum/additional-assignees-and-sla-impact-please-help/m-p/2917014)). [Likely] — community sources, no official page found. The PIC + helpers model follows this practice.

### Weak points

1. The relation "assigned" is reused for reading, replying, closing, and working. A helper must get the first two only. A shared change would give helpers the close and work actions (`scope.ts:32`, `ticket.utils.ts:110`).
2. "No limit" on helpers (Q14) has a natural bound: helpers come from the IT Staff list. The API caps the list at 100, the staff picker page (S22).
3. The calendar, workload, and open count change meaning: one ticket counts once for each assigned person. Totals across staff can exceed the ticket count. That is intended (Q12).
4. The departure from FRM-IT-03 §XIII needs a record for the FRM owner. This README is that record.

### Business rules

| ID | Rule | Source |
|---|---|---|
| BR36 | An assignment has exactly one PIC and zero or more helpers. The PIC is the existing IT Staff of the ticket. Helpers are holders of `ticketing:ticket:work`, distinct from the PIC and from each other. No business limit; the API accepts at most 100 helpers (the staff list page). | Q11, Q14, S5 BR5, S22 |
| BR37 | Only the PIC runs the five work actions: start, request info, resolve, close, and close without response. A helper never changes the status. | Q11, Q13 |
| BR38 | A helper reads the ticket detail, history, and thread, opens attachments, and replies as IT with files under the reply rules. A helper never deletes a reply. | Q11, S3, S6 |
| BR39 | The first IT reply, from the PIC or a helper, sets the first response. | Q16, S6 BR18 |
| BR40 | The IT Admin adds or removes helpers in Tugaskan, Alihkan, and Ubah Penugasan while the status is `new`, `in_progress`, or `waiting_requester`. | Q14, D5 |
| BR41 | Alihkan replaces the PIC. The old PIC leaves the ticket. A helper chosen as the new PIC leaves the helper list. | Q17, S5 BR12 |
| BR42 | Antrean Saya and its menu counter include the tickets where the person is a helper in the active tabs and history, with the label "Pendamping" and no work action. "Perlu Ditutup" and its count stay with the PIC. | Q15, BR37 |
| BR43 | A helper gets a notification when added to or removed from a ticket, except the actor and except a helper who becomes the PIC in the same save (that person gets the reassign notice). Lateness notifications stay with the PIC and the IT Admins. | Q18, S9 BR2 |
| BR44 | The ticket detail shows the PIC, marked, and the helpers to every reader, the Requester included. | Q19 |
| BR45 | The calendar shows one bar per ticket: the title, the PIC, and "+N" helpers. The summary lists the PIC and all helpers. The staff filter matches the PIC or a helper. | Q12, Q20, S11 BR4, BR11 |
| BR46 | The workload open count and the staff picker count a ticket for the PIC and for each helper. The workload late count and the late list stay with the PIC. A former IT Staff member who is still a helper on an open ticket shows in the workload, as a former PIC does. | Q12, Q21, S12 BR6, A16 |
| BR47 | Every change to the helpers records the old and new helpers in history, with the actor and the version rule. | S5 BR15, BR16 |

### Acceptance criteria

Use January 2027 and WIB. Staff: Budi, Andi, Citra, and Dewi hold the IT Staff key. Eko does not.

| ID | Rule | Example | Screen | Verification |
|---|---|---|---|---|
| AC93 | BR36 | Given a new ticket, when the admin assigns Budi as PIC and Andi and Citra as helpers, then detail shows Budi (PIC), Andi, and Citra after reload. | Assign, detail | Route and UI |
| AC94 | BR36 | Given an assignment, when the helpers include Eko, or the PIC, or Andi twice, then refuse it with 422 on `helper_ids` and save nothing. | Assign | Route |
| AC95 | BR37 | Given Budi PIC and Andi helper, when Andi opens detail, then no work button shows; when Budi selects Mulai Proses, the status becomes `in_progress`. | Detail | UI and route |
| AC96 | BR38 | Given Andi helper, when Andi opens the ticket, its thread, and an attachment, and replies with a file, then each succeeds and the reply saves as an IT reply. | Detail | Route |
| AC97 | BR39 | Given no IT reply yet, when helper Andi replies first, then the first response is the time of that reply. | Detail | Service |
| AC98 | BR40 | Given an `in_progress` ticket, when the admin removes Citra and adds Dewi in Ubah Penugasan, then the helpers are Andi and Dewi. On a `resolved` ticket the same request gives 409. | Ubah Penugasan | Route |
| AC99 | BR41 | Given Budi PIC and Andi helper, when the admin reassigns the PIC to Andi without a helper list, then Andi is PIC, Budi leaves, and the helper list is empty. Sending `helper_ids` with Andi gives 422. | Alihkan | Route and history |
| AC100 | BR42 | Given Andi helper on an `in_progress` ticket, and Budi PIC with Andi helper on a resolved ticket ready to close, then Andi's Antrean Saya shows the first with "Pendamping" and counts it, and the "Perlu Ditutup" tab of Andi does not list the second. | Antrean Saya | Route and UI |
| AC101 | BR43 | Given an assignment with helper Andi, then Andi gets one "ditambahkan" notification. When the admin removes Andi, Andi gets one "dilepas" notification that opens Antrean Saya. When Andi becomes PIC by Alihkan, Andi gets the reassign notice and no "dilepas". When the target passes, a helper gets no lateness notice. | Notifications | Service |
| AC102 | BR44 | Given Budi PIC and Andi helper, when the Requester opens detail, then it shows Budi as PIC and Andi as helper. | Detail | UI |
| AC103 | BR45 | Given Budi PIC and Andi, Citra helpers, when the calendar has no staff filter, then one bar shows the title, Budi, and "+2". With the filter Citra, the same bar shows. | Calendar | Calendar and UI |
| AC104 | BR46 | Given Budi PIC and Andi helper on one open late ticket, then the workload open count is one for Budi and one for Andi, the late count is one for Budi only, and the picker shows one open ticket for each. | Dashboard, assign | Service |
| AC105 | BR47 | Given helpers Andi and Citra, when the admin saves helpers Andi and Dewi, then history shows "Andi, Citra → Andi, Dewi", and a stale version saves nothing. | History | Route |
| AC106 | BR36, BR45 | Given Budi PIC and Andi, Citra helpers, when the admin opens Penugasan Tiket "Sudah Ditugaskan", then the row shows "Budi +2", and the Staf IT filter Citra lists it. | Penugasan Tiket | Route and UI |

### Abuse cases

| Case | Attempt | Expected result | Verification |
|---|---|---|---|
| AB22 | A helper calls start, request info, resolve, close, or close without response directly. | Refused (404 from the PIC scope, as for any other IT Staff). No status, history, or notification change (BR37). | Route |
| AB23 | An IT Staff member who is neither PIC nor helper reads, replies to, or opens an attachment of the ticket. | Refused as today (BR38, rbac BR5). | Route |
| AB24 | A request adds a person without the IT Staff key as a helper. | Refused before any write (BR36). | Route |
| AB25 | A helper is removed while their reply or attachment request waits on the ticket lock. | The request reads the helpers after the lock and is refused (BR38). | Parallel service requests |

### Coverage

| Area | Status | Evidence |
|---|---|---|
| C1 Outcome | Clear | Problem and impact; AC93 |
| C2 Access | Clear | BR37, BR38, BR44; AB22–AB25 |
| C3 Scope | Clear | Non-goals; Q11–Q21, D5 |
| C4 Rules | Clear | BR36–BR47, AC93–AC106 |
| C5 Lifecycle | Clear | BR40, BR41; A15 |
| C6 Transitions | Clear | BR37: no new transition |
| C7 UX | Clear | BR42, BR44, BR45, D5 |
| C8 Failures | Clear | AC94, AC98, AC99, AB22–AB25 |
| C9 Jobs | Clear | BR43: lateness job unchanged for helpers |
| C10 Privacy and audit | Clear | BR44 (names only), BR47 |
| C11 Impact | Clear | Codebase findings list every caller |
| C12 Terminology | Clear | "PIC" (penanggung jawab) and "Pendamping" (helper); the existing IT Staff of a ticket is the PIC |
| C13 Completion | Clear | AC93–AC106 name the verification |

### SOP decisions for helpers

Written by `ARC`, 2026-12-18.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Helper storage | Table `ticket_helpers`; the PIC stays `tickets.assignee_id` | D13, ADR 0025 | [data.md](data.md#multiple-it-staff-per-ticket) |
| Invariants | Service checks under the ticket row lock plus deferred constraint triggers: a helper needs a PIC and is never the PIC | D13, D14 | [data.md](data.md#multiple-it-staff-per-ticket) |
| Delete strategy | A removed helper is a hard delete; history keeps the record | D11, S17 | [data.md](data.md#multiple-it-staff-per-ticket) |
| Access | Relation `team` (PIC or helper) for read and reply; `assigned` (PIC) for work and close | S05, S01 | [flow.md](flow.md#multiple-it-staff-per-ticket) |
| Validator | Action `change_helpers` when `helper_ids` is sent | D12, ADR 0015 | [flow.md](flow.md#multiple-it-staff-per-ticket) |
| Input bound | `helper_ids` at most 100, unique after lowercase | S22, H02 | [api.md](api.md#multiple-it-staff-per-ticket) |
| Reads | One batched helper read per page; grouped counts with distinct (ticket, person) pairs | D09 | [flow.md](flow.md#multiple-it-staff-per-ticket) |
| Contract | Additive request field; strict answers ship with the web (L034) | H06 | [api.md](api.md#multiple-it-staff-per-ticket) |

### Clarifications for multiple IT staff

#### Session 2026-12-18

| Question | User decision |
|---|---|
| Q11 Roles of several staff? | One PIC marked by the IT Admin, plus helpers. |
| Q12 Calendar and workload? | Count the ticket for every assigned staff member. |
| Q13 Who runs work actions? | Only the PIC. Helpers read and reply. |
| Q14 Helper limit and timing? | No limit. Add or remove while the ticket is `new`, `in_progress`, or `waiting_requester`. |
| Q15 Antrean Saya for helpers? | Yes, with the label "Pendamping" and no work action; the counter includes it. |
| Q16 Helper reply as first response? | Yes, any IT reply. |
| Q17 Old PIC on reassign? | The old PIC leaves. A helper may become PIC and leaves the helper list. |
| Q18 Helper notifications? | Added and removed only. Lateness stays with the PIC and the IT Admins. |
| Q19 Requester sees helpers? | Yes, PIC marked plus helpers. |
| Q20 Calendar bar? | One bar per ticket naming the PIC and the helper count; the staff filter matches PIC or helper. |
| Q21 Dashboard? | Workload counts helpers; the late list stays under the PIC. |
| D5 Where to edit helpers without a PIC change? | In the dialog "Ubah Prioritas dan Target", renamed "Ubah Penugasan". Alihkan stays the PIC change and may set helpers. |
| Delivery | PR #192 merged first; this change is its own branch. |

| ID | ASSUMPTION (shown in the start bundle) | Basis |
|---|---|---|
| A15 | A reject keeps the helpers, as it keeps the PIC (S5 A9). | S5 A9 |
| A16 | A helper who loses the IT Staff key stays on open tickets until the IT Admin removes them, as a former PIC does. | S5, S11 `staff_id` rule, S12 BR6 |
| A17 | Assignments before this change have no helpers. No backfill. | Same as BR34 |
| A18 | (ARC, from DESIGN review r1) "Perlu Ditutup" and the workload late count stay with the PIC, because only the PIC closes (BR37) and the late list is the PIC's (Q21). | BR37, Q21 |
