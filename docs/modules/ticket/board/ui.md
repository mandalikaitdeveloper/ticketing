# Ticket board — UI

Design rules: `docs/DESIGN.md`. Feature code: `apps/web/src/features/ticket/board/`. Route: the
existing ticket detail `apps/web/src/app/(application)/ticket/$number.tsx` (tab `papan`). QA report
(black box per AC): `docs/qa/<YYYY-MM-DD>-ticket-kanban.md`. Rules: [README](README.md). Endpoints:
[api.md](api.md). Data: [data.md](data.md).

Owner: `SA` (requirements: Screen flow, Elements, Permission matrix). The `FE` holder (Kujangga)
builds it from this file; the frontend skills (`frontend-design`, `frontend-ui`) decide the
component detail.

## Screen flow

Entry point for every IT reader: the ticket detail `/ticket/$number`, tab "Papan". The Requester
has no entry (BR4).

```mermaid
flowchart LR
  detail["/ticket/$number"] -->|"tab Papan (IT reader)"| board["Tab Papan"]
  board -->|"Buat papan"| board
  board -->|"+ Kolom / Ubah nama"| colDlg{{"Dialog kolom"}}
  colDlg -->|"Simpan / Tambah"| board
  board -->|"Hapus kolom"| colDel{{"ConfirmDialog hapus kolom"}}
  colDel -->|"Hapus"| board
  board -->|"klik kartu / Ubah"| cardDlg{{"Dialog Ubah kartu"}}
  cardDlg -->|"Simpan"| board
  board -->|"Pindahkan ke…"| moveDlg{{"Dialog Pindahkan kartu"}}
  moveDlg -->|"Pindahkan"| board
  board -->|"Hapus kartu"| cardDel{{"ConfirmDialog hapus kartu"}}
  cardDel -->|"Hapus"| board
  detail -->|"Tandai selesai (PIC)"| resolve{{"Resolve dialog + Alert kartu terbuka"}}
```

## Screens

| Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|
| `/ticket/$number#papan` (`app/(application)/ticket/$number.tsx`) | Board of one ticket, a fourth tab of the object page | `ticket:read-all`, or `ticket:read-assigned` as PIC or helper | create board, columns, cards (`ticket:work` as PIC or helper, or `ticket:assign`) | implemented |
| Resolve dialog (`features/ticket/work/components/resolve-dialog.tsx`) | Adds the open-card warning | as today (`ticket:work`, PIC) | unchanged | implemented |

## Elements

### Tab "Papan" on the ticket detail

Floorplan: object page (DS-F03). The board is a section (tab) of the ticket object; the header of
the ticket (title, status, PIC actions) stays as it is. The tab trigger shows only when the viewer
meets BR3. The web app has no person id of the viewer (`/me` holds `sub`, not the person id,
`packages/shared/src/me/me.schema.ts:4-15`), so the board answer decides. When the ticket detail
opens and the viewer holds `ticket:read-all` or `ticket:read-assigned`, the board query runs at once.
The tab shows only after that query answers 200 (also with `board: null`) in this visit: the query
uses `refetchOnMount: "always"`, and the tab reads a 200 whose `readAt` (the time of the GET answer; a write answer keeps the `readAt`
of the GET before it) is at or after the mount of the detail, never a cached answer of an earlier visit (DESIGN review r3 F5). Any other answer (403,
404, 5xx, network) keeps the tab hidden; the query retries on window focus and on reload. A direct
`#papan` shows the description tab until the 200 arrives, and stays there without it. This is UX
only; the API is the authority. The tab id
`papan` joins the existing tab hash of the route (`#balasan`, `#riwayat`; no hash = `deskripsi`,
`$number.tsx:41-47`). The search params `page` and `reply_page` stay as they are.

