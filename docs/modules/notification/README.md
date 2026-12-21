# Notification

Status: implemented (contract `4fea637`, [plan](../../plans/2026-12-16-ticket-notification.md); BE merged in PR #116, FE in PR #162 `52b6c74`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18). Files: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Decision record: [ADR 0018](../../architecture/0018-ticket-notification-write.md). Slice S9, milestone [`ticket-notification`](https://github.com/mandalikaitdeveloper/ticketing/milestone/9).
Owner modules: backend `apps/api/src/modules/application/ticket/notification/`, contract `packages/shared/src/ticket/notification/`, frontend `apps/web/src/features/ticket/notification/` and the top bar (ADR 0018 decision 1)
Base path: `/api/app/notifications` (FRM-IT-03 §XIV names `/api/notifications`)
Plans: [2026-12-16-ticket-notification](../../plans/2026-12-16-ticket-notification.md)
Slice: S9 of `docs/prd/README.md` → Delivery slices (issues #43 to #47)

Rule IDs in this file (BR, AC, AB, A, Q) belong to this folder. "S2 BR19" names a rule of `docs/modules/ticket/README.md`. "S3" is `docs/modules/ticket/reply/README.md`. "S5" is `docs/modules/ticket/assignment/README.md`. "S1" is `docs/modules/department/README.md`. The IT Staff accounts of the FRM test data are "IT Staff S1" and "IT Staff S2", to tell them from the slices.

## Purpose

Every party of a ticket must learn about a new event without opening a menu. Slice S9 gives each person a bell (Lonceng) in the web app. The bell shows a count of new notifications and a panel with the latest ones. Each item opens the ticket in the menu of the recipient.

## Problem and impact

- **Problem.** The FRM mockup notifies only the Requester, and only on a status change. A new ticket, an assignment, and a reply go unseen (FRM-IT-03 §XI no. 3). Until S9, a person must open each list to find work (S7 counters, F-22).
- **Who has it.** The IT Admin does not see a new ticket. The IT Staff does not see an assignment or a reply. The Requester does not see a reply, a request for information, or the result.
- **Outcome.**
  1. Each event of FRM-IT-03 §IX (adapted, BR1) writes a notification for each listed recipient, in the transaction of the event.
  2. A person sees a bell with the count of unseen notifications. The count rises within 60 seconds of a new event.
  3. The panel shows the 20 latest notifications. A click opens the ticket under the menu entry that the keys of the recipient give.
  4. A scheduled job notifies the assigned IT Staff and every IT Admin when a target time passes.
- **Success signal.** QA cases NT-01 to NT-05 of FRM-IT-03 §XXIII pass for the S9 events. KM-04 passes for the bell part. HK-10 passes for the target job (no double notification). The S10 events are tested in S10.
- **Non-goals.** Email, WhatsApp, or push notifications (FRM-IT-03 §XXV, §XXVI no. 4, `K`). The rules of the priority reminder, the automatic priority drop, and the close without response (S10: [automation](../ticket/automation/README.md), Q8). A full page of all notifications (Q4). Notification settings per person. A notification for an event outside the FRM table (Q2). Removal of the S7 menu counters (Q7). Organization isolation between deployments (open decision S09).
- **Affected modules and data.** New notification data. The write paths of every ticket event in S2, S3, S5, and S6 (one call in each locked transaction). A new BullMQ job for the target check, and one for the retention. The web topbar (bell and panel). The `@ticketing/shared` contract. The person directory of S1 is read only.

## Decided before S9 (binding, not asked again)

| Source | Decision |
|---|---|
| FRM-IT-03 §IX, §XXVI no. 4 (`K`) | The bell is the only notification channel. |
| SA draft BR-19; FRM-IT-03 §IX, NT-02 | The actor of an event never gets a notification of it. |
| S1 Q11; `docs/product-context.md` | No approval. The FRM rows "Persetujuan dibutuhkan" and "Permintaan disetujui" are void. "Tiket masuk tanpa persetujuan" is the event of every new ticket. |
| S5 BR17 | A Requester cancels only an unassigned `new` ticket. The FRM cell "IT Staff, jika sudah ditugaskan" of "Tiket dibatalkan" never applies. |
| S1 BR4, BR6, S5 Q4b | A person row exists after the first login. An `is_system` account has a row with the three key flags false. |
| S2 BR18 | Times are stored in UTC and shown in Asia/Jakarta. |
| ADR 0013 | Each ticket change runs in one locked transaction and writes one history row with a new version. |
| PRD → Delivery slices | S9 holds F-23. S9 builds in wave W5, after S2, S3, S5, and S6 (PRD → Build order, D11), so every V1 event exists when S9 is built. S10 depends on S9. |

## Codebase findings

CodeGraph: this worktree has no `.codegraph/`. The findings come from file reads of this worktree at `7ef1571` (S1, S2, S3, S5 contracts locked; no S1 to S6 backend code). [Certain]

### Exists

- `persons` holds `is_system` and `last_login_at`. The table `person_permissions` holds the keys of the last login (rbac BR10). They give the "every IT Admin" set (holders of `ticket:assign`) without a call to ERP. History: the three flags `holds_*_key` are replaced (rbac, 2026-12-17).
- `tickets` holds `assignee_id`, `status`, `target_at`, and `version`, with an index `(assignee_id, status)` (`apps/api/prisma/schema.prisma:242-276`).
- `ticket_changes` has a unique `(ticket_number, version)`. Each ticket event writes one row with a new version (`apps/api/prisma/schema.prisma:278-295`). An event is therefore unique per ticket and version.
- `TicketChangeType` holds `created`, `edited`, `cancelled`, `replied`, `reply_deleted`, `attachment_deleted`, `assigned`, `reassigned`, `rejected`, `reclassified`, `reprioritized` (`apps/api/prisma/schema.prisma:205-217`). S6 adds the work types.
- `requireAnyPerm(...keys)` passes when the person holds one of the keys, or is `is_system` (`apps/api/src/middleware/permission.ts:22-30`).
- The worker registers BullMQ workers and bootstraps two cleanup schedulers (`apps/api/src/worker.ts:35-54`). Queue names live in `QUEUES` (`apps/api/src/config/queue.ts`).
- The topbar holds the page title and the account menu. It has no bell (`apps/web/src/components/layout/topbar.tsx`).
- A global rate limiter covers every route: 100 requests per 15 seconds per identity in production (`apps/api/src/app.ts:78-90`). A poll every 60 seconds uses 1 of them per minute.

### Reuse

- The locked transaction of each ticket event (ADR 0013). The notification write joins that transaction.
- The version of the change row as the identity of an event, for the duplicate guard.
- `requirePerm(ticketing:notification:read)` for the bell routes (history: `requireAnyPerm` with the three role keys, replaced by rbac).
- `GetPagination` is not needed: the panel has a fixed size of 20 (Q4).
- The cleanup scheduler pattern of `apps/api/src/queues/activity-log.processor.ts` for the retention job.

### Affected

- Rule A02 forbids a service import across top-level features (`apps/api/src/test/arch/slices.arch.test.ts:7-38`). The ticket services must write a notification inside their own transaction. A separate top-level `notification` feature cannot be imported from them. ADR 0018 places the code in `ticket/notification/`. [Certain]
- The services of S2 (create, cancel), S3 (reply), and S5 (assign, reassign, reject) each get one call. The S6 services (start, ask info, reply, resolve, still broken, close) get one call too. S6 is in design in parallel, so its action names are those of FRM-IT-03 §VII until S6 locks its contract.
- The S7 menu counters stay (Q7).

### Not found

- Any notification table, route, schema, screen, or job.
- Any scheduled job on tickets. The target check is the first.
- An S6 design document. The S6 events are named by FRM-IT-03 transitions T7, T9, T10, T12, T13, T14.

### Practice

- Practice: a badge shows only the count of unread notifications, and it must not suggest new items after the person saw them all. Apple Human Interface Guidelines, Notifications, <https://developer.apple.com/design/human-interface-guidelines/notifications> (search result only, 2026-12-16). FRM NT-03 uses "seen" for the count and "read" for the item. [Likely]
- Practice: a large count shows as "99+". Oracle Retail docs, Notification Badge, <https://docs.oracle.com/en/industries/retail/retail-process-orchestration-monitoring/22.1.201.0/poamg/notify-badge.htm> (search result only, 2026-12-16). [Likely]
- Practice: TanStack Query 5 polls with `refetchInterval`. The poll pauses when the tab loses focus unless `refetchIntervalInBackground` is true. `refetchOnWindowFocus` refetches when the tab gets focus again. Source: <https://tanstack.com/query/v5/docs/framework/react/guides/polling> (search result only, 2026-12-16). This fits FRM §XIV: "setiap 60 detik dan saat tab kembali aktif". [Likely]
- Practice: the `visibilitychange` event fires when a tab is hidden or shown again. MDN, Page Visibility API, <https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API> (search result only, 2026-12-16). [Certain]
- Practice: write the message in the same local transaction as the business data, so the two never disagree (transactional outbox). Source: microservices.io, <https://microservices.io/patterns/data/transactional-outbox> (search result only, 2026-12-16). Here the notification row is the final record, so no relay is needed. FRM §XV says the same. [Likely]
- Practice: BullMQ 6 runs recurring work with `upsertJobScheduler(id, { every | pattern })`. A second call with the same id updates the scheduler. Source: <https://docs.bullmq.io/guide/job-schedulers> (search result only, 2026-12-16). ADR 0009 holds the BullMQ 6 decision. [Likely]
- Practice: check on each request that the caller owns the object. OWASP API Security Top 10 2023, API1, cited in S2. A notification id of another person gives 404. [Certain]
- Practice: keep personal data only as long as the purpose needs. UU 27/2022 Pasal 16 ayat (2) (secondary source, as in S1 and S2). It supports the 90-day retention (Q5). [Likely]

### Recommendation

1. Follow the FRM §IX table, adapted for the removed approval, with one recipient rule per event (BR1).
2. Write the notifications in the transaction of the event. Use the change version to stop a second write.
3. Show only own notifications. Count the unseen ones. Mark all seen when the panel opens, and one read on a click.
4. Add one scheduled job for the target check and one for the retention.
5. Keep S9 as one slice: 22 rules and about 45 examples, smaller than S5. [Likely]

### Weak points of the request

1. **S9 writes in the code of four other slices.** The bell needs a write in the transaction of each event (FRM §XV). The services of S2, S3, S5, and S6 each change. S9 builds in wave W5, after those slices (PRD → Build order, D11), so the code exists. A later change in those services can drop a notification silently. Each event needs a route-level test in S9. Evidence: FRM-IT-03 §XV; rule A02.
2. **S6 is not designed yet.** Seven of the 13 S9 events come from S6. S9 uses the FRM transition names. If S6 merges two actions or splits one, the S9 table changes. Evidence: `git worktree list` (S6 at `7ef1571`, no S6 docs).
3. **Every new ticket notifies every IT Admin.** The FRM row "Tiket masuk tanpa persetujuan" now covers all four types (S1 Q11). With 2 IT Admins and 30 tickets a day, that is 60 rows a day. This is small. [Likely]
4. **"Every IT Admin" is the set of the last login.** A person who loses the IT Admin key keeps the flag until the next login. Source: S1 BR4, BR22. That person can get notifications until then. The click then gives 403. Accepted by A3.
5. **The old IT Staff of a reassign may lose access.** FRM §IV gives the IT Staff "Tugasnya" only. Resolved by Q6: the link opens "Antrean saya".
6. **A title shows to a person who may not open the ticket.** The item shows the current title (Q9). The old IT Staff of a reassign sees it. The FRM calendar shows every title to every employee (§X, `K`), so the title is not secret. No new risk. [Likely]
7. **"Prioritas pernah turun" needs S10 data.** Resolved by Q8: S10 adds that branch.
8. **The FRM does not set the interval of the target job.** A1 (5 minutes) holds until the user changes it. The user did not answer it in round 3.

No conflict with `docs/product-context.md` found. The product context already names the bell as a V2 target domain.

## Deviation from FRM-IT-03

| FRM-IT-03 text | Mark | S9 rule |
|---|---|---|
| §IX rows "Persetujuan dibutuhkan", "Permintaan disetujui", the column "Penyetuju", and "Penyetuju, jika belum diputuskan" | `R` (the list is a recommendation) | Void. No approval exists (S1 Q11). |
| §IX "Tiket masuk tanpa persetujuan" → Admin IT | `R` | Every new ticket notifies every IT Admin (BR1 row 1). |
| §IX "Tiket dibatalkan" → "Staf, jika sudah ditugaskan" | `R` | Never applies: an assigned ticket cannot be cancelled (S5 BR17). |
| §XVII "Tautan mengikuti penerima: ... Persetujuan ..." | none | No Persetujuan link. The old IT Staff of a reassign opens "Antrean saya" (BR16, Q6). |
| §XXV "Selama lonceng belum ada, ... menampilkan jumlah" | none | The S7 counters stay after S9 (Q7). |

## Actors and permissions

The bell routes need the key `notification:read` (rbac, 2026-12-17; status: implemented). All three presets hold it. An `is_system` account passes it (non-actor key). The "IT Admin" recipients are the holders of `ticket:assign`; the assignable staff are the holders of `ticket:work` (rbac data.md → Holders of a key).

| Actor | Can | Key | Scope (S05) | Status |
|---|---|---|---|---|
| Holder of `notification:read` (any preset) | Read, see, and read-mark own notifications | `notification:read` | own notifications | implemented (rbac) |
| Holder of `ticket:assign` | Same, and receives the "every IT Admin" events (BR4) | `notification:read`, `ticket:assign` | own notifications | implemented (rbac) |
| `is_system` account without a key row | Opens the bell. Gets no IT Admin notification (Q3), so the panel is empty | none (bypass of non-actor keys) | own notifications | implemented (rbac) |
| Person without `notification:read` and without `is_system` | Nothing. 403 on every bell route | none | none | implemented (rbac) |
| Scheduled job (system) | Writes target and retention work. It is never a recipient | none | all tickets | implemented |

## Scope

In scope:
- The 13 events of S9 in the table of BR1 and their recipients. S10 adds events 14 to 16 to the same table.
- The bell: unseen count, panel of 20, mark all seen, mark one read, link per recipient.
- Polling every 60 seconds and on tab return.
- The target job and the retention job.

Out of scope: see Non-goals. S10 built the events 14 to 16 and its branch of event 8 ([automation](../ticket/automation/README.md) BR4, BR7, BR12, BR16).

## Business rules

Status `clear` means the user or a binding source decided it. `assumption (An)` rests on an ASSUMPTION row.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Each event in the table "Events and recipients" below writes one notification for each recipient listed for it. No other action writes a notification. | FRM-IT-03 §IX (`R`), NT-01, WB-12; user Q2 | service (recipient resolver) | clear |
| BR2 | The actor of an event never gets a notification of that event, also when the actor is in a recipient group. | FRM-IT-03 §IX, NT-02; SA BR-19 | recipient resolver | clear |
| BR3 | A person gets at most one notification per event, also when the person is in two recipient groups. | FRM-IT-03 NT-01 ("Setiap penerima ... mendapat notifikasi"); A2 | recipient resolver + DB constraint | assumption (A2) |
| BR4 | "Every IT Admin" means each person who holds `ticket:assign` at the last login (rbac BR10). An `is_system` account without that key is not in the set. A key holder who never logged in has no row and gets nothing. | user Q3; S1 BR4, BR6 | recipient resolver | clear |
| BR5 | The recipients are fixed when the event happens. A later change of keys or assignee never adds, moves, or removes a notification. One exception: the new assignee of a ticket that is already late gets "Target missed" (BR8). | FRM-IT-03 §XV (written in the event transaction); A3; user Q11 | service | assumption (A3) |
| BR6 | The notifications of an event are written in the transaction of the event. If the write fails, the whole action fails and nothing changes. | FRM-IT-03 §XV (`R`); ADR 0013 | service transaction | clear |
| BR7 | A repeat of the same event writes no second notification. A replay of an idempotent request, and a second run of a job, add nothing. | FRM-IT-03 §XV (`dedupe_key`), NF-07, HK-10 | DB constraint | clear |
| BR8 | Every 5 minutes a job finds each ticket with an assignee, the status `new` or `in_progress`, and a target time in the past. It notifies the assigned IT Staff and every IT Admin once for each target value. The IT Admins are fixed at the first run that writes "Target missed" for that target. A person who becomes an IT Admin later gets none for it. After a reassign with the same target, the new assignee gets one at the next run. A ticket in `waiting_requester` gets no target notification. | FRM-IT-03 §VIII, §IX, §XV; user Q1, Q11; A1 (interval) | job + DB constraint | assumption (A1); the fixed set of IT Admins is built (D1, `target-missed.service.ts`) |
| BR9 | When the target of a ticket changes and the new target passes too, the job notifies again for the new target. | FRM-IT-03 §XV ("satu notifikasi untuk setiap nilai target") | job | clear |
| BR10 | Each person who holds `notification:read`, and each `is_system` account, sees the bell in the top bar. A person without both gets 403 on the bell routes. | FRM-IT-03 §XIV ("Akses: Semua"); S1 BR3, BR14; rbac BR8 | guard + web | clear |
| BR11 | The bell shows the count of the person's notifications that are not yet seen. No count shows at 0. Above 99 it shows "99+". | FRM-IT-03 §XIV, NT-03; Apple HIG; Oracle badge | service + web | clear |
| BR12 | When the person opens the panel, every own notification becomes seen and the count goes to 0. An item stays unread until the person clicks it. | FRM-IT-03 §XIV (`POST .../seen`), NT-03 | service | clear |
| BR13 | A click on an item marks that item read and opens its link. A second click changes nothing. | FRM-IT-03 §XIV (`POST .../{id}/read`), NT-03 | service | clear |
| BR14 | The panel shows the 20 latest own notifications, newest first. It has no paging and no full page. | user Q4; FRM-IT-03 §XIV ("Daftar terbaru") | service | clear |
| BR15 | An item shows the event text with the ticket number, the current title of the ticket, and the time in Asia/Jakarta. A name in the text is the current name. The notification stores no title and no free text. | user Q9; FRM-IT-03 §XVII ("Setiap item menulis kejadiannya"); S1 A6; S2 BR18 | service + web | clear |
| BR16 | The link follows the recipient. The old IT Staff of a reassign opens "Antrean saya". Every other recipient opens the detail of the ticket, `/ticket/<number>`, under the menu entry that the keys of the person give. | FRM-IT-03 §XI no. 20, §XVII, NT-04; user Q6 | web | clear |
| BR17 | The web checks for new notifications every 60 seconds while the tab is visible, and at once when the tab becomes visible again. | FRM-IT-03 §XIV (`R`), NF-08, NT-05 | web | clear |
| BR18 | A person reads and marks only own notifications. The id of a notification of another person gives 404, the same answer as a missing one. | FRM-IT-03 NF-02; OWASP API1; rule S05 | service | clear |
| BR19 | Text in an item shows as text. A tag or a script never runs. | FRM-IT-03 NF-03, KM-04; S2 BR10 | web | clear |
| BR20 | A daily job deletes the notifications that are older than 90 days, seen or not. Nobody else deletes a notification. | user Q5; UU 27/2022 Pasal 16 ayat (2) | job | clear |
| BR21 | A notification of a ticket that the recipient can no longer open stays in the panel. Its click shows the standard 403 or 404 page of that ticket. | A3; S2 BR12, BR27 | web | assumption (A3) |
| BR22 | A reply of the Requester notifies the assigned IT Staff. When the ticket has no assignee, it notifies every IT Admin. When the answer ends a wait in which the priority dropped, it also notifies every IT Admin (S10 BR12). | FRM-IT-03 §IX; user Q8; S10 BR12 | recipient resolver | clear |
| BR23 | A `priority_dropped` item carries `priority`: the new level of the drop. The waiting job writes it with the row. The item can then say "turun menjadi Sedang". Every other type has `priority` null. An old row with no history keeps null and the web uses the fallback line. | Rev.01 gap C7 | job + service | implemented |

### Events and recipients

The FRM-IT-03 §IX table, adapted (see Deviation). "Every IT Admin" follows BR4. The actor is removed from each set (BR2). A set may be empty.

| # | Event | Trigger (slice) | Requester | Assigned IT Staff | Every IT Admin |
|---|---|---|---|---|---|
| 1 | Ticket created | T1 (S2) | – | – | yes |
| 2 | Ticket cancelled | T4 (S2) | – | – (never assigned, S5 BR17) | yes |
| 3 | Ticket rejected | T5 (S5) | yes | yes, if the ticket has an assignee | – |
| 4 | Ticket assigned | T6 (S5) | yes | yes (the new IT Staff) | – |
| 5 | Ticket reassigned | T8 (S5) | yes | yes, the old and the new IT Staff | – |
| 6 | Work started | T7 (S6) | yes | – | – |
| 7 | Information requested | T9 (S6) | yes | – | – |
| 8 | Requester replied | a reply of the Requester (S3), and T10 (S6) | – | yes | yes, if the ticket has no assignee, or if the priority dropped in the wait that the answer ends (BR22) |
| 9 | IT replied | a reply of the IT Staff or the IT Admin (S6) | yes | yes, if an IT Admin replied | – |
| 10 | Target missed | the job of BR8 (S9) | – | yes | yes |
| 11 | Ticket resolved | T12 (S6) | yes | – | – |
| 12 | Ticket reopened | T13 (S6) | – | yes | yes |
| 13 | Ticket closed | T14 (S6) | yes | yes, if an IT Admin closed | – |
| 14 | Priority reminder | the waiting job (S10 BR4) | yes | – | – |
| 15 | Priority dropped | T11, the waiting job (S10 BR7) | yes | yes | yes |
| 16 | Ticket closed without a response | T15 (S10 BR16) | yes | yes, if an IT Admin closed | – |

One action is one event. T9 is event 7 only, not also event 9. T10 is event 8 only. T12 and T13 are events 11 and 12 only (A4). T15 is event 16 only, not also event 13.

## Acceptance criteria

QA scope: black box AC1 to AC43, white box BR1 to BR23 (QA report in `docs/qa/`).

Persons: Rina and Dani are Requesters. A1 and A2 are IT Admins. S1 (name "Budi") and S2 are IT Staff. A3 holds `ticketing:ticket:assign` and `ticketing:ticket:work`. Z is `is_system` with no Ticketing key. Nia holds `ticketing:ticket:assign` and never logged in. Oki has no Ticketing key and is not `is_system`. All persons except Nia logged in once. Times are Asia/Jakarta (UTC+7). Rows that rest on an ASSUMPTION say so in the last column.

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| AC1 | BR1, BR4 | Given A1, A2, Z, and IT Staff S1, when Rina creates TKT-1, then A1 and A2 each get one notification "Ticket created". Rina, S1, Z, and Nia get none. | bell | route test (NT-01) |
| AC2 | BR1 | Given TKT-1 is `new` and unassigned, when Rina cancels it, then A1 and A2 each get one "Ticket cancelled". Rina gets none. | bell | route test (NT-01) |
| AC3 | BR1, BR2 | Given TKT-2 is assigned to IT Staff S1, when A1 rejects it, then Rina and S1 each get one "Ticket rejected". A1 and A2 get none. | bell | route test (NT-01, NT-02) |
| AC4 | BR1 | Given TKT-3 has no assignee, when A1 rejects it, then only Rina gets a notification. | bell | route test |
| AC5 | BR1 | Given TKT-4 is `new` and unassigned, when A1 assigns IT Staff S1, then Rina and S1 each get one "Ticket assigned". A2 gets none. | bell | route test (NT-01) |
| AC6 | BR1 | Given TKT-4 is assigned to S1, when A1 reassigns it to S2, then Rina, S1, and S2 each get one "Ticket reassigned". | bell | route test (NT-01) |
| AC7 | BR1 | Given TKT-4 is assigned to S2, when S2 starts the work (T7), then only Rina gets "Work started". | bell | route test (NT-01) |
| AC8 | BR1 | Given TKT-4 is `in_progress`, when S2 requests information (T9), then Rina gets exactly one notification, "Information requested", and no "IT replied". | bell | route test (A4) |
| AC9 | BR1, BR22 | Given TKT-4 is assigned to S2, when Rina replies, then S2 gets "Requester replied". A1 and A2 get none. | bell | route test (NT-01) |
| AC10 | BR22 | Given TKT-5 is `new` and unassigned, when Rina replies, then A1 and A2 each get "Requester replied". | bell | route test |
| AC11 | BR1 | Given TKT-4 is assigned to S2, when S2 replies, then only Rina gets "IT replied". When A1 replies, then Rina and S2 each get "IT replied". | bell | route test (NT-01) |
| AC12 | BR1 | Given TKT-4 is `in_progress`, when S2 resolves it (T12), then only Rina gets "Ticket resolved". | bell | route test |
| AC13 | BR1 | Given TKT-4 is `resolved`, when Rina says it is still broken (T13), then S2, A1, and A2 each get "Ticket reopened". | bell | route test |
| AC14 | BR1 | Given TKT-4 is `resolved`, when S2 closes it (T14), then only Rina gets "Ticket closed". Given TKT-6 is `resolved` and assigned to S2, when A1 closes it, then Rina and S2 get "Ticket closed". | bell | route test |
| AC15 | BR8 | Given TKT-7 is `in_progress`, assigned to S1, target Monday 11 Jan 2027 10:00, when the job runs at 10:05, then S1, A1, A2, and A3 each get one "Target missed" (4 rows; A3 holds the IT Admin key, see Persons). | bell | job test (frozen clock) |
| AC16 | BR7, BR8 | Given the run of AC15 is done, when the job runs again at 10:10, then no new notification exists. | - | job test (HK-10) |
| AC17 | BR8 | Given at 10:05 TKT-8 is `waiting_requester` with a target of 09:00, TKT-9 is `resolved` with a target of 09:00, and TKT-10 is `new` and unassigned, when the job runs, then none of them gets "Target missed". | - | job test |
| AC18 | BR8 | Given TKT-11 is `new`, assigned to S1, target 10:00, when the job runs at 10:05, then S1, A1, and A2 each get "Target missed". When it runs at 09:55 on the same day, then nobody gets one. | - | job test |
| AC19 | BR9 | Given AC15 happened, and A1 then moves the target of TKT-7 to 15:00, when the job runs at 15:05, then S1, A1, A2, and A3 each get a second "Target missed". | bell | job test |
| AC20 | BR2 | Given A3 holds the IT Admin key and the IT Staff key, when A3 assigns TKT-12 to A3, then Rina gets "Ticket assigned" and A3 gets none. | bell | route test (NT-02) |
| AC21 | BR3 | Given TKT-13 is `resolved` and assigned to A3, when Rina reopens it, then A3 gets exactly one "Ticket reopened". A1 and A2 get one each. | bell | route test (A2) |
| AC22 | BR4 | Given Z (`is_system`, no key) and Nia (never logged in), when Rina creates a ticket, then Z and Nia get nothing. | - | route test (Q3) |
| AC23 | BR5 | Given S1 got "Ticket assigned" for TKT-4, when A1 reassigns TKT-4 to S2, then the first notification of S1 stays. When ERP removes the IT Admin key of A2 and A2 logs in again, then the old notifications of A2 stay. | bell | service test (A3) |
| AC24 | BR6 | Given the notification write fails (forced), when A1 assigns TKT-4, then the answer is an error, TKT-4 keeps no assignee and its version, and no notification exists. | - | service test (forced failure) |
| AC25 | BR7 | Given Rina created TKT-14 with key K1, when she sends the same create request with K1 again, then A1 still has exactly one "Ticket created" for TKT-14. | - | service test (replay) |
| AC26 | BR7 | Given two runs of the target job start at the same moment, when both end, then each recipient has exactly one "Target missed" per ticket and target. | - | job test (parallel) |
| AC27 | BR10 | Given Rina, S1, A1, and Z, when each opens the bell, then each answer is 200. Z gets an empty list. When Oki calls a bell route, then 403. With no session, then 401. | bell | route test |
| AC28 | BR11 | Given A1 has 3 unseen notifications, then the bell shows 3. Given 0, then no number shows. Given 120, then the bell shows "99+". | bell | UI test + QA black box |
| AC29 | BR12 | Given A1 has 3 unseen notifications, when A1 opens the panel, then the count goes to 0 and the 3 items still show as unread. | notification panel | route test + QA black box (NT-03) |
| AC30 | BR12 | Given A1 opens the panel at 10:00, when a new event for A1 happens at 10:01, then the count shows 1 at the next check. | bell | service test |
| AC31 | BR13 | Given an unread item of TKT-4 for Rina, when she clicks it, then the item is read and `/ticket/4` opens. When the same item is marked read again, then the answer is 200 and nothing changes. | notification panel | route test + QA black box (NT-03) |
| AC32 | BR14 | Given A1 has 25 notifications, when A1 opens the panel, then the 20 newest show, newest first. The 5 oldest do not show. | notification panel | route test |
| AC33 | BR15 | Given A1 assigned TKT-4 "Printer lantai 2 mati" to S1 (name "Budi"), when Rina opens the panel, then the item shows "TKT-4 ditugaskan ke Budi", the title "Printer lantai 2 mati", and the time. When ERP renames S1 to "Budi S" and S1 logs in, then the item shows "Budi S". | notification panel | route test + QA black box |
| AC34 | BR15 | Given Rina edits the title of an unassigned TKT-15 after A1 got "Ticket created", when A1 opens the panel, then the item shows the new title. | notification panel | route test |
| AC35 | BR16 | Given the notifications of AC6, when Rina, S2, and A1 click their item, then each opens `/ticket/4`, under the menu entry that the keys of each person give: Tiket Saya, Antrean Saya, Penugasan Tiket. When S1 (the old IT Staff) clicks the item, then "Antrean saya" opens. | notification panel | QA black box (NT-04) |
| AC36 | BR17 | Given A1 has the tab open and visible, when Rina creates a ticket, then the count of A1 rises within 60 seconds. Given the tab of A1 was hidden, when A1 shows it again, then the check runs at once. | bell | QA black box (NT-05) + hook test |
| AC37 | BR18 | Given a notification of A1, when Rina marks it read by its id, then the answer is 404 and the item of A1 stays unread. An id that does not exist gives the same 404. When Rina marks all seen, then only her own items change. | - | route test (AB1) |
| AC38 | BR19 | Given Rina created TKT-16 with the title `<script>alert(1)</script>`, when A1 opens the panel, then the title shows as typed and no script runs. | notification panel | UI test + QA black box (KM-04) |
| AC39 | BR20 | Given a notification created 91 days ago and one created 89 days ago, when the retention job runs, then the first is gone and the second stays. | - | job test |
| AC40 | BR21 | Given A1 got "Ticket created" for TKT-17, and ERP then removes the IT Admin key of A1 and gives the Requester key, when A1 logs in again and clicks the item, then the standard 404 page of the ticket shows. | notification panel | QA black box (A3) |
| AC41 | BR23 | Given a ticket at priority `high` waits and the waiting job drops it twice, when the Requester reads the bell, then the first drop item has `priority` `medium` and the second has `low`. A `work_started` item has `priority` null. A reminder item has `priority` null. | bell | job test + service test |
| AC42 | BR5, BR8 | Given the run of AC15 is done and A1 then reassigns TKT-7 to S2 with the same target, when the job runs again, then S2 gets one "Target missed" and S1, A1, A2, and A3 get no new one. When A1 reassigns TKT-7 back to S1, then the next run writes nothing. | bell | job test (`target-missed.service.test.ts`) |
| AC43 | BR5, BR8 | Given the run of AC15 is done and a new person logs in for the first time with the IT Admin keys, when the job runs again, then that person gets no "Target missed" for the target of TKT-7. When TKT-7 gets a new target and that target passes, then that person gets one. | - | job test (`target-missed.service.test.ts`) |

## Abuse cases

Scoped data (own notifications) and a background job are in scope.

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Cross-person read | A person marks or lists a notification of another person by id | 404. No change to the other item | BR18 | route test | implemented |
| AB2 | Missing key | Oki (no key) calls a bell route | 403 | BR10 | route test | implemented |
| AB3 | Stored script | HTML or script in a ticket title shows in the panel | Shown as text | BR19 | UI test + QA black box | implemented |
| AB4 | Tampered body | The seen request carries a person id, a time, or a list of ids. The read request carries a body | 422 for an unknown field of the seen request. The read request has no body, and the server reads none. The server uses the session person and its own clock | BR12, BR13, BR18 | route test | implemented |
| AB5 | Duplicate job run | Two target job runs at once, or a retry after a crash | One notification per recipient, ticket, and target | BR7 | job test (parallel) | implemented |
| AB6 | Self-notify | The actor is also in a recipient group | The actor gets nothing | BR2 | route test | implemented |
| AB7 | Poll flood | A client polls far faster than every 60 seconds | The global limiter answers 429 above 100 requests in 15 seconds. No other quota | BR17 | existing limiter tests | implemented |
| AB8 | Notification flood | A Requester creates many tickets to fill the panels of the IT Admins | The global limiter caps the creates (S2 BR31). The panel keeps 20 items | BR14 | existing limiter tests | implemented |

## SOP decisions

Written by `ARC`, 2026-12-16. No design choice was left for the user. The answers Q1 to Q9 fix the screens. The rest are technical choices with a rule ID.

| Topic | Decision | Rule ID | Where |
|---|---|---|---|
| Code place | `ticket/notification/` inside the top-level feature `ticket`, so the ticket services call the writer | A02, A08 | ADR 0018 decision 1 |
| Write moment | In the locked transaction of each event, after the history row | D03, D14, FRM §XV | [flow.md](flow.md) → Event write |
| Recipients | One pure resolver; the actor removed; one row per person, audience order `requester`, `assignee`, `previous_assignee`, `it_admin` | BR1 to BR4, A2 | [flow.md](flow.md) → Recipient table |
| Duplicate guard | Unique `(recipient_id, dedupe_key)`, insert with `ON CONFLICT DO NOTHING` | D13, J03, S11 (no request key needed: the event version is the key) | [data.md](data.md) → `dedupe_key` |
| Stored text | None. The web renders the text; the read joins the current title and name | user Q9 | [data.md](data.md) → Normalization |
| Delete strategy | Hard delete by the retention job only, after 90 days | D11, user Q5 | [data.md](data.md) → Delete strategy |
| Permission | `requirePerm(ticketing:notification:read)`; scope by `recipient_id`; 404 for another person's id (history: `requireAnyPerm` of the three role keys) | S01, S05 | [api.md](api.md) → Gate |
| Seen race | `up_to_id` on the seen request | BR12 | [api.md](api.md) |
| Activity log | The seen and read handlers are exempt from R002, with a reason in the exempt list | S02, R002 | [api.md](api.md) → Activity log |
| Jobs | Two Job Schedulers with fixed ids and `tz` Asia/Jakarta, a `SET NX` lock each, one set-based statement each | J01, J03, J05, J07, J09 | [flow.md](flow.md) → Target job, Retention job |
| List size | Fixed 20, no paging. A deliberate exception to D10: the panel is a fixed-size read (user Q4) | D10 (exception), S22 | [api.md](api.md) |
| Index | `tickets (status, target_at)` for the target job | D02 | [data.md](data.md) |
| Contract compatibility | Additive only: new endpoints, schemas, and enums. No existing schema changes | H06 | [api.md](api.md) → Contract changes |

## Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | `Problem and impact`; FRM-IT-03 §IX, §XI no. 3; SA F-23 |
| C2 | Actors, permissions, scope | Clear | BR4, BR10, BR18; user Q3; S1 BR3, BR14 |
| C3 | Scope and non-goals | Clear | `Scope`, `Non-goals`; user Q2, Q4, Q7, Q8 |
| C4 | Rules and examples | Clear | BR1 to BR22 each have an example in AC1 to AC40. Open details are A1 to A4 |
| C5 | Data, lifecycle, delete strategy | Clear | 90 days, daily job (user Q5, BR20). No title stored (user Q9, BR15) |
| C6 | States and transitions | Clear | S9 adds no status. It reads T1, T4 to T10, T12 to T14 (BR1 table) |
| C7 | UX flow and list mode | Clear | Panel of 20, no full page (user Q4). Link per recipient (user Q6). Item content (user Q9). Screens come in `ui.md` |
| C8 | Edge, failure, and abuse cases | Clear | BR2, BR3, BR6, BR7, BR21; AB1 to AB8 |
| C9 | Integrations and background work | Clear | Target job (user Q1, A1 interval), retention job (user Q5). BullMQ, ADR 0003, 0009 |
| C10 | Non-functional, privacy, compliance | Clear | 60-second poll (FRM NF-08), retention 90 days (user Q5, UU 27/2022), no title copy (user Q9) |
| C11 | Impact on modules and the contract | Clear | `Codebase findings` → Affected; `Delta to module-level docs` |
| C12 | Terminology | Clear | Bell (Lonceng) is in `docs/product-context.md`. "Seen" and "read" follow FRM §XIV. "Antrean saya" is the S6 menu (FRM §XVI) |
| C13 | Completion signal | Clear | AC1 to AC40; NT-01 to NT-05, KM-04, HK-10 |

## Clarifications

### Session 2026-12-16

Round 1:

- Q1 (who builds the "Target terlewati" check) → A: S9, with a scheduled BullMQ job. (user) Applied to BR8, BR9, AC15 to AC19, AC26.
- Q2 (events outside the FRM table, such as a priority change or an edit) → A: only the FRM table. (user) Applied to BR1, Non-goals.
- Q3 (who is "Admin IT") → A: each holder of the IT Admin key at the last login. An `is_system` account without the key gets nothing. (user) Applied to BR4, AC1, AC22, Actors.
- Q4 (D10, list mode of the panel) → A: the 20 latest only. No full page. (user) Applied to BR14, AC32.

Round 2:

- Q5 (retention) → A: a daily job deletes notifications older than 90 days. (user) Applied to BR20, AC39.
- Q6 (link of the old IT Staff of a reassign) → A: "Antrean saya". (user) Applied to BR16, AC35.
- Q7 (the S7 menu counters after S9) → A: they stay. S9 does not touch S7. (user) Applied to Non-goals, Deviation.
- Q8 (the branch "prioritas pernah turun" of event 8) → A: S10 adds it, together with the reminder and priority-drop notifications. (user) Applied to BR22, Non-goals.

Round 3:

- Q9 (content of an item) → A: the event text with the number, the current title, and the time. The title is not stored. (user) Applied to BR15, AC33, AC34.
- Q10 (interval of the target job) → no answer. Applied as ASSUMPTION A1.

Round 4 (2026-12-17, user, SA Epheyy; after the docs-against-code check of `main` `b4140f0`):

- Q11 (who gets "Target missed" when the assignee or the IT Admins change after the target passed) → A: the new assignee gets one, because that person is now responsible. A new IT Admin gets none for an old target. (user) Applied to BR5, BR8, AC42, AC43.

ASSUMPTION rows (the start bundle shows them):

- A1: the target job runs every 5 minutes. A notification can arrive up to about 6 minutes after the target (5 minutes plus the 60-second poll). [Guessing] The FRM sets no interval.
- A2: a person in two recipient groups of one event gets one notification (BR3). The link follows the keys of the person (BR16).
- A3: the recipients are those at the time of the event. A notification never moves when keys or the assignee change later. Its click may then give 403 or 404 (BR5, BR21).
- A4: one action is one event. T9, T10, T12, and T13 carry text. Each writes only its own event, never also "IT replied" or "Requester replied".

## Delta to module-level docs

Parallel slices change these files at the same time. S9 writes none of them. The later ARC records step applies each row.

| File | Change |
|---|---|
| `docs/modules/README.md` | Add the row `notification` (planned, slice S9, link to `notification/`) |
| `docs/product-context.md` | Implementation status: move "bell" from the V2 target list when S9 is built. Vocabulary: add "Seen (Dilihat)" and "Read (Dibaca)" for the bell |
| `docs/modules/ticket/README.md` | Non-goals: link "Bell notifications (S9)" to `docs/modules/notification/` |
| `docs/modules/ticket/flow.md`, `assignment/flow.md`, `reply/flow.md` | Each event write path gets one step: write the notifications in the same transaction (BR6). Added by S9 design |
| `docs/modules/ticket/data.md`, `assignment/data.md` | The row "`notifications` not taken, S9" becomes a link to the S9 data file |
| `docs/architecture/README.md` | Add the row of ADR 0018 |

## Ready

Ready: 2026-12-16, user (Mikael, SA). The Definition of Ready holds.

SA hand-off (2026-12-16, Mikael): `ui.md` requirements written (Screen flow, Elements, Permission matrix, Event text). Self-review part A: pass. Every user answer Q1 to Q9 appears in the docs. No rule or term is invented: A1 to A4 are ASSUMPTION rows. Each AC is a test or a QA black-box case. Each screen has its flow entry, its Elements table, and a full permission matrix. Open question for `ARC`: the route of "Antrean Saya" comes from S6 (ui.md → Link per recipient). Next: ARC.

ARC self-review part B (2026-12-16, Mikael): pass. No new permission key. The delete strategy is decided (data.md). The contract is additive (api.md). Every Elements data name has a source in api.md. `SOP decisions` lists each choice with its rule ID.

## Open questions

None. Q10 is ASSUMPTION A1.
