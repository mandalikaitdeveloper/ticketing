# Ticket assignment — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/ticket/`, `packages/shared/src/lib/boundary.ts`, `packages/shared/src/enums.ts`) and the route files in `apps/api/src/modules/application/ticket/`. This file lists endpoints, permissions, and error cases. It does not copy Zod fields. Error envelope and codes: `apps/api/docs/ERROR_HANDLING.md`. Rules: [README](README.md). Screens: [ui.md](ui.md). Flows: [flow.md](flow.md). Base endpoints of the Requester: [`../api.md`](../api.md) (slice S2).

Base paths: `/api/app/tickets` (the S2 prefix, the same route file) and `/api/app/target-defaults`. Boundary names are `snake_case` and dates are ISO 8601 UTC (`apps/api/docs/CONVENTIONS.md`). The ticket is named by its `number` in every path (L048). The route file mounts `/assignments`, `/categories`, and every static path before `/:number`.

## Gates

Each endpoint runs one per-action key guard (rbac, 2026-12-17, implemented; [rbac api.md](../../rbac/api.md) → Guard per route). The gate names of the table below are labels for these keys:

| Gate | Chain, in this order | Used by |
|---|---|---|
| IT Admin gate | `authenticate`, one key (`ticket:assign`, `ticket:read-all` for the queue, `ticket:reject`, `ticket:reclassify`, `target-default:read`, `target-default:manage`), `bodyLimit` (routes with a body), `validate(...)`, then the service. The service finds the person row by the session `sub` (403 when none exists) | every endpoint that the table below marks "IT Admin gate" |
| Ticket reader gate | `authenticate`, `requireAnyPerm(ticket:read-own, ticket:read-assigned, ticket:read-all)`, `validate(...)`, then the service. The service scopes by the union of the read keys (`ticketScope`): a ticket outside the scope answers 404 | the S2 reads that the IT side shares |
| Requester gate (S2) | `ticket:read-own` (list), `ticket:create`, `ticket:update-own`, `ticket:cancel-own` | `GET /tickets`, `POST /tickets`, `PATCH /tickets/:number`, `POST /tickets/:number/cancel` |

A missing key answers 403 before any ticket lookup (AB1). A ticket outside the key scope answers 404 (rbac BR5). An `is_system` account passes non-actor keys (for example `ticket:assign`) and gets 403 on actor keys such as `ticket:create` (rbac BR8, AC68). `GET /api/app/persons` uses `person:read`. History: the S5 gates used `ticketing:role:it-admin` with `requireRole("it_admin")`; replaced by the keys above (rbac, 2026-12-17).

## Endpoints

