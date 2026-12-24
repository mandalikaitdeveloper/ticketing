# Holiday — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Feature code: `apps/web/src/features/holiday/` (provisional). Route: `apps/web/src/app/(application)/holiday/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the holiday screens of slice S8: the Screen flow, the Elements, and the Permission matrix. `ARC` fills the endpoint cells and derives [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S8 adds one screen (holiday list) and three dialogs (add, rename, delete confirm). It changes no screen of S5: the assign, reassign, and edit priority dialogs show the proposal that the server computes, now with holidays (BR11).

No design choice was open after the Ready stop. The floorplan, the dialogs, and the wording follow `frontend-design` and the neighbor screens "Target Bawaan" (S5) and "Departemen" (S1).

## Screen flow

The IT Admin enters through "Pengaturan → Hari Libur". An `is_system` account uses the same entry, because the holiday keys are not actor keys. The IT Staff and the Requester have no entry and get 403 on a typed URL.

```mermaid
flowchart LR
  menu["menu: Pengaturan → Hari Libur"] --> list["/holiday Hari Libur"]
  list -->|"Tambah Hari Libur"| add{{"Tambah Hari Libur"}}
  list -->|"row: Ubah Nama"| rename{{"Ubah Nama Hari Libur"}}
  list -->|"row: Hapus"| remove{{"Hapus hari libur <tanggal>?"}}
  list -->|"Tahun"| list
```

Each dialog returns to the list after "Tambah", "Simpan", or "Hapus". "Batal" closes a dialog and changes nothing. The list reloads after each change.

## Screens

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| holiday list | `/holiday` (`app/(application)/holiday/index.tsx`) | The IT Admin reads and keeps the holidays of one year | `holiday:read` | Tambah Hari Libur, Ubah Nama, Hapus (`holiday:manage`) | planned |
| add dialog | on `/holiday` | Add one date or a range with one name | `holiday:manage` | Tambah (same) | planned |
| rename dialog | on `/holiday` | Change the name of one holiday | `holiday:manage` | Simpan (same) | planned |
| delete confirm | on `/holiday` | Remove one holiday | `holiday:manage` | Hapus (same) | planned |
| assign dialog (S5 screen, no layout change) | on the S5 queue and on `/ticket/$number` | Shows the proposal of the server, which now skips holidays | `ticket:assign` | as in S5 | planned |

History: each row needed `ticketing:role:it-admin` plus a derived role; replaced (rbac, 2026-12-17).

### Menu (BR1)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Pengaturan → Hari Libur (after "Target Bawaan" of S5) | a person with `holiday:read`, including an `is_system` account without a key | `ticketing:holiday:read` (replaced `ticketing:role:it-admin` and the role check, rbac 2026-12-17) | AC1, AC2 |

## Elements

### Holiday list `/holiday`

Floorplan: list report (DS-F01). Task: the IT Admin enters about 26 holidays once a year, and fixes one now and then. The list has one filter (Tahun), so it is a list report with a filter row, not a worklist. The page has one primary action: "Tambah Hari Libur" in the header (DS-B01, DS-B02). Each row has two actions. Two actions fit as direct buttons; "Hapus" is the destructive one and sits last (DS-G04).