```wireframe
Header tiket: TKT-12 · Judul · Status · aksi PIC @primary
Tabs: Deskripsi | Balasan (3) | Riwayat | Papan
Progres: 2 dari 5 kartu selesai ▮▮▯▯▯ | + Kolom
[Belum mulai (2) ⋯] [Dikerjakan (1) ⋯] [Selesai ✓ (2) ⋯]  → geser horizontal
  Kartu: judul / 24 Des 2026 · Lewat target / Sari
  + Kartu
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Tab trigger "Papan" | – | detail open → `GET /api/app/tickets/:number/board`; the tab shows after a 200 | read-all, or read-assigned as PIC/helper | AC4, AC6 |
| Empty state, editor | text "Belum ada papan untuk tiket ini." | "Buat papan" (outline) → `POST /api/app/tickets/:number/board` | `can_edit` | AC1, AC2 |
| Empty state, reader | text "Belum ada papan untuk tiket ini." | – | read | AC1 |
| Read-only `Alert` (info) | ticket `status`; text "Papan hanya bisa dibaca karena tiket tidak aktif." | – | read, `can_edit` false because of the window | AC12, AC42 |
| Progress | `progress.done`, `progress.total` as "<done> dari <total> kartu selesai" and a bar | – | read | AC34 |
| "+ Kolom" (outline, toolbar right) | – | → Dialog kolom (add) | `can_edit` | AC14, AC16 |
| Column header | `name`, card count, check icon (`success`, accessible name and `Tooltip` "Kolom selesai") when `is_done`; no text badge, because the default done column is already named "Selesai" (user, 2026-12-25) | – | read | AC17 |
| Column menu (`DropdownMenu`, icon `aria-label="Menu kolom <name>"`) | – | Ubah nama → Dialog kolom; Jadikan kolom selesai → `POST /board/columns/:column_id/done`; Geser ke kiri / Geser ke kanan → `POST /board/columns/:column_id/move`; separator; Hapus kolom → ConfirmDialog | `can_edit` | AC17, AC18, AC20, AC22 |
| Column drag handle | – | drag the column → `POST /board/columns/:column_id/move` with the new `position` | `can_edit` | AC22 |
| Card | `title`, `target_date` (DD MMM YYYY), mark "Lewat target" when `is_late`, `assignee.name`, mark "Bukan anggota tiket lagi" when `assignee.is_member` is false | click → Dialog Ubah kartu (editor) or the same dialog read only (reader) | read | AC29, AC31, AC32, AC33 |
| Card drag | – | drag to any column and position → `POST /board/cards/:card_id/move` | `can_edit` | AC27 |
| Card menu (`DropdownMenu`) | – | Ubah → Dialog Ubah kartu; Pindahkan ke… → Dialog Pindahkan kartu; separator; Hapus → ConfirmDialog | `can_edit` | AC27, AC40 |
| "+ Kartu" at the bottom of each column | – | opens one inline `Input` (label "Judul kartu"); Enter or "Tambah" → `POST /board/cards` with `column_id`, `title`; Escape or "Batal" closes it; the input stays open for the next card | `can_edit` | AC23, AC24, AC26 |

Layout:
- Columns sit in one row with horizontal scroll inside the tab. A column is 288px wide from `md`,
  85% of the viewport below `md`, with scroll snap.
- Every action on the board area itself ("Buat papan", "+ Kolom", "+ Kartu", menus) is secondary
  (outline or ghost). The page keeps at most one primary action, the PIC action in the header
  (DS-B01). A dialog keeps its own one primary action ("Tambah", "Simpan", "Pindahkan").
- Drag uses `@dnd-kit/core` and `@dnd-kit/sortable` (already in `apps/web`), with the pointer, touch
  (press delay), and keyboard sensors. The screen-reader text names the column and the position,
  in Indonesian (for example "Kartu Siapkan server dipindah ke Dikerjakan, posisi 1 dari 3"). The
  menus "Pindahkan ke…" and "Geser ke kiri/kanan" are the non-drag path (DESIGN → Accessibility).
- A drag shows the new place at once (optimistic). The write answer replaces the board in the
  cache. A failed write restores the board from the server and shows the error toast.
- Board mutations of one ticket run one at a time: every board `useMutation` shares the TanStack
  Query mutation `scope` `board-<number>`, so the answers arrive in the order of the writes. Each
  mutation cancels a running board `GET` in `onMutate` and again in `onSuccess` before it writes the
  answer with `setQueryData` (`cancelQueries`). When the last board mutation of the scope settles
  (`useIsMutating` for the board mutation key is 0), the board query is invalidated once, so a `GET`
  that started between two writes never stays as the final state (DESIGN review r1 F14, r2 F14). The API keeps last write wins (no version).
- Title, notes, and column names render as text, never as HTML (BR7, BR12; AC25).

### Dialog kolom (add or rename)

Floorplan: dialog, one field (DS-F04).

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Field "Nama kolom" | `name` (1 to 40 after trim) | – | `can_edit` | AC14, AC15 |
| "Tambah" (add) | – | `POST /api/app/tickets/:number/board/columns` | `can_edit` | AC14, AC16 |
| "Simpan" (rename, `success`) | – | `PATCH /api/app/tickets/:number/board/columns/:column_id` | `can_edit` | AC14 |

409 `BOARD_COLUMN_NAME_TAKEN` maps to the field: "Nama kolom sudah dipakai di papan ini." 409
`BOARD_COLUMN_LIMIT` shows in the dialog: "Papan sudah punya 10 kolom."

### ConfirmDialog hapus kolom

Text: "Hapus kolom <name>?" with "Kolom yang kosong dihapus permanen." Confirm label "Hapus"
(`destructive`) → `DELETE /api/app/tickets/:number/board/columns/:column_id` (AC20). The menu item
is hidden on the done column (AC18). 409 `BOARD_COLUMN_NOT_EMPTY` shows "Pindahkan semua kartu dari
kolom ini dulu." (AC20).

### Dialog Ubah kartu

Floorplan: dialog, 4 fields, one group (DS-F04). A reader sees the same fields as plain text and no
footer action (DS-O03). A dirty notes field follows DS-O05 (outside click ignored; "Buang isian?").

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| "Judul" | `title` (1 to 120) | – | `can_edit` | AC24 |
| "Catatan" (`Textarea`) | `notes` (0 to 2000) | – | `can_edit` | AC24 |
| "Target" (`DatePicker`, date only, clearable) | `target_date` | – | `can_edit` | AC32 |
| "Pelaksana" (`Select` up to 12 options, `Combobox` above, DS-O02; clearable) | the PIC and the helpers from the ticket detail (`assignee`, `helpers`); a stored card assignee who is no longer a member shows as an extra option with "(bukan anggota tiket lagi)" | – | `can_edit` | AC29, AC30, AC31 |
| Meta line | "Dibuat" `created_by.name`, `created_at`; "Diperbarui" `updated_by.name`, `updated_at` | – | read | AC38 |
| "Simpan" (`success`; "Menyimpan..." while the save runs) | – | `PATCH /api/app/tickets/:number/board/cards/:card_id` | `can_edit` | AC29, AC31 |

422 `BOARD_CARD_ASSIGNEE_INVALID` maps to "Pelaksana": "Pilih PIC atau Pendamping tiket ini." The "Pelaksana" list starts with "Tanpa pelaksana" (sends `null`); the PIC shows as "<name> (PIC)". A reader sees the dialog title "Detail kartu".

### Dialog Pindahkan kartu

Floorplan: dialog, two fields. The keyboard and phone path of a move.

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| "Kolom" (`Select`) | column `name` list | – | `can_edit` | AC27 |
| "Posisi" (`RadioGroup`: Paling atas, Paling bawah) | – | – | `can_edit` | AC27 |
| "Pindahkan" | – | `POST /api/app/tickets/:number/board/cards/:card_id/move` | `can_edit` | AC27 |

A column that the board on screen no longer holds (another editor deleted it and a reload already ran) gives the field error "Kolom ini sudah tidak ada. Pilih kolom lain." on "Kolom". When the server answers 404 `BOARD_COLUMN_NOT_FOUND` instead, the dialog is already closed: the toast of the 404 row of States shows and the board reloads.

### ConfirmDialog hapus kartu

Text: "Hapus kartu <title>?" with "Kartu dihapus permanen." Confirm label "Hapus" (`destructive`)
→ `DELETE /api/app/tickets/:number/board/cards/:card_id` (AC40, DS-O06, BR23).

### Resolve dialog (delta)

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| `Alert` (warning) above the solution field, only when the open count is above 0 | `progress.total - progress.done` as "<n> kartu di papan belum selesai. Tiket tetap bisa ditandai selesai." | reads `GET /api/app/tickets/:number/board` when the dialog opens, only when the PIC meets BR3 (normally `ticket:read-assigned`) | `ticket:work` (PIC) | AC35, AC36 |

The dialog never blocks "Tandai Selesai" because of the count (BR19). A failed board read shows no
`Alert` and does not block the dialog.

## Permission matrix

| Action (permission) | Requester | IT Staff, PIC or helper (`read-assigned`, `work`) | IT Staff not on the ticket | IT Admin (`read-all`, `assign`) | Holder of `read-all` only |
|---|---|---|---|---|---|
| See the tab and read the board | deny | allow | deny | allow | allow |
| Create the board (window BR6) | deny | allow | deny | allow | deny |
| Add, rename, move, delete a column; move the done mark (window BR6) | deny | allow | deny | allow | deny |
| Add, edit, move, delete a card (window BR6) | deny | allow | deny | allow | deny |
| See the open-card warning in the resolve dialog | deny | allow (PIC only; helpers have no resolve) | deny | deny (no resolve) | deny |

## List loading mode (user decision, FD04)

The board is not a list screen: it loads whole, with no paging (BR26; user Q16, 2026-12-25).
`staleTime` 30 s for the open tab; the query refetches on mount (`"always"`) and on focus.

## List state in the URL (FD04)

| URL param | Control | Default |
|---|---|---|
| URL hash (not a search param) | ticket section tabs, new value `#papan` (`$number.tsx:43-44`) | no hash = `deskripsi` |