| Method | Path | Purpose (consumer) | Gate | Success | Errors | ACs | Status |
|---|---|---|---|---|---|---|---|
| GET | `/api/app/tickets/assignments` | The IT Admin queue, paged, with two views (ui.md → queue: View tabs, Search, Status select, Jenis Permintaan select, Prioritas select, Staf IT select, Table toolbar, Pager) | IT Admin gate | 200 | 401, 403, 422 | AC1 to AC9, AC66 | planned |
| GET | `/api/app/tickets/assignees` | Eligible PIC and helpers with open ticket counts and optional hints for duplicate names, without directory access | `ticket:assign` | 200 | 401, 403 | AC15, AC16, AC70 | implemented |
| GET | `/api/app/tickets/:number` | One ticket with `allowed_actions` for the viewer. Changed: the IT Admin may read any ticket, and the answer gains `assignee` and `reject_reason` (ui.md → ticket detail: Page data) | ticket reader gate (was Requester gate) | 200 | 401, 403, 404, 422 | AC14, AC59, AC60, AC61, AC64 | planned (changed) |
| GET | `/api/app/tickets/:number/changes` | The history of a ticket, paged. Changed: the IT Admin reads any ticket, and the item types grow (ui.md → ticket detail: Riwayat section) | ticket reader gate (was Requester gate) | 200 | 401, 403, 404, 422 | AC51, AC53, AC63, AC69 | planned (changed) |
| GET | `/api/app/tickets/categories` | The active categories. Changed: every preset reads them (ui.md → change type dialog: Kategori) | `category:read` (rbac BR13) | 200 | 401, 403 | AC44, AC46 | planned (changed) |
| GET | `/api/app/tickets/:number/target-suggestion` | The proposed target for a priority (ui.md → assign dialog: Prioritas; reassign dialog: Prioritas; edit priority dialog: Prioritas) | IT Admin gate | 200 | 401, 403, 404, 422 | AC20 to AC26, AC28 | planned |
| POST | `/api/app/tickets/:number/assign` | Assign a `new` ticket with an IT Staff, a priority, and a target (T6) (ui.md → assign dialog: Tugaskan). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC10 to AC13, AC15 to AC19, AC22, AC47, AC50 to AC52, AC70 | planned |
| POST | `/api/app/tickets/:number/reassign` | Move an assigned ticket to another IT Staff (T8) (ui.md → reassign dialog: Alihkan). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC35 to AC39, AC48 | planned |
| POST | `/api/app/tickets/:number/reject` | Reject a `new` ticket with a reason (T5) (ui.md → reject dialog: Tolak Tiket). Writes the activity log `UPDATE` | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC30 to AC34, AC63, AC67, AC69 | planned |
| POST | `/api/app/tickets/:number/change-type` | Change the type and the category of a `new` ticket with no assignee (F-13) (ui.md → change type dialog: Simpan). Writes the activity log `UPDATE` when a value changed | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC44 to AC46 | planned |
| POST | `/api/app/tickets/:number/change-priority` | Change the priority, the target, or both of an assigned ticket (F-14) (ui.md → edit priority dialog: Simpan). Writes the activity log `UPDATE` when a value changed | IT Admin gate | 200 | 401, 403, 404, 409, 413, 422 | AC40 to AC43 | planned |
| GET | `/api/app/target-defaults` | The default hours per priority (ui.md → settings: Page data) | IT Admin gate | 200 | 401, 403 | AC27 | planned |
| PUT | `/api/app/target-defaults` | Replace the three default hours (ui.md → settings: Simpan). Writes the activity log `UPDATE`. 422 also for a broken order (BR24) | IT Admin gate | 200 | 401, 403, 413, 422 | AC28, AC29, AC72 to AC76 | planned |
| GET | `/api/app/persons` | The IT Staff options and the staff filter, with `it_staff=true&take=100`. Changed: each item gains `open_tickets` (ui.md → assign dialog: Staf IT; reassign dialog: Staf IT; queue: Staf IT select) | `person:read` (replaced `ticketing:role:it-admin`, rbac 2026-12-17) | 200 | 401, 403, 422 | AC15, AC16, AC70 | planned (changed, S1) |

`allowed_actions` lists `change_type` only when the status is `new` AND the ticket has no assignee (A3).

Not in S5: any endpoint that removes an assignee or deletes a ticket (BR19). The router answers 404 (AC62). Also not in S5: a reply (S3, S6), a start, resolve, or close action (S6), a counter (S7), a holiday (S8), and an endpoint for the IT Staff.

Why one endpoint for each action and no `PATCH /tickets/:number`: each action has its own validator row, its own history type, and its own required fields. The write stays on the ticket resource that owns the invariant (D12 to D14, S10). The queue and the proposal are reads for one screen each.

Why the detail is shared: the FRM says every actor uses the same screen (§XVII). One read with a viewer-aware `allowed_actions` keeps one answer shape and one web query. The reader gate and the service scope stop a person with only `ticketing:ticket:read-own` from reading another ticket (S05, AB1).

## Request and answer shapes (names only)

