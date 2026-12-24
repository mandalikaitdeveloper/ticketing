# Ticket work and close — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Base screens: [`../ui.md`](../ui.md) (S2), [`../reply/ui.md`](../reply/ui.md) (S3), [`../assignment/ui.md`](../assignment/ui.md) (S5). Feature code: `apps/web/src/features/ticket/` (provisional). Routes: `apps/web/src/app/(application)/ticket/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S6: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S6 has one new screen ("Antrean Saya", screen name `worklist`) and five new dialogs (start confirm, request info, resolve, still broken, close confirm). It changes three screens: the ticket detail, the S2 list "Tiket Saya", and the S5 queue "Penugasan Tiket". The user answered the design choices D1 to D4 (README → Clarifications).

## Screen flow

The IT Staff enters through the menu entry "Antrean Saya". After the login the IT Staff lands on `/ticket/worklist` (BR31). A person who holds the IT Admin keys and `ticket:read-assigned` also has the entry. The Requester keeps "Tiket Saya". A session without `ticket:read-assigned` has no "Antrean Saya".

```mermaid
flowchart LR
  home["/ home of the IT Staff"] -->|"redirect"| worklist["/ticket/worklist Antrean Saya"]
  menu["menu: Antrean Saya"] --> worklist
  worklist -->|"row"| detail["/ticket/$number Detail Tiket"]
  worklist -->|"row menu: Mulai Proses"| start{{"Mulai proses TKT-n?"}}
  worklist -->|"row menu: Tutup Tiket"| close{{"Tutup tiket TKT-n?"}}
  detail -->|"Mulai Proses"| start
  detail -->|"Minta Info"| info{{"Minta Info"}}
  detail -->|"Tandai Selesai"| resolve{{"Tandai Selesai"}}
  detail -->|"Tutup Tiket"| close
  detail -->|"Masih Bermasalah (Requester)"| reopen{{"Masih Bermasalah"}}
  queue["/ticket/assignment Penugasan Tiket (S5)"] -->|"row menu: Tutup Tiket"| close
```

Each dialog returns to the place that opened it after its action. "Batal" closes a dialog and changes nothing. A row that no longer matches its tab leaves the list after an action (the list reloads). The Requester reaches the detail from "Tiket Saya" and answers a question with the reply composer of S3 (no dialog). The IT Admin reaches the detail from "Penugasan Tiket" as in S5.

## Screens

Names in the first column are the `Screen` names of README → Acceptance criteria. "Antrean Saya" is the screen `Antrean Saya`; the other screens use the names of S2, S3, and S5.

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| Antrean Saya (`worklist`) | `/ticket/worklist` (`app/(application)/ticket/worklist.tsx`) | The assignee finds own tickets and works on them | `ticket:read-assigned`; actions need `ticket:work`, `ticket:close-assigned` | Mulai Proses, Tutup Tiket (worker) | planned |
| ticket detail (changed) | `/ticket/$number` | Every holder of a read key reads the ticket and acts on it | `ticketing:ticket:read-own` (own), `ticketing:ticket:read-assigned` (assigned to the person now), `ticketing:ticket:read-all` (any) | Mulai Proses, Minta Info, Tandai Selesai (worker); Tutup Tiket (worker or IT Admin); Masih Bermasalah (Requester); Balas (all three); S2, S3, S5 actions unchanged | planned |
| Tiket Saya (S2 `ticket list`, changed) | `/ticket` | Shows the tickets that wait for the Requester first, and the lateness mark | Requester | Buat Tiket (same) | planned |
| Penugasan Tiket (S5 `queue`, changed) | `/ticket/assignment` | Shows the lateness mark; the row menu gets "Tutup Tiket" | IT Admin | Tutup Tiket (IT Admin) plus the S5 actions | planned |
| start confirm | on Antrean Saya and on the detail | Confirm the start of a ticket (D2) | worker | Mulai Proses (worker) | planned |
| request info dialog | on the detail | Ask the Requester a question | worker | Kirim Pertanyaan (worker) | planned |
| resolve dialog | on the detail | Write the solution and mark the ticket resolved | worker | Tandai Selesai (worker) | planned |
| still broken dialog | on the detail | The Requester refuses the solution with an explanation | Requester | Kirim (Requester) | planned |
| close confirm | on Antrean Saya, the S5 queue, and the detail | Confirm the close of a resolved ticket | worker or IT Admin | Tutup Tiket (same) | planned |
| menu | the sidebar | The entry "Antrean Saya" and the IT Staff home page | `ticket:read-assigned` | – | planned |

