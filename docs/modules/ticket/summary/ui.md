# Ticket summary — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Feature code: `apps/web/src/features/ticket/summary/` (provisional). The sidebar: `apps/web/src/components/layout/`. Route of the page: `apps/web/src/app/(application)/ticket/dashboard.tsx` (owned by S12; S7 adds its blocks, S12 plan N11). QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

This file holds the SA requirements for slice S7: the Screen flow, the Elements, and the Permission matrix. `ARC` fills the endpoint cells and derives [api.md](api.md) from them. Data names are the names of the wire fields. `@ticketing/shared` is their source after the contract lock.

Slice S7 changes two places: the sidebar (a counter on three entries) and the page "Dasbor IT" (four cards above the S12 cards). It adds no screen and no dialog when S12 merged first. When S7 builds first, S7 creates the page `/ticket/dashboard` and its menu entry "Dasbor IT" as S12 `ui.md` → Menu describes them, and S12 adds its blocks later (S12 plan N11). The user chose the counter look (D1), the card content (D2), and the layout (D3) (README → Clarifications).

## Screen flow

The counters show in the sidebar of every page. They move the user to the list of their entry. The IT Admin enters "Dasbor IT" from its menu entry (S12 Q8).

```mermaid
flowchart LR
  side["sidebar with counters (every page)"] -->|"Tiket Saya (n)"| mine["/ticket Tiket Saya"]
  side -->|"Antrean Saya (n)"| work["/ticket/worklist Antrean Saya"]
  side -->|"Penugasan Tiket (n)"| queue["/ticket/assignment Penugasan Tiket"]
  side -->|"Dasbor IT"| dash["/ticket/dashboard Dasbor IT"]
```

The counter is part of the entry. A click on the entry opens the list as today. The list opens on its default tab. No link opens a filtered list.

## Screens

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| sidebar | every page of `(application)` | Show the count of tickets that wait for the viewer on three entries | the permission of each entry (Menu below) | – | planned |
| `/ticket/dashboard` | `/ticket/dashboard` (`app/(application)/ticket/dashboard.tsx`, S12) | The IT Admin sees the ticket counts and the average resolution time above the S12 cards | `dashboard:read` | Muat Ulang (same, S12). No link from an S7 card | planned |

The IT Admin cards need `dashboard:read`; the "Penugasan Tiket" counter needs `ticket:read-all`. No role exists (rbac BR1; history: replaced `ticketing:role:it-admin`, rbac 2026-12-17). An `is_system` account passes these non-actor keys (rbac BR8).

### Menu (BR1)

S7 adds no entry. It adds a counter to three entries of other slices. The entry rules stay with their slice.

| Entry (owner) | Shown to (owner rule) | Counter (README rule) | AC |
|---|---|---|---|
| Tiket Saya (S2) | `ticket:read-own` | own tickets in `waiting_requester` or `resolved` (BR2) | AC1, AC2 |
| Antrean Saya (S6) | `ticket:read-assigned` | own assigned tickets in `new` or `in_progress`, plus own `resolved` whose close is allowed (BR3) | AC3 to AC5, AC7 |
| Penugasan Tiket (S5) | `ticket:read-all`, also `is_system` | tickets in `new` with no assignee (BR4) | AC6 to AC8 |
| Dasbor IT (S12, or S7 when it builds first) | `dashboard:read`, also `is_system` | none | AC20 |

## Elements

### Sidebar counters

Floorplan: none; the counter is part of the shell navigation (`docs/modules/navigation.md`). The counter is a small `Badge` in the entry. It is information, not an action.

Look (user D1). On the wide sidebar the badge sits at the right end of the entry. On the collapsed sidebar (icons only) a smaller badge sits on the top right corner of the icon. On the mobile drawer the entry shows as on the wide sidebar.