```wireframe
Sidebar @sidebar | Hari Libur @primary | Tambah Hari Libur @primary
Hari libur tidak dihitung sebagai hari kerja. Perubahan berlaku untuk perhitungan berikutnya. Waktu yang sudah tersimpan di tiket tidak berubah. @muted
Peringatan: Hari libur tahun 2027 belum diisi.
Tahun [2026]
Hari Libur (n) | Muat ulang @muted
Table @table
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title and description | fixed text "Hari Libur" and "Hari libur tidak dihitung sebagai hari kerja. Perubahan berlaku untuk perhitungan berikutnya. Waktu yang sudah tersimpan di tiket tidak berubah." | – | IT Admin | AC14 |
| Tambah Hari Libur (primary, header) | – | → add dialog | IT Admin | AC3, AC4 |
| Warning (`Alert`, warning) | one line per year in `missing_years`: "Hari libur tahun <year> belum diisi. Isi sebelum tahun itu dimulai." for the next year; "Hari libur tahun <year> belum diisi." for the current year. It shows for every year in `missing_years`, whatever year the Tahun select shows. Hidden when `missing_years` is empty | load → `GET /api/app/holidays?year` (same request as the table) | IT Admin | AC21, AC22 |
| Tahun (select) | the options `years`, the selected `year`. Default: the current year that the server sends | filter → `GET /api/app/holidays?year` | IT Admin | AC20 |
| Table toolbar | count of holidays in the year (the length of `items`); "Muat ulang" | reload → same request | IT Admin | AC20 |
| Row: Tanggal (first data column, bold) | `date`, shown as "Jumat, 25 Des 2026" (weekday and date, Indonesian). The text "(akhir pekan)" follows a Saturday or a Sunday | – | IT Admin | AC11, AC20 |
| Row: Nama | `name`, rendered as text | – | IT Admin | AC12, AB5 |
| Row: Ubah Nama (button) | – | → rename dialog | IT Admin | AC12 |
| Row: Hapus (destructive button, last) | – | → delete confirm | IT Admin | AC13 |

The rows show the earliest date first (BR12). The list has no pager (user Q8). The weekday comes from the date itself, not from the zone of the browser (AB6).

### Tambah Hari Libur (dialog)

Dialog test (`frontend-design`): three fields, one group, no line items, the user stays on the list. A dialog fits.

```wireframe
Tambah Hari Libur
Tanggal mulai
Tanggal selesai (opsional)
Nama hari libur
Satu tanggal atau rentang sampai 14 hari. @muted
Batal @muted | Tambah @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Tanggal mulai (date picker, required) | `start_date`, a calendar date. The picker opens at the first month of the selected year of the list, or at the current month when that year is the current year (`defaultMonth` of `DatePickerForm`, `holidayPickerMonth`). A date that is already picked wins: the picker then opens at its month | – | IT Admin | AC3, AC4, AC10 |
| Tanggal selesai (date picker, optional) | `end_date`, a calendar date. Empty means one date. Helper text "Satu tanggal atau rentang sampai 14 hari." While it is empty, the picker opens at the month of the picked Tanggal mulai. With no Tanggal mulai, it opens at the month the Tanggal mulai picker opens at | – | IT Admin | AC3, AC5, AC6 |
| Nama hari libur (input, required) | `name`, at most 100 characters | – | IT Admin | AC9 |
| Tambah (primary, footer) | sends `start_date`, `end_date` (when filled), and `name`. Busy text "Menambahkan..." | submit → `POST /api/app/holidays` | IT Admin | AC3 to AC10 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

Focus starts in Tanggal mulai. A 409 names the dates that exist already, at the Tanggal mulai field: "Tanggal berikut sudah tercatat sebagai hari libur: 25 Des 2026." (AC7).

### Ubah Nama Hari Libur (dialog)

Dialog test: one field. A dialog fits.

```wireframe
Ubah Nama Hari Libur
Tanggal: Jumat, 25 Des 2026 @muted
Nama hari libur
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Tanggal (read only) | `date` | – | IT Admin | AC12 |
| Nama hari libur (input, required) | `name`, prefilled with the current name, at most 100 characters | – | IT Admin | AC9, AC12 |
| Simpan (primary, footer) | sends `name`. Busy text "Menyimpan..." | submit → `PATCH /api/app/holidays/:date` | IT Admin | AC12 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Hapus hari libur (confirm)

A delete removes data, so it confirms (DS-M03). The question names the object; the button repeats the verb (DS-W).

```wireframe
Hapus hari libur Jumat, 25 Des 2026?
Hari Raya Natal tidak lagi dihitung sebagai hari libur. Target tiket yang sudah ada tidak berubah. @muted
Batal @muted | Hapus @danger
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Question and text | `date`, `name` | – | IT Admin | AC13 |
| Hapus (destructive, footer) | – | submit → `DELETE /api/app/holidays/:date` | IT Admin | AC13, AC19 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

## Permission matrix