"Worker" means the assignee of the ticket who holds `ticket:work` at the request (BR4, user Q2). The key alone is not enough: the person must be the assignee of that ticket. A non-assignee with `ticket:work` gets 404 on start. An `is_system` account without `ticket:work` is never a worker (actor key, rbac BR8). History: replaced `ticketing:role:it-staff` and the derived role (rbac, 2026-12-17).

### Menu and home (BR31)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Antrean Saya | a person who holds `ticket:read-assigned` (the queue lists the assigned tickets). Not to an `is_system` account without a person key row | `ticket:read-assigned` held in the session | AC70 |
| Home page `/` | the IT Staff goes to `/ticket/worklist` (FRM-IT-03 §XVI). The IT Admin keeps `/ticket/assignment` (S5 D1). The Requester keeps `/ticket` (S2 D2) | session | AC70 |

"Tiket Saya" shows only with `ticket:read-own` (S2). The menu reads the key list from `GET /api/app/me`, as in S2.

## Elements

### Antrean Saya `/ticket/worklist`

Floorplan: worklist with three view tabs (DS-F02). **Known deviation from DS-F02:** the screen has a filter row (search, Status, Prioritas) and its tabs show no counts, because the user asked for these filters (README BR2, Q3, D3). `docs/DESIGN.md` → Known Deviations lists it. Task: the assignee picks the next ticket and works on it, many times a day. The list has no primary action: nobody creates a ticket here. The list is paged (user Q3).

