# FRM-IT-03 Rev.01 input and QA case map

Purpose: this file is the input for FRM-IT-03 Rev.01 and the case map for QA.
Source: BE audit of 2026-12-17 at `main` commit `0ff5d71` (FRM text against code and module docs).
Status: draft for SA and company review.

FRM-IT-03 Rev.00 is still "Menunggu pengesahan". A change to a `K` rule needs the approval of the company in Rev.01. The user approved the changes below for the build (module README rows). The company has not approved them yet.

This file does not edit the FRM and does not replace a QA report (`docs/qa/`). Vocabulary: `docs/product-context.md`. The module docs hold the full rules.

## 1. Changed rules

Mark `K` is a company decision. Mark `R` is a recommendation. A dash means the FRM text has no mark. Each row lists the FRM text, the built rule, and the source.

| Area | FRM ref | Mark | FRM-IT-03 Rev.00 | Ticketing (built) | Decision source |
|---|---|---|---|---|---|
| Approval | §VI step 2; §VII T1, T2, T3, T16; status Menunggu persetujuan; §IV role Penyetuju; §VII "Aturan persetujuan" | `K`/`R` | Access and Project tickets need approval from the department head. | No approval. Every type ends in `new`. No role Penyetuju. No T2, T3, T16, and no status `pending_approval`. A department has no head and no backup approver. | User Q11. [department README](../modules/department/README.md#deviation-from-frm-it-03); [ticket README](../modules/ticket/README.md#deviation-from-frm-it-03) |
| Approval | §XVII create form: "Permintaan ini dikirim ke [nama penyetuju]" | `K`/`R` | The form names the approver. | No such text. The detail says that the IT team acts next (BR16). | [ticket README](../modules/ticket/README.md#deviation-from-frm-it-03) |
| Approval | §XXII test accounts K1, K2, P3 | - | K1 is the head of department Gudang. K2 is the backup approver. P3 is a Requester in a department without a head. | K1 is a plain Requester. K2 has no use (its cases are void). P3 is void. No account holds an approval role. | User Q11. [department README](../modules/department/README.md#deviation-from-frm-it-03) ("Also affected") |
| Ticket actions | §VII T4; §IV "Membatalkan sebelum dikerjakan" | `K` | The Requester cancels from Menunggu persetujuan and Baru ("Belum diproses"). | Cancel works only from `new` and only while the ticket has no assignee. After an assignment, the answer is 409. | User S2 Q8. [ticket README BR19](../modules/ticket/README.md#business-rules); [assignment README (BR17)](../modules/ticket/assignment/README.md#deviation-from-frm-it-03) |
| Ticket actions | §IV "Mengubah jenis dan kategori" | - | Only the IT Admin changes type and category. The Requester has no edit action. | The Requester edits title, description, type, and category of an own ticket while it is `new` and unassigned (BR28). The IT Admin keeps change type and change category. | User Q6. [ticket README](../modules/ticket/README.md#deviation-from-frm-it-03) |
| Ticket actions | §IV, §VII | - | No delete of a reply or an attachment. | The Requester removes an own reply or attachment while the ticket is open (BR25). | User S3 Q5. [reply README](../modules/ticket/reply/README.md#deviations) |
| Ticket actions | §IV matrix "Mulai proses, minta info, tandai selesai" | - | IT Admin: "Tidak". | An IT Admin who also holds the IT Staff key and is the assignee does the work actions on the own assigned tickets (BR4). | User Q2. [work README](../modules/ticket/work/README.md#deviation-from-frm-it-03) |
| Attachments | §XV Lampiran: "Content-Disposition: attachment" | `R` | Every download uses `Content-Disposition: attachment` through the API. | A presigned S3 link of about 5 minutes, made after the access check. PNG, JPG, and PDF open inline. TXT is `attachment` only. | User S3 Q4, Q4b. [reply README](../modules/ticket/reply/README.md#deviations); [ADR 0014](../architecture/0014-attachment-storage-and-delivery.md) |
| Closing | §VII T14, condition "Tidak ada" | - (§III "Penutupan" is `K`) | The IT closes a Selesai ticket at any time. | The close needs 5 working days after the resolve. Before that, 409 `GRACE_PERIOD_ACTIVE`. | User work Q1. [work README (BR21)](../modules/ticket/work/README.md#deviation-from-frm-it-03) |
| Closing | §XIII `closed_reason`; §XV T15 "Isi closed_at" | - | Columns `closed_reason` and `closed_at`. | The T15 reason is read by the Requester as `close_reason` in the detail. It lives in the `closed_no_response` history row. The column `closed_at` is not taken. | User Q6. [automation README](../modules/ticket/automation/README.md#deviation-from-frm-it-03); [ADR 0016](../architecture/0016-ticket-work-and-close.md) |
| Time and jobs | §XV jobs | `R` | Jobs run every 15 minutes. | Jobs run every 5 minutes (one interval with the target job). | User Q4. [automation README](../modules/ticket/automation/README.md#deviation-from-frm-it-03) |
| Time and jobs | §XV test clock | `R` | A test clock ("jam uji") for QA. | The test clock is the env value `TEST_CLOCK_AT`. QA sets it and restarts the API and the worker. `DEPLOYMENT_STAGE=production` refuses it at start. | User Q1, Q8, D1, D2. [automation README](../modules/ticket/automation/README.md#clarifications); [ADR 0021](../architecture/0021-ticket-waiting-automation.md) |
| Time and jobs | §IX "Prioritas turun otomatis" (four columns) | `R` | Ya, Ya, Ya over four columns with the Penyetuju. | The recipients are the Requester, the assigned IT Staff, and every IT Admin. | [automation README (A3)](../modules/ticket/automation/README.md#deviation-from-frm-it-03) |
| Time and jobs | §VIII rule 7; §IX "Pemohon membalas" | - | The IT Admin is notified when the Requester answers and the priority has dropped before. | The IT Admin is notified only if a drop happened in the wait that this answer ends. A drop in an earlier wait does not count. | User S10 Q5. [automation README (BR12)](../modules/ticket/automation/README.md#clarifications) |
| Time and jobs | §XVII holidays: "Tandai jika tahun berikutnya belum diisi" | - | The mark shows when the next year has no holiday. | The mark shows from 1 October. | User holiday Q4. [holiday README](../modules/holiday/README.md#clarifications) |
| Notifications | §IX approval rows and the column "Penyetuju" | `R` | Rows "Persetujuan dibutuhkan" and "Permintaan disetujui". | Void. | [notification README](../modules/notification/README.md#deviation-from-frm-it-03) |
| Notifications | §IX "Tiket masuk tanpa persetujuan" | `R` | The IT Admin is notified. | Every new ticket notifies every IT Admin. | [notification README](../modules/notification/README.md#deviation-from-frm-it-03) |
| Notifications | §IX "Tiket dibatalkan" | `R` | The IT Staff is notified if the ticket is assigned. | This case never happens. An assigned ticket cannot be cancelled. | [notification README](../modules/notification/README.md#deviation-from-frm-it-03) |
| Notifications | §XVII notification link "Persetujuan" | - | The link follows the recipient and can open Persetujuan. | No Persetujuan link. The old IT Staff of a reassign opens Antrean saya (BR16). | User Q6. [notification README](../modules/notification/README.md#deviation-from-frm-it-03) |
| Notifications | §XXV "Selama lonceng belum ada ... jumlah" | - | The menu counters show only until the bell exists. | The menu counters stay after the bell (S7 counters). | User Q7. [notification README](../modules/notification/README.md#deviation-from-frm-it-03) |
| Calendar | §XVIII filter "jenis permintaan" | - | Every user can filter by request type. | Only the IT Staff and the IT Admin. The server refuses the filter from a Requester. | User S11 Q3. [it-calendar README](../modules/it-calendar/README.md#deviation-from-frm-it-03) |
| Calendar | §X "Menunggu pemohon ... sampai hari ini jika target terlewati" | - | The bar ends today if the target has passed. | The bar ends on the stored target. S6 never marks a waiting ticket overdue, so the "today" end never applies to it. | User S11 Q6. [it-calendar README (BR5, AC11)](../modules/it-calendar/README.md#clarifications) |
| Calendar | §X "Dijadwalkan: Penugasan sampai target" | - | The bar starts at the assignment. | The bar starts on the day of the latest assignment (T6 or T8). | User S11 Q4. [it-calendar README (BR4)](../modules/it-calendar/README.md#clarifications) |
| Calendar | §X role "Penyetuju" in "Semua peran" | `K` | The Penyetuju opens the calendar. | The role does not exist. | [it-calendar README](../modules/it-calendar/README.md#deviation-from-frm-it-03) |
| Dashboard | §XVI "Persetujuan ... jumlah yang menunggu" | - | The menu shows an approval counter. | No approval counter. | [summary README](../modules/ticket/summary/README.md#deviation-from-frm-it-03) |
| Dashboard | §XIV `GET /api/dashboard` | - | One dashboard endpoint. | One read endpoint per card. | [summary README](../modules/ticket/summary/README.md#deviation-from-frm-it-03); [ADR 0020](../architecture/0020-dashboard-read-model-and-late-predicate.md) |
| Dashboard | §XVII Dasbor: "Pertahankan kartu yang ada, lalu tambahkan" | - | Keep the existing cards, then add the new ones. | S12 built the page with three cards. S7 adds the existing cards. Both are merged on `main`. | User S12 Q2. [dashboard README](../modules/ticket/dashboard/README.md#deviation-from-frm-it-03) |
| Session and identity | §XII session length | `R` | A session lasts 8 hours. | A session lasts 12 hours (`SSO_SESSION_MAX_AGE_SEC`). | User Q16. [department README](../modules/department/README.md#deviation-from-frm-it-03); [auth README BR6](../modules/auth/README.md) |
| Session and identity | §XII "Jika SSO tidak mengirim departemen, Admin IT mengisi departemen setiap pengguna di Pengaturan" | `R` | The IT Admin fills the department of each user. | Dropped. Access depends only on the permission keys. A person without a division has no department. The deviation table of the department module has no row for it (section 2 item 9). | User Q7. [department README Q7](../modules/department/README.md#clarifications) |
| Session and identity | §XIII `users.role` | - | A stored column with requester, it_staff, it_admin. | No stored role and no derived role. Authorization uses per-action and data-scope keys from ERP ([ADR 0023](../architecture/0023-per-action-permission-keys.md)). History: the keys `ticketing:role:requester`, `:it-staff`, `:it-admin` and their order were replaced by 0023 (2026-12-17). | User Q13; Rev.01 §2 row 6. [rbac README](../modules/rbac/README.md); [department README SOP decisions](../modules/department/README.md#sop-decisions); [ADR 0012](../architecture/0012-person-directory-and-roles.md); [product-context](../product-context.md) |
| Style | §XVI, §XIX style "SAP Fiori Morning Horizon, Source Sans 3", tokens `--sap*` | - | SAP Fiori style and its tokens. | Poppins, the Ticketing palette, and shadcn/ui. | [it-calendar README](../modules/it-calendar/README.md#deviation-from-frm-it-03); `AGENTS.md` → Frontend rules |

## 2. Pending decisions

The rows below were choices of the ARC position. The user decided each row on 2026-12-17, after sourced research (OWASP, ASVS 5.0, RFC 9700, Google AIP, Zendesk ticket metrics, and the ERP-FLAMBOYAN code).

| # | FRM ref | FRM-IT-03 | Built | Recorded in | Decision needed (keep / change) | Decision |
|---|---|---|---|---|---|---|
| 1 | §XIII `tickets` | Columns `assigned_at`, `started_at`, `closed_at`, `closed_reason`. | Not taken. Times and reasons live in `ticket_changes` history rows. | [assignment data](../modules/ticket/assignment/data.md); [work data](../modules/ticket/work/data.md); [ADR 0020](../architecture/0020-dashboard-read-model-and-late-predicate.md) | Keep the history rows, or add the columns. | Keep the history rows. Write `ticket_changes.created_at` with the business clock (amends ADR 0021 decision 4), so DB-03, the calendar bars, and PR-10 agree under the test clock. User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 2 | §XIII `ticket_attachments` | Columns `uploader_id` and `mime_type`. | Neither exists. The uploader comes from the reply sender or the Requester. A column `kind` replaces `mime_type`. | `apps/api/prisma/schema.prisma` (model `TicketAttachment`) | Keep, or add the columns. | Add `uploader_id` with a backfill. Keep `kind`. Files stay on S3 (ADR 0014). User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 3 | §XIII indexes | Index `(status, updated_at)` on tickets. | Not taken. No read uses it. | [dashboard data](../modules/ticket/dashboard/data.md) | Keep, or add the index. | Add the index only after `EXPLAIN` on the Admin list and the Staff history list shows a need. User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 4 | §XIV API | One `GET /api/tickets` with scope, `q`, `limit`. `PATCH` for admin changes. Paths without a prefix. | Three list endpoints under `/api/app/tickets`: base (Requester), `/assignments` (IT Admin), `/worklist` (IT Staff). Params `search` and `take`. An unknown param gives 422. Admin uses `/change-type` and `/change-priority`. Replies use `/replies`. Two close endpoints: `/close`, `/close-without-response`. | `apps/api/src/modules/application/ticket/ticket.route.ts`; `work/work.route.ts`; `reply/reply.route.ts` | Keep, or change the shape. | Keep (Google AIP-136, AIP-216; OWASP API5:2023). User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 5 | §XIV response format | `{success, data, error, meta}`. | `{status: "success", data}` and a flat error body (foundation convention). | `apps/api/src/lib/api.response.ts`; `apps/api/src/middleware/error.handler.ts` | Keep, or change the envelope. | Keep, the same as ERP-FLAMBOYAN. A change is a joint proposal with ERP later. User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 6 | §XIV categories | `GET` categories for "Semua". | `GET /api/app/tickets/categories` refuses the IT Staff (Requester and IT Admin only). | `ticket.route.ts` (comment above the route) | Keep, or open it to the IT Staff. | Change: all RBAC moves to per-action and data-scope keys in the ERP manifest, with ERP Jabatan presets equal to §IV (ADR 0007, 0011). The categories read follows. User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). Recorded in [rbac README](../modules/rbac/README.md) (BR13) and [ADR 0023](../architecture/0023-per-action-permission-keys.md). |
| 7 | §XV CSRF | A CSRF token on changes (KM-06). | No CSRF token. Bearer access token on `/api/app/*`. Refresh cookie `SameSite=Strict`, `Path=/api/auth`. Origin guard on refresh and logout (off in development and test). | `apps/api/src/modules/auth/auth.shared.ts`; `apps/api/src/middleware/origin.ts` | Keep, or add a token. | Keep, no token. Fix the fail-open `NODE_ENV` default first. User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 8 | §XII login error (LG-07) | A message "ERP tidak dapat dihubungi" with a retry button; case LG-07 expects a 503. | Login is a browser navigation. An ERP outage redirects to `/auth/sso-error?reason=provider_error`. No JSON 503. | `apps/api/src/modules/auth/sso/sso.controller.ts` | Keep, or change. | Keep the redirect. Change the page label to "ERP tidak dapat dihubungi". User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |
| 9 | §XII department fill | The IT Admin fills the department of each user. | Dropped by user Q7, but the department deviation table has no row for it. | [department README](../modules/department/README.md#clarifications) | Record the missing row (the user decision of Q7 stays). | Recorded in the department deviation table (Q7 stays). User, 2026-12-17, [plan](../plans/2026-12-17-frm-rev01-decisions.md). |

## 3. QA case map

### 3.1 Status legend

| Status | Meaning |
|---|---|
| `as written` | The FRM expected result holds in Ticketing. |
| `changed` | The expected result differs. The column "Expected result in Ticketing" gives it. |
| `void` | The rule is removed. Do not run the case. |
| `test clock` | The case needs `TEST_CLOCK_AT` (section 3.3). |
| `FE` | The screen part waits for the web app. `apps/web` has no ticket, bell, calendar, dashboard, or settings feature yet. |

A case can have two values, for example `changed, test clock`. Status `FE` alone means only the screen part exists. A note can name a BE fact. In a row with `as written, FE`, test the BE part now and the screen part later. The column W/L is the mark of FRM §XXIII (W = must pass before release, L = continued). The column Release follows FRM §XXV.

### 3.2 Test accounts

1. K1 and K2 have no special role. K1 is a plain Requester. No department head and no approval exist.
2. P3 is void with the approval step.
3. Use fake data. Keep passwords where the ERP admin says (FRM §XXII).

### 3.3 Test clock operating notes

1. Set `TEST_CLOCK_AT` to the target instant, for example `2027-01-15T10:00+07:00`.
2. Restart the API and the worker together. A restart resets the clock to `TEST_CLOCK_AT`.
3. Jobs run every 5 real minutes. After a restart, wait up to 5 minutes for a job result.
4. The clock moves business time only. It does not move session time.
5. `DEPLOYMENT_STAGE=production` refuses a set `TEST_CLOCK_AT` at start.
6. The DB cases and the KL cases read the test clock after `bugfix/frm-audit-gaps` (C1). After `bugfix/rev01-followups`, new history rows use the test clock too (automation BR25). Set `TEST_CLOCK_AT` later than the newest stored data, or start from fresh test data.

### 3.4 Known gaps

The audit found ten code gaps. `bugfix/frm-audit-gaps` fixes C1 to C3. `bugfix/sso-error-429-erp-label` fixes C8. `bugfix/ticket-history-clock-uploader` fixes C4. `bugfix/rev01-gaps-c5-c10` fixes C5, C7, C9, and C10. C6 moves to the RBAC plan (`docs/plans/2026-12-17-rbac-per-action-keys.md`). The case table names the gaps that touch a case.

| Gap | Level | Description |
|---|---|---|
| C1 | Sedang | Fixed on `bugfix/frm-audit-gaps`: the S7 summary, the S12 dashboard, and the S11 calendar read the test clock (automation AC36). The history part is fixed on `bugfix/rev01-followups`: new `ticket_changes` rows take the business clock (automation BR25, ADR 0021 amendment 2026-12-17). Rows written before keep the real clock. |
| C2 | Sedang | Fixed on `bugfix/frm-audit-gaps`: the extension must be `.pdf`, `.jpg`, `.jpeg`, `.png`, or `.txt` and must match the content (reply BR13, AC67; user decision 2026-12-17). |
| C3 | Sedang | Fixed on `bugfix/frm-audit-gaps`: the request log shows `code`, `state`, and `session_state` of a query as `[REDACTED]` (auth BR10, AC6). |
| C4 | Rendah | Fixed on `bugfix/ticket-history-clock-uploader`: after resolve, reopen, request info, and close without response, `solution` is null. The service shows a solution only while the ticket holds a time of resolve (work BR16, AC39). |
| C5 | Rendah | Fixed on `bugfix/rev01-gaps-c5-c10`: `GET /api/app/me` field `division` holds the department display name, with the slug as fallback (department BR23, AC33). |
| C6 | Rendah | Fixed on `feature/rbac-per-action-keys` (rbac BR9, 2026-12-17). History: the department and person routes used `requirePerm` without `requireRole`, so an `is_system` account with the Requester key passed. Now no guard reads a role: the routes use `department:read`, `department:manage`, and `person:read`. |
| C7 | Rendah | Fixed on `bugfix/rev01-gaps-c5-c10`: a `priority_dropped` item carries `priority`, the new level. Migration `notification_drop_priority` (notification BR23, AC41). |
| C8 | Rendah | A 429 on `/sso/login` or `/sso/callback` returned JSON to a browser navigation, and no route test covered the login 429. Fixed on `bugfix/sso-error-429-erp-label`: both routes redirect to `/auth/sso-error` with no `reason` and keep `Retry-After`; route tests cover the login, the callback, the block TTL, and the back-channel JSON 429 (auth BR12). |
| C9 | Rendah | Fixed on `bugfix/rev01-gaps-c5-c10` (user decision 2026-12-17): after an IT Admin reclassify, the Requester edit keeps title and description only. A new type or category answers 409 `TYPE_CATEGORY_LOCKED`; the detail has `type_category_locked` (ticket BR33, AC64, AC65). |
| C10 | Rendah | Fixed on `bugfix/rev01-gaps-c5-c10`: one late predicate, `target_at < now` for a status in `TICKET_LATE_STATUSES`; equal to now is not late. Only the target job used `<=`; it now uses `<` (automation BR26, AC38). |

C5, C6, C8, C9, and C10 touch no case of §XXIII. Their source is the audit file `frm-gap-audit.md` (outside the repo).

### 3.5 Cases per group

#### Login and permission (LG)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| LG-01 | W | V1 | as written, FE | - | BE: role `requester`, home Tiket saya. Menu is FE. Kalender IT menu shows in V2. |
| LG-02 | W | V1 | as written | - | IT Staff cannot create: 403 because the IT Staff preset holds no `ticket:create` (rbac; history: `requireRole`, replaced 2026-12-17). A person who holds both presets can create (rbac BR7). |
| LG-03 | W | V1 | as written, FE | - | Menu is FE. |
| LG-04 | W | V1 | changed, FE | GET /api/app/me answers 200 with no `role` field (removed by rbac). A person with no key gets 403 on every route. | The Akses ditolak page is FE (wired in the `(application)` shell by rbac). |
| LG-05 | L | V1 | as written | - | `return_to` is kept through the login. |
| LG-06 | L | V1 | as written | - | 401 on an ended session. |
| LG-07 | W | V1 | changed, FE | The browser goes to `/auth/sso-error?reason=provider_error`. No JSON 503. | Login is a navigation. Section 2 item 8 (decided: keep). The page reads "ERP tidak dapat dihubungi" after the label fix. The retry button is FE. |
| LG-08 | W | V1 | as written | - | - |
| LG-09 | W | V1 | FE | - | No BE part. |
| LG-10 | L | V1 | as written, FE | - | The login page and its message are FE. |

#### Basic ticket (TK)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| TK-01 | W | V1 | as written | - | Strict schema: a `priority` field gives 422. The ticket shows in the IT Admin assignment list. |
| TK-02 | W | V1 | as written | - | 422 per field. |
| TK-03 | L | V1 | as written | - | Title 120, description 4000. |
| TK-04 | W | V1 | as written | - | Download uses a presigned link (section 1, Attachments). |
| TK-05 | W | V1 | as written | - | C2 fixed: a fake extension and a text file under another extension are refused. |
| TK-06 | L | V1 | FE | - | - |
| TK-07 | L | V1 | as written, FE | - | BE: server paging. List UI is FE. |
| TK-08 | W | V1 | changed | Cancel works only while the status is `new` and the ticket has no assignee. Status becomes Dibatalkan. | T4. |
| TK-09 | W | V1 | as written | - | 409. The same 409 applies after an assignment. |
| TK-10 | L | V1 | as written, FE | - | BE gives priority `null`. The label "Belum ditetapkan" is FE. |
| TK-11 | L | V1 | FE | - | - |

#### Approval (PS)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| PS-01 | W | V1 | changed | Status Baru. Every IT Admin gets a bell item `ticket_created`. No K1. | Bell is V2. |
| PS-02 | W | V1 | changed | Same as PS-01. | - |
| PS-03 | W | V1 | void | - | No approval step (Q11). |
| PS-04 | W | V1 | void | - | No approval step (Q11). |
| PS-05 | W | V1 | void | - | No approval step (Q11). |
| PS-06 | W | V1 | void | - | No approval step (Q11). |
| PS-07 | L | V1 | void | - | No approval step (Q11). |
| PS-08 | W | V1 | changed | Type change keeps status Baru. History row `reclassified`. Allowed only while `new` and unassigned. | No T16. |
| PS-09 | L | V1 | as written | - | 409 for an assigned ticket. |
| PS-10 | W | V1 | void | - | No approval step (Q11). |
| PS-11 | L | V1 | void | - | Covered by TK-08. |

#### Assignment, priority, and target (TG)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| TG-01 | W | V1 | as written | - | T6. |
| TG-02 | W | V1 | as written | - | 422 per field. DB CHECK `tickets_assignment_complete`. |
| TG-03 | W | V1 | as written | - | 422 on `target_at`. |
| TG-04 | L | V1 | as written | - | Mon 10:00 gives Mon 18:00, Tue 10:00, Wed 10:00. Fri 10:00 gives Fri 18:00, Mon 10:00, Mon 10:00. Project gives no proposal. Holidays are skipped. |
| TG-05 | W | V1 | as written, FE | - | No claim endpoint. The worklist shows only assigned tickets. |
| TG-06 | W | V1 | as written | - | The old IT Staff gets 404 afterwards. History row `reassigned`. |
| TG-07 | W | V1 | as written | - | 409 `STALE_VERSION`. |
| TG-08 | W | V1 | as written | - | The Requester sees the reason. |
| TG-09 | L | V1 | as written | - | History row `reprioritized`. |
| TG-10 | L | V1 | as written | - | S3 shows after the first login with the IT Staff key. |

#### Work (PR)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| PR-01 | W | V1 | as written | - | - |
| PR-02 | W | V1 | as written | - | Sender name and stored sender role. |
| PR-03 | W | V1 | as written | - | 422 first, then T9. |
| PR-04 | W | V1 | as written | - | T10. The target shifts. |
| PR-05 | W | V1 | as written | - | - |
| PR-06 | W | V1 | as written | - | Presigned link. |
| PR-07 | L | V1 | as written | - | - |
| PR-08 | W | V1 | as written, test clock | - | Fine for list, detail, dashboard, and calendar (C1 fixed). Test clock status is inferred: TG-03 refuses a past target. |
| PR-09 | L | V1 | as written, test clock | - | Test clock status is inferred (see PR-08). |
| PR-10 | W | V1 | as written | - | History actor `null` means the system ("Sistem" label is FE). New history rows use the test clock after `bugfix/rev01-followups` (BR25); older rows keep the real clock. |

#### 5-working-day rule (HK)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| HK-01 | W | V2 | as written, test clock | - | - |
| HK-02 | W | V2 | as written, test clock | - | History actor `null` ("Sistem" label is FE). |
| HK-03 | W | V2 | as written, test clock | - | A jump from 18 Jan straight to 25 Jan skips the 22 Jan reminder (automation assumption A1, [Guessing]). HK-03 does not check it. |
| HK-04 | W | V2 | as written, test clock | - | - |
| HK-05 | W | V2 | as written, test clock | - | - |
| HK-06 | L | V2 | as written, test clock | - | Saturday start: the drop is Fri 22 Jan 10:00. |
| HK-07 | W | V1 | as written, test clock | - | V1 case. |
| HK-08 | L | V2 | as written, test clock | - | - |
| HK-09 | L | V2 | changed, test clock | Priority does not rise. The IT Admin is notified only because a drop happened in this wait (true here). | Section 1, Time and jobs. Q5. |
| HK-10 | W | V2 | as written, test clock | - | - |
| HK-11 | L | V2 | as written, test clock | - | - |
| HK-12 | L | V2 | as written, test clock | - | Answer is 409. FRM §XIV maps "target sudah lewat" to 422, but a target change while waiting is a transition error. |
| HK-13 | W | V2 | as written, test clock | - | 409 `RESPONSE_WAIT_ACTIVE`. The disabled button is FE. |

#### Closing (TP)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| TP-01 | W | V1 | changed, test clock | Close works only 5 working days after the resolve. Before that, 409 `GRACE_PERIOD_ACTIVE`. | T14. Q1. |
| TP-02 | W | V1 | changed, test clock | Same rule for the IT Admin. | T14. Q1. |
| TP-03 | W | V1 | as written | - | 404. |
| TP-04 | W | V2 | as written, test clock | - | V2 case. |
| TP-05 | W | V1 | as written | - | The assigned IT Staff and every IT Admin are notified. Bell is V2: check the notification part in V2 (FRM §XXV). |
| TP-06 | W | V1 | as written | - | 409. |
| TP-07 | L | V1 | FE | - | BE: `allowed_actions` is empty. |

#### Notifications (NT)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| NT-01 | W | V2 | changed | Approval rows and the Penyetuju column are void. New ticket: every IT Admin. Priority drop: Requester, assigned IT Staff, every IT Admin. Reply: IT Admin only if the ticket is unassigned or a drop happened in this wait. | Section 1, Notifications. |
| NT-02 | L | V2 | as written | - | - |
| NT-03 | L | V2 | as written | - | Mark all seen with `up_to_id`. Mark one read. Item of another user gives 404. |
| NT-04 | W | V2 | FE | - | BE gives `audience` per item. No Persetujuan link. |
| NT-05 | L | V2 | FE | - | - |

#### Calendar (KL)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| KL-01 | W | V2 | as written | - | C1 fixed: reads the test clock. |
| KL-02 | W | V2 | changed | Waiting bar ends at the stored target (S6 never marks a waiting ticket overdue). Dijadwalkan bar starts at the latest assignment. | Section 1, Calendar. C1 fixed: reads the test clock. |
| KL-03 | W | V2 | as written | - | C1 fixed: reads the test clock. |
| KL-04 | W | V2 | as written | - | The API also sends assignee id, department slug, and `can_open`. Low risk. C1 fixed: reads the test clock. |
| KL-05 | W | V2 | as written, FE | - | `can_open` is false. C1 fixed: reads the test clock. |
| KL-06 | L | V2 | as written | - | C1 fixed: reads the test clock. |
| KL-07 | L | V2 | FE | - | C1 fixed: reads the test clock. |
| KL-08 | L | V2 | FE | - | C1 fixed: reads the test clock. |

#### Dashboard (DB)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| DB-01 | W | V1 | as written | - | Run with `TEST_CLOCK_AT` empty. |
| DB-02 | W | V1 | as written | - | Formula from user answer S7 Q4. Reads the test clock (C1 fixed). |
| DB-03 | L | V2 | as written | - | Reads the test clock (C1 fixed). The assignment time comes from history rows; new rows use the test clock after `bugfix/rev01-followups` (BR25). |
| DB-04 | W | V1 | as written | - | 403. |

#### Settings (PG)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| PG-01 | W | V1 | as written | - | - |
| PG-02 | W | V1 | void | - | No department head. Settings > Departemen sets only the display name. |
| PG-03 | W | V2 | as written, test clock | - | - |
| PG-04 | L | V2 | as written | - | - |

#### Security (KM)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| KM-01 | W | V1 | as written | - | 404 for the ticket and the attachment link. |
| KM-02 | W | V1 | as written | - | 403. |
| KM-03 | W | V1 | void | - | No approval step. |
| KM-04 | W | V1 | as written, FE | - | The API stores plain text. Rendering is FE. |
| KM-05 | W | V1 | as written | - | 401. Exceptions: `/health`, SSO protocol routes, back-channel logout, integration API. |
| KM-06 | L | V1 | changed | No CSRF token exists. The change is not refused for a missing token. Defense: bearer token, refresh cookie SameSite=Strict, origin guard. | Section 2 item 7 (decided: keep, no token). |
| KM-07 | W | V1 | as written | - | 409. |
| KM-08 | W | V1 | changed | GET /api/app/tickets?scope=all answers 422 (unknown parameter). GET /api/app/tickets/assignments answers 403 for a Requester. No data leaks. | Section 2 item 4. |

#### Display and accessibility (TM)

| Case | W/L | Release | Status | Expected result in Ticketing | Note |
|---|---|---|---|---|---|
| TM-01 | W | V1 | FE | - | - |
| TM-02 | W | V1 | FE | - | - |
| TM-03 | L | V1 | FE | - | - |
| TM-04 | L | V1 | FE | - | - |
| TM-05 | L | V1 | FE | - | No "Pelapor" in the UI. |


### 3.6 Totals per release

Release V1 holds LG, TK, PS, TG, PR, HK-07, TP except TP-04, DB-01, DB-02, DB-04, PG-01, PG-02, KM, and TM. Release V2 holds the rest (FRM §XXV). Nine V1 cases are void: PS-03 to PS-07, PS-10, PS-11, PG-02, and KM-03. Seven of them are W and two are L. No V2 case is void.

| Release | FRM total | FRM W | FRM L | Void total | Void W | Void L | After total | After W | After L |
|---|---|---|---|---|---|---|---|---|---|
| V1 | 77 | 56 | 21 | 9 | 7 | 2 | 68 | 49 | 19 |
| V2 | 29 | 16 | 13 | 0 | 0 | 0 | 29 | 16 | 13 |
| Total | 106 | 72 | 34 | 9 | 7 | 2 | 97 | 65 | 32 |

Arithmetic check:

1. V1 in the FRM: 56 W + 21 L = 77. V2 in the FRM: 16 W + 13 L = 29. Total: 72 W + 34 L = 106.
2. Void: 7 W (PS-03, PS-04, PS-05, PS-06, PS-10, PG-02, KM-03) and 2 L (PS-07, PS-11).
3. V1 after: 49 W + 19 L = 68. V2 after: 16 W + 13 L = 29. Total after: 65 W + 32 L = 97.
4. The FRM §XXV figures (77 and 56, 29 and 16) match the marks of §XXIII. Cases that have status `changed` or `FE` stay in the count.

## 4. Open questions of FRM §XXVI 13 to 16

| No | FRM-IT-03 | Answer in the repo | Source |
|---|---|---|---|
| 13 | Does the ERP SSO send the department? | Yes, as `erp_division`. One department per division slug, created at the first login. The IT Admin sets the display name. A person without a division has no department. | PRD D2 (`prd/README.md`); [department README Q1, Q7](../modules/department/README.md#clarifications) |
| 14 | Is Saturday a working day? | No. Saturday and Sunday are not working days. The FRM calls this "Usulan"; the repo treats it as decided. | [assignment README BR9, Q3](../modules/ticket/assignment/README.md) |
| 15 | Web technology and attachment storage | Bun, Hono, Prisma, and PostgreSQL for the API. TanStack Start for the web. A private S3-type bucket for attachments. ADR 0014 decides the S3-type storage. PRD D8 (the bucket) is still listed without "decided" in `prd/README.md`. | [ADR 0001](../architecture/0001-stack.md); [ADR 0014](../architecture/0014-attachment-storage-and-delivery.md); `prd/README.md` D8 |
| 16 | Release dates of V1 and V2, and the FRM-IT-02 revision | Still open. The owner is the company. D11: the repo has one `main` branch, so a V1 deploy holds every merged V2 slice. | PRD D11 (`prd/README.md`) |

## 5. Next steps

1. The SA takes sections 1 and 2 to the company for Rev.01.
2. The user decided section 2 on 2026-12-17. Follow-up branches:
   - Done on `bugfix/rev01-followups`: the `NODE_ENV` fail-open default (item 7, auth BR11), the LG-07 label (item 8), the business clock for new `ticket_changes` rows (item 1, automation BR25, ADR 0021 amendment), `uploader_id` (item 2, reply BR31), and the index `(status, updated_at)`, added after a measurement (item 3, `docs/modules/ticket/data.md`).
   - `feature/rbac-per-action-keys` (Full, before the FE): RBAC through per-action keys in the ERP manifest (item 6). It replaces ADR 0012 decision 6. Discovery, design, and plan are on `main` ([plan](../plans/2026-12-17-rbac-per-action-keys.md)); the code is the next feature.
   - ERP-FLAMBOYAN: report the same `NODE_ENV` default (item 7). Propose the envelope change jointly (item 5).
3. QA uses section 3 as the case map for its reports in `docs/qa/`. The QA sign-off of `bugfix/rev01-followups` and `bugfix/rev01-gaps-c5-c10` is open; both merged with a user override recorded on the PR. The QA re-test of Q1 to Q3 of the `frm-audit-gaps` report is open too.
4. Every code gap of section 3.4 has an owner. C1 to C3: `bugfix/frm-audit-gaps`. C4: `bugfix/ticket-history-clock-uploader`. C5, C7, C9, C10: `bugfix/rev01-gaps-c5-c10`. C8: `bugfix/sso-error-429-erp-label`. C6: the RBAC plan.
5. Done: the module status lines and the gap rows were updated on `bugfix/ticket-history-clock-uploader` and `bugfix/rev01-gaps-c5-c10`.
