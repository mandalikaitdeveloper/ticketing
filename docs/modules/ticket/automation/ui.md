# Ticket waiting automation — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Base screens: [`../ui.md`](../ui.md) (S2), [`../assignment/ui.md`](../assignment/ui.md) (S5), `../work/ui.md` (S6, on the S6 branch until its merge), `../../notification/ui.md` (S9). Feature code: `apps/web/src/features/ticket/` and `apps/web/src/features/notification/` (provisional). Routes: `apps/web/src/app/(application)/ticket/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S10: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S10 has no new screen. It adds one dialog ("Tutup Tanpa Tanggapan"). It changes the ticket detail, the row menus of "Antrean Saya" (S6) and "Penugasan Tiket" (S5), the history rows, and the bell text (S9).

## Screen flow

```mermaid
flowchart LR
  detail["/ticket/$number ticket detail"] -->|"Tutup Tanpa Tanggapan"| t15{{"Tutup TKT-n tanpa tanggapan"}}
  worklist["/ticket/worklist Antrean Saya (S6)"] -->|"row menu: Tutup Tanpa Tanggapan"| t15
  queue["/ticket/assignment Penugasan Tiket (S5)"] -->|"row menu: Tutup Tanpa Tanggapan"| t15
  t15 -->|"Tutup Tiket"| detail
  bell["Bell panel (S9)"] -->|"item: pengingat, prioritas turun, ditutup"| detail
```

Entry per key set: the holder of `ticketing:ticket:read-own` enters the detail from "Tiket Saya" or the bell. The worker enters from "Antrean Saya", the detail, or the bell. The IT Admin enters from "Penugasan Tiket", the detail, or the bell. After the close the dialog shuts, and the screen that opened it reloads.

## Screens

| Screen | Route | Purpose | Who | Main actions | Status |
|---|---|---|---|---|---|
| ticket detail (changed) | `/ticket/$number` | Shows the waiting text, the drop and close moments, the close reason, and the T15 action | Requester (own), IT Staff (assigned), IT Admin (any) | Tutup Tanpa Tanggapan (worker, IT Admin) | planned |
| Antrean Saya (S6, changed) | `/ticket/worklist` | The row menu gets "Tutup Tanpa Tanggapan" | worker | Tutup Tanpa Tanggapan | planned |
| Penugasan Tiket (S5, changed) | `/ticket/assignment` | The row menu gets "Tutup Tanpa Tanggapan" | IT Admin | Tutup Tanpa Tanggapan | planned |
| Tutup Tanpa Tanggapan (dialog, new) | on the three screens above | Close a silent ticket with a reason | worker, IT Admin | Tutup Tiket | planned |
| Bell panel (S9, changed) | top bar | Three new event texts | `ticketing:notification:read` (own rows only) | – | planned |

## Elements

### Ticket detail `/ticket/$number` (changed by S10)

Floorplan: object page, display mode (DS-F03). This section lists only what S10 adds or changes. The other elements keep the rows of S2, S3, S5, and S6.

The wireframe shows the Deskripsi tab. Balasan and Riwayat each open a separate panel.