```wireframe
Sidebar @sidebar | Antrean Saya @primary
Aktif | Perlu Ditutup | Riwayat
Cari tiket | Status | Prioritas | Atur Ulang @muted
Tiket (n) | Muat Ulang @muted
Table @table
< 1 2 3 > @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Antrean Saya" and "Tiket yang ditugaskan kepada Anda." | – | worker | – |
| View tabs | `tab`: "Aktif" (`active`, the default), "Perlu Ditutup" (`to_close`), "Riwayat" (`history`). The tabs show no count: counters come with S7 | switch → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` | worker | AC1, AC2 |
| Search | `search` (typed text, 100 characters at most; matches the title and the number) | filter → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` (same request) | worker | AC1 |
| Status select | `status`. In "Aktif": Baru, Diproses, Menunggu Pemohon. In "Riwayat": Ditutup, Ditolak, Dibatalkan. Empty means all statuses of the tab. Hidden in "Perlu Ditutup" (one status only) | filter → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` (same request) | worker | AC1 |
| Prioritas select | `priority` (Tinggi, Sedang, Rendah; empty means all) | filter → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` (same request) | worker | AC1 |
| Atur Ulang | – | clears `search`, `status`, `priority`; keeps the tab. Shows only while a filter is set | worker | – |
| Table toolbar | count of tickets (`total`) | reload → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` (same request) | worker | AC5 |
| Row: Tiket (first data column) | `number` as `TKT-<number>` in bold, `title` below it | row click → ticket detail | worker | AC1 |
| Row: Pemohon | `requester` (`name`), `department` (`display_name`, or `slug`, or "Tanpa departemen") | – | worker | AC1 |
| Row: Status | `status` as a pill with text (the labels of the S2 list) | – | worker | AC1 |
| Row: Prioritas | `priority` as a label | – | worker | AC1 |
| Row: Target | `target_at` in Asia/Jakarta, and beside it the mark from `target_mark`: "Lewat target" (negative pill) or "Tepat waktu" (positive pill); no mark when null | – | worker | AC4, AC56, AC57 |
| Row: Diperbarui (only in "Perlu Ditutup" and "Riwayat") | `updated_at` in Asia/Jakarta | – | worker | AC6 |
| Row menu "Pilih aksi" (last column) | items from `allowed_actions` of the row: "Mulai Proses" when it holds `start`; "Tutup Tiket" when it holds `close`. "Tutup Tiket" is disabled while `close_open` is false, with the text "Dapat ditutup mulai <waktu>". A row with no item has no menu (D1) | Mulai Proses → start confirm; Tutup Tiket → close confirm | worker | AC10, AC47, AC51 |
| Pager | `page`, `take`, `total` | → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` (same request) | worker | AC5 |

Order: "Aktif" shows the nearest target first. "Perlu Ditutup" and "Riwayat" show the latest change first (user Q3). The list never sorts by column. On a phone the row shows the title, the number, the status, and the mark. Text shows as typed, never as HTML (BR30).

### Ticket detail `/ticket/$number` (changed by S6)

Floorplan: object page, display mode (DS-F03). This section lists only what S6 adds or changes. The other elements keep the rows of [`../ui.md`](../ui.md), [`../reply/ui.md`](../reply/ui.md), and [`../assignment/ui.md`](../assignment/ui.md). Task: the worker moves the ticket to the next status. The Requester answers or checks the result. The IT Admin watches and closes.

The wireframe shows the Deskripsi tab. Balasan and Riwayat each open a separate panel.

```wireframe
Sidebar @sidebar | TKT-n Judul tiket @primary | Diproses | Tandai Selesai @primary | Minta Info
Sedang dikerjakan oleh Staf IT. @muted
Deskripsi | Balasan (n) | Riwayat @muted
Deskripsi dan Lampiran
Solusi
Jenis | Kategori | Departemen
Prioritas | Target · Lewat target | Staf IT
Respons pertama | Dapat ditutup mulai
Pemohon | Dibuat | Diperbarui
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Back link | "Antrean Saya" for the worker. "Tiket Saya" for the Requester. "Penugasan Tiket" for the IT Admin | → the list of the home page of the person | all | – |
| Page data (changed) | the fields of S2, S3, and S5, plus `target_mark`, `first_responded_at`, `resolved_at`, `close_allowed_at`, and `solution`. The IT Staff reads only a ticket assigned to that person now; another ticket shows the not-found state | load → `GET /api/app/tickets/:number` | Requester (own), IT Staff (assigned), IT Admin (any) | AC7, AC8, AC9 |
| Mulai Proses (header, primary) | – | → start confirm. Shown only when `allowed_actions` holds `start` | worker | AC10, AC12, AC13 |
| Tandai Selesai (header, primary) | – | → resolve dialog. Shown only when `allowed_actions` holds `resolve` | worker | AC19 |
| Minta Info (header) | – | → request info dialog. Shown only when `allowed_actions` holds `request_info` | worker | AC16 |
| Tutup Tiket (header, primary for the worker and the IT Admin while `resolved`) | – | → close confirm. Shown when `allowed_actions` holds `close`. Disabled while `close_open` is false, with the helper text "Dapat ditutup mulai <waktu>" (`close_allowed_at`) | worker, IT Admin | AC47, AC48, AC51, AC55 |
| Masih Bermasalah (header, primary for the Requester while `resolved`) | – | → still broken dialog. Shown only when `allowed_actions` holds `reopen` | Requester | AC21, AC23 |
| Next-actor message (`Alert`, changed) | from `status` and the viewer: `new` with an assignee: "Ditugaskan ke <nama staf>. Menunggu pekerjaan dimulai." (S5). `in_progress`: "Sedang dikerjakan oleh <nama staf>." `waiting_requester`: for the Requester the text of S10 BR17 ([../automation/ui.md](../automation/ui.md)); for IT "Menunggu jawaban pemohon." `resolved`: for the Requester "Periksa solusinya. Pilih Masih Bermasalah jika masalah belum selesai."; for IT "Menunggu penutupan." `closed`: "Tiket ditutup. Tidak ada tindakan lanjutan.", and with `close_reason` the text of S10 | – | all | AC16, AC19, AC30 |
| Key facts, group "Penanganan" (changed) | adds the mark from `target_mark` beside the target ("Lewat target" or "Tepat waktu"), "Respons pertama" from `first_responded_at` ("Belum ada" when null), and "Dapat ditutup mulai" from `close_allowed_at` (shown only while `resolved`) | – | all | AC46, AC51, AC56 to AC60 |
| Solusi section (new; above Deskripsi) | `solution` (`body` as plain text with line breaks kept, `sender` `name`, `created_at`). Shown only while the status is `resolved`, or `closed` after a resolve. The server sends `solution` null after a close without response (C4), so the web adds no rule. Its files are in the thread entry | – | all | AC19, AC39 |
| Thread row (changed) | adds the kind label from `kind`: "Balasan", "Pertanyaan", "Solusi", or "Penjelasan Masih Bermasalah". `sender_role` shows "Pemohon", "Staf IT", or "Admin IT". A question row has an emphasis border so the Requester finds it | load and page → `GET /api/app/tickets/:number/replies?page&take` | all | AC26, AC37, AC38 |
| Hapus Balasan, Hapus (per item, S3) | unchanged: shown only when `removable`. IT items and the entries of kind question, solution, and explanation are never `removable` | S3 dialogs | Requester | AC40, AC41 |
| Composer (S3, changed) | shown when `allowed_actions` holds `reply`: for the Requester in `new`, `in_progress`, and `waiting_requester`; for the worker and the IT Admin in the same statuses. For the Requester in `waiting_requester` the button reads "Kirim Tanggapan". The button is not primary while the header has a primary action (DS-B01) | submit → `POST /api/app/tickets/:number/replies` (multipart) | all | AC26, AC27, AC29, AC30, AC31 |
| Riwayat section (changed) | the new row types: "Mulai diproses", "Informasi diminta", "Informasi diterima" (with the old and the new target), "Selesai", "Dibuka kembali", "Ditutup" (`TICKET_CHANGE_LABELS` in `ticket.labels.ts`). Each row names the `actor` and the time | load and page → `GET /api/app/tickets/:number/changes?page&take` | all | AC65 |

