# Ticket assignment — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Base screens of the Requester: [`../ui.md`](../ui.md) (slice S2). Feature code: `apps/web/src/features/ticket/` (provisional). Routes: `apps/web/src/app/(application)/ticket/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S5: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them (2026-12-16). Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S5 has two new screens (queue, settings) and five new dialogs (assign, reassign, reject, edit priority, change type). It also changes one S2 screen: the ticket detail. The S2 ticket list keeps its layout and shows the priority and the target that S5 fills.

The user answered the design choices D1 to D4 (README → Clarifications).

## Screen flow

> Since 2026-12-21 the home rule is in [dashboard `ui.md`](../../dashboard/ui.md#screen-flow) (plan `single-it-dashboard`). Admin IT lands on Dasbor IT and opens Penugasan Tiket from the menu. Penugasan Tiket stays the home page for `ticket:read-all` without dashboard access. Where the text below says otherwise about `/`, the greeting, or the entry "Dashboard", the dashboard docs win.

A person who holds `ticketing:ticket:read-all` (the IT Admin preset) enters through the menu entry "Penugasan Tiket". The home page `/` also leads there: after the login that person lands on `/ticket/assignment`. An `is_system` account passes the non-actor keys of these screens and uses the same entries (BR8). Without a ticket key, its home page is the greeting page (`docs/modules/navigation.md` → Home page). The IT Staff and the Requester have no entry and get 403 on a typed URL. The Requester keeps the S2 screens.

```mermaid
flowchart LR
  home["/ home of the IT Admin"] -->|"redirect"| queue["/ticket/assignment Penugasan Tiket"]
  menu["menu: Penugasan Tiket"] --> queue
  queue -->|"row"| detail["/ticket/$number Detail Tiket"]
  queue -->|"Tugaskan"| assign{{"Tugaskan Tiket TKT-n"}}
  queue -->|"Ubah Penugasan"| editAssignment{{"Ubah Penugasan TKT-n"}}
  queue -->|"row menu: Tolak Tiket"| reject{{"Tolak Tiket TKT-n?"}}
  detail -->|"Tugaskan"| assign
  detail -->|"Ubah Penugasan"| editAssignment
  detail -->|"Tolak Tiket"| reject
  detail -->|"Informasi Tiket → Ubah"| classify{{"Ubah Jenis dan Kategori"}}
  settingsmenu["menu: Pengaturan → Target Bawaan"] --> settings["/ticket/target-default Target Bawaan"]
```

Each dialog returns to the place that opened it after "Tugaskan", "Alihkan", "Tolak Tiket", or "Simpan". "Batal" closes a dialog and changes nothing. The queue removes a row that no longer matches its tab after an action (the list reloads). The Requester reaches the detail from "Tiket Saya" as in S2.

## Screens

Names in the first column are the `Screen` names of README → Acceptance criteria.

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| queue | `/ticket/assignment` (`app/(application)/ticket/assignment/index.tsx`) | The IT Admin finds tickets and decides who works on them | `ticketing:ticket:read-all` | Tugaskan, Ubah Penugasan, Tolak Tiket (same) | planned |
| ticket detail (S2 screen, changed) | `/ticket/$number` | The Requester reads an own ticket. The IT Admin reads any ticket and acts on it | the three read keys (`ticketing:ticket:read-own`, `ticketing:ticket:read-assigned`, `ticketing:ticket:read-all`; the union applies) | Ubah, Batalkan Tiket (Requester, S2). Tugaskan, Ubah Penugasan, Ubah Jenis dan Kategori, Tolak Tiket (the key of each action, see below) | planned |
| ticket list (S2 screen, no layout change) | `/ticket` | Shows the priority and the target that S5 sets | `ticketing:ticket:read-own` | Buat Tiket (same) | planned |
| assign dialog | on the queue and on `/ticket/$number` | Name the IT Staff, the priority, and the target of a `new` ticket | `ticketing:ticket:assign` | Tugaskan (same) | planned |
| reassign dialog | on the queue and on `/ticket/$number` | Move an assigned ticket to another IT Staff | `ticketing:ticket:assign` | Alihkan (same) | planned |
| reject dialog | on the queue and on `/ticket/$number` | Reject a `new` ticket with a reason | `ticketing:ticket:reject` | Tolak Tiket (same) | planned |
| edit assignment dialog | on the queue and on `/ticket/$number` | Edit the PIC, helpers, priority and schedule | `ticketing:ticket:assign` | Simpan or Alihkan (same) | implemented |
| change type dialog | on `/ticket/$number` | Change the request type and the category of a `new` ticket with no assignee | `ticketing:ticket:reclassify` | Simpan (same) | planned |
| settings | `/ticket/target-default` (`app/(application)/ticket/target-default.tsx`) | Set the default target hours per priority | `ticketing:target-default:read`; Simpan needs `ticketing:target-default:manage` | Simpan (same) | planned |

"IT Admin keys" means the key of the action: `ticketing:ticket:read-all` (queue), `ticketing:ticket:assign`, `ticketing:ticket:reject`, `ticketing:ticket:reclassify`, `ticketing:target-default:read`, `ticketing:target-default:manage`. An `is_system` account passes these non-actor keys (rbac BR8). No role exists (rbac BR1; history: replaced `ticketing:role:it-admin`, rbac 2026-12-17).

### Menu and home (BR1, D1)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Penugasan Tiket | a person who holds `ticketing:ticket:read-all`, including an `is_system` account (non-actor key) | `ticketing:ticket:read-all` | AC1, AC4 |
| Pengaturan → Target Bawaan (next to "Departemen" of S1) | the same | the same | AC27, AC29 |
| Home page `/` | the IT Admin goes to `/ticket/assignment` (FRM-IT-03 §XVI). The IT Staff goes to `/ticket/worklist` (S6 BR31). The Requester goes to `/ticket` (S2 D2) | session | AC1 |

A person without these keys sees none of these entries. The menu reads the key list from `GET /api/app/me`, as in S2 (no `role` field).

## Elements

For the planned five type labels in the queue filter, the queue rows and the change type dialog, see [ticket ui.md](../ui.md#software-request-types-and-categories).

### Queue `/ticket/assignment`

Floorplan: list report with two view tabs (DS-F02). Task: the IT Admin reads each new ticket and names the person who works on it, many times a day. The list has no primary action: nobody creates a ticket here. The list is paged (README A5, approved at Ready).

```wireframe
Sidebar @sidebar | Penugasan Tiket @primary
Belum Ditugaskan | Sudah Ditugaskan
Cari tiket | Status | Jenis Permintaan | Prioritas | Staf IT | Atur Ulang @muted
Tiket (n) | Muat ulang @muted
Table @table
< 1 2 3 > @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Penugasan Tiket" and "Tiket dari semua pemohon." | – | IT Admin | – |
| View tabs | `view`: "Belum Ditugaskan" (`unassigned`, the default) and "Sudah Ditugaskan" (`assigned`). The tabs show no count: counters come with S7 | switch → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` | IT Admin | AC5, AC6, AC9 |
| Search | `search` (typed text, 100 characters at most; matches the title and the number) | filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request) | IT Admin | AC5 |
| Status select | `status`. In "Belum Ditugaskan": Baru (the default, no empty option), Ditolak, Dibatalkan. In "Sudah Ditugaskan": the seven statuses, empty means all | filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request) | IT Admin | AC6, AC7 |
| Jenis Permintaan select | `type` (four types; empty means all) | filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request) | IT Admin | AC7 |
| Prioritas select | `priority` (Tinggi, Sedang, Rendah; empty means all). Only in "Sudah Ditugaskan" | filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request) | IT Admin | AC7 |
| Staf IT select | `assignee_id`: the IT Staff names, with the `email` added for a shared name as in the assign dialog (History: 2026-12-18, E2E report E2); empty means all. Only in "Sudah Ditugaskan" | options → `GET /api/app/persons?it_staff=true&take=100` for directory readers or `GET /api/app/tickets/assignees` for other assigners. Filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request as the list) | IT Admin | AC7 |
| Atur Ulang | – | clears `search`, `status`, `type`, `priority`, `assignee_id`; keeps the tab. Shows only while a filter differs from its default | IT Admin | AC7 |
| Table toolbar | count of tickets (`total`) | reload → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request as the list) | IT Admin | AC9 |
| Row: Tiket (first data column) | `number` as `TKT-<number>` in bold, `title` below it | row click → ticket detail | IT Admin | AC5, AC66 |
| Row: Pemohon | `requester` (`name`), `department` (`display_name`, or `slug` when no name is set, or "Tanpa departemen") | – | IT Admin | AC5, AC66 |
| Row: Status | `status` as a pill with text (the labels of the S2 list) | – | IT Admin | AC6, AC7 |
| Row: Jenis | `type` as a label (the labels of the S2 list) | – | IT Admin | AC7 |
| Row: Dibuat (only in "Belum Ditugaskan") | `created_at` in Asia/Jakarta, for example "16 Des 2026, 10.00". The order is oldest first | – | IT Admin | AC5, AC9 |
| Row: Prioritas, Staf IT, Target (only in "Sudah Ditugaskan") | `priority`, `assignee` (`name`), `target_at` in Asia/Jakarta | – | IT Admin | AC7 |
| Row: Diperbarui (only in "Sudah Ditugaskan") | `updated_at` in Asia/Jakarta. The order is the latest change first | – | IT Admin | AC7 |
| Row actions (last column) | Show "Tugaskan" or "Ubah Penugasan" directly when the permission and `allowed_actions` allow it. Keep rejection and closure in "Pilih aksi". Hide empty menus. | Each action opens its dialog | IT Admin | AC10, AC30, AC35 |
| Pager | `page`, `take`, `total` | → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (same request as the list) | IT Admin | AC9 |