```wireframe
Sidebar @sidebar | TKT-n Judul tiket @primary | Menunggu Pemohon | Tutup Tanpa Tanggapan
IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai 18 Jan 2027, 10.00, prioritas tiket akan turun. @muted
Deskripsi | Balasan (n) | Riwayat @muted
Deskripsi dan Lampiran
Ditutup tanpa tanggapan
Jenis | Kategori | Departemen
Prioritas | Target | Staf IT
Prioritas turun pada | Tutup tanpa tanggapan mulai
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Page data (changed) | the S6 fields, plus `priority_drop_at`, `no_response_close_at`, `no_response_close_open`, `close_open`, and `close_reason` | load → `GET /api/app/tickets/:number` | Requester (own), IT Staff (assigned), IT Admin (any) | AC26, AC27 |
| Tutup Tanpa Tanggapan (header, not primary) | `no_response_close_at`, `no_response_close_open` | → Tutup Tanpa Tanggapan dialog. Shown when `allowed_actions` holds `close_without_response`. Disabled while `no_response_close_open` is false, with the helper text "Dapat ditutup mulai <waktu>" (`no_response_close_at`) | worker, IT Admin | AC19, AC27 |
| Tutup Tiket (S6 header, changed) | `close_open` | Disabled while `close_open` is false. The web no longer compares `close_allowed_at` with the browser clock | worker, IT Admin | AC34 |
| Next-actor message (`Alert`, changed) | from `status`, `priority`, `priority_drop_at`, `close_reason`, and the viewer. `waiting_requester` for the Requester: with `priority_drop_at` set, "IT membutuhkan jawaban Anda. Jika belum ada tanggapan sampai <priority_drop_at>, prioritas tiket akan turun."; with priority `low`, "IT membutuhkan jawaban Anda. Tiket dapat ditutup jika tidak ada tanggapan." `closed` with `close_reason` set: "Tiket ditutup tanpa tanggapan. Tidak ada tindakan lanjutan." Other cases as S6 | – | all | AC26 |
| Key facts, group "Penanganan" (changed) | "Prioritas turun pada" from `priority_drop_at` (shown only when set). "Tutup tanpa tanggapan mulai" from `no_response_close_at` (shown only when set). Both only while `waiting_requester` | – | all | AC1, AC18 |
| Ditutup tanpa tanggapan section (new; above Deskripsi, as the S5 reject reason) | `close_reason`, plain text with line breaks kept. Shown only when `close_reason` is set | – | all | AC20, AC24 |
| Riwayat section (changed) | two new row types: "Prioritas turun otomatis" (`before.priority` → `after.priority`; actor "Sistem" when `actor` is null) and "Ditutup tanpa tanggapan" (`after.reason`; actor name) | load and page → `GET /api/app/tickets/:number/changes?page&take` | all | AC8, AC20 |

The header keeps the S6 limit of three visible actions and one primary action (DS-B01). In `waiting_requester` the worker has no primary action; "Tutup Tanpa Tanggapan" is an outline button. For an IT Admin who is the assignee, the S5 actions go to the "Lainnya" menu as in S6. The buttons are a UX control: the backend decides (BR13).

Times show in Asia/Jakarta, format "18 Jan 2027, 10.00" in the Alert and the key facts, and "Senin, 18 Jan 2027, 10.00" in the helper text (S6 format).

### Antrean Saya `/ticket/worklist` (S6, changed by S10)

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Row menu "Pilih aksi" (changed) | adds "Tutup Tanpa Tanggapan" when `allowed_actions` holds `close_without_response`. Disabled while `no_response_close_open` is false, with the text "Dapat ditutup mulai <waktu>" (`no_response_close_at`). "Tutup Tiket" of S6 reads `close_open` instead of the browser clock | Tutup Tanpa Tanggapan → the dialog | worker | AC19, AC20, AC35 |
| Page data (changed) | each row gains `no_response_close_at`, `no_response_close_open`, `close_open` | load → `GET /api/app/tickets/worklist?tab&search&status&priority&page&take` | worker | AC35 |

### Penugasan Tiket `/ticket/assignment` (S5, changed by S10)

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Row menu "Pilih aksi" (changed) | adds "Tutup Tanpa Tanggapan" as in Antrean Saya. "Tutup Tiket" reads `close_open` | Tutup Tanpa Tanggapan → the dialog | IT Admin | AC21, AC35 |
| Page data (changed) | each row gains `no_response_close_at`, `no_response_close_open`, `close_open` | load → `GET /api/app/tickets/assignments?…` (S5 query, unchanged) | IT Admin | AC35 |

### Tutup Tanpa Tanggapan (dialog, new)

Confirmation of a final action with a required reason (DS-M03, DS-W04). The same dialog opens from the detail and from the two row menus.

```wireframe
Tutup TKT-n tanpa tanggapan?
Judul tiket @muted
Alasan
Pemohon dapat membaca alasan ini. Tiket yang ditutup tidak dapat dibuka lagi. @muted
Batal @muted | Tutup Tiket @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question | `number` as `TKT-<number>`, `title` as muted text | – | worker, IT Admin | AC20 |
| Alasan (textarea, required) | sends `reason` (1 to 1000 characters after trim). A counter shows the length. The field error for an empty text: "Alasan wajib diisi" | – | worker, IT Admin | AC23 |
| Tutup Tiket (primary) | sends `reason` and `version`. Busy text "Menutup..." | submit → `POST /api/app/tickets/:number/close-without-response` | worker, IT Admin | AC20, AC21, AC32 |
| Batal | – | closes the dialog; drops the text | worker, IT Admin | – |

