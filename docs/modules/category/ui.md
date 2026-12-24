# Category — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Feature code: `apps/web/src/features/category/` (provisional). Route: `apps/web/src/app/(application)/category/` (provisional). QA report: the one report of slice S8, `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the category settings screen of slice S8: the Screen flow, the Elements, and the Permission matrix. `ARC` fills the endpoint cells and derives [api.md](api.md) from them. Data names are the names of the wire fields.

Slice S8 adds one screen (category list) and two dialogs (add, edit). It changes no S2 or S5 screen. The create form, the edit form, and the change type dialog read the S2 options, which follow the active flag and the order number (BR6, BR7).

No design choice was open after the Ready stop.

## Screen flow

The IT Admin enters through "Pengaturan → Kategori". An `is_system` account uses the same entry, because `category:manage` is not an actor key. The IT Staff and the Requester have no entry and get 403 on a typed URL.

```mermaid
flowchart LR
  menu["menu: Pengaturan → Kategori"] --> list["/category Kategori"]
  list -->|"Tambah Kategori"| add{{"Tambah Kategori"}}
  list -->|"row: Ubah"| edit{{"Ubah Kategori"}}
  list -->|"row: Nonaktifkan / Aktifkan"| list
  list -->|"tabs"| list
```

Each dialog returns to the list after "Tambah" or "Simpan". "Batal" closes a dialog and changes nothing. "Nonaktifkan" and "Aktifkan" act at once with a toast. They lose no data and the opposite action undoes them, so they do not confirm (DS-M03).

## Screens

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| category list | `/category` (`app/(application)/category/index.tsx`) | The IT Admin keeps the categories of the ticket form | `category:manage` | Tambah Kategori, Ubah, Nonaktifkan, Aktifkan (same) | planned |
| add dialog | on `/category` | Add a category with a name and an order number | `category:manage` | Tambah (same) | planned |
| edit dialog | on `/category` | Change the name and the order number | `category:manage` | Simpan (same) | planned |
| create ticket (S2 screen, no change) | `/ticket/new` | Shows the active categories in form order | `ticket:create` and `category:read` | as in S2 | planned |
| change type dialog (S5 screen, no change) | on `/ticket/$number` | Shows the active categories in form order | `ticket:reclassify` and `category:read` | as in S5 | planned |

### Menu (BR1)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Pengaturan → Kategori (after "Hari Libur") | a person with `category:manage`, including an `is_system` account without a key | `ticketing:category:manage` (replaced `ticketing:role:it-admin` and the role check, rbac 2026-12-17) | AC1, AC2 |

## Elements

### Category list `/category`

Floorplan: list report (DS-F01). Task: the IT Admin shapes the list a few times a year. The set has at most 100 rows (BR8), so the screen has no search and no pager. Status tabs "Semua", "Aktif", "Nonaktif" split the one read. The tabs apply the only filter, so the filter row is empty and does not show (`floorplans.md` → List report: "Remove a filter from the filter row when a tab already applies it"). The page has one primary action: "Tambah Kategori" (DS-B01). Each row has two actions as direct buttons (DS-G04).

