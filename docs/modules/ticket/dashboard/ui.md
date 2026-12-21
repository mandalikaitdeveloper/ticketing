# Ticket dashboard cards — UI

Status: implemented; layout and charts (BR16 to BR19) built on `feature/it-dashboard-layout`, QA pending ([plan](../../../plans/2026-12-22-it-dashboard-layout.md)). Before: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Feature code: `apps/web/src/features/ticket/dashboard/` (provisional). Route: `apps/web/src/app/(application)/ticket/dashboard.tsx` (provisional). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for the screen of slice S12: the Screen flow, the Elements, and the Permission matrix. `ARC` filled the endpoint cells and derived [api.md](api.md) from them (2026-12-16). Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S12 has one new screen, "Dasbor IT", and no dialog. It changes no screen of S2, S3, or S5. The user chose the layout (D2) and the count rule of an early response (Q9) (README → Clarifications).

## Screen flow

> Since 2026-12-21 Dasbor IT is the first menu entry and the home page of every person with effective `dashboard:read` ([dashboard `ui.md`](../../dashboard/ui.md#screen-flow), plan `single-it-dashboard`). This supersedes Q8 and AC4. Where the text below says otherwise about `/`, the greeting, or the entry "Dashboard", the dashboard docs win.

The IT Admin enters through the new menu entry "Dasbor IT". The home page of the IT Admin stays the queue (S5 D1, Q8). An `is_system` account uses the same entry, because `dashboard:read` is not an actor key. A person without `dashboard:read` has no entry. A typed URL makes the route guard redirect to `/`, and `/` opens the home page of the keys of the person (for example the IT Staff queue) (History: "Akses Ditolak" before 2026-12-18, E2E report E1).

```mermaid
flowchart LR
  menu["menu: Dasbor IT"] --> dash["/ticket/dashboard Dasbor IT"]
  home["/ home of the IT Admin"] -->|"redirect (S5 D1)"| queue["/ticket/assignment Penugasan Tiket"]
  dash -->|"late row"| detail["/ticket/$number Detail Tiket"]
  dash -->|"staff name"| queuef["/ticket/assignment?view=assigned&assignee_id Penugasan Tiket"]
  dash -->|"Lihat antrean"| queue
```

## Screens

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| `/ticket/dashboard` | `/ticket/dashboard` (`app/(application)/ticket/dashboard.tsx`) | The IT Admin sees late tickets, the load of each IT Staff, and the first-response average | `dashboard:read` | Muat Ulang (same). Links only | planned |

The screen needs the key `dashboard:read` (history: replaced `ticketing:role:it-admin`, rbac 2026-12-17). No role exists (rbac BR1).

### Menu (BR1, Q8)

| Entry | Shown to | Permission | AC |
|---|---|---|---|
| Dasbor IT (after "Penugasan Tiket") | a person who holds `dashboard:read`, including an `is_system` account | `dashboard:read` | AC1, AC2 |
| Home page `/` | unchanged: the IT Admin goes to `/ticket/assignment` | session | AC4 |

## Elements

### Dasbor IT `/ticket/dashboard`

Floorplan: overview page (`frontend-design` → floorplans). Task: the IT Admin checks the health of the queue a few times a day and moves work when a ticket is late or a staff member holds too much. The cards are read only. The page has no primary action: "Muat Ulang" is a secondary button (DS-B01).

The overview rule asks for 3 or more cards from 2 or more modules. The page has three cards from the ticket module and the person directory of S1. The four S7 cards stand above them (BR2; [../summary/ui.md](../summary/ui.md)).

Layout (BR16, user Q13, 2026-12-22; replaces D2). The page has three bands. Things to act on come first.

1. KPI row: four tiles, one row on a wide screen, two columns on a medium screen, stacked on a phone.
2. The late list takes two thirds of the width; the workload chart takes one third. Each card keeps its own height (top aligned).
3. Four charts: one column on a phone, two columns from a medium screen up. Four columns made each chart too narrow for its labels (correction 2026-12-22, browser check).

On a phone every block stacks in this order: the four tiles, the late list, the workload chart, the four charts.

Charts (BR17, BR18, user Q15 to Q17). Every chart is a horizontal bar chart of the shadcn/ui `Chart` component (`components/ui/chart.tsx`, Recharts). The value axis runs from 0 to the largest value of the chart. Each bar shows its value as text at its end, on one line. A label wraps to a second line; a longer label truncates there, and the tooltip of its bar shows the full label. A tooltip repeats the label and the value. The chart sets `accessibilityLayer`. Colors come only from `styles.css` tokens: bars in `--primary`; "Lewat target" in `--destructive`. The number as text stays the value; the bar helps the eye (DS-C rule: color is never the only carrier).

```wireframe
Sidebar @sidebar | Dasbor IT @primary | Muat Ulang
LEWAT TARGET 7 @destructive | TIKET TERBUKA 17, 4 Staf IT | RATA-RATA RESPONS PERTAMA 1 jam 44 menit | RATA-RATA WAKTU SELESAI 22 jam 37 menit
Lewat Target: 5 terlama @table | Beban Kerja Staf: Dimas ██▓▓▓▓ 6 terbuka · 4 lewat target
Jumlah per Status ▇▇▇ 11 | Jumlah per Prioritas ▇▇▇ 14 | Jumlah per Kategori ▇▇ 5 | Waktu Selesai per Prioritas ▇▇ 2 hari 2 jam
Data pukul 10.00 @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Dasbor IT" (`h1`) and "Keterlambatan dan beban kerja tim IT." | – | IT Admin | AC1 |
| Muat Ulang (header, secondary) | – | reload all three cards → `GET /api/app/tickets/dashboard/late`, `GET /api/app/tickets/dashboard/workload`, `GET /api/app/tickets/dashboard/first-response` (in parallel) | IT Admin | AC19 |
| Tile Lewat Target (KPI) | label "LEWAT TARGET"; value: the count of late tickets (`count` of the late card), in the destructive color above 0 (BR19); hint "Tiket Baru atau Diproses yang melewati target." | load → `GET /api/app/tickets/dashboard/late` | IT Admin | AC5, AC7, AC18 |
| Tile Tiket Terbuka (KPI) | label "TIKET TERBUKA"; value: the sum of `open_count` over all workload rows; hint "<m> Staf IT", the number of rows with `is_it_staff` true (BR19) | load → `GET /api/app/tickets/dashboard/workload` | IT Admin | AC10, AC28 |
| Tile Rata-rata Respons Pertama (KPI) | label "RATA-RATA RESPONS PERTAMA"; value: `average_minutes` as "<j> jam <m> menit" ("<m> menit" under one hour, "<j> jam" when the minutes are 0), or "Belum ada data" when `ticket_count` is 0; hint "Dari <ticket_count> tiket, 30 hari terakhir. Dihitung sejak penugasan pertama." | load → `GET /api/app/tickets/dashboard/first-response` | IT Admin | AC13 to AC17, AC26 |
| Tile Rata-rata Waktu Selesai (KPI) | label "RATA-RATA WAKTU SELESAI"; value: `overall.average_minutes` of the S7 resolution card in the duration format, or "Belum ada data"; hint "Dari <ticket_count> tiket selesai, 30 hari terakhir." | load → `GET /api/app/tickets/dashboard/resolution-time` | IT Admin | AC28 (S7 AC24 to AC31) |
| List Lewat Target: title row | "Lewat Target" and "5 terlama" in muted text | – (same request as the tile Lewat Target) | IT Admin | AC7 |
| List Lewat Target: row | `number` as `TKT-<number>` in bold with `title` below it (one line, truncated with CSS); `assignee` (`name`); `target_at` in Asia/Jakarta, for example "15 Jan 2027, 10.00"; `late_minutes` as "<d> hari <j> jam", "<j> jam", or "<m> menit" (BR5) | row click → `/ticket/$number` | IT Admin | AC7, AC9, AC22 |
| List Lewat Target: empty | headline "Tidak ada tiket lewat target." and the text "Semua tiket Baru dan Diproses masih dalam target." | – | IT Admin | AC8 |
| List Lewat Target: footer link "Lihat antrean" | shows only when the count of late tickets is above 0 (`late-card.tsx`) | → `/ticket/assignment?view=assigned` | IT Admin | – |
| Chart Beban Kerja Staf: title | "Beban Kerja Staf" and a legend "Dalam target", "Lewat target" | – (same request as the tile Tiket Terbuka) | IT Admin | AC10, AC33 |
| Chart Beban Kerja Staf: bar | one stacked bar per row in the answer order (BR7): `open_count` − `late_count` ("Dalam target", primary) and `late_count` ("Lewat target", destructive); value text "<open_count> terbuka · <late_count> lewat target"; `person.name` as the axis label, a link; the mark "Bukan Staf IT lagi" (muted `Badge`) when `is_it_staff` is false | name click → `/ticket/assignment?view=assigned&assignee_id=<person.id>` | IT Admin | AC10, AC11, AC12, AC33 |
| Chart Beban Kerja Staf: empty | headline "Belum ada Staf IT." and the text "Staf IT tampil setelah masuk ke Ticketing dengan izin Staf IT." | – | IT Admin | AC10 |
| Chart Jumlah per Status | `items[].status` as its label (Baru to Dibatalkan, in the order of S7), `items[].count`; header "Total <total>" | load → `GET /api/app/tickets/dashboard/status-counts` | IT Admin | AC30, AC31 (S7 AC14, AC15) |
| Chart Jumlah per Prioritas | `items[].priority` as its label (Tinggi, Sedang, Rendah; null as "Belum Ditetapkan"), `items[].count`; header "Total <total>" | load → `GET /api/app/tickets/dashboard/priority-counts` | IT Admin | S7 AC16 |
| Chart Jumlah per Kategori | `items[].category.name` as its label, with the muted `Badge` "Nonaktif" when `category.is_active` is false; `items[].count`; header "Total <total>"; empty: "Belum ada kategori." | load → `GET /api/app/tickets/dashboard/category-counts` | IT Admin | S7 AC17 |
| Chart Waktu Selesai per Prioritas | `by_priority[].priority` as its label (Tinggi, Sedang, Rendah); bar length `average_minutes`; value text the duration format and "(<ticket_count> tiket)", or "Belum ada data" with no bar when `ticket_count` is 0 | load → `GET /api/app/tickets/dashboard/resolution-time` | IT Admin | AC32 (S7 AC24) |
| Value text of every bar | the number (or duration) as text at the bar end and in the tooltip; the workload text names both parts ("6 terbuka · 4 lewat target"), so no value depends on color alone | – | IT Admin | AC30, AC33 |
| Data time (footer of each list, each chart, and the average tiles) | `generated_at` of the card in Asia/Jakarta, "Data pukul 10.00" | – | IT Admin | AC19 |

The lists have no sort control, no filter, and no pager (README A7, Q4). A title and a person name show as typed, never as HTML (AB8). The late time and the average come from the server. The web formats them and computes no time (BR10). The data loads when the page opens, again when the browser window gets the focus, and on "Muat Ulang". No timer runs (BR11).

## Permission matrix

| Action (`dashboard:read`; a deny on a screen: the route guard redirects to `/` and `/` opens the home page of the keys, the API gives 403) | IT Admin preset | `is_system` | IT Staff preset | Requester preset | Requester + IT Staff presets (union, no `dashboard:read`) |
|---|---|---|---|---|---|
| see the menu entry "Dasbor IT" | allow | allow | deny | deny | deny |
| open `/ticket/dashboard` and read the three cards | allow | allow | deny | deny | deny |
| open a late ticket from the card (the detail of S5) | allow | allow | deny | deny | deny |
| open the queue from a staff name (the queue of S5) | allow | allow | deny | deny | deny |

The `is_system` column is listed because S5 lists it too: `dashboard:read` is not an actor key, so the bypass passes it (rbac BR8; history: S1 BR14 role IT Admin, replaced). A deny cell on a screen means: the route guard redirects to `/`, and `/` opens the home page of the keys of the person (for example the IT Staff queue). The API gives 403 (History: "Akses Ditolak" before 2026-12-18, E2E report E1).

## List loading mode

No list on this page is paged or infinite. The late list holds at most 5 rows (FRM-IT-03 §XVII). The workload list holds one row per IT Staff, and the count is small (README A7). The user chose this scope in Q4 and at Ready (A7). `AGENTS.md` → Open decisions is answered for this screen: "not paged, fixed size".

| Screen | Mode | Page size | `maxPages` | `staleTime` | Decided |
|---|---|---|---|---|---|
| `/ticket/dashboard` late list | fixed, at most 5 rows | – | – | 0 (load on open and on focus) | 2026-12-16, user (Q4) |
| `/ticket/dashboard` workload list | fixed, all rows | – | – | 0 (load on open and on focus) | 2026-12-16, user (Ready, A7) |

## List state in the URL

None. The page has no filter and no page number.

## Forms

None.

## States

| Region | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Page | – | – | – | The route guard redirects to `/`, and `/` opens the home page of the keys of the person, for example the IT Staff queue (UX only; the API 403 stays the authority). History: "Akses Ditolak" page before 2026-12-18, E2E report E1 |
| Each tile, each list, and each chart | a skeleton in the place of the value or the rows | the empty text of its row above | inside the card: `Alert` "Data tidak dapat dimuat." with the button "Coba Lagi" for that card. The other cards keep their data | – |
| "Muat Ulang" busy | the button is disabled and shows "Memuat..."; the cards keep their old values until the new ones arrive | – | as above | – |

Each card loads on its own, so a failure of one card does not hide the others (DS-G06: "load failed" has its own text).

## Build notes for the plan

- The menu entry follows the S5 menu pattern: the key list of `GET /api/app/me` and `<Can>` with `dashboard:read` ([rbac/ui.md](../../rbac/ui.md) → Menu).
- The route guard is the S5 guard for the IT Admin (`requirePermission` with `dashboard:read`).
- The duration formats ("3 hari", "1 jam", "3 jam 15 menit") are one formatter with a logic test (AC9, AC13, AC14).
