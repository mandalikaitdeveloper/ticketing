# Ticket reply and attachment — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). S2 screens: [../ui.md](../ui.md). Feature code: `apps/web/src/features/ticket/` (provisional). Routes: `apps/web/src/app/(application)/ticket/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S3: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S3 adds no route and no menu entry. It changes two S2 screens: create ticket and ticket detail. It adds two confirm dialogs and one photo viewer. The create page and the two delete dialogs are for the Requester only. From S6 the assigned IT Staff and the IT Admin also read the thread and the files, and reply (S6 BR3, BR10; [../work/ui.md](../work/ui.md)).

An `Elements` row below is marked `added` or `changed`. The S2 rows that S3 does not name stay as they are in [../ui.md](../ui.md). The S2 files are not edited here: README → Delta to module-level docs lists each change that they need.

## Screen flow

The entry points are those of S2: the menu "Tiket Saya", the home page of the Requester, and the ticket list. S3 adds the places that follow.

```mermaid
flowchart LR
  list["/ticket Tiket Saya"] -->|"Buat Tiket"| create["/ticket/new Buat Tiket (changed)"]
  list -->|"row"| detail["/ticket/$number Detail Tiket (changed)"]
  create -->|"Buat Tiket, with or without files"| detail
  detail -->|"Balas"| detail
  detail -->|"Buka (PNG, JPG)"| viewer{{"Photo viewer"}}
  detail -->|"Buka (PDF) or Unduh (TXT)"| file["Browser tab or download"]
  detail -->|"Hapus Balasan"| delr{{"Hapus balasan?"}}
  detail -->|"Hapus Lampiran"| dela{{"Hapus lampiran?"}}
  delr -->|"Hapus"| detail
  dela -->|"Hapus"| detail
```

"Batal" in a dialog closes it and keeps the page. "Balas" posts the reply and keeps the user on the page. A PNG or JPG file opens in a viewer dialog. A PDF opens in a new browser tab. A TXT file downloads.

## Screens

Names in the first column are the `Screen` names of README → Acceptance criteria.

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| create ticket (changed) | `/ticket/new` | Create one ticket, with up to 3 files | `ticket:create` | Buat Tiket, Batal (same) | planned |
| ticket detail (changed) | `/ticket/$number` | Read the files and the replies of a ticket, and reply | Ticket reader gate: Requester (own), IT Staff (assigned), IT Admin (any) | Balas (a reply key by scope: `ticketing:ticket:reply-own`, `-assigned`, or `-all`; by status), Buka, Unduh (each reader), Hapus (Requester, by status) | planned |
| photo viewer (dialog) | on `/ticket/$number` | Show a PNG or JPG file of a ticket in the read scope | Ticket reader gate | Tutup, Coba lagi (same) | planned |
| delete reply (dialog) | on `/ticket/$number` | Confirm the delete of an own reply | `ticket:reply-own` | Hapus (same, status `new`, `in_progress`, or `waiting_requester`) | planned |
| delete attachment (dialog) | on `/ticket/$number` | Confirm the delete of an own file | `ticket:reply-own` | Hapus (same, same statuses) | planned |

The server checks the per-action key of each row (`ticket:create`, `ticket:reply-own`, `ticket:read-*`) and the key scope. No role exists (rbac BR1; history: replaced `ticketing:role:requester`, rbac 2026-12-17). A missing key answers 403 before any row read; a ticket outside the key scope answers 404.

## Elements

### Create ticket `/ticket/new` (changed)

Floorplan: object page, create mode (DS-F03). The S2 dialog test still gives a page: the form keeps the reasons of S2 and gets one more group.