| Endpoint | Request | Answer |
|---|---|---|
| `GET /tickets/assignments` | query `view`, `search`, `status`, `type`, `priority`, `assignee_id`, `page`, `take` | `PaginatedResponse` (D10). An item names `number`, `title`, `status`, `type`, `priority`, `target_at`, `assignee` (`id`, `name`) or null, `requester` (`name`), `department` (`slug`, `display_name`) or null, `version`, `allowed_actions`, `created_at`, `updated_at` |
| `GET /tickets/:number` | param `number` | the S2 detail, plus `assignee` (`id`, `name`) or null, and `reject_reason` (text, or null unless the status is `rejected`). `allowed_actions` holds the actions of the viewer |
| `GET /tickets/:number/changes` | param `number`; query `page`, `take` | `PaginatedResponse`. The item shape of S2. The `before` and `after` values may hold `assignee` with `id` and the current `name` |
| `GET /tickets/:number/target-suggestion` | param `number`; query `priority` | `priority`, `hours`, and `suggested_at` (null for a `project` or `procurement` ticket) |
| `POST /tickets/:number/assign` | `assignee_id`, `priority`, `target_at`, `version` | the detail of the ticket |
| `POST /tickets/:number/reassign` | `assignee_id`, `version`; optional `priority`, `target_at` | the detail of the ticket |
| `POST /tickets/:number/reject` | `reason`, `version` | the detail of the ticket |
| `POST /tickets/:number/change-type` | `type`, `category_id`, `version` | the detail of the ticket |
| `POST /tickets/:number/change-priority` | optional `priority`, optional `target_at` (at least one), `version` | the detail of the ticket |
| `GET /target-defaults` | none | `high_hours`, `medium_hours`, `low_hours` |
| `PUT /target-defaults` | `high_hours`, `medium_hours`, `low_hours` (all three) | the same three values |
| `GET /tickets/assignees` | none | Up to 100 eligible workers. Each item contains `id`, `name`, `open_tickets` as PIC or helper, and an optional `staff_hint` to distinguish duplicate names. Used when the caller holds `ticket:assign` without `person:read`. The cap of 100 is a business rule: the IT team holds fewer than 100 people (user, 2026-12-21). |
| `GET /persons` | the S1 query | the S1 item plus `open_tickets` (whole number, 0 or more) |

- Every request schema is strict. A key that the schema does not name gives 422 (AB2). `version` is required on each ticket write (BR15). The S5 writes carry no `idempotency_key`: the version is the guard (flow.md → Idempotency).
- `target_at` in a request is a full timestamp with an offset or `Z`. A date without a time, or a time without an offset, gives 422 (BR7, AC19). The schema uses a new boundary helper `zDateTime` in `packages/shared/src/lib/boundary.ts`, because `zDate` accepts a date-only value and reads it as 00:00 UTC.
- `reason` is 1 to 1000 characters after trim (A4). `*_hours` is a whole number from 1 to 720 (A12).
- Every answer is a DTO mapped from rows (H04). It never names `sub`, a key flag, or a permission list. The person item names no more than S1 gave plus `open_tickets`.
- The authority fields are server values: the status, the version, the actor, and the times (S10). The target is a business input of the IT Admin. The server checks it and stores it. It never computes it (BR8).
- The shared schemas follow H01. The plan names the files and exports at the contract lock.

## List query (queue)

| Param | Values | Default |
|---|---|---|
| `view` | `unassigned` or `assigned` | `unassigned` |
| `search` | text, max 100 after trim. Matches the title (contains, case-insensitive) and the number. `TKT-12`, `tkt-12`, and `12` find number 12. `%`, `_`, and quotes are plain text | empty |
| `status` | one of the seven statuses. In the view `unassigned`, only `new`, `rejected`, and `cancelled` are valid (else 422) | `new` in `unassigned`, all in `assigned` |
| `type` | one of the four types | all |
| `priority` | `high`, `medium`, `low`. Valid only with the view `assigned` (else 422) | all |
| `assignee_id` | a person id. Valid only with the view `assigned` (else 422) | all |
| `page`, `take` | page ≥ 1; take 1 to 100 (`zQueryNumber`) | 1, 20 |