The columns name the three Jabatan presets ([rbac README](../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no key: it passes the holiday keys, because they are not actor keys (rbac BR8). The code in brackets is the answer of the server.

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` |
|---|---|---|---|---|
| see the entry "Hari Libur" and open the list (`holiday:read`) | deny (403) | deny (403) | allow | allow |
| add holidays (`holiday:manage`) | deny (403) | deny (403) | allow | allow |
| rename a holiday (same) | deny (403) | deny (403) | allow | allow |
| delete a holiday (same) | deny (403) | deny (403) | allow | allow |

The web guard is a UX control. The backend is the authority (BR1).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| holiday list | one bounded read per year, no pages (at most 366 rows) | – | – | 30 s | 2026-12-16, user (Q8) |

## List state in the URL (FD04)

| URL param | Control | Default |
|---|---|---|
| `year` | Tahun select | empty: the server answers the current year |

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| Tambah Hari Libur | `start_date`, `end_date`, `name` | 422 → the fields, for example "Tanggal Selesai tidak boleh sebelum Tanggal Mulai.", "Rentang paling banyak 14 hari.", "Tanggal harus di antara tahun <y-1> dan <y+2>.", "Nama Hari Libur wajib diisi."; 409 → Tanggal Mulai, with the dates; 403 → the standard 403 page | planned |
| Ubah Nama Hari Libur | `name` | 422 → the field; 404 → toast "Hari libur tidak ditemukan. Daftar dimuat ulang." and a reload | planned |
| Hapus (confirm) | – | 404 → the same toast and a reload | planned |

Success toasts: "<n> hari libur ditambahkan", "Nama hari libur disimpan", "Hari libur dihapus". A double click on "Tambah" sends one request, because the button stays busy. A second request would get 409 (AC8).

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| holiday list | `TableSkeleton` in the table region only; the Tahun select stays usable | headline "Belum ada hari libur tahun <year>"; text "Tambahkan hari libur nasional, cuti bersama, dan cuti perusahaan."; action "Tambah Hari Libur" (secondary) | headline "Hari libur tidak dapat dimuat"; action "Coba lagi" | the standard 403 page; the menu hides the entry |
| add, rename, delete | the button shows its busy text and stays busy | – | field message or toast (see Forms) | – |

The list has one filter with a value always set, so the "search finds nothing" and "set a filter first" cases do not occur. The warning and the empty state are independent: the warning follows `missing_years`, and the empty state follows the items of the selected year. Both may show at once.

## Build notes for the plan

- The date pickers send a date-only string `YYYY-MM-DD`. The web never builds a `Date` at midnight in the browser zone for this value (weak point 2, AB6). The weekday label comes from the date string.
- `DatePickerForm` (`apps/web/src/components/ui/form/date-picker.tsx`) already stores the value as a `yyyy-MM-dd` string. Reuse it.
- The proposal of the S5 dialogs needs no web change.

## Fiori DataTable (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-data-table.md`](../../plans/2026-12-24-fiori-data-table.md)). Rules and examples: that plan → `## Discovery` (BR1, BR3, BR4, AC5, AC6, AC8, AC9, AC11). This section changes the table of the holiday list only. Data, endpoints, permissions, list mode, and order do not change.

The table has no low-priority column, so it has no pop-in. From 768 px it fits its container because the text wraps: "Tanggal", "Nama", and the two row buttons may take a second line. Below 768 px the table stays (DS-L08 Known Deviation).

| Element (changed) | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Table headers | "Tanggal", "Nama", "Aksi" in 12 px bold uppercase; no 9 px header text | – | IT Admin | AC8, AC9 |
| Row: Tanggal (identifier) | `date` as today; stays left aligned and bold: the identifier date is the exception of DS-G03 (DS-G02 wins). Wraps when narrow | – | IT Admin | AC5, AC11 |
| Row: Nama | `name`; wraps when narrow | – | IT Admin | AC5, AC6 |
| Row buttons "Ubah Nama", "Hapus" | as today; the pair may wrap to two lines when narrow | as today | IT Admin | AC5 |