The desktop table pins actions to the right by default. Below `lg`, each list item shows the ticket, status, requester, department, type and timestamp.
Assigned items also show staff, priority and target. Search stays visible beside "Filter". The filter dialog updates the URL immediately (superseded by [Fiori benchmark](#fiori-benchmark-2026-12-24): a bottom `Sheet` with "Terapkan").
Users without either permission can clear a shared staff filter without loading staff names.
In the compact "Sudah Ditugaskan" dialog, "Staf IT" follows "Status", before "Jenis permintaan" and "Prioritas".
Both compact views use labeled selects. "Belum Ditugaskan" shows only "Status" and "Jenis permintaan".
The priority choices in the assignment forms remain radio buttons.
Below the search row, badges show the active filter values in dialog order. They omit the search text and the default unassigned status.
If the selected staff member is missing from the options, the badge reads "Staf IT tidak tersedia".
"Lihat n tiket" closes the dialog (superseded: "Terapkan"). On phones, the filter and assignment dialogs use the full screen (the filter dialog is superseded by the bottom `Sheet` of [Fiori benchmark](#fiori-benchmark-2026-12-24)).
The fields scroll between the heading and the footer. If the form shrinks, it scrolls the focused time input into view.

The list never sorts by column (no `sortBy`). The text of a title and a requester name shows as typed, never as HTML (BR20). The "Staf IT" filter lists the persons of the IT Staff list. A person who lost the key is not in it, and a row still shows that person as the assignee.

### Ticket detail `/ticket/$number` (S2 screen, changed by S5)

Floorplan: object page, display mode (DS-F03). This section lists only what S5 adds or changes. The other elements keep the rows of [`../ui.md`](../ui.md) → Ticket detail. Task: the Requester checks who works on an own ticket. The IT Admin reads any ticket and decides the next step.

```wireframe
Sidebar @sidebar | TKT-n Judul tiket @primary | Baru | Tugaskan @primary | Tolak Tiket @danger
Menunggu ditinjau tim IT. @muted
Deskripsi | Balasan (n) | Riwayat @muted
Deskripsi dan Lampiran
Informasi Tiket | Ubah
Jenis | Kategori | Departemen
Prioritas | Target | Staf IT
Pemohon | Dibuat | Diperbarui
Alasan Penolakan
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Back link | "Tiket Saya" for the Requester. "Penugasan Tiket" for the IT Admin. "Antrean Saya" for the IT Staff: see [../work/ui.md](../work/ui.md) | → ticket list, or → queue | Requester, IT Admin | – |
| Page data | all fields come from one read of the ticket. The IT Admin reads any ticket number. The Requester reads an own ticket only. The IT Staff reads an assigned ticket only (S6 BR3) | load → `GET /api/app/tickets/:number` | Requester (own), IT Admin | AC14, AC54, AC59, AC60, AC61, AC64 |
| Ubah, Batalkan Tiket (header, S2) | unchanged. Shown only when `allowed_actions` holds `edit` or `cancel`. After an assignment the server removes both, so the detail hides them | S2 dialogs | Requester | AC54, AC55, AC58, AC67 |
| Tugaskan (header, primary) | – | → assign dialog. Shown only when `allowed_actions` holds `assign` | IT Admin | AC10, AC11 |
| Alihkan (header) | – | → reassign dialog. Only when the server permits `reassign` without `change_priority` | IT Admin | AC35 |
| Ubah (Informasi Tiket, Deskripsi tab) | Pencil icon and accessible name "Ubah Jenis dan Kategori" | → change type dialog. Shown only when `allowed_actions` holds `change_type` (status `new` AND no assignee, A3) | IT Admin | AC44 |
| Ubah Penugasan (header) | – | → edit assignment dialog. Shown only when `allowed_actions` holds `change_priority` | IT Admin | AC40, AC43 |
| Tolak Tiket (header, destructive) | – | → reject dialog. Shown only when `allowed_actions` holds `reject` | IT Admin | AC30, AC31 |
| Next-actor message (`Alert`) | from `status` and `assignee`: "Menunggu ditinjau tim IT." for `new` with no assignee. "Ditugaskan ke <nama staf>. Menunggu pekerjaan dimulai." for `new` with an assignee. "Tiket ditolak. Tidak ada tindakan lanjutan." for `rejected`. The text for `cancelled` is that of S2 | – | Requester, IT Admin | AC60, AC61, AC34 |
| Key facts, group "Penanganan" (new; takes Prioritas and Target out of the group "Informasi Tiket", which then holds three pairs) | `priority` ("Belum ditetapkan" when empty), `target_at` ("–" when empty), `assignee` (`name`, or "Belum ditugaskan") | – | Requester, IT Admin | AC14, AC59, AC61 |
| Alasan Penolakan section | `reject_reason` as plain text, line breaks kept, above the Deskripsi section. Shown only when the status is `rejected` | – | Requester, IT Admin | AC30, AC34, AC63, AC67 |
| Riwayat section (S2 table) | the new row types: "Ditugaskan", "Dialihkan", "Ditolak", "Jenis dan kategori diubah", "Prioritas dan target diubah" (`TICKET_CHANGE_LABELS`, sentence case, DS-W06). Each row names the `actor` (`name`, the current name) and each changed field with its `before` and `after` value as plain text. A staff value shows the current name. A target shows in Asia/Jakarta | load and page → `GET /api/app/tickets/:number/changes?page&take` | Requester, IT Admin | AC51, AC53, AC63, AC69 |

When `allowed_actions` is empty the header shows no action. The buttons are a UX control: the backend decides (BR1, BR17, BR21). The header holds at most three actions at one time, so no "Lainnya" menu is needed. The page has one primary action at most: "Tugaskan" (DS-B01).

### Assign dialog

Dialog test (`frontend-design`): 3 fields, one group, no line items, and the user stays on the queue or the detail. A dialog fits (DS-F04).

```wireframe
Tugaskan Tiket TKT-n
Staf IT
Prioritas
Target selesai (WIB)
Tanggal Target | Jam Target
Batal @muted | Tugaskan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | `number` as `TKT-<number>`; the `title` of the ticket below it as muted text | – | IT Admin | – |
| Staf IT (combobox, required) | each option shows `name` and `open_tickets`, as "Rina (2 tiket terbuka)" (the count follows the default of D4). When two or more options share a name, each of them adds the `email`: "Rina · rina1@example.test (2 tiket terbuka)". A unique name keeps its label. Compare ignores case and spaces (`lib/person-label.ts`; History: 2026-12-18, E2E report E2). Sends `assignee_id`. The options are the IT Staff list | options → `GET /api/app/persons?it_staff=true&take=100` | IT Admin | AC10, AC15, AC16, AC70 |
| Prioritas (radio group, required) | Tinggi, Sedang, Rendah. Sends `priority`. A new choice asks for a proposal and replaces the target field with it | proposal → `GET /api/app/tickets/:number/target-suggestion?priority` | IT Admin | AC17, AC20, AC21, AC23, AC24, AC25, AC26, AC28 |
| Target selesai (WIB) (group with the date picker "Tanggal Target" and the time field "Jam Target", required; the legend says the time zone, so the dialog has no other helper for it) | the proposed `suggested_at`, shown in Asia/Jakarta. The IT Admin changes the date and the time freely. Sends `target_at` as a full timestamp with an offset. A project ticket gets no proposal: the helper text says "Tiket proyek tidak punya usulan. Isi target sendiri." | – | IT Admin | AC11, AC18, AC20, AC21, AC22, AC23, AC24, AC25, AC26 |
| Tugaskan (primary, footer) | sends `assignee_id`, `priority`, `target_at`, and `version` (the `version` of the ticket that the page read). Busy text "Menugaskan..." | submit → `POST /api/app/tickets/:number/assign` | IT Admin | AC10, AC11, AC50, AC51 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

Focus starts in the Staf IT field. When the proposal cannot load, the target field stays empty and the helper text says "Usulan tidak dapat dimuat. Isi target sendiri.". While it loads, the helper text says "Memuat usulan target...". The dialog has no unsaved-change guard (DS-O05).

### Reassign dialog

Use this fallback only when the server permits `reassign` without `change_priority`.

Same dialog test as the assign dialog. The dialog fits.

```wireframe
Alihkan Tiket TKT-n
Staf IT
Prioritas
Target selesai (WIB)
Tanggal Target | Jam Target
Batal @muted | Alihkan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | `number` as `TKT-<number>`; the current `assignee` (`name`) as muted text | – | IT Admin | AC35 |
| Staf IT (combobox, required) | as in the assign dialog. The current staff is not an option (DS-O03). Sends `assignee_id` | options → `GET /api/app/persons?it_staff=true&take=100` | IT Admin | AC35, AC36, AC39 |
| Prioritas (radio group, optional) | prefilled with the current `priority`. Sends `priority` only when it changed. A new choice asks for a proposal for the target | proposal → `GET /api/app/tickets/:number/target-suggestion?priority` | IT Admin | AC35 |
| Target selesai (optional) | prefilled with the current `target_at`. Sends `target_at` only when it changed. It is read only while the status is `waiting_requester` (`allowed_actions` has no `change_target`), with the text "Target tidak dapat diubah saat tiket menunggu pemohon." | – | IT Admin | AC35, AC41 |
| Alihkan (primary, footer) | sends `assignee_id`, the changed `priority` and `target_at`, and `version`. Busy text "Mengalihkan..." | submit → `POST /api/app/tickets/:number/reassign` | IT Admin | AC35, AC36, AC39 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Reject dialog

Confirmation of an action that cannot be undone (DS-M03, DS-W04). The dialog holds one required field.

```wireframe
Tolak Tiket TKT-n?
Alasan
Pemohon membaca alasan ini. @muted
Batal @muted | Tolak Tiket @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question | `number` as `TKT-<number>`. The title of the ticket shows below as muted text | – | IT Admin | AC30 |
| Alasan (textarea, required) | sends `reason` (1 to 1000 characters after trim). The helper text says "Pemohon membaca alasan ini." The text shows as typed (BR20) | – | IT Admin | AC30, AC32, AC63 |
| Tolak Tiket (destructive, footer) | sends `reason` and `version`. Busy text "Menolak..." | submit → `POST /api/app/tickets/:number/reject` | IT Admin | AC30, AC31, AC32, AC34, AC67, AC69 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Edit assignment dialog

Open "Ubah Penugasan" from the queue or detail for an assigned ticket (A1, BR13).
Show the current PIC when the server permits reassignment. Only a different PIC changes "Simpan" to "Alihkan".

```wireframe
Ubah Penugasan TKT-n
PIC
Pendamping
Prioritas
Target mulai (WIB)
Target selesai (WIB)
Tanggal Target | Jam Target
Batal @muted | Simpan or Alihkan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Prioritas (radio group) | prefilled with the current `priority`. Sends `priority` only when it changed. A new choice asks for a proposal for the target | proposal → `GET /api/app/tickets/:number/target-suggestion?priority` | IT Admin | AC40, AC43 |
| Target selesai | prefilled with the current `target_at`. Sends `target_at` only when it changed. It is read only while the status is `waiting_requester`, with the text of the reassign dialog | – | IT Admin | AC40, AC41, AC42 |
| Alihkan (new PIC) | Sends the new `assignee_id`, changed fields and `version` in one request | submit → `POST /api/app/tickets/:number/reassign` | IT Admin | AC35, AC99 |
| Simpan (same PIC) | sends the changed fields and `version`. A save with no change closes the dialog and shows the toast "Perubahan disimpan" | submit → `POST /api/app/tickets/:number/change-priority` | IT Admin | AC40, AC41, AC42, AC43 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Change type dialog

Name on the screen: "Ubah Jenis dan Kategori". It opens only on a `new` ticket with no assignee (A3).

```wireframe
Ubah Jenis dan Kategori
Jenis permintaan
Kategori
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Jenis permintaan (radio group, required) | the four types with the examples of the create page (S2). Prefilled with the current `type`. Sends `type`. No type shows an approval text | – | IT Admin | AC44, AC45 |
| Kategori (select, required) | the active categories (`id`, `name`). Prefilled with the current `category`. A current inactive category shows as the selected option, marked "(nonaktif)" (S2 A7). Sends `category_id` | options → `GET /api/app/tickets/categories` | IT Admin | AC44, AC46 |
| Simpan (primary, footer) | sends `type`, `category_id`, and `version`. Busy text "Menyimpan..." | submit → `POST /api/app/tickets/:number/change-type` | IT Admin | AC44, AC45, AC46 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Settings `/ticket/target-default`

Floorplan: object page, edit mode (DS-F03). The object is the one record of default hours. Task: the IT Admin sets the hours once, and rarely changes them. Dialog test: the form has 3 fields and one group, but the screen holds nothing else, so a page is the better place.

```wireframe
Sidebar @sidebar | Target Bawaan @primary
Dipakai sebagai usulan. Tiket lama tidak berubah. @muted
Tinggi (jam)
Sedang (jam)
Rendah (jam)
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Target Bawaan" and "Dipakai sebagai usulan. Tiket lama tidak berubah." | – | IT Admin | AC27, AC28 |
| Page data | the three default values, prefilled in the fields | load → `GET /api/app/target-defaults` | IT Admin | AC27 |
| Tinggi, Sedang, Rendah (number fields, required) | `high_hours`, `medium_hours`, `low_hours`: a whole number of hours from 1 to 720, and the order Tinggi ≤ Sedang ≤ Rendah (BR24). The message of a broken order shows under the field that is too big (Tinggi or Sedang). It comes from the shared schema in the form and from the 422 details of the server. After the first save, a change in any of the three fields revalidates all three. A fix in Rendah then clears the message under Sedang. The unit "jam" sits beside each number | – | IT Admin | AC27, AC29, AC72, AC73 |
| Simpan (primary, footer) | sends the three values. Busy text "Menyimpan...". The toast says "Target bawaan disimpan" | submit → `PUT /api/app/target-defaults` | IT Admin | AC28, AC29 |
| Batal | – | puts the saved values back in the fields. No request and no dialog. Batal and Simpan stay disabled until a value changes (`isDirty`, `target-default/components/index.tsx`) | IT Admin | – |

The next proposal uses the new hours at once. A ticket that has a target keeps it (BR10, AC28).

## Permission matrix

The columns name the three Jabatan presets ([rbac README](../../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no actor key: it passes non-actor keys only (rbac BR8). The cell says `deny` for each refusal. The code in brackets is the answer of the server: 403 for a missing key (before any row read), 404 for a ticket outside the key scope, 409 for a wrong status.

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` |
|---|---|---|---|---|
| see the entries "Penugasan Tiket" and "Target Bawaan", and open the queue (`ticketing:ticket:read-all`, `ticketing:target-default:read`) | deny (403) | deny (403) | allow | allow |
| open the detail of an own ticket (ticket reader gate) | allow | allow when assigned, else deny (404) | allow | allow |
| open the detail of another person's ticket (same) | deny (404) | allow when assigned, else deny (404) | allow | allow |
| assign a ticket (`ticketing:ticket:assign`) | deny (403) | deny (403) | allow | allow |
| assign a ticket that is not `new` or has an assignee (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| reassign a ticket (same) | deny (403) | deny (403) | allow | allow |
| reassign a ticket in a status that the validator does not list (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| reject a `new` ticket (same) | deny (403) | deny (403) | allow | allow |
| reject a ticket in another status (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| change type and category of a `new` ticket with no assignee (same) | deny (403) | deny (403) | allow | allow |
| change type and category of any other ticket (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| change priority and target of an assigned ticket (same) | deny (403) | deny (403) | allow | allow |
| read the default hours (same) | deny (403) | deny (403) | allow | allow |
| change the default hours (same) | deny (403) | deny (403) | allow | allow |
| edit or cancel an own ticket after the assignment (Requester gate of S2) | deny (409) | deny (403) | deny (403) | deny (403) |
| create a ticket (Requester gate of S2) | allow | deny (403) | deny (403) | deny (403) |
| list own tickets, and edit or cancel an own `new` ticket with no assignee (Requester gate of S2) | allow | deny (403) | deny (403) | deny (403) |

The `is_system` account never acts as a Requester (BR1, Q4c). The IT Staff reads tickets from S6. The web guard is a UX control. The backend is the authority (BR1).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| queue, tab "Belum Ditugaskan" | paged (list pages from the server) | 20 | – | 30 s | 2026-12-16, user (Ready, README A5) |
| queue, tab "Sudah Ditugaskan" | paged | 20 | – | 30 s | 2026-12-16, user (Ready, README A5) |
| Riwayat section of the ticket detail | paged | 20 | – | 30 s | S2 D3 |

The Staf IT options are a bounded read of one page of at most 100 persons, not a list screen. The settings screen holds no list. Page size and `staleTime` are the template defaults. `ARC` or the plan can change them.

Order: "Belum Ditugaskan" shows the oldest ticket first (A5). "Sudah Ditugaskan" shows the latest change first.

## List state in the URL (FD04)

| Screen | URL param | Control | Default |
|---|---|---|---|
| queue | `view` | view tabs | `unassigned` |
| queue | `search` | search input | empty |
| queue | `status` | status select | `new` in "Belum Ditugaskan", all in "Sudah Ditugaskan" |
| queue | `type` | Jenis Permintaan select | all |
| queue | `priority` | Prioritas select | all |
| queue | `assignee_id` | Staf IT select | all |
| queue | `page` | pager | 1 |
| queue | `take` | page size | 20 |

A switch of the tab drops `status`, `priority`, `assignee_id`, and `page`, and keeps `search` and `type`.

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| assign | `assignee_id`, `priority`, `target_at`, and the hidden `version` | 422 → the fields, for example "Target harus lebih dari waktu sekarang."; 409 (stale) or 409 (wrong status) → toast "Tiket sudah berubah. Data dimuat ulang." and a reload; 404 → the not-found state; 403 → the standard 403 page | planned |
| reassign | `assignee_id`, optional `priority` and `target_at`, and the hidden `version` | the same as assign. 422 on `assignee_id` when it names the current staff | planned |
| reject | `reason`, and the hidden `version` | 422 → the field "Alasan"; 409 → the toast and a reload; 404 → the not-found state | planned |
| edit priority | optional `priority` and `target_at`, and the hidden `version` | 422 → the fields; 409 → the toast and a reload | planned |
| change type | `type`, `category_id`, and the hidden `version` | 422 → the fields; 409 → the toast and a reload | planned |
| target default | `high_hours`, `medium_hours`, `low_hours` | 422 → the fields, for example "Isi jam antara 1 dan 720."; a broken order → "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang" under Tinggi and "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah" under Sedang (BR24) | planned |

Success toasts: "Tiket TKT-<number> ditugaskan", "Tiket TKT-<number> dialihkan", "Tiket TKT-<number> ditolak", "Perubahan disimpan", "Target bawaan disimpan". The detail and the queue show the new values at once. A double click on "Tugaskan" sends one request, because the button stays busy (AC50).

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| queue, "Belum Ditugaskan", no filter | `TableSkeleton` in the table region only | headline "Tidak ada tiket yang menunggu penugasan"; text "Tiket baru dari pemohon muncul di sini." | headline "Antrean tidak dapat dimuat"; action "Coba lagi" | the standard 403 page; the menu hides the entry |
| queue, "Sudah Ditugaskan", no filter | the same | headline "Belum ada tiket yang ditugaskan"; text "Tugaskan tiket dari tab Belum Ditugaskan." | the same | the same |
| queue, search or filter finds nothing | – | headline "Tiket tidak ditemukan"; text "Ubah pencarian atau filter." | – | – |
| ticket detail (IT Admin) | skeleton in the page body | – | headline "Tiket tidak dapat dimuat"; action "Coba lagi" | the standard 403 page |
| ticket detail, number missing | – | headline "Tiket tidak ditemukan"; text "Periksa nomor tiket atau kembali ke Penugasan Tiket."; action "Penugasan Tiket" (the Requester keeps the S2 text) | – | – |
| Staf IT options | the select shows its spinner | "Tugaskan" shows "Tidak ada staf IT". "Alihkan" shows "Belum ada staf IT lain yang bisa menggantikan PIC saat ini." Both offer "Muat Ulang Staf IT" and disable submission. | text under the field "Staf IT tidak dapat dimuat." with the link button "Coba lagi"; the dialog cannot send | – |
| assign, reassign, reject, edit priority, change type, settings | the button shows its busy text and stays busy | – | field message or toast (see Forms) | – |
| settings | skeleton in the form only | – | headline "Target bawaan tidak dapat dimuat"; action "Coba lagi" | the standard 403 page |

The loading and error states use the standard of `docs/DESIGN.md`. A missing ticket and a wrong number give the same state.

## Build notes for the plan

- The time field of the target needs a shadcn time block. `apps/web/src/components/ui/` has none today. Add it as DS-N04 says. The web builds the timestamp from the date and the time with the offset of Asia/Jakarta, then sends it. The server never reads a local time without an offset (BR7).
- The proposal comes from the server (`GET /api/app/tickets/:number/target-suggestion`). The web keeps no copy of the working-day rule.
- The labels of priorities, history types, and the new messages go in `ticket.labels.ts` (S2 build note).
- The queue, the row menu, and the five dialogs use `allowed_actions` and `version` of the answer. The web never copies the validator.

## Planned start and finish

Planned change to the existing dialogs and ticket detail. [BR25–BR35 and AC77–AC92](README.md#planned-start-and-finish) apply.
These requirements replace the single target and automatic replacement rules above for this change.
Keep the existing entry points, actions, list loading modes and ticket scopes.

### Screen flow

```mermaid
flowchart LR
  A["Admin IT · Penugasan Tiket"] -->|"Tugaskan / Ubah Penugasan"| F["Form penugasan"]
  A --> D["Detail Tiket"]
  R["Pemohon · Tiket Saya"] --> D
  S["Staf IT · Antrean Saya"] --> D
  D -->|"Tugaskan / Ubah Penugasan"| F
  F -->|"Simpan"| O["Kembali ke halaman asal"]
  F -->|"Perbaiki tanggal atau jam"| F
  D -->|"Mulai Proses oleh staf"| D
  C["Kalender IT"] -->|"Buka Tiket jika diizinkan"| D
```

### Assignment dialogs

An IT Admin sets one schedule per assignment. Keep a single dialog with at most seven inputs and no line items (DS-F04).
Use the same date and time controls for both targets. Stack each pair on narrow screens. Keep the footer accessible during scroll.

```wireframe
Tugaskan Tiket TKT-2
HRIS
Staf IT
Prioritas
Target mulai (WIB)
Mulai sekarang | Jadwalkan
Tanggal mulai | Jam mulai
Target selesai (WIB)
Tanggal selesai | Jam selesai
Tiket proyek tidak punya usulan. Isi target sendiri.
Batal @muted | Tugaskan @primary
```

“Jadwalkan” shows the start date and time. “Mulai sekarang” hides them and uses the save time.
Neither option starts work. Show “Pekerjaan dimulai saat staf memilih Mulai Proses.” near the start choice.

For the table, the base is `/api/app/tickets/:number`. All writes use the version from the opener.
“Assign” means `ticketing:ticket:assign`. The staff picker and priority options keep their existing sources.

| Element | Source and behavior | Action and endpoint | Permission | AC |
|---|---|---|---|---|
| Target mulai (WIB) | Admin choice and WIB input. Require both parts for “Jadwalkan”. | Submit with the active dialog below | Assign | AC77–AC80 |
| Target selesai (WIB) | Use priority and planned start for suggestions. Accept a manual finish for every type. Projects stay manual. | Suggest via `GET /target-suggestion` | Assign | AC81–AC83, AC88–AC89 |
| Tugaskan | Send staff, priority and both targets. Keep the ticket in “Baru”. | `POST /assign` | Assign | AC77–AC82, AC92 |
| Alihkan | Read saved dates from the queue or detail. Send the replacement staff and changed values only. | `POST /reassign` | Assign | AC86–AC87, AC91–AC92 |
| Ubah Penugasan | Read saved dates from the queue or detail. Accept a start change alone before work begins. | `POST /change-priority` | Assign | AC86–AC89, AC92 |

Retain saved dates when opening either edit dialog. Never require a missing legacy start for an unrelated edit.
Show the start as read-only once work begins. Keep the finish read-only while waiting for the Requester.
Keep the existing primary action per dialog and restore focus to its opener on close.

- Validate on submit. Show “Pilih waktu mulai setelah waktu sekarang.” beside an expired scheduled start.
- Show “Target selesai harus setelah target mulai.” beside an invalid finish. Keep both values for correction.
- A pending suggestion must never replace a manual finish. Show “Usulan tidak dapat dimuat. Isi target sendiri.” when a suggestion fails.
- During save, prevent duplicate submissions. Preserve the existing stale-version recovery and reload the latest ticket before another save.
- After success, refresh the queue, detail, history and affected calendar views. Cancel discards unsaved changes.

### Ticket detail

Keep the object page and move the two targets into a separate facts group (DS-F03). Keep “Respons pertama” under “Penanganan”.

```wireframe
Jadwal (WIB)
Target Mulai | 12 Jan 2027, 13.00
Target Selesai | 13 Jan 2027, 15.00
```

“Reader” means the existing own, assigned or all-ticket read permission within its ticket scope.

| Element | Source and behavior | Action and endpoint | Permission | AC |
|---|---|---|---|---|
| Jadwal (WIB) | Show both saved dates. Use “Belum ditetapkan” for an unset start. Keep “Lewat Target” beside the finish only. | `GET /api/app/tickets/:number` | Reader | AC77, AC85, AC90–AC91 |
| Riwayat | Show old and new target values in WIB. Keep the actual start event distinct. | `GET /api/app/tickets/:number/changes` | Reader | AC85–AC86, AC92 |
| Mulai Proses | Follow allowed actions. A future start leaves the action available to the assigned worker. | `POST /api/app/tickets/:number/start` | Assigned worker with `ticketing:ticket:work` | AC85 |

### Permission matrix for the schedule

The existing scope matrix still applies. Each row assumes a visible ticket. The system column assumes no actor keys.

| Action | Requester | IT Staff | IT Admin | System |
|---|---|---|---|---|
| Read both targets in authorized detail | allow | allow | allow | allow |
| Set targets on assignment | deny | deny | allow | allow |
| Edit start on a scheduled ticket | deny | deny | allow | allow |
| Edit start after work begins | deny | deny | deny | deny |
| Edit finish while waiting | deny | deny | deny | deny |
| Start assigned work early with the staff preset | deny | allow | deny | deny |

See [calendar requirements](../../it-calendar/ui.md#planned-start-and-finish) for calendar access and date selection.

### Build notes for planned start and finish (ARC records, 2026-12-18)

The build follows the requirements above, with these choices from the CODE review loop:

- Input labels: "Tanggal mulai", "Jam mulai", "Tanggal selesai", "Jam selesai" (sentence case, DS-T04).
- On a manual finish, the proposal shows as helper text "Usulan: <tanggal>, <jam>" with the ghost button "Gunakan usulan" (flow.md → Web flow).
- A proposal answer without a time shows "Tidak ada usulan target. Isi target sendiri.". A failed proposal keeps "Usulan tidak dapat dimuat. Isi target sendiri.".
- `project` and `procurement` ask no proposal and show the existing manual-target help (ticket BR40).
- The detail shows dates with the weekday ("Selasa, 12 Jan 2027, 13.00"), as AC59 requires. The history labels are "Target Mulai" and "Target Selesai".

## Multiple IT staff per ticket

Implemented (plan `docs/plans/2026-12-18-ticket-multi-assignee.md`). [BR36–BR47 and AC93–AC106](README.md#multiple-it-staff-per-ticket) apply. Design choice D5 (user, 2026-12-18): the dialog "Ubah Prioritas dan Target" becomes "Ubah Penugasan" and also edits the helpers. "Alihkan" stays the PIC change and may set the helpers in the same save. No new toolbar action.

The 2026-12-21 revision combines both actions under "Ubah Penugasan" in the queue, detail header and "Lainnya" menu.
If staff options fail to load or contain no replacement, keep the current PIC visible.
Allow other permitted changes without sending an assignee ID. Offer a retry for staff options.

### Screen flow

```mermaid
flowchart LR
  A["Admin IT · Penugasan Tiket / Detail"] -->|"Tugaskan"| F1["Tugaskan: PIC + Pendamping"]
  A -->|"Ubah Penugasan"| F3["PIC, prioritas, jadwal, pendamping"]
  F3 -->|"PIC tetap"| S1["Simpan"]
  F3 -->|"PIC berubah"| S2["Alihkan"]
  S["Staf IT · Antrean Saya"] -->|"baris PIC"| D["Detail: aksi kerja"]
  S -->|"baris Pendamping"| H["Detail: baca dan balas"]
  R["Pemohon · Tiket Saya"] --> D2["Detail: PIC dan pendamping"]
  C["Kalender IT"] -->|"Buka Tiket"| D
```

### Elements

"Assign" means `ticketing:ticket:assign`. The staff options keep the S5 source and label rule (`GET /api/app/persons?it_staff=true&take=100`, name plus email for a shared name).

| Screen | Element | Source and behavior | Action and endpoint | Permission | AC |
|---|---|---|---|---|---|
| Tugaskan, Ubah Penugasan, Alihkan | "PIC" combobox | One required IT Staff member, with the open count. A person chosen as PIC leaves the Pendamping field | Submit with the dialog | Assign | AC93, AC99 |
| Tugaskan, Alihkan, Ubah Penugasan | "Pendamping" multi-select (`MultiSelectForm`) | Optional, IT Staff only, never the PIC, at most 100. Alihkan and Ubah Penugasan open with the saved `helpers` | Sent as `helper_ids` with `POST /assign`, `/reassign`, or `/change-priority` | Assign | AC93, AC94, AC98, AC99 |
| Ubah Penugasan | Title and button | Show "Simpan" for the same PIC and "Alihkan" for a replacement | `POST /change-priority` or `POST /reassign` | Assign | AC98, AC105 |
| Penugasan Tiket queue | Column "Staf IT" and filter | PIC name, then "+N" for N `helpers`; the "Staf IT" filter matches the PIC or a helper | `GET /tickets/assignments` | IT Admin | AC106 |
| Antrean Saya | Row badge "Pendamping" | Shown when the item `role` is `helper`. No work action in the row. Active tabs and history list helper rows; "Perlu Ditutup" does not | `GET /tickets/worklist` | Assigned worker | AC100 |
| Ticket detail | Fact "Staf IT" | "Budi (PIC)" then "Pendamping: Andi, Citra"; "Belum ditugaskan" without a PIC | `GET /tickets/:number` (`assignee`, `helpers`) | Reader | AC93, AC102 |
| Ticket detail | IT view and work actions | The IT view (back link, reply wording) follows `viewer_relation` (`pic` or `helper`), not the work actions. Work buttons follow `allowed_actions`, so a helper sees the reply box and no work button | `GET /tickets/:number` | Reader | AC95, AC96, AC97 |
| Riwayat | Helper change | "Pendamping: Andi, Citra → Andi, Dewi"; an empty list shows "–" | `GET /tickets/:number/changes` | Reader | AC105 |
| Notifications | Helper notices | "Anda ditambahkan sebagai pendamping TKT-<n>" opens the ticket; "Anda dilepas dari TKT-<n>" opens Antrean Saya | Notification list | Recipient | AC101 |
| Kalender IT | Bar, day dialog, agenda, summary | "<title> · Budi +2" on the bar, in the day dialog, and in the phone agenda. The summary lists the PIC and all helpers. The staff filter matches the PIC or a helper | `GET /it-calendar/entries` (`assignee`, `helpers`) | `ticketing:calendar:read` | AC103 |

### Permission matrix for helpers

| Action on a visible ticket | PIC | Helper | IT Admin | Requester | System (`is_system`) |
|---|---|---|---|---|---|
| Read detail, history, thread, attachments | allow | allow | allow | allow (own) | allow |
| Reply as IT, with files | allow | allow | allow | deny (replies as Requester) | deny (actor key) |
| Delete a reply or file | deny | deny | deny | allow (own plain reply, S3) | deny |
| Start, request info, resolve | allow | deny (404) | deny | deny | deny (actor key) |
| Close, close without response | allow | deny (404) | allow (as today) | deny | allow (`ticket:close-all` is not an actor key) |
| Add or remove helpers | deny | deny | allow | deny | allow |

### States and messages

- A helper list with the PIC, a non-IT person, or a duplicate: the field shows "Pendamping tidak valid" and nothing saves.
- After save, refresh the queue, detail, history, Antrean Saya and its counters, and the calendar entries.

### Build notes for helpers (ARC records, 2026-12-18)

- Ubah Penugasan keeps working when the staff list answers 403: the Pendamping field turns read-only with "Staf IT tidak dapat dimuat." and "Coba Lagi"; priority and schedule still save. A 401 still goes to the error boundary.
- The badge remove control of `MultiSelectForm` is a `span role="button"` with keyboard handlers ("Hapus <nama>"), because it sits inside the trigger button. Follow-up: move the chips out of the trigger.
- The queue shows "Budi +2" on desktop rows and mobile cards.

## Fiori benchmark (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-ticket-assignment.md`](../../../plans/2026-12-24-fiori-ticket-assignment.md)). Rules and examples: that plan → `## Discovery` (BR1–BR11, AC1–AC16). Design rules: DS-L08 and [ADR 0028](../../../architecture/0028-responsive-fiori-merge.md). This section changes the queue `/ticket/assignment` and the first focus of the assign dialog. Data, endpoints, permissions, list mode (paged, 20 rows), order, and URL state do not change.

Floorplan: list report with two view tabs (DS-F02), as before. Below `lg` the filters move into a bottom `Sheet`, and rows show as object-cell cards (DS-L08).

### Screen flow

```mermaid
flowchart LR
  queue["/ticket/assignment Penugasan Tiket"] -->|"Filter (below lg)"| sheet{{"Sheet: Filter tiket"}}
  sheet -->|"Terapkan"| queue
  sheet -->|"X, Escape, outside"| queue
  queue -->|"card or ticket link"| detail["/ticket/$number Detail Tiket"]
  queue -->|"Tugaskan"| assign{{"Tugaskan Tiket TKT-n"}}
  queue -->|"Ubah Penugasan"| edit{{"Ubah Penugasan TKT-n"}}
  queue -->|"Pilih aksi"| menu{{"Tolak Tiket, Tutup Tiket"}}
```

"Terapkan" writes the pending choices to the URL and closes the `Sheet`. Every other close drops the pending choices and leaves the list as it was (BR4).

### Layout per width

| Width | Rows | Filters | Notes |
|---|---|---|---|
| From `lg`, container at least the full width of the view | `DataTable`, every column | Filter row (`lg:bg-muted/50`), a select with a choice shows "Label: value" | From 1440 px for "Sudah Ditugaskan" (container threshold 1100 px; measured full-mode minimum 897 px with a 100-character title) and from 1280 px for "Belum Ditugaskan" (threshold 835 px; minimum 647 px) |
| From `lg`, narrower container | `DataTable` with pop-in: low-priority columns leave the header and show in one pop-in line under each row | Same filter row | 1024 and 1280 px for "Sudah Ditugaskan"; 1024 px for "Belum Ditugaskan". No sideways scroll (BR1) |
| Below `lg` | Object-cell cards; each card is one link (BR7) | Search inline, "Filter (n)" opens the bottom `Sheet` | 44px targets, 16px input text (BR5) |

Pop-in columns, in this order in the pop-in line (format "Label: value", separated by " · ", wraps):

| View | Columns that stay | Pop-in columns |
|---|---|---|
| Belum Ditugaskan | Tiket, Status, Dibuat, Aksi | Pemohon (name and department), Jenis |
| Sudah Ditugaskan | Tiket, Status, Staf IT, Target, Aksi | Pemohon (name and department), Jenis, Prioritas, Diperbarui |

The pop-in switch depends on the width of the table container, not on the viewport, so a collapsed sidebar shows more columns. The threshold per view comes from the measured full width of that view (`queue-rows.tsx`: 1100 px and 835 px; the plan ledger holds the measure). The table starts in pop-in mode until the first measure gives a positive width, so the step from 1023 to 1024 px never shows a sideways scroll.

Width rules in pop-in mode (the five columns must fit 718 px at 1024 px, long text included):

- "Tiket" has a minimum width of `min-w-24` (`min-w-44` before this change); title text wraps.
- The "Status" pill may wrap (it overrides the `whitespace-nowrap` of `Badge`).
- "Target" and "Dibuat" wrap the date, the time, and the target mark; they align right.
- "Aksi" keeps its buttons. The CDP measure of 2026-12-24 confirmed the fit with a 100-character title and a 60-character department (plan ledger, T13).

The pop-in row follows its data row directly. It has no divider between the two, and both rows share the hover color. Its content is a description list: each pair names its column ("Pemohon", "Jenis", "Prioritas", "Diperbarui"), so a screen reader reads the label with the value. A screen reader counts the pop-in row as a table row; the labels make it self-describing (same trade-off as the UI5 responsive table). The "Aksi" column keeps the direct button and the "Pilih aksi" menu (decision of 2026-12-21; user answer 2026-12-24).

```wireframe
Penugasan Tiket @primary
Belum Ditugaskan | Sudah Ditugaskan
Cari tiket | Semua status | Semua jenis permintaan | Prioritas: Tinggi | Semua staf IT
Tiket (n) | Muat Ulang @muted
Tiket | Status | Staf IT | Target | Aksi
TKT-2 Minta akses modul | Menunggu Pemohon | Andi Staf IT | 27 Des 2026, 03.28 | Ubah Penugasan @primary
Pemohon: Rina Pemohon (keuangan) · Jenis: Permintaan Akses · Prioritas: Sedang · Diperbarui: 24 Des 2026, 03.28 @muted
< 1 2 3 > @muted
```

```wireframe
Penugasan Tiket @primary
Belum Ditugaskan | Sudah Ditugaskan
Cari tiket | Filter (1)
Ditolak @muted
Tiket (n) | Muat Ulang @muted
Card: TKT-6 Printer macet | Ditolak
Rina Pemohon · keuangan | Error Sistem @muted
Dibuat 24 Des 2026, 03.28 | Pilih aksi @muted
< 1 2 3 > @muted
```

```wireframe
Filter tiket
Belum Ditugaskan @muted
Status
Jenis permintaan
Atur Ulang @muted | Terapkan @primary
```

### Elements (changed or new)

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Filter select (from `lg`) | with a choice: the field name and the value, "Status: Baru". With no choice: the "all" label of today, "Semua jenis permintaan". The accessible name stays the field name. Inside the `Sheet` the field keeps its visible legend, so the trigger shows the value only. Same change on "Antrean Saya" (`worklist-filters.tsx`; ASSUMPTION A1) | filter → `GET /api/app/tickets/assignments?view&search&status&type&priority&assignee_id&page&take` (unchanged) | IT Admin | AC13 |
| Table column pin controls | none: the queue opts out; "Aksi" stays pinned to the right | – | IT Admin | AC5 |
| Date columns "Dibuat", "Target", "Diperbarui" | `created_at`, `target_at`, `updated_at`; cell and header align right (the header content and the "Target" date with its mark use `justify-end`), `tabular-nums`. A date in the pop-in line keeps `tabular-nums` and reads left to right | – | IT Admin | AC14 |
| Pop-in line (from `lg`, narrow container) | the values of the pop-in columns, "Label: value" | – | IT Admin | AC1, AC2, AC3 |
| "Filter (n)" button (below `lg`) | `n` = count of applied filters, as today | opens the bottom `Sheet` | IT Admin | AC7 |
| Bottom `Sheet` "Filter tiket" (below `lg`) | title "Filter tiket", the view name as description; the labeled selects of today in the same order; max height 90dvh. Header, close button, and footer stay in place; only the field area scrolls. The header leaves room for the 44px close button. Every control in the `Sheet` is 44px high: selects, "Hapus filter staf IT", "Coba Lagi", "Atur Ulang", "Terapkan" | – | IT Admin | AC7, AC8, AC9, AC10 |
| "Atur Ulang" (Sheet footer) | shows while a pending choice differs from the view default; sets the pending choices to the defaults | – (no request) | IT Admin | AC9 |
| "Terapkan" (Sheet footer, primary) | writes the pending `status`, `type`, `priority`, `assignee_id` and `page=1` | → `GET /api/app/tickets/assignments?…` (unchanged request) | IT Admin | AC8 |
| Active-filter badges (below `lg`) | applied values only, after "Terapkan" | – | IT Admin | AC8 |
| Card (below `lg`) | one link to `/ticket/$number` whose name is the number and the title; the whole card surface opens it. The keyboard focus ring outlines the whole card. The row-action group sits above the link layer as one block, so a tap in the gap between two buttons does not open the detail. The stretched link is local to the queue card; "Antrean Saya" and "Tiket Saya" keep their link | row → ticket detail | IT Admin | AC12 |
| "Muat Ulang", search, pager buttons, page-size select (below `lg`) | as today; 44px targets with 8px between two targets (row actions and pager use `gap-2` below `lg`). The search input fills the 44px group. Each icon-only pager button has a `Tooltip` with its name at every width | as today | IT Admin | AC10, AC11 |

### States and behavior

- Pending filter choices start from the applied query each time the `Sheet` opens.
- When the window grows to `lg` while the `Sheet` is open, the `Sheet` closes and drops the pending choices; focus moves to the search field.
- The staff options of the `Sheet` keep their loading and error ("Staf IT tidak dapat dimuat." with "Coba Lagi") states. "Hapus filter staf IT" clears only the pending staff choice; the URL changes on "Terapkan". In the `lg` filter row it applies at once, as today (DS-G01).
- A focused control in any `DataTable` scrolls clear of the sticky parts: the start pins and the sticky first column (start), the end pins (end), and the sticky header (top) (BR2). The padding never exceeds half of the container. A control inside a pinned column must not make the table jump sideways; the browser check proves it. In the queue this applies only when the table scrolls at all.
- Empty, error, and loading states keep their texts (see States above).

### Assign dialog: first focus

Focus starts in the PIC field (as the Assign dialog section says) (BR10). While the staff list loads, the PIC field stays disabled as today, and the focus sits on the dialog itself, not on "Tinggi". When the list arrives, the focus moves to PIC, unless the user has already moved it.

### Verification widths

390, 768, 1023, 1024, 1280, and 1440 px, one admin session (DS-L08, ADR 0028 → Consequences).