The header holds at most three actions: the S5 actions of the IT Admin, or the work actions of the worker. An IT Admin who is the assignee sees both sets; the header then puts the S5 actions in a "Lainnya" menu, and keeps the work action and "Tutup Tiket" visible. The page has one primary action at most (DS-B01). The buttons are a UX control: the backend decides (BR4, BR20, BR21).

### Tiket Saya `/ticket` (S2 ticket list, changed by S6)

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Table order | the server puts `waiting_requester` first; the rest keeps the S2 order (BR29) | load → `GET /api/app/tickets?search&status&type&page&take` (S2) | Requester | AC68 |
| Row: Status | `status`. A `waiting_requester` row also shows the pill "Perlu tanggapan Anda" | – | Requester | AC68 |
| Row: Target | `target_at` and the mark from `target_mark` | – | Requester | AC59 |

### Penugasan Tiket `/ticket/assignment` (S5 queue, changed by S6)

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Row: Target ("Sudah Ditugaskan") | `target_at` and the mark from `target_mark` | – | IT Admin | AC57 |
| Row menu "Pilih aksi" | adds "Tutup Tiket" when `allowed_actions` holds `close`, disabled while `close_open` is false, with the text "Dapat ditutup mulai <waktu>" (`close_allowed_at`, D4). The filter "Selesai" of S5 finds these rows | → close confirm | IT Admin | AC48, AC55 |

### Start confirm (dialog)

Confirmation (DS-M03), chosen by the user (D2). The action cannot be undone: no action returns a ticket to `new`.

