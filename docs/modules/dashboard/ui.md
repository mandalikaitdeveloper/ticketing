# Home page and dashboard navigation — UI

Status: implemented (plan [`single-it-dashboard`](../../plans/2026-12-21-single-it-dashboard.md)). [Requirements](README.md) approved on 2026-12-20. The [existing dashboard](../ticket/dashboard/ui.md#elements) keeps its overview layout.

## Screen flow

Each person opens the first permitted destination when visiting `/` after login or from a bookmark.
An authorized link to a specific page keeps its destination. The home rule applies only when navigation reaches `/`.

```mermaid
flowchart TD
  home["/ · Memuat"] -->|"session available"| keys{"First match"}
  keys -->|"1 · Admin IT, system or dashboard read"| dash["Dasbor IT"]
  keys -->|"2 · read all tickets"| assign["Penugasan Tiket"]
  keys -->|"3 · Staf IT"| work["Antrean Saya"]
  keys -->|"4 · Pemohon"| own["Tiket Saya"]
  keys -->|"5 · other key and visible link"| first["First visible sidebar destination"]
  keys -->|"6 · other key without links"| profile["Profil"]
  keys -->|"7 · no Ticketing access"| deny["Akses Ditolak"]
  dash -->|"Penugasan Tiket if permitted"| assign
  bookmark["/ticket/dashboard"] -->|"permitted"| dash
  bookmark -->|"no dashboard access"| home
```

## Screens

| Surface | Purpose | Access | Status |
|---|---|---|---|
| `/` | Choose the destination without showing a greeting | Session | implemented |
| Sidebar and Cari menu | Find a permitted destination once | Session with Ticketing access | implemented |
| `/ticket/dashboard` | Inspect ticket counts, delays and workload | `ticketing:dashboard:read` | implemented |

## Elements

### Home and sidebar

The shell uses the existing session and loading indicator. Home has no independent page layout or primary action.
The desktop sidebar and mobile menu use the same order. Only the current destination has an active link.
The example shows the Admin IT preset after the redirect. The dashboard remains an overview page (DS-F01).

```wireframe
Dasbor IT · Penugasan Tiket · Kalender IT · Pengaturan @sidebar | Ticketing › Dasbor IT
Dasbor IT @primary | Muat Ulang @muted
Jumlah per Status | Jumlah per Prioritas | Jumlah per Kategori | Rata-rata Waktu Selesai
Lewat Target | Beban Kerja Staf | Rata-rata Respons Pertama
Lewat Target @table | Beban Kerja Staf @table
```

The [summary](../ticket/summary/ui.md#elements) and [dashboard](../ticket/dashboard/ui.md#elements) define the full card content and actions.
The following keys omit the `ticketing:` prefix.

| Element | Data or source | Action and destination | Permission | AC |
|---|---|---|---|---|
| Home | Session keys and system flag from `GET /api/app/me` | Wait for the session, then replace the home entry in browser history | Session | AC1, AC10, AC11 |
| Dasbor IT | Dashboard access from the session | Open `/ticket/dashboard` from home or the first sidebar link | Effective `dashboard:read` | AC2, AC3, AC4 |
| Dashboard guard | Current session access | Return unauthorized visitors to `/` before loading cards | Missing `dashboard:read` | AC12 |
| Penugasan Tiket | Existing queue defaults | Open `/ticket/assignment` | `ticket:read-all` | AC2, AC5 |
| Antrean Saya | Existing worklist defaults | Open `/ticket/worklist` | `ticket:read-assigned` | AC6 |
| Tiket Saya | Own tickets | Open `/ticket` | `ticket:read-own` | AC7 |
| Kalender IT | Existing calendar entry | Open `/it-calendar` | `calendar:read` | AC7 |
| First remaining link | Visible links in sidebar order, excluding headings | Open the first destination, such as `/activity-log` | Destination key | AC8 |
| Profil | Account link when no sidebar links remain | Open `/me` | Session with Ticketing access | AC9 |

### Cari menu

Keep the existing search dialog and keyboard controls. Search the visible destinations, including the account menu.
The example shows a dashboard reader searching for “Dasbor”.

```wireframe
Cari menu
Dasbor
Dasbor IT | Umum @muted
```

| Element | Data or source | Action and destination | Permission | AC |
|---|---|---|---|---|
| Search results | Titles and groups from the visible menu | Filter locally. Exclude the old Dashboard link. | Same as the corresponding link | AC1, AC13 |
| Dasbor IT | One result in Umum | Open `/ticket/dashboard` | Effective `dashboard:read` | AC3, AC12 |

## Permission matrix

These examples use the standard presets or the single key shown.
The system exception grants dashboard access under [RBAC BR8](../rbac/README.md#business-rules).

| Action | Admin IT | Staf IT | Pemohon | Dashboard read only | Activity log read only | Notification read only | No keys, regular account |
|---|---|---|---|---|---|---|---|
| Open Dasbor IT or find it in Cari menu | allow | deny | deny | allow | deny | deny | deny |
| Open Penugasan Tiket | allow | deny | deny | deny | deny | deny | deny |
| Open Antrean Saya | deny | allow | deny | deny | deny | deny | deny |
| Open Tiket Saya | deny | deny | allow | deny | deny | deny | deny |
| Open Kalender IT | allow | allow | allow | deny | deny | deny | deny |
| Open Log Aktivitas | deny | deny | deny | deny | allow | deny | deny |
| Open Profil | allow | allow | allow | allow | allow | allow | deny |

## States

- Pending session — show Memuat. Keep the existing session error handling if loading fails.
- No Ticketing access — show Akses Ditolak without the sidebar. Do not redirect to Profil.
- Empty search — show Menu tidak ditemukan when no permitted destination matches.
- Empty or failed dashboard card — keep the independent card states. Other cards stay visible.
- Mixed permissions — apply the first matching destination. Preserve all other permitted links and their counters.