- A query schema is strict. An unknown parameter gives 422 (AC8).
- The view `unassigned` holds the tickets with no assignee. Its `status` defaults to `new`, and a given `status` replaces the default. So the default shows only `new` tickets (AC6), and the filter `cancelled` shows a cancelled ticket with no assignee (AC7, A6). The view `assigned` holds the tickets with an assignee, in any status (BR3).
- Fixed order, no `sortBy`. The view `unassigned`: `number` ascending, so the oldest ticket is first (A5). The view `assigned`: `updated_at` descending, then `number` descending. The option 2 of D3 puts open tickets first by `target_at` ascending, then the others by `updated_at` descending (D10 tie-break, D05 has no dynamic sort).
- The read has no scope other than the key scope (BR2). The department is never a condition.
- The search runs on all tickets. No trigram index exists in S5. The table is small for a service desk. `pg_trgm` is not in the baseline. The status and the assignee filter narrow most reads. The plan measures one `EXPLAIN` on a seeded table and decides (S22, D02; [data.md](data.md) → Data rules).

## Target proposal

| Item | Decision |
|---|---|
| Input | `priority` (required) and the ticket `number` |
| Calculation | The default hours of the priority from the table of defaults, added to the time of the request in calendar hours. A result on Saturday or Sunday in Asia/Jakarta moves to the next working day at the same time of day (BR8, BR9, `docs/architecture/0015-working-time-and-assignment-validator.md`) |
| `project` or `procurement` ticket | `suggested_at` is null (AC21; ticket BR40, AC71). The answer still names `hours` |
| State | The read needs the ticket to exist (404 otherwise). It ignores the status. The write endpoints check the status |
| Authority | The value is a proposal. The write endpoints store the target that the IT Admin sends and never recompute it (BR8) |

## Default hours

`PUT /target-defaults` replaces all three values in one transaction. The last write wins: two IT Admins who save at the same moment leave the value of the later commit. This is a setting of three numbers, and the activity log records each change with the actor (flow.md → Default hours). The change affects the next proposal only (BR10, AC28).

The request schema keeps the order `high_hours` ≤ `medium_hours` ≤ `low_hours` (BR24). Equal values pass. A broken order gives 422 `VALIDATION_ERROR` with one detail per broken pair, and no value changes (AC72 to AC74):

| Broken pair | Field of the detail | Message |
|---|---|---|
| `high_hours` > `medium_hours` | `high_hours` | "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang" |
| `medium_hours` > `low_hours` | `medium_hours` | "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah" |

The check runs after the range check of each field. A field with a range error gets no order message. A database that holds a broken order from a save before BR24 still reads and proposes from its stored values (A14, AC76). One valid save repairs it.

## Error codes

S5 adds no code. The codes of S2 apply ([`../api.md`](../api.md) → Error codes): 401, 403, 404 `TICKET_NOT_FOUND`, 409 `STALE_VERSION`, 409 `INVALID_STATUS_TRANSITION`, 413 `PAYLOAD_TOO_LARGE`, 422 `VALIDATION_ERROR`, and 429. Four rules fix their use in S5:

- A 404 means no ticket with this number for the IT Admin, and another person's ticket for the Requester (S05).
- `STALE_VERSION` wins over `INVALID_STATUS_TRANSITION` (flow.md → Order of checks).
- A field rule that fails after both checks gives 422 and names the field: `assignee_id`, `target_at`, or `category_id`. The same staff on a reassign is a 422 too.
- A body over 32 KiB on a POST or PUT of S5 gives 413 (S06).

## Rate limit