```wireframe
Sidebar @sidebar | Kategori @primary | Tambah Kategori @primary
Kategori aktif tampil di formulir tiket sesuai Urutan. Kategori nonaktif tetap tercatat di tiket lama. @muted
Semua (n) | Aktif (n) | Nonaktif (n)
Kategori (n) | Muat ulang @muted
Table @table
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title and description | fixed text "Kategori" and "Kategori aktif tampil di formulir tiket sesuai Urutan. Kategori nonaktif tetap tercatat di tiket lama." | – | IT Admin | AC11 |
| Tambah Kategori (primary, header) | – | → add dialog. Hidden when 100 categories exist; the toolbar then shows "Batas 100 kategori tercapai." | IT Admin | AC3, AC17 |
| Tabs Semua, Aktif, Nonaktif | counts from `items` by `is_active` | page data → `GET /api/app/categories` | IT Admin | AC18 |
| Table toolbar | the count of the tab; "Muat ulang" | reload → same request | IT Admin | AC18 |
| Row: Kategori (first data column, bold) | `name`, rendered as text | – | IT Admin | AC8, AB5 |
| Row: Urutan (number, right aligned) | `sort_order` | – | IT Admin | AC4, AC10 |
| Row: Status (pill) | `is_active`: "Aktif" or "Nonaktif" | – | IT Admin | AC18 |
| Row: Ubah (button) | – | → edit dialog | IT Admin | AC8 to AC10 |
| Row: Nonaktifkan (button, active row) | – | submit → `POST /api/app/categories/:id/deactivate`; toast "Kategori <name> dinonaktifkan" | IT Admin | AC11, AC13, AC14 |
| Row: Aktifkan (button, inactive row) | – | submit → `POST /api/app/categories/:id/activate`; toast "Kategori <name> diaktifkan" | IT Admin | AC15 |

The rows follow the form order: `sort_order`, then `name` (BR4, BR9). "Nonaktifkan" shows on the last active category too. The server refuses it with 409, and the toast says "Minimal satu kategori harus aktif." (AC13). The button stays visible because the IT Admin can see why it fails; it is not disabled (DS-O: disable only when the way to enable is obvious).

### Tambah Kategori (dialog)

Dialog test: two fields, one group. A dialog fits.

```wireframe
Tambah Kategori
Kosongkan Urutan untuk menaruh kategori di akhir. @muted
Nama kategori
Urutan (opsional)
Batal @muted | Tambah @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Nama kategori (input, required) | `name`, at most 100 characters | – | IT Admin | AC3, AC6, AC7 |
| Urutan (number field, optional) | `sort_order`, a whole number from 1 to 999. The helper "Kosongkan Urutan untuk menaruh kategori di akhir." sits under the dialog title, as the `DialogDescription` (`category-add-dialog.tsx`) | – | IT Admin | AC3 to AC5 |
| Tambah (primary, footer) | sends `name` and `sort_order` when filled. Busy text "Menambahkan..." | submit → `POST /api/app/categories` | IT Admin | AC3 to AC7, AC17 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

### Ubah Kategori (dialog)

