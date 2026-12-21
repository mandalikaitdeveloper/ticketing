# RBAC per-action and data-scope keys — UI

Status: implemented (same as the [README](README.md); QA PASS in [`rbac-per-action-keys`](../../qa/2026-12-17-rbac-per-action-keys.md) and [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md)).

Design rules: `docs/DESIGN.md`. Feature code: `apps/web/src/features/auth/`, `apps/web/src/components/layout/`, `apps/web/src/components/auth/`.
QA report (black box per AC): `docs/qa/2026-12-17-rbac-per-action-keys.md`.

This change adds no screen. It changes what gates a screen: the menu, the home page, the buttons, and the Akses Ditolak page read the key list of
`GET /api/app/me` and never a role (README BR12). The screens themselves belong to the `ticket`, `department`, `category`, `holiday`, and `it-calendar` module docs.

## Screen flow

> Since 2026-12-21 the home rule lives in [dashboard `ui.md`](../dashboard/ui.md#screen-flow) (plan `single-it-dashboard`). Dashboard access takes priority over the ticket read keys. The greeting page was removed.

```mermaid
flowchart LR
  login["ERP login, then /"] -->|"no Ticketing key, not is_system"| deny["Akses Ditolak page"]
  login -->|"has a key"| home{{"Home page by keys"}}
  home -->|"dashboard:read or is_system"| dash["Dasbor IT"]
  home -->|"else ticket:read-all"| assign["Penugasan tiket"]
  home -->|"else ticket:read-assigned"| queue["Antrean saya"]
  home -->|"else ticket:read-own"| mine["Tiket saya"]
  home -->|"else"| first["First visible menu entry, else Profil"]
  deny -->|"Keluar"| out["End session"]
```

Entry point for every person: `/` after the ERP login. The first matching line of the home table below decides the target.

## Screens

| Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|
| `/` (home resolver) | Send the person to the home page of its keys (BR12) | session | none | implemented: `apps/web/src/app/(application)/index.tsx` redirects by `homeFor` to `/ticket/dashboard`, `/ticket/assignment`, `/ticket/worklist`, `/ticket`, the first visible menu entry, or `/me`; it shows no page of its own (`docs/modules/navigation.md` → Home page) |
| Akses Ditolak page (shell, no own route) | Tell a person without a Ticketing key to ask the ERP admin | session | Keluar | implemented. The gate is wired in the `(application)` shell (`apps/web/src/app/(application)/route.tsx`); AC17 |
| Sidebar and top bar | Show only the destinations whose key the person holds | session | none | implemented |

### Home page by keys (BR12, assumption A2; changed by dashboard BR2–BR4 on 2026-12-21)

| Order | Key held | Home page | FRM-IT-03 §XVI |
|---|---|---|---|
| 1 | `dashboard:read` (effective: `is_system` passes) | Dasbor IT | Admin IT |
| 2 | `ticket:read-all` | Penugasan tiket | Admin IT without `dashboard:read` |
| 3 | `ticket:read-assigned` | Antrean saya | Staf IT |
| 4 | `ticket:read-own` | Tiket saya | Pemohon |
| 5 | any other Ticketing key | First visible menu entry, else Profil | – |
| 6 | none | Akses Ditolak page | LG-04 |

### Menu (sidebar)

Each entry shows when the person holds the key. An entry with two keys shows when the person holds one of them (`hasAny`). A hidden entry is a hint only. The server checks the key at each request (S01).

| Entry | Route | Key |
|---|---|---|
| Dasbor IT | `/ticket/dashboard` | `dashboard:read` |
| Tiket saya | `/ticket` | `ticket:read-own` |
| Antrean saya | `/ticket/worklist` | `ticket:read-assigned` |
| Penugasan tiket | `/ticket/assignment` | `ticket:read-all` |
| Kalender IT | `/it-calendar` | `calendar:read` |
| Pengaturan → Departemen | `/department` | `department:read` |
| Pengaturan → Kategori | `/category` | `category:manage` |
| Pengaturan → Hari libur | `/holiday` | `holiday:read` |
| Pengaturan → Target default | `/ticket/target-default` | `target-default:read` |
| Administrasi → Integrasi API | `/integration-client` | `integration:read` |
| Administrasi → Log Aktivitas | `/activity-log` | `activity-log:read` |

The route paths of the ticket screens are provisional. The module docs of those screens set them. This file fixes only the key of each entry.
A group whose entries are all hidden is hidden (`filterSidebarItems`, `sidebar.config.ts:114`).

## Elements

### Sidebar by preset

Floorplan: app shell. One wireframe for each preset. A person who holds several presets sees the union.

```wireframe
Sidebar @sidebar | Tiket saya @primary | Kalender IT
```

```wireframe
Sidebar @sidebar | Antrean saya @primary | Kalender IT
```

```wireframe
Sidebar @sidebar | Penugasan tiket @primary | Kalender IT | Dasbor IT | Pengaturan
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Menu entries | `permissions` and `is_system` of the session | open → route of the entry | key of the entry (table above) | AC16, AC17, AC24 |
| Home resolver | `permissions` of the session | redirect → home page | see "Home page by keys" | AC16 |

### Akses Ditolak page

Floorplan: message page (centered card, no sidebar, as `/auth/sso-error`). The shell shows it for a person with a session, an empty Ticketing key list, and no `is_system` flag (README BR12, AC17).

```wireframe
Card: Akses Ditolak
Anda belum memiliki hak akses Ticketing. Hubungi admin ERP.
Keluar @primary
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Message | fixed text | none | session | AC17 |
| Keluar | none | `POST /api/auth/logout` | session | AC17 |

### Buttons that gate by a key

The ticket screens use `<Can>` with these keys. The module docs of the ticket screens list the placement.

| Button | Key | Screen |
|---|---|---|
| Buat Tiket | `ticket:create` | Tiket saya |
| Ubah, Batalkan Tiket | `ticket:update-own`, `ticket:cancel-own` | Detail (own ticket) |
| Masih bermasalah | `ticket:reopen-own` | Detail (own ticket) |
| Balas | `ticket:reply-own`, `ticket:reply-assigned`, `ticket:reply-all` (any one) | Detail |
| Mulai, Minta info, Selesai | `ticket:work` | Detail (assigned ticket) |
| Tutup | `ticket:close-assigned`, `ticket:close-all` (any one) | Detail |
| Tugaskan, Alihkan, Ubah prioritas | `ticket:assign` | Penugasan, Detail |
| Tolak | `ticket:reject` | Penugasan, Detail |
| Ubah jenis dan kategori | `ticket:reclassify` | Detail |

The detail response also sends `allowed_actions` (BR11). The button shows when the action is in that list. `<Can>` only hides the whole screen part. The list is the better hint,
because it holds the relation and the status that a key list cannot show.

## Permission matrix

Rows are keys. Columns are the three presets of README → Actors and permissions. `deny` means the preset does not hold the key. A person with another key set gets the union.

| Action (permission) | Pemohon | Staf IT | Admin IT |
|---|---|---|---|
| see own tickets (`ticket:read-own`) | allow | deny | deny |
| see assigned tickets (`ticket:read-assigned`) | deny | allow | deny |
| see all tickets (`ticket:read-all`) | deny | deny | allow |
| create (`ticket:create`) | allow | deny | deny |
| edit own (`ticket:update-own`) | allow | deny | deny |
| cancel own (`ticket:cancel-own`) | allow | deny | deny |
| reopen own (`ticket:reopen-own`) | allow | deny | deny |
| reply (`ticket:reply-own` / `-assigned` / `-all`) | allow (own) | allow (assigned) | allow (all) |
| start, request info, resolve (`ticket:work`) | deny | allow | deny |
| close (`ticket:close-assigned` / `-all`) | deny | allow (assigned) | allow (all) |
| assign, reassign, priority, target (`ticket:assign`) | deny | deny | allow |
| reject (`ticket:reject`) | deny | deny | allow |
| change type and category (`ticket:reclassify`) | deny | deny | allow |
| calendar (`calendar:read`) | allow | allow | allow |
| bell (`notification:read`) | allow | allow | allow |
| category list for forms (`category:read`) | allow | allow | allow |
| dashboard (`dashboard:read`) | deny | deny | allow |
| settings: category, holiday, target default, department, person (`*:manage`, `*:read`, `person:read`) | deny | deny | allow |
| see the Akses Ditolak page (no Ticketing key, not `is_system`) | deny | deny | deny |

A system position passes every non-actor key (README BR8). It does not appear in the matrix.

## List loading mode

No list screen changes. N/A.

## States

| Screen | State | Rule |
|---|---|---|
| Home resolver | `/me` not loaded | Show the standard loading state. Do not redirect (`requirePermission` skips when the user is not loaded, `require-permission.ts:36`). |
| Any guarded route | Key missing | Redirect to `/` (the route guard is UX only). The API answer 403 stays the authority. |
| Akses Ditolak | Key list becomes non-empty after a new login | The shell shows the home page at the next login. |
| Session after an ERP key change | Keys changed | ERP ends the session. The person logs in again and gets the new menu (BR17). |