```wireframe
Sidebar @sidebar
Tiket Saya | 2 @badge
Antrean Saya | 3 @badge
Penugasan Tiket | 99+ @badge
Dasbor IT
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Counter load | – | load on a page change, on the window focus, and every 60 seconds while the tab is visible; no load while the tab is hidden → `GET /api/app/tickets/counters` | `ticket:read-own`, `ticket:read-assigned`, or `ticket:read-all`, or an `is_system` account (every viewer who sees at least one of the three entries) | AC8, AC11, AC12 |
| Counter on "Tiket Saya" | `my_tickets`. Hidden when 0 or null. "99+" above 99 | – (same request) | `ticket:read-own` | AC1, AC2, AC10 |
| Counter on "Antrean Saya" | `worklist`. Hidden when 0 or null. "99+" above 99 | – (same request) | `ticket:read-assigned` | AC3 to AC5, AC7, AC10 |
| Counter on "Penugasan Tiket" | `assignment_queue`. Hidden when 0 or null. "99+" above 99 | – (same request) | `ticket:read-all` | AC6 to AC8, AC10 |
| Counter, accessible name | the entry name and the count, for example "Antrean Saya, 3 perlu ditindaklanjuti"; for "99+": "lebih dari 99 perlu ditindaklanjuti" | – | as the entry | AC10 |
| Counter failure | the counter keeps its last value; with no last value it shows nothing. No toast, no `Alert` | retry at the next load | as the entry | AC11 |

The badge uses the semantic badge tokens of `src/styles.css`, not a raw color (DS rules). A count shows as text, never as HTML.

### Dasbor IT `/ticket/dashboard`: S7 cards

> Since 2026-12-22 the four S7 cards show as horizontal bar charts in band 3, and the overall resolution average is also a KPI tile ([dashboard `ui.md`](../dashboard/ui.md#elements), dashboard BR16, BR17). The layout and the bar text below are history. The data, labels, order, and states stay as this file says.

Floorplan: overview page (S12 `ui.md`). S7 adds four cards in one row above the S12 tiles (user Q8, D3). The page header, "Muat Ulang", the access rules, and the S12 cards stay as S12 describes them.

Layout (user D3). On a wide screen the four S7 cards are four equal columns. On a medium screen they are two columns of two. On a phone they stack in this order: Jumlah per Status, Jumlah per Prioritas, Jumlah per Kategori, Rata-rata Waktu Selesai. The S12 blocks follow below them.

Content (user D2). The three count cards show one row per item: the label, the number as text, and a thin horizontal bar. The bar length is the count divided by the total of the card. The bar only helps the eye; the number is the value.

```wireframe
Sidebar @sidebar | Dasbor IT @primary | Muat Ulang
JUMLAH PER STATUS Total 12 | JUMLAH PER PRIORITAS Total 12 | JUMLAH PER KATEGORI Total 12 | RATA-RATA WAKTU SELESAI 4 jam 20 menit
Baru 3 ███ | Tinggi 3 ███ | Jaringan 4 ████ | Tinggi 4 jam (1 tiket)
Diproses 3 ███ | Sedang 3 ███ | Aplikasi 4 ████ | Sedang 4 jam 30 menit (2 tiket)
Menunggu Pemohon 1 █ | Rendah 2 ██ | Printer lama Nonaktif 1 █ | Rendah Belum ada data
Data pukul 10.00 @muted
(S12) LEWAT TARGET | BEBAN KERJA STAF | RATA-RATA RESPONS PERTAMA
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Card Jumlah per Status: header | label "JUMLAH PER STATUS"; "Total <total>" | load → `GET /api/app/tickets/dashboard/status-counts` | IT Admin | AC14, AC15 |
| Card Jumlah per Status: row | `items`: `status` as text (Baru, Diproses, Menunggu Pemohon, Selesai, Ditutup, Ditolak, Dibatalkan), in this order; `count`; bar `count` / `total` (no bar when `total` is 0) | – (same request) | IT Admin | AC14, AC15 |
| Card Jumlah per Prioritas: header | label "JUMLAH PER PRIORITAS"; "Total <total>" | load → `GET /api/app/tickets/dashboard/priority-counts` | IT Admin | AC16 |
| Card Jumlah per Prioritas: row | `items`: `priority` as text (Tinggi, Sedang, Rendah; null as "Belum Ditetapkan"), in this order; `count`; bar | – (same request) | IT Admin | AC16 |
| Card Jumlah per Kategori: header | label "JUMLAH PER KATEGORI"; "Total <total>" | load → `GET /api/app/tickets/dashboard/category-counts` | IT Admin | AC17 |
| Card Jumlah per Kategori: row | `items`: `category` (`name`, and the muted `Badge` "Nonaktif" when `is_active` is false); `count`; bar. Order as the answer gives it. Long names truncate with CSS on one line | – (same request) | IT Admin | AC17 |
| Card Jumlah per Kategori: empty | headline "Belum ada kategori." | – | IT Admin | AC17 |
| Card Rata-rata Waktu Selesai: value | label "RATA-RATA WAKTU SELESAI"; `overall.average_minutes` as "<j> jam <m> menit" ("<m> menit" under one hour, "<j> jam" when the minutes are 0, "<d> hari <j> jam" from 24 hours, "<d> hari" when the hours are 0), or "Belum ada data" when `overall.ticket_count` is 0; hint "Dari <ticket_count> tiket selesai, 30 hari terakhir. Waktu menunggu pemohon tidak dihitung." | load → `GET /api/app/tickets/dashboard/resolution-time` | IT Admin | AC24 to AC31 |
| Card Rata-rata Waktu Selesai: row per priority | `by_priority`: Tinggi, Sedang, Rendah; `average_minutes` in the same format, or "Belum ada data"; "(<ticket_count> tiket)" | – (same request) | IT Admin | AC24, AC31, AC32 |
| Data time (footer of each S7 card) | `generated_at` of the card in Asia/Jakarta, "Data pukul 10.00" | – | IT Admin | AC22 |
| "Muat Ulang" (S12 header button) | – | reloads the S7 cards too, in parallel with the S12 cards | IT Admin | AC22 |

