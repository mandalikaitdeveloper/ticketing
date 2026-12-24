# Ticket — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Technical files: [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Feature code: `apps/web/src/features/ticket/` (provisional). Routes: `apps/web/src/app/(application)/ticket/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S2: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S2 has three screens and five dialogs. The list, the create page, and the dialogs are for the Requester only (BR13). The IT Staff, the IT Admin, and an `is_system` account have no entry to them and get 403 on a typed URL. The detail is shared: the IT Admin opens any ticket (S5 BR22) and the IT Staff opens an assigned ticket (S6 BR3). Web paths are singular to match the module leaf (check:parity, plan N9); API paths are plural.

The user answered the design choices D1 to D3 (README → Clarifications).

Later slices change these screens. Each slice keeps its added and changed rows in its own file: [reply](reply/ui.md) (S3: files, thread, composer), [assignment](assignment/ui.md) (S5: IT Admin actions, "Penanganan"), [work](work/ui.md) (S6: list order, mark, work actions), and [automation](automation/ui.md) (S10: waiting text, close without a response). Read them together with this file.

## Screen flow

> Since 2026-12-21 the home rule is in [dashboard `ui.md`](../dashboard/ui.md#screen-flow) (plan `single-it-dashboard`). Admin IT lands on Dasbor IT. The Requester still lands on Tiket Saya. Where the text below says otherwise about `/`, the greeting, or the entry "Dashboard", the dashboard docs win.

Entry point of the Requester: the menu entry "Tiket Saya", or the home page `/`: after the login the Requester lands on `/ticket` (D2). A person without `ticketing:ticket:read-own` has no entry to the list. A person without `ticketing:ticket:create` has no entry to the create page. A typed URL of these pages gives the standard 403 page.

```mermaid
flowchart LR
  home["/ home of the Requester (D2)"] -->|"redirect"| list["/ticket Tiket Saya"]
  menu["menu: Tiket Saya"] --> list
  list -->|"Buat Tiket"| create["/ticket/new Buat Tiket"]
  list -->|"row"| detail["/ticket/$number Detail Tiket"]
  create -->|"Buat Tiket"| detail
  create -->|"Batal or menu link, form has text (BR32)"| discard{{"Buang isian tiket?"}}
  discard -->|"Buang"| list
  create -->|"user menu Keluar, form has text"| logoutc{{"Keluar dari Ticketing?"}}
  logoutc -->|"Keluar"| out["ERP end session"]
  detail -->|"Ubah"| edit{{"Ubah Tiket"}}
  edit -->|"Simpan"| detail
  detail -->|"Batalkan Tiket"| cancel{{"Batalkan tiket TKT-n?"}}
  cancel -->|"Batalkan Tiket"| detail
```

"Batal" in a dialog closes it and keeps the form (the edges are not drawn). With no text in the create form, "Batal", a menu link, and "Keluar" act at once.

## Screens

Names in the first column are the `Screen` names of README → Acceptance criteria.

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| ticket list | `/ticket` (`app/(application)/ticket/index.tsx`) | The Requester finds own tickets | `ticket:read-own` | Buat Tiket (same) | planned |
| create ticket | `/ticket/new` | Create one ticket | `ticket:create` | Buat Tiket, Batal (same) | planned |
| ticket detail | `/ticket/$number` | Read one ticket and its history | Ticket reader gate: `ticket:read-own` (own tickets), `ticket:read-assigned` (assigned tickets, S6), `ticket:read-all` (any ticket, S5); the union applies | Ubah, Batalkan Tiket (Requester, status `new` and no assignee). The other actions are in the files of S3, S5, S6, and S10 | planned |
| edit ticket (dialog) | on `/ticket/$number` | Change title, type, category, description | `ticket:update-own` | Simpan (same, status `new` and no assignee) | planned |
| cancel ticket (dialog) | on `/ticket/$number` | Confirm the cancel | `ticket:cancel-own` | Batalkan Tiket (same, status `new` and no assignee) | planned |
| discard form (dialog) | on `/ticket/new` | Confirm the loss of typed text on Batal or a menu link | `ticket:create` | Buang | planned |
| logout confirm (dialog) | on `/ticket/new` | Confirm the loss of typed text on Keluar | session | Keluar | planned |

"Requester keys" means the keys of the row action: `ticket:create`, `ticket:read-own`, `ticket:update-own`, `ticket:cancel-own`. The server checks the keys only. No role exists (rbac BR1; history: replaced the role key `ticketing:role:requester`, rbac 2026-12-17).

### Menu and home (BR13, D2)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Tiket Saya | a person who holds `ticket:read-own` | `ticket:read-own` | AC13, AC23 |
| Home page `/` | the Requester goes to `/ticket` (user D2; FRM-IT-03 §XVI). The IT Admin goes to `/ticket/assignment` (S5 D1). The IT Staff goes to `/ticket/worklist` (S6 BR31) | session | AC13 |

The entry shows when the key list of `GET /api/app/me` holds `ticket:read-own`. It is hidden from a person without that key, and from an `is_system` account without it (the key is an actor key, rbac BR8). A person with the Requester keys and IT keys sees it (union, rbac BR7). `GET /api/app/me` has no `role` field. The home redirect row stays `planned` in [rbac ui.md](../rbac/ui.md).

## Elements

### Ticket list `/ticket`

Floorplan: list report. Task: the Requester finds an own ticket and opens it, a few times a week. The primary action "Buat Tiket" sits beside the title (DS-F02). The list has no row menu: a click on the row opens the detail, and the cancel needs the detail (DS-G04). The list is paged (D10, user Q3).

```wireframe
Sidebar @sidebar | Tiket Saya | Buat Tiket @primary
Cari tiket | Status | Jenis Permintaan | Atur Ulang @muted
Tiket (n) | Muat ulang @muted
Table @table
< 1 2 3 > @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Tiket Saya" and "Tiket yang Anda buat." | – | Requester | – |
| Buat Tiket (primary) | – | → create ticket page | Requester | AC1 |
| Search | `search` (typed text, 100 characters at most; matches the title and the number) | filter → `GET /api/app/tickets?search&status&type&page&take` | Requester | AC27, AC28 |
| Status select | `status` (the seven statuses; empty means all, shown as the option "Semua status", `components/index.tsx`) | filter → `GET /api/app/tickets?search&status&type&page&take` (same request) | Requester | AC27 |
| Jenis Permintaan select | `type` (four types; empty means all, shown as the option "Semua jenis permintaan") | filter → `GET /api/app/tickets?search&status&type&page&take` (same request) | Requester | AC27 |
| Atur Ulang | – | clears `search`, `status`, `type`; shows only while a filter is active | Requester | AC27 |
| Table toolbar | count of tickets (`total`) | reload → `GET /api/app/tickets` (same request as the list) | Requester | AC21, AC24 |
| Row: Tiket (first data column) | `number` as `TKT-<number>` in bold, `title` below it | row click → ticket detail | Requester | AC14, AC19, AC21 |
| Row: Status | `status` as a pill with text (Baru, Diproses, Menunggu Pemohon, Selesai, Ditutup, Ditolak, Dibatalkan) | – | Requester | AC20, AC32 |
| Row: Jenis | `type` as a label (Gangguan, Permintaan Layanan, Permintaan Akses, Permintaan Proyek) | – | Requester | AC27 |
| Row: Prioritas | `priority`; the text "Belum ditetapkan" when it is empty | – | Requester | AC13 |
| Row: Target | `target_at` in Asia/Jakarta; the text "–" when it is empty | – | Requester | AC13 |
| Row: Diperbarui | `updated_at` in Asia/Jakarta, for example "16 Des 2026, 10.00" | – | Requester | AC26, AC31 |
| Pager | `page`, `take`, `total` | → `GET /api/app/tickets?page&take` | Requester | AC24, AC25 |

On a phone the row shows the title, the number, and the status (FRM-IT-03 §XVII). The tickets that wait for the Requester come first, then the latest change first. The order is not a column sort (BR14, AC26). The title text shows as typed, never as HTML (BR10, AC19).

### Create ticket `/ticket/new`

Floorplan: object page, create mode (DS-F03). Dialog test (`frontend-design`): the form has 4 fields and one group, so the field count passes. A dialog fails on two lines. S3 adds attachments to this form, and "Keluar" must stay reachable while the form has text (BR25, LG-09). A modal dialog blocks the user menu. So the form is a page.

```wireframe
Sidebar @sidebar | Buat Tiket @primary
Judul
Jenis permintaan
Kategori
Deskripsi
Jangan menulis kata sandi di deskripsi. @muted
Batal @muted | Buat Tiket @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Back link | fixed text "Tiket Saya" above the title, as on the detail (`ticket-create-page.tsx`) | → ticket list | Requester | – |
| Title block | fixed text "Buat Tiket" | – | Requester | – |
| Judul (input, required) | sends `title` (1 to 120 characters after trim). Helper text under the field: "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." (BR34) | – | Requester | AC5 to AC8, AC19, AC66 |
| Jenis permintaan (radio group, required) | sends `type`. Four options, each with one example: Gangguan ("Printer mati, VPN gagal, lupa kata sandi"), Permintaan Layanan ("Pasang aplikasi, pindah perangkat"), Permintaan Akses ("Akses baru ke menu ERP atau folder bersama"), Permintaan Proyek ("Aplikasi baru, fitur baru, laporan baru"). No type shows an approval text (BR3) | – | Requester | AC9, AC10 |
| Kategori (select, required) | reads the active categories (`id`, `name`); sends `category_id` | options → `GET /api/app/tickets/categories` | Requester | AC11 |
| Deskripsi (textarea, required) | sends `description` (1 to 4000 characters after trim). Helper text under the field warns against a password (BR30) | – | Requester | AC5 to AC7, AC55 |
| Buat Tiket (primary, footer) | sends `title`, `type`, `category_id`, `description`, `files` (S3), `idempotency_key` as multipart. The key is a UUID made once when the page opens (BR26). The button is busy while the request runs | submit → `POST /api/app/tickets` | Requester | AC1, AC17, AC40 to AC43 |
| Batal (footer) | – | → ticket list. With text in the form it opens the discard dialog first (BR32) | Requester | AC38, AC57 to AC59 |

The form has no field for priority, status, requester, or department (BR5, AC12). The form keeps no draft: a reload empties it (BR25, AC38). "Has text" means that the title or the description holds a character other than a space. Choosing a type or a category is not text.

After success the user goes to the ticket detail, and the toast reads "Tiket TKT-<number> dibuat" (FRM-IT-03 §XVII; the detail says who acts next, BR16).

### Ticket detail `/ticket/$number`

Floorplan: object page, display mode (DS-F03). Task: the Requester checks the status of an own ticket, and now and then edits or cancels it. The tasks of IT are in the files of S5 and S6.

The wireframe shows the Deskripsi tab. Balasan and Riwayat each open a separate panel.

```wireframe
Sidebar @sidebar | TKT-n Judul tiket @primary | Baru | Ubah | Batalkan Tiket @danger
Menunggu ditinjau tim IT. @muted
Deskripsi | Balasan (n) | Riwayat @muted
Deskripsi dan Lampiran
Jenis | Kategori | Departemen
Prioritas | Target | Staf IT
Pemohon | Dibuat | Diperbarui
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Back link | fixed text "Tiket Saya" for the Requester. S5 and S6 set the text for IT | → ticket list | each reader | – |
| Page data | all fields below come from one read of the ticket | load → `GET /api/app/tickets/:number` | each reader | AC22 |
| Title (`h1`) and status pill | `number` as `TKT-<number>`, `title`, `status` | – | each reader | AC14, AC19, AC32 |
| Ubah (header) | – | → edit ticket dialog. Shown only when `allowed_actions` holds `edit` | Requester | AC34, AC46 |
| Batalkan Tiket (header) | – | → cancel ticket dialog. Shown only when `allowed_actions` holds `cancel` | Requester | AC34 |
| Next-actor message (`Alert`) | derived from `status`: "Menunggu ditinjau tim IT." for `new` (the IT team acts next); "Tiket dibatalkan. Tidak ada tindakan lanjutan." for `cancelled`. The other statuses: S5, S6, and S10 `ui.md` | – | each reader | AC30 |
| Key facts, group "Informasi Tiket" | `type`, `category` (`name`), `department` (`display_name`, or `slug` when no name is set, or "Tanpa departemen"). From S5 `priority` and `target_at` are in the group "Penanganan" ([assignment/ui.md](assignment/ui.md)) | – | each reader | AC13, AC16, AC17 |
| Key facts, group "Pencatatan" | `requester` (`name`, the current name), `created_at`, `updated_at` | – | each reader | AC16, AC31 |
| Deskripsi section | `description` as plain text, line breaks kept | – | each reader | AC19 |
| Riwayat section (phone timeline or table, paged, 20 rows; the pager "Sebelumnya", "Berikutnya", and "n / total" shows only when the total is above 20, `ticket-history.tsx`) | each row: `type` as "Dibuat", "Diubah", or "Dibatalkan" (the later slices add their types); `actor` (`name`, the current name; "Sistem" when empty, S10); `created_at`; for an edit, each changed field with its `before` and `after` value as plain text | load and page → `GET /api/app/tickets/:number/changes?page&take` | each reader | AC29, AC19 |

When `allowed_actions` is empty (for example `cancelled`) the header shows no action at all (AC34). The buttons are a UX control: the backend decides (BR22). Edit and cancel are secondary decisions on an existing object. The primary action of the Requester is "Balas" in the composer (S3).

### Edit ticket (dialog)

Dialog test: 4 fields, one group, no line items, and the user stays on the detail. A dialog fits (DS-F04).

```wireframe
Ubah Tiket
Judul
Jenis permintaan
Kategori
Deskripsi
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Four fields | the same four fields, labels, limits, and helper text as the create page. Prefilled with the current `title`, `type`, `category` (`id`), `description`. When the current category is inactive (`is_active` false), the Kategori field shows it as the selected option, marked "(nonaktif)" (A7). The other options are the active categories | options → `GET /api/app/tickets/categories` (same as the create page) | Requester | AC46 to AC48, AC55, AC62 |
| Simpan (primary) | sends `title`, `type`, `category_id`, `description`, and `version` (the `version` of the detail that the page read) | submit → `PATCH /api/app/tickets/:number` | Requester | AC46, AC47, AC51, AC54 |
| Batal | – | closes the dialog; changes nothing | Requester | – |

The field is `type_category_locked` (boolean, required) in the ticket detail answer (`GET /api/app/tickets/:number` and the answer of `PATCH /api/app/tickets/:number`; the type is `ResponseTicketDTO` of `@ticketing/shared`). When it is `true` (BR33, AC64), the Jenis permintaan field (`type`) and the Kategori field (`category_id`) are disabled and show their stored values. Helper text under them: "Jenis dan kategori sudah ditetapkan oleh Admin IT dan tidak dapat diubah." The dialog still sends all four fields, with the stored `type` and `category_id`; the title and the description change as before. The server answers 409 with `code` `TYPE_CATEGORY_LOCKED` when a request names another type or category (a stale page). The dialog then shows the same helper text in an Alert, reloads the detail, and keeps the typed title and description. The field is `false` until an IT Admin changes the type or the category.

Focus starts in the Judul field. A save with no change closes the dialog and shows the toast "Perubahan disimpan" (AC54, A1). While a save runs, no user action (Escape, X, Batal, outside click) closes the dialog. Otherwise a dirty dialog asks "Buang isian?" on Escape, X, or "Batal", and ignores an outside click (`useDiscardGuard`, DS-O05).

### Cancel ticket (dialog)

Confirmation of an action that cannot be undone (DS-M03, DS-W04). The button label follows the business-cancel exception.

```wireframe
Batalkan tiket TKT-n?
Tiket yang dibatalkan tidak bisa dibuka lagi. @muted
Kembali @muted | Batalkan Tiket @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | `number` as `TKT-<number>`; fixed text | – | Requester | AC32 |
| Batalkan Tiket (destructive) | sends `version` only. No reason field (BR20) | submit → `POST /api/app/tickets/:number/cancel` | Requester | AC32, AC33, AC36 |
| Kembali | – | closes the dialog; changes nothing | Requester | – |

### Discard form (dialog)

Shown only when the create form has text and the user presses Batal or follows a menu link (BR32, user D1). `ConfirmDialog` shows it (DS-M03: the action loses unsaved work).

```wireframe
Buang isian tiket?
Isian yang belum dikirim akan hilang. @muted
Batal @muted | Buang @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | fixed text | – | Requester | AC57 |
| Buang | – | clears the form and goes to the target (ticket list or the clicked menu link). No request | Requester | AC57 |
| Batal | – | closes the dialog; the form keeps its text | Requester | AC58 |

### Logout confirm (dialog)

Shown only when the create form has text and the user chooses Keluar in the user menu (BR25, LG-09). With no text, Keluar acts at once as in S1 (`docs/modules/auth/ui.md`).

```wireframe
Keluar dari Ticketing?
Isian tiket yang belum dikirim akan hilang. @muted
Batal @muted | Keluar @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | fixed text | – | session | AC39 |
| Keluar | – | the logout of S1 (`POST /api/auth/logout`, exists), then the browser goes to the ERP end-session URL | session | AC39 |
| Batal | – | closes the dialog; the form keeps its text | session | – |

The app keeps no draft after the logout. The next person on the same browser sees an empty form (AC39, AB13).

## Permission matrix

The columns name the three Jabatan presets of FRM-IT-03 §IV ([rbac README](../rbac/README.md) → Actors and permissions). A person who holds keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no actor key: it passes non-actor keys only (rbac BR8). The cell says `deny` for each refusal. The code in brackets is the answer of the server: 403 for a missing key (before any row read), 404 for a ticket outside the key scope, 409 for a wrong status.

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` |
|---|---|---|---|---|
| see the menu entry "Tiket Saya" and open the list (`ticket:read-own`) | allow | deny (403) | deny (403) | deny (403) |
| create a ticket (`ticket:create`) | allow | deny (403) | deny (403) | deny (403) |
| open an own ticket (ticket reader gate) | allow | allow when assigned, else deny (404) | allow | allow |
| open the ticket of another person (same) | deny (404) | allow when assigned, else deny (404) | allow | allow |
| edit an own ticket in status `new` with no assignee (`ticket:update-own`) | allow | deny (403) | deny (403) | deny (403) |
| edit an own ticket in another status, or with an assignee (same) | deny (409) | deny (403) | deny (403) | deny (403) |
| cancel an own ticket in status `new` with no assignee (same) | allow | deny (403) | deny (403) | deny (403) |
| cancel an own ticket in another status, or with an assignee (same) | deny (409) | deny (403) | deny (403) | deny (403) |
| edit or cancel the ticket of another person (same) | deny (404) | deny (403) | deny (403) | deny (403) |

The IT Admin reads tickets from S5 (S5 BR22) and the IT Staff from S6 (S6 BR3). The web guard is a UX control. The backend is the authority (BR1, BR13).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| ticket list | paged (list pages from the server) | 20 | – | 30 s | 2026-12-16, user (Q3) |
| Riwayat section of the ticket detail | paged | 20 | – | 30 s | 2026-12-16, user (D3) |

Page size and `staleTime` are the template defaults. `ARC` or the plan can change them.

## List state in the URL (FD04)

| Screen | URL param | Control | Default |
|---|---|---|---|
| ticket list | `search` | search input | empty |
| ticket list | `status` | status select | all |
| ticket list | `type` | Jenis Permintaan select | all |
| ticket list | `page` | pager | 1 |
| ticket list | `take` | page size | 20 |
| ticket detail | `page` | pager of the Riwayat section | 1 |

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| create ticket | `title`, `type`, `category_id`, `description`, `files` (S3: rules and messages in [reply/ui.md](reply/ui.md)), and the hidden `idempotency_key` | 422 → the fields, for example "Judul wajib diisi."; 409 (same key, other text) → `Alert` "Tiket dari isian ini sudah dibuat. Periksa Tiket Saya sebelum membuat lagi." and a new key; 403 → the standard 403 page | planned |
| edit ticket | `title`, `type`, `category_id`, `description`, and the hidden `version` | 422 → the fields; 409 (stale) or 409 (wrong status) → toast "Tiket sudah berubah. Data dimuat ulang." and a reload of the detail; 404 → the not-found state; 403 → the standard 403 page | planned |
| cancel ticket | the hidden `version` | 409 (stale) or 409 (wrong status) → toast "Tiket sudah berubah. Data dimuat ulang." and a reload; 404 → the not-found state | planned |

Success toasts: "Tiket TKT-<number> dibuat", "Perubahan disimpan", "Tiket TKT-<number> dibatalkan". The detail shows the new values at once.

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| ticket list | `TableSkeleton` in the table region only | headline "Belum ada tiket"; text "Buat tiket untuk meminta bantuan tim IT."; action "Buat Tiket" | headline "Tiket tidak dapat dimuat"; action "Coba lagi" | the standard 403 page; the menu hides the entry |
| ticket list, filter finds nothing | – | headline "Tiket tidak ditemukan"; text "Ubah pencarian atau filter." | – | – |
| create ticket | the categories load in the Kategori field only; the select shows its spinner | – | text under the Kategori field "Kategori tidak dapat dimuat." with the link button "Coba lagi"; the form cannot send | the standard 403 page |
| ticket detail | skeleton in the page body | – | headline "Tiket tidak dapat dimuat"; action "Coba lagi" | the standard 403 page |
| ticket detail, ticket missing or of another person | – | headline "Tiket tidak ditemukan"; text "Periksa nomor tiket atau kembali ke Tiket Saya."; action "Tiket Saya" | – | – |
| Riwayat section | skeleton in the section only | – (a ticket always has a "Dibuat" row) | headline "Riwayat tidak dapat dimuat"; action "Coba lagi" | – |
| edit ticket, cancel ticket | Simpan and Batalkan Tiket show "Menyimpan..." and "Membatalkan..." and stay busy | – | field message or toast (see Forms) | – |

The loading and error states use the standard of `docs/DESIGN.md`. A "not found" for a ticket of another person is the same state as a missing ticket (BR12, AB10). The screen never says that the ticket exists.

## Build notes for the plan

- The radio group for the request type needs a shadcn `radio-group` block. `apps/web/src/components/ui/` has none today. Add it as DS-N04 says.
- The labels of statuses and types go in one feature file (`ticket.labels.ts`), as `docs/DESIGN.md` and `frontend-design` ask.
- The "form has text" flag lives in a small jotai atom outside the feature (`apps/web/src/lib/`). The create page sets it. The logout item of `components/layout/` reads it. Features do not import each other.

## Software request types and categories

Status: implemented on `feature/ticket-software-types`, 2026-12-18 ([README](README.md#software-request-types-and-categories), BR35 to BR44). The labels and examples of this section replace the labels in the rows above.

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Jenis permintaan (radio group, required) on "Buat Tiket" | sends `type`. Five options, each with one example: Error Sistem ("Transaksi POS gagal disimpan, laporan ERP tidak muncul"), Permintaan Perubahan ("Tambah kolom di laporan, ubah alur persetujuan cuti di HRIS"), Permintaan Akses ("Akun baru atau tambah hak menu di ERP, POS, HRIS"), Pengembangan Baru ("Modul baru, integrasi POS ke ERP, aplikasi baru"), Pengadaan ("Lisensi software, langganan aplikasi, laptop atau server baru"). No type shows an approval text | – | Requester | AC67, AC70 |
| Jenis permintaan (edit dialog) | the five options and examples of the create form | – | Requester | AC67 |
| Jenis Permintaan select (ticket list) | `type` (five types; empty means all, shown as "Semua jenis permintaan") | filter → `GET /api/app/tickets` (same request) | Requester | AC73 |
| Row: Jenis, detail and history | `type` as a label of BR35 | – | Requester | AC69, AC72 |
| Kategori (select) | the active categories; after the move: ERP, POS, HRIS, DRP, Lainnya | options → `GET /api/app/tickets/categories` | Requester | AC74, AC75 |

The same labels show in the assignment queue, its rows and the change type dialog ([assignment ui.md](assignment/ui.md)). They also show in the Jenis Permintaan select of the calendar ([it-calendar ui.md](../it-calendar/ui.md)). Keep one label source for every screen, so the labels stay equal.

The assign dialog shows the helper "Tiket proyek tidak punya usulan. Isi target sendiri." for `project`. For `procurement` it shows "Tiket pengadaan tidak punya usulan. Isi target sendiri." (BR40, AC71).

## Fiori DataTable (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-data-table.md`](../../plans/2026-12-24-fiori-data-table.md)). Rules and examples: that plan → `## Discovery` (BR1–BR4, BR9, AC1, AC6, AC7, AC8, AC10, AC15). This section changes the table of "Tiket Saya" `/ticket` only. Data, endpoints, permissions, list mode (paged), order, and URL state do not change.

| Width | Rows |
|---|---|
| Container at least the full width of the table | `DataTable`, every column in the header |
| Narrower container, from `md` (768 px) | `DataTable` with pop-in: Jenis, Prioritas, Diperbarui leave the header and show in one pop-in line under each row. No sideways scroll (842/718 px at 1024 px before this change) |
| Below `md` | Cards, unchanged |

| Columns that stay | Pop-in columns, in this order |
|---|---|
| Tiket, Status, Target | Jenis, Prioritas ("Belum ditetapkan" when empty), Diperbarui |

```wireframe
Tiket (n) | Muat ulang @muted
Tiket | Status | Target
TKT-12 Printer lantai 2 macet | Diproses | 27 Des 2026, 10.00
Jenis: Error Sistem · Prioritas: Sedang · Diperbarui: 24 Des 2026, 09.15 @muted
< 1 2 3 > @muted
```

| Element (changed) | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Row: Target | `target_at` and the mark; cell and header right aligned, `tabular-nums` (DS-G03) | – | Requester | AC10 |
| Row: Diperbarui | `updated_at`; right aligned, `tabular-nums`; in the pop-in line it keeps `tabular-nums` | – | Requester | AC10 |
| Row: Jenis, Prioritas, Diperbarui | pop-in columns: no pin control; in the pop-in line as "Label: value" | – | Requester | AC1 |
| Table text | 12 px headers (bold uppercase) and cells | – | Requester | AC8 |