```wireframe
Mulai proses TKT-n?
Status berubah menjadi Diproses. Pemohon melihat bahwa tiket sedang dikerjakan. @muted
Batal @muted | Mulai Proses @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question | `number` as `TKT-<number>`, `title` as muted text | – | worker | AC10 |
| Mulai Proses (primary) | sends `version`. Busy text "Memulai..." | submit → `POST /api/app/tickets/:number/start` | worker | AC10 to AC15 |
| Batal | – | closes the dialog; changes nothing | worker | – |

### Request info dialog

Dialog test: one text field and a file dropzone, one group; the user stays on the detail. A dialog fits (DS-F04).

```wireframe
Minta Info TKT-n
Pertanyaan
Lampiran
Pemohon membaca pertanyaan ini. Target berhenti sampai pemohon menjawab. @muted
Batal @muted | Kirim Pertanyaan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Pertanyaan (textarea, required) | sends `body` (1 to 2000 characters after trim). A character counter shows | – | worker | AC16, AC17 |
| Lampiran (dropzone) | sends `files` (0 to 3). The helper text and the local check of S3 | – | worker | AC24 |
| Kirim Pertanyaan (primary) | sends `body`, `files`, `version`, and `idempotency_key` (one UUID per dialog open). Busy text "Mengirim..." | submit → `POST /api/app/tickets/:number/request-info` (multipart) | worker | AC16 to AC18 |
| Batal | – | closes the dialog; drops the text | worker | – |

### Resolve dialog

Same dialog test as the request info dialog.

```wireframe
Tandai Selesai TKT-n
Solusi
Lampiran
Pemohon membaca solusi ini dan dapat memilih Masih Bermasalah. @muted
Batal @muted | Tandai Selesai @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Solusi (textarea, required) | sends `body` (1 to 2000 characters after trim). A character counter shows | – | worker | AC19 |
| Lampiran (dropzone) | sends `files` (0 to 3) | – | worker | AC24 |
| Tandai Selesai (primary) | sends `body`, `files`, `version`, and `idempotency_key`. Busy text "Menyimpan..." | submit → `POST /api/app/tickets/:number/resolve` (multipart) | worker | AC19, AC20, AC66 |
| Batal | – | closes the dialog; drops the text | worker | – |

### Still broken dialog

Name on the screen: "Masih Bermasalah". Same dialog test.

```wireframe
Masih Bermasalah TKT-n
Penjelasan
Lampiran
Tiket kembali ke Staf IT dengan status Diproses. @muted
Batal @muted | Kirim @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Penjelasan (textarea, required) | sends `body` (1 to 2000 characters after trim). Helper text "Jangan menulis kata sandi." (S3 A6) | – | Requester | AC21, AC22 |
| Lampiran (dropzone) | sends `files` (0 to 3) | – | Requester | AC25 |
| Kirim (primary) | sends `body`, `files`, `version`, and `idempotency_key`. Busy text "Mengirim..." | submit → `POST /api/app/tickets/:number/reopen` (multipart) | Requester | AC21 to AC23 |
| Batal | – | closes the dialog; drops the text | Requester | – |

### Close confirm (dialog)

Confirmation of a final action (DS-M03, DS-W04). No reason field (BR20).