```wireframe
Ubah Kategori
Nama kategori
Urutan
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Nama kategori (input, required) | `name`, prefilled. The helper "Nama baru juga tampil di tiket lama." sits under the dialog title, as the `DialogDescription` (`category-edit-dialog.tsx`) | – | IT Admin | AC8, AC9 |
| Urutan (number field, required) | `sort_order`, prefilled | – | IT Admin | AC5, AC10 |
| Simpan (primary, footer) | sends the changed fields. A save with no change closes the dialog with the toast "Perubahan disimpan". Busy text "Menyimpan..." | submit → `PATCH /api/app/categories/:id` | IT Admin | AC8 to AC10 |
| Batal | – | closes the dialog; changes nothing | IT Admin | – |

## Permission matrix

The columns name the three Jabatan presets ([rbac README](../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no key: it passes `category:manage` and `category:read`, because they are not actor keys (rbac BR8).

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` |
|---|---|---|---|---|
| see the entry "Kategori" and open the list (`category:manage`) | deny (403) | deny (403) | allow | allow |
| add a category (same) | deny (403) | deny (403) | allow | allow |
| add a category when 100 exist (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| rename or reorder a category (same) | deny (403) | deny (403) | allow | allow |
| deactivate a category that is not the last active one (same) | deny (403) | deny (403) | allow | allow |
| deactivate the last active category (same) | deny (403) | deny (403) | deny (409) | deny (409) |
| reactivate a category (same) | deny (403) | deny (403) | allow | allow |
| delete a category (no route) | deny (404) | deny (404) | deny (404) | deny (404) |
| read the form options (`category:read`) | allow | allow | allow | allow |

The web guard is a UX control. The backend is the authority (BR1).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| category list | one bounded read of every category, no pages (at most 100 rows) | – | – | 30 s | 2026-12-16, user (Q8) |

## List state in the URL (FD04)

| URL param | Control | Default |
|---|---|---|
| `status` | tabs | `all` (Semua) |

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| Tambah Kategori | `name`, `sort_order` | 422 → the fields, for example "Nama Kategori wajib diisi.", "Isi Urutan antara 1 dan 999."; 409 on `name` → "Nama kategori sudah dipakai."; 409 for the cap → toast "Batas 100 kategori tercapai." | planned |
| Ubah Kategori | `name`, `sort_order` | 422 → the fields; 409 on `name` → the field; 404 → toast "Kategori tidak ditemukan. Daftar dimuat ulang." and a reload | planned |
| Nonaktifkan, Aktifkan (row buttons) | – | 409 → toast "Minimal satu kategori harus aktif."; 404 → the same toast as above | planned |

Success toasts: "Kategori <name> ditambahkan", "Perubahan disimpan", "Kategori <name> dinonaktifkan", "Kategori <name> diaktifkan".

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| category list | `TableSkeleton` in the table region only | tab "Nonaktif" with none: headline "Tidak ada kategori nonaktif"; text "Kategori yang dinonaktifkan muncul di sini." The tabs "Semua" and "Aktif" are never empty (BR6, S1 seed); as a fallback each shows its own text ("Belum ada kategori" and "Tidak ada kategori aktif", `CATEGORY_EMPTY_TEXT`), never the text of "Nonaktif" | headline "Kategori tidak dapat dimuat"; action "Coba lagi" | the standard 403 page; the menu hides the entry |
| add, edit | the button shows its busy text and stays busy | – | field message or toast (see Forms) | – |
| Nonaktifkan, Aktifkan | the button of that row shows a busy state; other rows stay usable | – | toast (see Forms) | – |

## Build notes for the plan

- The S2 options read and the form screens need no change. A web test can check that a deactivated category leaves the create form options (AC11) through the S2 query.
- The tabs split the one bounded read on the client. The web keeps no rule beyond that split: the server decides the order (BR4) and the last active check (BR6).

## Fiori DataTable (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-data-table.md`](../../plans/2026-12-24-fiori-data-table.md)). Rules and examples: that plan → `## Discovery` (BR1–BR9, AC4, AC6, AC8, AC9, AC12). This section changes the table of the category list only. Data, endpoints, permissions, list mode (one unpaged read), order, and tabs do not change.

| Width | Table |
|---|---|
| Container at least the full width of the table | Every column in the header |
| Narrower container, from 768 px | "Urutan" leaves the header and shows in the pop-in line under each row: "Urutan: 3". No sideways scroll |
| Below 768 px | Unchanged: the table stays (DS-L08 Known Deviation; object-cell cards are a later branch) |

```wireframe
Kategori (n) | Muat ulang @muted
Kategori | Status | Aksi
Jaringan | Aktif | Ubah | Nonaktifkan
Urutan: 3 @muted
```

| Element (changed) | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Table headers | "Kategori", "Urutan", "Status", "Aksi" in 12 px bold uppercase; no 9 px header text. Column labels in title case feed "Kolom" and the pop-in line | – | IT Admin | AC8, AC9 |
| Row: Urutan | `sort_order`, right aligned with `tabular-nums`, header right aligned too (DS-G03). A pop-in column: it has no pin control | – | IT Admin | AC4, AC12 |
| Row: Kategori, row buttons | `name` wraps (long names up to 100 characters); "Ubah" and "Nonaktifkan" or "Aktifkan" stay on one line; the name wraps instead (execution answer D2, 2026-12-25) | as today | IT Admin | AC6 |
| Pop-in line (narrow container) | "Urutan: <sort_order>" | – | IT Admin | AC4 |