## Forms

| Form | Fields (from `@ticketing/shared`) | Server errors mapped | Status |
|---|---|---|---|
| column add or rename | `name` | 409 `BOARD_COLUMN_NAME_TAKEN` → `name`; 409 `BOARD_COLUMN_LIMIT`, `BOARD_READ_ONLY` → dialog `Alert`; 422 → `name` | implemented |
| card quick add | `column_id`, `title` | 409 `BOARD_CARD_LIMIT`, `BOARD_READ_ONLY` → toast; 422 → inline field | implemented |
| card edit | `title`, `notes`, `target_date`, `assignee_id` | 422 `BOARD_CARD_ASSIGNEE_INVALID` → `assignee_id`; 422 → fields; 404 → toast + reload | implemented |
| card move | `column_id`, `position` | 404, 409 → toast + reload | implemented |

## States

| State | Text or behavior |
|---|---|
| Loading | Skeleton of three columns inside the tab only (DS-M04) |
| No board, editor | "Belum ada papan untuk tiket ini." + "Buat papan" |
| No board, reader | "Belum ada papan untuk tiket ini." |
| Empty column | "Belum ada kartu." inside the column |
| Read only (window) | `Alert` info above the board; no add, menu, or drag controls (DS-O03) |
| Load failed | "Papan gagal dimuat." + "Coba lagi" (DS-G06) |
| 404 on a write (card or column gone) | toast "Kartu atau kolom sudah tidak ada. Papan dimuat ulang." and refetch |
| 404 `BOARD_NOT_FOUND` on a write | toast "Papan belum dibuat. Papan dimuat ulang." and refetch |
| 404 `TICKET_NOT_FOUND` on a write (read right lost) | toast "Tiket tidak ditemukan atau Anda tidak punya akses lagi." and refetch; the tab hides when the refetch answers 403 or 404. When the refetch fails (5xx, network), the last board and its controls stay with "Papan gagal dimuat." and "Coba lagi" |
| 409 `BOARD_READ_ONLY` on a write | toast "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca." and refetch. Exception: the column dialog shows it as its `Alert` (Forms) |
| 409 `BOARD_READ_ONLY` or 403 `BOARD_EDIT_FORBIDDEN` on a write | the add, menu, and drag controls go off at once and come back only when a GET answers `can_edit` true, also when the refetch fails; a GET that started before the refusal is dropped. A dialog that another write locked keeps its draft, blocks the save, and shows "Anda tidak bisa mengubah papan ini." after `BOARD_EDIT_FORBIDDEN`, else "Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca." A card dialog whose own save gets the 409 closes, and the toast shows |
| Drag over no target (screen reader) | the live region says "Kartu <title> di luar papan." or "Kolom <name> di luar papan."; a release there sends no write |

Success toasts follow DS-W03 (no "berhasil"): "Kartu ditambahkan.", "Kartu disimpan.", "Kartu
dihapus.", "Kolom ditambahkan.", "Kolom dihapus." A move and a done-mark change show no toast (the
board shows the result).