```wireframe
Tutup tiket TKT-n?
Tiket yang ditutup tidak dapat dibuka lagi. Pemohon membuat tiket baru jika masalah muncul lagi. @muted
Batal @muted | Tutup Tiket @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question | `number` as `TKT-<number>`, `title` as muted text | – | worker, IT Admin | AC47 |
| Tutup Tiket (primary) | sends `version`. Busy text "Menutup..." | submit → `POST /api/app/tickets/:number/close` | worker, IT Admin | AC47 to AC55 |
| Batal | – | closes the dialog; changes nothing | worker, IT Admin | – |

## Permission matrix

The columns name key holders ([rbac README](../../rbac/README.md)); a person with keys of several presets gets the union (rbac BR7). "IT Staff (assignee)" holds the IT Staff keys on a ticket assigned to that person. "IT Staff (other)" holds them on a ticket of another assignee or with no assignee. "IT Admin" holds the IT Admin keys and is not the assignee. "IT Admin (assignee)" also holds `ticket:work` and is the assignee (user Q2). The `is_system` column is an account with no actor key (never an assignee). The code in brackets is the answer of the server: 403 for a missing key (before any row read), 404 for a ticket outside the key scope.

| Action (permission) | Requester (owner) | IT Staff (assignee) | IT Staff (other) | IT Admin | IT Admin (assignee) | `is_system` |
|---|---|---|---|---|---|---|
| open "Antrean Saya" (`ticket:read-assigned`) | deny (403) | allow | allow (own list) | deny (403) | allow | deny (403) |
| open the detail, history, thread, and files (ticket reader gate) | allow | allow | deny (404) | allow | allow | allow |
| start a `new` assigned ticket (worker) | deny (403) | allow | deny (404) | deny (403) | allow | deny (403) |
| request info on an `in_progress` ticket (worker) | deny (403) | allow | deny (404) | deny (403) | allow | deny (403) |
| resolve an `in_progress` ticket (worker) | deny (403) | allow | deny (404) | deny (403) | allow | deny (403) |
| start, request info, or resolve in a status that the validator does not list (worker) | deny (403) | deny (409) | deny (404) | deny (403) | deny (409) | deny (403) |
| reply on a `new`, `in_progress`, or `waiting_requester` ticket (reader gate, then the actor rule) | allow | allow | deny (404) | allow | allow | allow |
| reply on a `resolved`, `closed`, `rejected`, or `cancelled` ticket (same) | deny (409) | deny (409) | deny (404) | deny (409) | deny (409) | deny (409) |
| "Masih Bermasalah" on a `resolved` ticket (Requester gate) | allow | deny (403) | deny (403) | deny (403) | deny (403) | deny (403) |
| close a `resolved` ticket after the grace period (worker or IT Admin) | deny (403) | allow | deny (404) | allow | allow | allow |
| close a `resolved` ticket before the grace period (same) | deny (403) | deny (409) | deny (404) | deny (409) | deny (409) | deny (409) |
| close a ticket in another status (same) | deny (403) | deny (409) | deny (404) | deny (409) | deny (409) | deny (409) |
| delete an IT reply, a question, a solution, or an explanation (Requester gate of S3) | deny (404 or 409) | deny (403) | deny (403) | deny (403) | deny (403) | deny (403) |

The Requester gets 404 on an IT item (S3 AB26) and 409 on an own explanation (A5). The web guard is a UX control. The backend is the authority.

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| Antrean Saya, tab "Aktif" | paged | 20 | – | 30 s | 2026-12-16, user (Q3) |
| Antrean Saya, tab "Perlu Ditutup" | paged | 20 | – | 30 s | 2026-12-16, user (Q3) |
| Antrean Saya, tab "Riwayat" | paged | 20 | – | 30 s | 2026-12-16, user (Q3) |

The S2, S3, and S5 lists keep their modes.

## List state in the URL (FD04)

| Screen | URL param | Control | Default |
|---|---|---|---|
| Antrean Saya | `tab` | view tabs | `active` |
| Antrean Saya | `search` | search input | empty |
| Antrean Saya | `status` | status select | all statuses of the tab |
| Antrean Saya | `priority` | Prioritas select | all |
| Antrean Saya | `page` | pager | 1 |
| Antrean Saya | `take` | page size | 20 |

A switch of the tab drops `status` and `page`, and keeps `search` and `priority`.

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| start | the hidden `version` | 409 → toast "Tiket sudah berubah. Data dimuat ulang." and a reload; 404 → the not-found state; 403 → the standard 403 page | planned |
| request info | `body`, `files`, the hidden `version` and `idempotency_key` | 422 → the field or the file row; 409 → the toast and a reload; 413 → "Berkas terlalu besar" | planned |
| resolve | the same as request info | the same | planned |
| still broken | the same as request info | the same | planned |
| close | the hidden `version` | 409 for the grace period → toast "Tiket belum dapat ditutup. Dapat ditutup mulai <waktu>."; other 409 → the toast and a reload | planned |

Success toasts: "Tiket TKT-<number> mulai diproses", "Pertanyaan terkirim", "Tiket TKT-<number> ditandai selesai", "Tiket TKT-<number> kembali diproses", "Tiket TKT-<number> ditutup". A double click sends one request, because the button stays busy (AC66).

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Antrean Saya, "Aktif", no filter | `TableSkeleton` in the table region only | headline "Tidak ada tiket aktif"; text "Tiket yang ditugaskan kepada Anda muncul di sini." | headline "Antrean tidak dapat dimuat"; action "Coba Lagi" | the standard 403 page; the menu hides the entry |
| Antrean Saya, "Perlu Ditutup", no filter | the same | headline "Tidak ada tiket yang perlu ditutup"; text "Tiket yang sudah selesai dan siap ditutup muncul di sini." | the same | the same |
| Antrean Saya, "Riwayat", no filter | the same | headline "Belum ada riwayat"; text "Tiket yang sudah Anda tutup muncul di sini." | the same | the same |
| Antrean Saya, search or filter finds nothing | – | headline "Tiket tidak ditemukan"; text "Ubah pencarian atau filter." | – | – |
| ticket detail (IT Staff), number missing or not assigned | – | headline "Tiket tidak ditemukan"; text "Periksa nomor tiket atau kembali ke Antrean Saya."; action "Antrean Saya" | – | – |
| start, request info, resolve, still broken, close | the button shows its busy text | – | field message or toast (see Forms) | – |

A missing ticket and a ticket of another assignee give the same state (BR3).

## Build notes for the plan

- The five dialogs and the composer use `allowed_actions`, `version`, `close_open`, and `close_allowed_at` of the answer. The web never copies the validator. The web compares no time: the server sends `close_open` (S10 BR24). `close_allowed_at` is only for the text.
- The text dialogs reuse the dropzone and the local file check of S3.
- The labels of the new kinds, history types, marks, and messages go in `ticket.labels.ts` (S2 build note).
- The mark comes from the server at the time of the read. The web does not compute it. A page left open does not update the mark until the next read.

## Fiori DataTable (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-data-table.md`](../../../plans/2026-12-24-fiori-data-table.md)). Rules and examples: that plan → `## Discovery` (BR1–BR4, BR9, AC2, AC6, AC8, AC10). This section changes the table of "Antrean Saya" `/ticket/worklist` only. Data, endpoints, permissions, list mode (paged), order, tabs, filters, and URL state do not change.