The cards have no link, no sort control, no filter, and no pager (README Non-goals). A category name shows as typed, never as HTML (AB8). The average and the counts come from the server. The web formats them and computes no time (BR16). It computes only the bar ratio. The cards load when the page opens, when the browser window gets the focus, and on "Muat Ulang". No timer runs on the page (BR18).

The duration format is the one formatter of S12 (`ui.md` → Build notes), extended with days for the average. One formatter serves both slices.

## Permission matrix

| Action (permission) | IT Admin | `is_system` without a Ticketing key | IT Staff | Requester | Requester key + IT Staff key | IT Admin + IT Staff key |
|---|---|---|---|---|---|---|
| see the counter on "Tiket Saya" | deny | deny | deny | allow | allow | deny |
| see the counter on "Antrean Saya" | deny | deny | allow | deny | allow | allow |
| see the counter on "Penugasan Tiket" | allow | allow | deny | deny | deny | allow |
| read the four S7 cards on `/ticket/dashboard` | allow | allow | deny | deny | deny | allow |

"IT Admin" in the first column holds no IT Staff key. The column "Requester key + IT Staff key" holds the union of both presets (rbac BR7). A deny cell on a counter means the counter is null and does not show. A deny cell on the cards means: the route guard redirects to `/`, and `/` opens the home page of the keys of the person (for example the IT Staff queue). The API gives 403 (History: "Akses Ditolak" before 2026-12-18, E2E report E1).

## List loading mode

No list in S7 is paged or infinite. The status card has 7 rows, the priority card 4 rows, and the average card 3 rows. The category card has one row per category that has a ticket or is active. The category list of S8 settings is short [Likely]. `AGENTS.md` → Open decisions is answered for these cards: "not paged, fixed size".

| Screen | Mode | Page size | `maxPages` | `staleTime` | Decided |
|---|---|---|---|---|---|
| `/ticket/dashboard` count cards | fixed, all rows | – | – | 0 (load on open and on focus) | 2026-12-16, user (Q3, Q10, D2) |
| sidebar counters | not a list | – | – | 0; poll 60 s while visible | 2026-12-16, user (Q6) |

## List state in the URL

None.

## Forms

None.

## States

| Region | Loading | Empty | Error | No permission |
|---|---|---|---|---|
| Sidebar counter | nothing shows until the first answer | nothing shows (0 or null) | keeps the last value, or nothing | nothing shows (null) |
| Each S7 card | a skeleton in the place of the rows or the value | as the Elements rows | inside the card: `Alert` "Data tidak dapat dimuat." with the button "Coba Lagi" for that card. The other cards keep their data | the route guard redirects to `/`, and `/` opens the home page of the keys of the person (S12; History: "Akses Ditolak" before 2026-12-18, E2E report E1) |
| "Muat Ulang" busy | as S12 | – | as above | – |

## Build notes for the plan

- The counter hook lives in the ticket feature, and the sidebar reads it as the layout reads `useMe` (`flow.md` → Jobs and cross-module calls). Each of the three sidebar items names its counter key in `sidebar.config.ts`.
- The poll uses TanStack Query (`refetchInterval` 60 s, no refetch while the tab is hidden, refetch on focus and on a route change).
- The bar is a `div` with a width in percent and the text number beside it. No chart library.