```wireframe
Sidebar @sidebar | Buat Tiket @primary
Judul
Jenis Permintaan
Kategori
Deskripsi
Lampiran | Pilih File @muted
Batal @muted | Buat Tiket @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Lampiran (added; one dropzone under Deskripsi) | sends `files` (0 to 3 files). Helper text: "Seret file ke sini atau pilih file. Maksimal 3 file PDF, JPG, PNG, atau TXT, 5 MB per file." Each chosen file shows its name as plain text and its size | – | Requester | AC22 to AC31, AC40 |
| Pilih File (added; inside the dropzone) | – | opens the file picker. A drop on the zone adds the files too | Requester | AC23, AC25 |
| Keluarkan (added; per chosen file) | – | removes the file from the form. No request | Requester | AC31 |
| File message (added; under the dropzone) | the local check of each chosen file: wrong type, over 5 MB, empty, or a fourth file. The server answer names a refused file at the same place | – | Requester | AC22, AC24 to AC27 |
| Buat Tiket (changed; primary, footer) | sends `title`, `type`, `category_id`, `description`, `idempotency_key`, and `files` as one request. The key is made once when the page opens (S2 BR26). The button is busy while the request runs | submit → `POST /api/app/tickets` (multipart) | Requester | AC1, AC15, AC28, AC29, AC31 |

The local check is UX only. The server checks the content of each file again (BR13). A refused file refuses the whole ticket (BR12). The form keeps its text and its files, and the user fixes it and sends again. A retry after a cut line reuses the same key (BR10, TK-06). A change of text or files makes a new key.

A chosen file does not count as "has text" for the discard dialog of S2 (S2 BR32). Only the title and the description count.

The form shows no progress bar. `apiFetch` uses `fetch`, which gives no upload progress. The button shows "Menyimpan..." until the answer comes (DS-M05 accepted gap: the wait can pass 10 seconds on a slow line).

After success the user goes to the ticket detail. The toast reads "Tiket TKT-<number> dibuat" as in S2.

### Ticket detail `/ticket/$number` (changed)

Floorplan: object page, display mode (DS-F03). The three tabs show one panel at a time.
Deskripsi opens by default. It starts with the description and attachments, followed by the ticket facts.
Balasan uses the total from the thread query. The label omits the count until the query returns.
The composer retains its draft and selected files when the reader switches tabs on the same ticket.
Riwayat loads when the reader opens it. Each pager keeps its own tab active.
The URL fragments `#deskripsi`, `#balasan`, and `#riwayat` select the panel on reload and browser navigation.
Phones keep the tabs visible during scroll. Larger screens keep the header with the tabs.
The same history entries form a vertical timeline below `md` and a table on larger screens.

Reply form: the composer sits inline at the end of the Balasan section, not in a dialog. The Requester must see the thread while the Requester types, and the composer holds a file dropzone (a sub-object). The page has one primary action: "Balas". The header keeps no primary action (DS-B01).

The wireframe shows the Deskripsi tab. Balasan and Riwayat each open a separate panel.