No S5 route skips the global limiter (S15, S2 BR31). The proposal read and the queue read use it too. A queue read costs one page of at most 100 rows (S22).

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-16 | Add 9 endpoints: queue, proposal, assign, reassign, reject, change-type, change-priority, and the two `target-defaults` routes. Add `zDateTime`, the request and answer schemas of those endpoints, and 5 values of `TICKET_CHANGE_TYPE` | no (additive) | planned (no plan yet) |
| 2026-12-16 | S2 reads `GET /tickets/:number`, `GET /tickets/:number/changes`, and `GET /tickets/categories` change their gate from the Requester gate to the ticket reader gate. A Requester sees no difference | no (a gate that admits one more key) | planned (no plan yet) |
| 2026-12-16 | S2 answer `ResponseTicketSchema` (`.strict()`) gains `assignee` and `reject_reason`. `TICKET_ACTIONS` gains `assign`, `reassign`, `reject`, `change_type`, `change_priority`, `change_target`. The edit and cancel rules gain the guard "no assignee" | no in effect: the S2 web casts the answer without a runtime parse, and no release exists before S7 (`docs/prd/README.md` → Delivery slices). Ships with the web change in the same slice (L034) | planned (no plan yet) |
| 2026-12-16 | `GET /api/app/persons`: owner is the S1 contract (`ARC`). The S1 `.strict()` answer `ResponsePersonSchema` gains the field `open_tickets` (A7) in the contract lock of S5. Additive | no in effect, for the same reason. The S1 web has no person list screen | planned (no plan yet) |
| 2026-12-17 | `RequestTargetDefaultSchema` refuses a broken order `high_hours` ≤ `medium_hours` ≤ `low_hours` (BR24). The field set does not change. A save that was 200 and breaks the order is now 422 | yes, in behavior only: a client that sent a broken order gets 422. The web form of S5 uses the shared schema and shows the message | [2026-12-17-target-default-order](../../../plans/2026-12-17-target-default-order.md) |

## Planned start and finish