| Width | Rows |
|---|---|
| From `lg`, container at least the full width of the table | `DataTable`, every column in the header |
| From `lg`, narrower container | Pop-in: Pemohon, Prioritas, Diperbarui leave the header. No sideways scroll (CDP estimate with 12 px text: "Perlu Ditutup" 824/718 px at 1024 px without pop-in) |
| Below `lg` | Cards, unchanged |

| Columns that stay | Pop-in columns, in this order |
|---|---|
| Tiket, Status, Target, Aksi | Pemohon (name and department, the department in brackets), Prioritas, Diperbarui (not on "Aktif") |

```wireframe
Tiket (n) | Muat Ulang @muted
Tiket | Status | Target | Aksi
TKT-10 Kabel LAN ruang rapat | Diproses | 23 Des 2026, 15.00 Lewat target | Pilih aksi @muted
Pemohon: Rina Pemohon (keuangan) · Prioritas: Tinggi · Diperbarui: 24 Des 2026, 08.00 @muted
< 1 2 3 > @muted
```

| Element (changed) | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Row: Target | `target_at` and the mark; cell and header right aligned, `tabular-nums` (DS-G03) | – | worker | AC10 |
| Row: Diperbarui | `updated_at`; right aligned, `tabular-nums` | – | worker | AC10 |
| Row: Pemohon, Prioritas, Diperbarui | pop-in columns: no pin control; in the pop-in line as "Label: value" | – | worker | AC2 |
| Table text | 12 px headers (bold uppercase) and cells | – | worker | AC8 |