```wireframe
Sidebar @sidebar | TKT-n Judul tiket @primary | Baru | Ubah | Batalkan Tiket @danger
Menunggu ditinjau tim IT. @muted
Deskripsi | Balasan (n) | Riwayat @muted
Deskripsi dan Lampiran
Jenis | Kategori | Departemen | Prioritas | Target | Pemohon | Dibuat | Diperbarui
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Tabs | "Deskripsi", "Balasan (n)", "Riwayat" | show the selected panel and update the URL fragment | each reader | – |
| Page data (changed) | the S2 fields, plus `attachments` (the files of the create request) and `allowed_actions` with the values `reply` and `remove` | load → `GET /api/app/tickets/:number` | each reader | AC28, AC43 to AC45, AC49 |
| Lampiran (added; subsection of Deskripsi; hidden when the ticket has no file from create) | each file: `original_name` as plain text, `kind`, `size_bytes`. A deleted file shows "Lampiran dihapus" and `deleted_at`, with no name | – | each reader | AC28, AC32, AC40, AC45 |
| Buka (added; per file of kind PNG, JPG, or PDF) | – | gets the file link. A PNG or JPG file opens in the photo viewer. A PDF file opens in a new tab → `POST /api/app/tickets/:number/attachments/:attachment_id/links` | each reader | AC33, AC37, AC56, AC60 |
| Unduh (added; per file of kind TXT) | – | gets the file link, then the browser saves the file → `POST /api/app/tickets/:number/attachments/:attachment_id/links` (same request) | each reader | AC54 |
| Hapus (added; per file, shown only when `removable`) | – | → delete attachment dialog | Requester | AC44, AC45 |
| Balasan header (added) | fixed text "Balasan" and the count `total` | – | each reader | AC14 |
| Thread row (added) | `sender` (`name`, the current name), `sender_role` as "Pemohon", "Staf IT", or "Admin IT", the kind of the entry (S6 BR15, [../work/ui.md](../work/ui.md)), `created_at` in Asia/Jakarta, `body` as plain text with line breaks kept, and the files of the reply (as in Lampiran). A deleted reply shows `sender`, `sender_role`, and "Balasan dihapus" with `deleted_at`, and no text | load and page → `GET /api/app/tickets/:number/replies?page&take` | each reader | AC12 to AC14, AC40, AC42, AC43 |
| Hapus Balasan (added; per reply, shown only when `removable`) | – | → delete reply dialog | Requester | AC43, AC51 |
| Thread pager (added) | `reply_page`, `take` 20, `total` | → `GET /api/app/tickets/:number/replies?page&take` (same request as the thread) | each reader | AC14 |
| Balasan (added; textarea in the composer, required) | sends `body` (1 to 2000 characters after trim). A character counter shows. Helper text under the field: "Jangan menulis kata sandi." (A6) | – | each reader | AC1, AC5, AC6 |
| Lampiran (added; dropzone in the composer) | sends `files` (0 to 3 files). Same helper text, same local check, same "Keluarkan" as the create page | – | each reader | AC22 to AC27 |
| Balas (added; primary, end of the composer) | sends `body`, `files`, `version` (the `version` of the detail that the page read), and `idempotency_key` (a UUID made once when the page opens, new after each success). The button is busy while the request runs | submit → `POST /api/app/tickets/:number/replies` (multipart) | each reader | AC1, AC15 to AC21 |

The composer shows only when `allowed_actions` holds `reply`: the status `new`, `in_progress`, or `waiting_requester` (BR4). In another status the composer is hidden and the thread stays readable. The S2 message of the next actor still applies.

After a successful reply the composer clears, a new key is made, and the thread goes to its last page, so the new reply shows. After a refusal the composer keeps its text and its files. A retry after a cut line reuses the same key (BR10, TK-06).

The `Hapus` controls show only when the server marks the item `removable`: the item is not deleted, it belongs to the Requester, and the status allows it (BR25). The screen does not copy the status rule (S2 flow, FA01).

The thread has no edit control (BR7).

The page keeps the S2 rows for the header, the status pill, "Ubah", "Batalkan Tiket", the key facts, the Deskripsi text, and the Riwayat section. The Riwayat rows now include the new change kinds: "Dibalas", "Balasan dihapus", and "Lampiran dihapus" (`TICKET_CHANGE_LABELS`).

### Delete reply (dialog)

Confirmation of an action that destroys saved data (DS-M03, DS-O06). The text names the object and says what goes away. It promises no undo.

```wireframe
Hapus balasan 16 Des 2026, 10.00?
Balasan dan semua lampirannya dihapus dari tiket dan tidak bisa dibuka lagi. Tanda Balasan dihapus tetap terlihat. Tindakan ini tidak bisa dibatalkan. @muted
Batal @muted | Hapus @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | `created_at` of the reply in Asia/Jakarta; fixed text | – | Requester | AC43 |
| Hapus (destructive) | sends `version` only | submit → `DELETE /api/app/tickets/:number/replies/:reply_id` | Requester | AC43, AC51, AC53 |
| Batal | – | closes the dialog; changes nothing | Requester | – |

### Delete attachment (dialog)

```wireframe
Hapus lampiran foto.png?
Lampiran dihapus dari tiket dan tidak bisa dibuka lagi. Tanda Lampiran dihapus tetap terlihat. Tindakan ini tidak bisa dibatalkan. @muted
Batal @muted | Hapus @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | `original_name` as plain text; fixed text | – | Requester | AC44, AC45 |
| Hapus (destructive) | sends `version` only | submit → `DELETE /api/app/tickets/:number/attachments/:attachment_id` | Requester | AC44, AC45, AC53 |
| Batal | – | closes the dialog; changes nothing | Requester | – |

### Photo viewer (dialog)

A modal dialog that shows one PNG or JPG file (DS-M02: the dialog shows content, not a success message). It has one action, "Tutup".

```wireframe
foto.png
Image @table
Tutup @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title | `original_name` as plain text | – | Requester | AC40, AC60 |
| Image | the file, loaded from the link that "Buka" got. The image has alt text with the name | – | Requester | AC37, AC60 |
| Coba lagi (error state only) | – | gets a new link and loads the image again → `POST /api/app/tickets/:number/attachments/:attachment_id/links` | Requester | AC62 |
| Tutup | – | closes the dialog; changes nothing | Requester | AC61 |