### Bell panel (S9, changed)

Line 1 of the S9 item (`../../notification/ui.md` → Event text) gets three types. The text names no time. Only the drop names a level: the new priority, which the item stores (notification BR23). The detail shows the moment.

| `type` | `audience` | Line 1 |
|---|---|---|
| `priority_reminder` | `requester` | Jawab TKT-{n} agar prioritasnya tidak turun |
| `priority_dropped` | `requester`, `assignee`, `it_admin` | Prioritas TKT-{n} turun menjadi {prioritas} (notification BR23) |
| `ticket_closed_no_response` | `requester`, `assignee` | TKT-{n} ditutup tanpa tanggapan |
| `requester_replied` | `it_admin` (S10 branch of BR12) | Pemohon membalas TKT-{n} (S9 text, unchanged) |

The link of each item follows the S9 link rule per audience. Each opens the ticket detail.

## Permission matrix

Columns as S6: "IT Staff (assignee)" works on the ticket; "IT Staff (other)" does not; "IT Admin" is not the assignee; "IT Admin (assignee)" holds the IT Staff key and is the assignee; `is_system` has no Ticketing key. The code in brackets is the answer of the server.

| Action (permission) | Requester (owner) | IT Staff (assignee) | IT Staff (other) | IT Admin | IT Admin (assignee) | `is_system` |
|---|---|---|---|---|---|---|
| read the moments, the waiting text, and the close reason (ticket reader gate) | allow | allow | deny (404) | allow | allow | allow |
| close a `waiting_requester` ticket without a response at or after `no_response_close_at` (close gate) | deny (403) | allow | deny (404) | allow | allow | allow |
| the same before `no_response_close_at` | deny (403) | deny (409) | deny (404) | deny (409) | deny (409) | deny (409) |
| close without a response in another status | deny (403) | deny (409) | deny (404) | deny (409) | deny (409) | deny (409) |
| get the reminder (system) | allow (own ticket) | deny | deny | deny | deny | deny |
| get the drop notice (system) | allow | allow | deny | allow | allow | deny (S9 BR4) |

The web guard is a UX control. The backend is the authority.

## List loading mode

No new list. "Antrean Saya" and "Penugasan Tiket" keep their modes (S6, S5).

## Forms

| Form | Fields | Server errors | Status |
|---|---|---|---|
| Tutup Tanpa Tanggapan | `reason`, the hidden `version` | 422 → the field message on Alasan. 409 `RESPONSE_WAIT_ACTIVE` → toast "Tiket belum dapat ditutup tanpa tanggapan. Dapat ditutup mulai <waktu>." Other 409 → the S6 toast "Tiket sudah berubah. Data dimuat ulang." and a reload | planned |

## States

| Screen | Loading | Empty | Error |
|---|---|---|---|
| Tutup Tanpa Tanggapan dialog | busy button "Menutup..." | – | the toast of Forms; the dialog stays open on 422 and closes on 409 |

## Build notes for the plan

- The web compares no time. It reads `no_response_close_open` and `close_open` from the server, because the test server can run a test clock (BR22) that the browser does not know.
- After a close, invalidate the detail, the thread, the history, "Antrean Saya", "Penugasan Tiket", and "Tiket Saya" queries (S6 rule).
- An unknown notification type keeps the S9 fallback text, so an old web build shows the new events.