Status: implemented (`docs/plans/2026-12-18-ticket-target-start.md`, branch `feature/ticket-target-start`, QA pending). Rules: [README → Planned start and finish](README.md#planned-start-and-finish). Decision record: [ADR 0024](../../../architecture/0024-ticket-planned-start.md). No new endpoint, gate, permission key, or error code.

| Method | Path | Change | ACs |
|---|---|---|---|
| GET | `/api/app/tickets/:number/target-suggestion` | Optional query `start_at` (full timestamp with offset). Without it the anchor is `now`. The answer echoes `start_at` (the anchor used) | AC82, AC83, AC89 |
| POST | `/api/app/tickets/:number/assign` | Required `start_mode`. `planned_start_at` is required with `scheduled` and refused with `now` | AC77–AC82, AC92, AB19 |
| POST | `/api/app/tickets/:number/reassign` | Optional `start_mode` and `planned_start_at`, with the same pairing. Absent means "keep the start" | AC86, AC87, AC92, AB20 |
| POST | `/api/app/tickets/:number/change-priority` | Optional `start_mode` and `planned_start_at`. The body needs at least one of priority, target, or start | AC86–AC89, AC92 |
| GET | `/api/app/tickets/:number` | The answer gains `planned_start_at` (ISO UTC or null). `allowed_actions` may hold `change_start` | AC77, AC85, AC91 |
| GET | `/api/app/tickets/assignments` | Each item gains `planned_start_at` (the reassign dialog reads it from the queue) | AC86 |
| GET | `/api/app/tickets/:number/changes` | The `before` and `after` values of `assigned`, `reassigned`, and `reprioritized` may hold `planned_start_at`. The shape stays a JSON object | AC86, AC92 |

### Start inputs

| Input | Values | Rule |
|---|---|---|
| `start_mode` | `now` or `scheduled` (shared constant `TICKET_START_MODE`, not a Prisma enum) | `now`: the server stores the `now` of the request. It never reads a client clock (S10) |
| `planned_start_at` | `zDateTime` | Only with `scheduled`. Missing with `scheduled`, or present with `now`, gives 422 on `planned_start_at`. Present without `start_mode` gives 422 on `start_mode` |

- A changed scheduled start must be later than `now` of the request: 422 on `planned_start_at` "Pilih waktu mulai setelah waktu sekarang." (AC80). A value equal to the stored one is no change and skips the check (BR30).
- While the ticket is `new`, the resulting finish must be later than the resulting start: 422 on `target_at` "Target selesai harus setelah target mulai." (AC81). After work begins, only BR7 applies (README → Q10).
- A request that carries a start on a ticket that left `new` gives 409 `INVALID_STATUS_TRANSITION` and changes nothing, also inside a reassign (AC87). A stale version gives 409 `STALE_VERSION` first (AB20).
- The proposal `start_at` may be any valid time, also a past one: the IT Admin may keep a past start (BR30). The holiday window starts at its Jakarta day.
- The proposal refuses an anchor with 422 on `start_at` ("Waktu mulai tidak valid") when the anchor plus 400 days passes 9999-12-31T23:59:59.999Z, for every type. Every answer value then has a 4-digit year (CODE review be r2).
- The activity log of `change-priority` names the changed part: "Ubah prioritas tiket TKT-<n>", "Ubah jadwal tiket TKT-<n>", or "Ubah prioritas dan jadwal tiket TKT-<n>".
- Postman: the collection has no ticket request yet (a gap since S2). This change adds none; a later docs task adds the ticket folder.

### Contract changes for planned start

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-18 | `RequestTicketAssignSchema` gains required `start_mode` and conditional `planned_start_at` | yes: the old body gives 422. The web form ships in the same branch (L034) | `docs/plans/2026-12-18-ticket-target-start.md` |
| 2026-12-18 | `RequestTicketReassignSchema` and `RequestTicketChangePrioritySchema` gain optional start inputs. The change-priority refine accepts a start alone | no (additive) | same |
| 2026-12-18 | `QueryTicketTargetSuggestionSchema` gains optional `start_at`. `ResponseTicketTargetSuggestionSchema` gains `start_at` | no in effect: the answer schemas are `.strict()`, so the backend and the web change in the same branch (L034) | same |
| 2026-12-18 | `ResponseTicketSchema` and the queue item gain `planned_start_at`. `TICKET_ACTIONS` gains `change_start`. New constant `TICKET_START_MODE` | no in effect: ships with the web change (L034). See the inventory below | same |

Inventory of the answers that gain `planned_start_at`: `ResponseTicketSchema` and its extensions `ResponseTicketCreateSchema` (`ticket.schema.ts`) and `ResponseTicketWorkResultSchema` (`work/work.schema.ts`), plus `ResponseTicketAssignmentItemSchema`. The worklist item and the list item do not change. The web casts these answers without a runtime parse (S5 contract row 2026-12-16), so an open tab with the old bundle still reads the new answers. `deploy.sh` migrates, builds, and reloads the API and the web in one run. One answer version is enough. The request change is not compatible: an open tab with the old bundle sends `POST /assign` without `start_mode` and gets 422. After the deploy, users reload open tabs before the next assignment. The release note of the deploy says so.

## Multiple IT staff per ticket

Status: implemented (`docs/plans/2026-12-18-ticket-multi-assignee.md`, branch `feature/ticket-multi-assignee`, QA pending). Rules: [README → Multiple IT staff per ticket](README.md#multiple-it-staff-per-ticket). Decision record: [ADR 0025](../../../architecture/0025-ticket-helpers.md). No new endpoint, permission key, or error code.

| Method | Path | Change | ACs |
|---|---|---|---|
| POST | `/api/app/tickets/:number/assign` | Optional `helper_ids` (default empty) | AC93, AC94, AB24 |
| POST | `/api/app/tickets/:number/reassign` | Optional `helper_ids`. Absent: keep the helpers minus the new PIC. Sent with the new PIC: 422 on `helper_ids`. The old PIC leaves (BR41) | AC99 |
| POST | `/api/app/tickets/:number/change-priority` | Optional `helper_ids` (replaces the list). The body needs one of priority, target, start, or helpers ("Isi prioritas, target, waktu mulai, atau pendamping"). The web dialog is "Ubah Penugasan" | AC98, AC105 |
| GET | `/api/app/tickets/:number` | Answer gains `helpers` (`id`, `name`, by name) and `viewer_relation` (`requester`, `pic`, `helper`, or `none`). `allowed_actions` may hold `change_helpers`; a helper gets `reply` and no work action | AC93, AC95, AC102 |
| GET | `/api/app/tickets/:number/changes` | Helper readers allowed (relation `team`). `before.helpers` and `after.helpers` show current names (one batched read) | AC105 |
| GET | `/api/app/tickets/:number/replies`; POST `/replies`; POST `/attachments/:attachment_id/links` | Helper allowed (read and reply families, relation `team`). The helper check runs after the ticket lock | AC96, AB23, AB25 |
| GET | `/api/app/tickets/assignments` | Item gains `helpers`. Filter `assignee_id` matches the PIC or a helper | AC106 |
| GET | `/api/app/tickets/worklist` | PIC or helper tickets in the active tabs and history; `to_close` stays PIC-only. Item gains `role` (`pic` or `helper`) | AC100 |
| GET | `/api/app/tickets/counters` | The worker counter counts PIC and helper tickets for `new` and `in_progress`; the "ready to close" part stays PIC-only | AC100 |
| GET | `/api/app/persons?it_staff=true` | `open_tickets` counts PIC and helper tickets (distinct pairs) | AC104 |
| GET | `/api/app/it-calendar/entries` | Entry gains `helpers` (`id`, `name`). `staff_id` matches the PIC or a helper | AC103 |
| GET | `/api/app/tickets/dashboard/workload` | `open_count` counts PIC and helper tickets; `late_count` stays PIC-only. A former IT Staff helper on an open ticket appears with `is_it_staff: false` | AC104 |
| GET | `/api/app/tickets/dashboard/late` | Unchanged: the PIC | AC104 |
| POST | start, request-info, resolve, close, close-without-response | Unchanged: PIC scope; a helper gets 404 as any other IT Staff | AB22 |
| GET | `/api/app/notifications` | Two new types and one audience (below) | AC101 |

### Helper input

- `helper_ids`: an array of person ids (`z.guid()`), at most 100 (S22), unique after lowercase normalization. An empty array means no helper.
- Service rules under the row lock: each id holds `ticketing:ticket:work` (S5 BR5 predicate), and no id equals the resulting PIC. A failure gives 422 on `helper_ids` ("Pendamping tidak valid") and saves nothing (AC94, AB24).
- A request that carries `helper_ids` is checked as `change_helpers`, whether or not the list differs, as the other change actions are. Outside `new`, `in_progress`, `waiting_requester` it gives 409 `INVALID_STATUS_TRANSITION` (AC98).
- Activity log of `change-priority`: the subject names the changed parts, "prioritas", "jadwal", "pendamping", joined ("Ubah prioritas dan pendamping tiket TKT-<n>").

### Notifications

| Type | Audience | Recipient | Link | Dedupe key |
|---|---|---|---|---|
| `ticket_helper_added` | `helper` | each added helper, except the actor | `/ticket/<n>` | `ticket_helper_added:<n>:v<version>` |
| `ticket_helper_removed` | `helper` | each removed helper, except the actor and except the new PIC of the same save | Antrean Saya | `ticket_helper_removed:<n>:v<version>` |

`staff_id` is null for both types, so the CHECK `notifications_staff_by_type` holds unchanged. The key follows `notification.service.ts:94` and is unique per recipient (`@@unique([recipient_id, dedupe_key])`), so it fits `VARCHAR(64)`.

### Contract changes for helpers

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-18 | Requests of assign, reassign, change priority gain optional `helper_ids`; the change-priority refine and message include helpers | no (additive) | `docs/plans/2026-12-18-ticket-multi-assignee.md` |
| 2026-12-18 | `ResponseTicketSchema` (and its extensions `ResponseTicketCreateSchema`, `ResponseTicketWorkResultSchema`) gain `helpers` and `viewer_relation`; `ResponseTicketAssignmentItemSchema` and the calendar entry gain `helpers`; the worklist item gains `role`; `TICKET_ACTIONS` gains `change_helpers`; notification types `ticket_helper_added`, `ticket_helper_removed` and audience `helper` | no in effect: strict answers ship with the web change in the same branch (L034). The web casts answers without a runtime parse | same |