States: while the image loads, the dialog shows a skeleton in the image area. When the image fails (the link expired, or the object is gone), the dialog shows the message "Foto tidak dapat dimuat. Tautan mungkin sudah habis." and "Coba lagi". A 404 from the new link closes the dialog, shows the toast "File tidak ditemukan. Data dimuat ulang.", and reloads the ticket. Each new link is logged (BR30).

## Open a file (flow note)

The screen shows no address of a file. A click on "Buka" or "Unduh" asks the server for a link, and the server checks the right to read first (BR18, BR19).

1. For a PDF file, the click opens a blank tab at once, so the browser does not block it. A PNG or JPG file opens the viewer, and a TXT file opens no tab.
2. The screen asks the server for the link.
3. On success a PNG or JPG file shows in the viewer, as the `src` of an image. A PDF file shows in the tab. A TXT file downloads in the current tab, and the page stays.
4. On a refusal the screen closes the tab or the viewer and shows a toast. A 404 reloads the ticket and the thread.

The link lives about 5 minutes (BR19). The screen never stores it, never shows it, and never writes it in the URL of the app.

## Permission matrix

The columns name the three Jabatan presets ([rbac README](../../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no actor key: it reads any ticket and never replies (rbac BR8). The cell says `deny` for each refusal. The code in brackets is the answer of the server: 403 for a missing key, 404 for another person's item, 409 for a wrong status.

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` |
|---|---|---|---|---|
| read the files and the replies of an own ticket (ticket reader gate) | allow | allow when assigned, else deny (404) | allow | allow |
| read the files and the replies of the ticket of another person (same) | deny (404) | allow when assigned, else deny (404) | allow | allow |
| attach files to a new ticket (`ticket:create`) | allow | deny (403) | deny (403) | deny (403) |
| reply on an own ticket in status `new`, `in_progress`, or `waiting_requester` (the reply key of the scope) | allow | allow when assigned, else deny (404) | allow | deny (403) |
| reply on an own ticket in another status (same) | deny (409) | deny (409 when assigned, else 404) | deny (409) | deny (403) |
| reply on the ticket of another person (same) | deny (404) | allow when assigned, else deny (404) | allow | deny (403) |
| open or download a file of an own ticket (ticket reader gate) | allow | allow when assigned, else deny (404) | allow | allow |
| open or download a file of the ticket of another person (same) | deny (404) | allow when assigned, else deny (404) | allow | allow |
| delete an own plain reply or file in status `new`, `in_progress`, or `waiting_requester` (`ticket:reply-own`) | allow | deny (403) | deny (403) | deny (403) |
| delete an own reply or file in status `resolved`, `closed`, `rejected`, or `cancelled` (same) | deny (409) | deny (403) | deny (403) | deny (403) |
| delete a reply or file of another person (same) | deny (404) | deny (403) | deny (403) | deny (403) |

The reader rule is BR8 and the sender rule is BR1 (S6 BR3, BR10). The web guard is a UX control. The backend is the authority (BR1, BR18).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| Balasan section of the ticket detail | paged (list pages from the server) | 20 | – | 30 s | 2026-12-16, user (A7, from S2 D3) |

## List state in the URL (FD04)

| Screen | URL param | Control | Default |
|---|---|---|---|
| ticket detail | `reply_page` | pager of the Balasan section | 1 |

The S2 param `page` stays with the Riwayat section. Page 1 holds the oldest replies (BR9). After a reply, the screen sets `reply_page` to the last page.

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| create ticket (changed) | the S2 fields, and `files` | 422 on a file → the message under the dropzone, with the file name, for example "File foto.png tidak dapat diterima. Pilih file PDF, JPG, PNG, atau TXT."; 413 → `Alert` "Ukuran unggahan terlalu besar. Kurangi jumlah atau ukuran file."; 502 → `Alert` "File belum bisa disimpan. Coba kirim lagi."; a cut line → `Alert` "Unggahan terputus. Isian dan file Anda masih ada. Coba kirim lagi."; 409 (same key, other content) → `Alert` "Tiket dari isian ini sudah dibuat. Periksa Tiket Saya sebelum membuat lagi." and a new key | planned |
| reply | `body`, `files`, and the hidden `version` and `idempotency_key` | 422 → the fields, for example "Balasan wajib diisi."; the same file messages as create; 409 (stale) or 409 (wrong status) → toast "Tiket sudah berubah. Data dimuat ulang." and a reload, and the form keeps its text and files; 409 (same key, other content) → `Alert` "Balasan dari isian ini sudah dikirim dengan isi lain. Periksa daftar balasan sebelum mengirim lagi." and a new key; 413, 502, and a cut line → the same `Alert` texts as create; 404 → the not-found state; 403 → the standard 403 page | planned |
| delete reply | the hidden `version` | 409 (stale) or 409 (wrong status) → toast "Tiket sudah berubah. Data dimuat ulang." and a reload; 404 → toast "Balasan tidak ditemukan. Data dimuat ulang." and a reload | planned |
| delete attachment | the hidden `version` | 409 → toast "Tiket sudah berubah. Data dimuat ulang." and a reload; 404 → toast "Lampiran tidak ditemukan. Data dimuat ulang." and a reload | planned |
| open a file | none (the viewer has its own error state) | 404 → toast "File tidak ditemukan. Data dimuat ulang." and a reload; a blocked tab → toast "Browser memblokir jendela baru. Izinkan pop-up untuk membuka file."; another error → toast "File tidak dapat dibuka. Coba lagi." | planned |

Success toasts: "Balasan dikirim", "Balasan dihapus", "Lampiran dihapus". The create toast is that of S2. The screen shows the new state at once.

The local check of a chosen file says what happened and what to do (DS-W03): "foto.png lebih dari 5 MB. Pilih file yang lebih kecil.", "log.txt kosong. Pilih file lain.", "Maksimal 3 file. Keluarkan satu file dulu.", "scan.doc bukan PDF, JPG, PNG, atau TXT. Pilih file lain."

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Balasan section | skeleton in the section only | headline "Belum ada balasan"; text "Balasan Anda tampil di sini." No extra action: the composer is below | headline "Balasan tidak dapat dimuat"; action "Coba lagi" | the standard 403 page |
| Lampiran subsection | none (it loads with the page data) | hidden when the ticket has no file | the page error of S2 | the standard 403 page |
| composer | "Balas" shows "Mengirim..." and stays busy; the dropzone is disabled while it runs | – | field message, `Alert`, or toast (see Forms) | hidden when `allowed_actions` has no `reply` |
| photo viewer | skeleton in the image area | – | message and "Coba lagi" (see the viewer) | – |
| Buka, Unduh | the button shows "Membuka..." | – | toast (see Forms) | – |
| delete reply, delete attachment | "Hapus" shows "Menghapus..." and stays busy | – | toast (see Forms) | – |

A reply or a file of another person is the same state as a missing one (BR2, BR18). The screen never says that it exists.

## Build notes for the plan

- The dropzone needs a hidden file input behind a shadcn `Button` "Pilih File". `apps/web/src/components/ui/` has no file input today. Add one block and use it on both forms (DS-N04). The create page and the composer share it.
- The file helper (accept list, local check, size text) is a pure file in the feature, tested first (`file-upload` skill §4). The limits come from `@ticketing/shared`.
- The labels of the reply and change kinds go in `ticket.labels.ts`, as the S2 labels do.
- A deleted-state row and a live row are two small components. The thread row stays under 400 lines (FA08).
- The viewer is one dialog component with an image, a skeleton, and an error state. A cross-origin `<img>` needs no bucket CORS `[Likely]`: AWS describes CORS for script requests, not for plain image loads (ADR 0014).
- The link flow uses the tab-first recipe for a PDF of the `file-upload` skill §4. A TXT file uses a same-tab navigation, so the browser saves it and no blank tab stays open.
