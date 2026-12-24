# Department — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Technical files: [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Feature code: `apps/web/src/features/department/` (provisional). Routes: `apps/web/src/app/(application)/` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screens of slice S1: the Screen flow, the Elements, and the Permission matrix. `ARC` derives `api.md` from the endpoint cells and `data.md` from the data names. The README is the source of the rules (`BRn`) and the examples (`ACn`).

Slice S1 has three screens and one dialog. It has no person list screen: see "No person list screen" below.

## Screen flow

> Since 2026-12-21 the home rule is in [dashboard `ui.md`](../dashboard/ui.md#screen-flow) (plan `single-it-dashboard`). The greeting and its Dashboard entry are removed. Where the text below says otherwise about `/`, the greeting, or the entry "Dashboard", the dashboard docs win.

Entry point for every person: the home page `/` after the ERP login. A person who holds `ticketing:department:read` reaches the department list from the menu. A person without a Ticketing key enters the Akses Ditolak page (BR3).

```mermaid
flowchart LR
  login["ERP login (SSO)"] -->|"a Ticketing key (BR1, BR2), or is_system (BR14)"| home["/ home page of the keys"]
  login -->|"no Ticketing key (BR3)"| deny["Akses Ditolak page"]
  deny -->|"Keluar"| out["/auth/signed-out"]
  home -->|"user menu: Keluar"| out
  home -->|"menu: Pengaturan → Departemen (ticketing:department:read)"| list["/department"]
  list -->|"Ubah Nama"| edit{{"Ubah Nama Departemen dialog"}}
  edit -->|"Simpan"| list
  edit -->|"Batal"| list
```

The keys decide the home page after the login, and `/` goes there (FRM-IT-03 §XVI; [rbac/ui.md](../rbac/ui.md) → Home page by keys). The Requester lands on `/ticket` (S2 D2). The IT Staff lands on `/ticket/worklist` (S6 BR31). The IT Admin lands on `/ticket/assignment` (S5 D1). The greeting below stays the home page of an `is_system` account without a ticket key, and of a person with other keys only. Only a holder of `ticketing:department:read` uses `list`.

## Screens

| Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|
| `/` (`app/(application)/index.tsx`, exists) | goes to the home page of the keys (`homeFor`, [dashboard BR2–BR5](../dashboard/README.md#business-rules)); no greeting since 2026-12-21 | session and one `ticketing:` key | – | implemented |
| Akses Ditolak page (the shell shows it; no own route) | Tell a person without a Ticketing key to ask the ERP admin | session | Keluar (session) | implemented |
| `/department` (`app/(application)/department/`) | Department list | `ticketing:department:read` | Ubah Nama (`ticketing:department:manage`) | implemented |

### No person list screen

BR6, BR7, BR13, and BR16 need the person lists as data, not as a screen. The consumers are the IT Staff picker of the assignment dialog (S5) and the person name on a ticket (S2). Those slices build the screens. S1 tests the lists through the API: AC10, AC11, AC15, AC16, AC19, AC21, and AC25 use "requests the list". The date of the last login (`last_login_at`) appears when S5 shows the picker (Q12). Decision of `SA`: no BR or AC needs a person screen in S1, so none is written. `ARC` can add one if the plan needs it for QA.

### Menu (the sidebar, BR19)

The S1 menu shows only screens that exist (user, Q10). The foundation entries keep their own keys.

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Pengaturan → Departemen | a holder of `ticketing:department:read` (the IT Admin preset), and any `is_system` account: the `requirePerm` bypass passes this non-actor key (`apps/api/src/middleware/permission.ts:12`, BR14, Q2) | `ticketing:department:read` | AC3, AC22, AC28 |
| Administrasi → Log Aktivitas (exists) | persons with the foundation key | `ticketing:activity-log:read` | – |
| Tiket Saya (S2) | Requester | [ticket/ui.md](../ticket/ui.md) → Menu and home | AC29 |
| Penugasan Tiket, Pengaturan → Target Bawaan (S5) | a holder of `ticketing:ticket:read-all` (the IT Admin preset) | [assignment/ui.md](../ticket/assignment/ui.md) → Menu and home | – |
| Antrean Saya (S6) | a holder of `ticketing:ticket:read-assigned` | [work/ui.md](../ticket/work/ui.md) → Menu and home | – |
| Pengaturan → Hari Libur, Pengaturan → Kategori (S8, after Target Bawaan) | IT Admin | [holiday/ui.md](../holiday/ui.md), [category/ui.md](../category/ui.md) → Menu | – |
| Kalender IT (S11) | a holder of `ticketing:calendar:read` | [it-calendar/ui.md](../it-calendar/ui.md) | – |
| Dasbor IT (S7, S12, after Penugasan Tiket) | IT Admin | [dashboard/ui.md](../ticket/dashboard/ui.md) → Menu | – |

## Elements

### Dashboard `/` (removed on 2026-12-21)

Removed by plan `single-it-dashboard`. The text below is the record of the removed page.

Floorplan: initial page, as the existing dashboard (`docs/modules/auth/ui.md`). One greeting, no list, no card. The page shows no ticket data. A person with a ticket read key lands on the ticket home page of that key instead (`docs/modules/navigation.md` → Home page).

```wireframe
Sidebar @sidebar | Dashboard @primary
Ringkasan @muted
Selamat datang di Ticketing · per <tanggal> @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | `brand.name`, today's date (client clock) | – (no data request) | session | AC1 |
| Menu | per key (see "Menu") | – | per entry | AC28, AC29 |

The page names no role: Ticketing has none, and `GET /api/app/me` carries no `role` field (BR1, rbac BR12; ADR 0023). The page is only a title block. A person lands on it only when no ticket read key sends them elsewhere (`docs/modules/navigation.md` → Home page). The page shows no "Tiket saya" entry and no create-ticket control for a person without the key of the entry (BR20, AC23, AC29).

### Akses Ditolak page

Floorplan: message page (centered card, no sidebar, as `/auth/sso-error`). The shell shows it for a person who has a session but no Ticketing key (BR3). The person sees no menu.

```wireframe
Card: Akses Ditolak
Anda belum memiliki hak akses Ticketing. Hubungi admin ERP. @muted
Keluar @primary
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Message | fixed text, no API data | – | session | AC6 |
| Keluar | – | `POST /api/auth/logout` (exists) → browser to `end_session_url` | session | AC6 |

### Department list `/department`

Floorplan: list report. Task: the IT Admin gives a readable name to each department, a few times in total. The list has no create action: Ticketing creates a department at the first login of a person with a new ERP division slug (BR8). It has no delete action. The page has no primary action (DS-B01).

```wireframe
Sidebar @sidebar | Departemen @primary
Ticketing membuat departemen otomatis dari divisi ERP. @muted
Cari departemen
Departemen (n) | Muat ulang @muted
Table @table
< 1 2 3 > @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title and description | fixed text | – | `ticketing:department:read` | AC18 |
| Search | `search` (the typed text) | filter → `GET /api/app/departments?search&page&take` | `ticketing:department:read` | AC13 |
| Table toolbar | count of departments (`total`) | reload → `GET /api/app/departments` (same request) | `ticketing:department:read` | AC12 |
| Row: Departemen (first data column, bold) | `display_name`, or the `slug` when no name is set; the `slug` below it when a name is set | – | `ticketing:department:read` | AC12, AC13 |
| Row: Status | pill "Belum Diberi Nama" when `display_name` is empty | – | `ticketing:department:read` | AC13 |
| Row: Ubah Nama (button, last column) | – | → Ubah Nama Departemen dialog | `ticketing:department:manage` | AC13 |
| Pager | `page`, `take`, `total` | – | `ticketing:department:read` | AC12 |

The department list has no column for head or backup (BR12, AC18). Every row has one action, so the row uses a direct button, not a menu (DS-G04).

### Ubah Nama Departemen (dialog)

Dialog test (`frontend-design`): one field, one group, no line items, the user stays on the list. A dialog fits.

```wireframe
Ubah Nama Departemen
Kode: <slug> @muted
Nama departemen
Batal @muted | Simpan @primary
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Kode (read only) | `slug` | – | `ticketing:department:manage` | AC13 |
| Nama departemen (input, required) | `display_name` (the current name; empty when none; maximum 200 characters) | – | `ticketing:department:manage` | AC13, AC14 |
| Simpan (primary) | `display_name` | `PATCH /api/app/departments/:slug` | `ticketing:department:manage` | AC13, AC14, AC25, AC30 |
| Batal | – | closes the dialog; changes nothing | `ticketing:department:manage` | – |

Focus starts in the Nama departemen field. Closing the dialog changes nothing. The dialog has one primary action (DS-B01).

## Permission matrix

The columns name the three Jabatan presets ([rbac README](../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). The `is_system` column is an account with `is_system` and no key: it passes every non-actor key, so it reads and updates departments and reads persons like the IT Admin (Q2, BR14). The last column is a person with a session, no Ticketing key, and no `is_system`.

| Action (permission) | Requester | IT Staff | IT Admin | `is_system` | No Ticketing key |
|---|---|---|---|---|---|
| open `/` (session and one Ticketing key, or `is_system`) | allow (goes to `/ticket`) | allow (goes to `/ticket/worklist`) | allow (goes to `/ticket/dashboard`) | allow (goes to `/ticket/dashboard`) | deny |
| see the Akses Ditolak page (session, no Ticketing key, no `is_system`) | deny | deny | deny | deny | allow |
| Keluar (session) | allow | allow | allow | allow | allow |
| open the department list (`ticketing:department:read`) | deny | deny | allow | allow | deny |
| change the display name of a department (`ticketing:department:manage`) | deny | deny | allow | allow | deny |
| read the person lists, API only (`ticketing:person:read`) | deny | deny | allow | allow | deny |
| create a ticket (S2 note: no screen or endpoint in S1; `ticketing:ticket:create`, an actor key, so `is_system` does not pass it) | allow in S2 | deny | deny | deny | deny |

The web guard is a UX control. The backend `requirePerm` is the authority (BR21, AC30).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` (modes 2, 3) | `staleTime` | Decided |
|---|---|---|---|---|---|
| Department list | paged (list pages from the server) | 20 | – | 30 s | 2026-12-16, user (Q9) |

Page size and `staleTime` are the template defaults. `ARC` or the plan can change them.

## List state in the URL (FD04)

| URL param | Control | Default |
|---|---|---|
| `search` | search input | empty |
| `page` | pager | 1 |
| `take` | page size | 20 |

## Forms

| Form | Fields (names) | Server errors mapped | Status |
|---|---|---|---|
| Ubah Nama Departemen | the display name of the department | 422 → the field, text "Nama Departemen wajib diisi."; 404 → toast "Departemen tidak ditemukan. Muat ulang daftar."; 403 → the standard 403 page | planned |

Success: toast "Nama departemen disimpan". The dialog closes and the row shows the new name at once.

## States

| Screen | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Home `/` | none (the shell loads `/api/app/me`) | – | the shell error of `docs/modules/auth/ui.md` | – |
| Akses Ditolak page | none | – | – | – |
| Department list | `TableSkeleton` in the table region only | headline "Belum ada departemen"; text "Ticketing membuat departemen saat orang dari satu divisi ERP masuk untuk pertama kali."; no action | headline "Departemen tidak dapat dimuat"; action "Coba lagi" | the standard 403 page; the menu hides the entry |
| Department list, search finds nothing | – | headline "Departemen tidak ditemukan"; text "Ubah pencarian." | – | – |
| Ubah Nama dialog | Simpan shows "Menyimpan..." and is busy | – | field message (see Forms) | – |

The loading and error states use the standard of `docs/DESIGN.md`. This module has no state that differs from it.

## Fiori DataTable (2026-12-24)

Status: implemented ([`docs/plans/2026-12-24-fiori-data-table.md`](../../plans/2026-12-24-fiori-data-table.md)). Rules and examples: that plan → `## Discovery` (BR1, BR3, AC6, AC8). This section changes the table text only. Data, endpoints, permissions, list mode, and order do not change.

The table has no low-priority column, so it has no pop-in. Its minimum width is 446 px with 12 px text (CDP estimate, 2026-12-24), below the 718 px container at 1024 px. The "Departemen" text wraps already. Below 768 px the table stays (DS-L08 Known Deviation).

| Element (changed) | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Table headers and cells | 12 px headers (bold uppercase) and 12 px cells; the name inherits the 12 px cell size (no column file change) | – | `ticketing:department:read` | AC8 |
