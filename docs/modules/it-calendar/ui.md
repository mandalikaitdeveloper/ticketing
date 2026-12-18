# IT work calendar — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18).

Design rules: `docs/DESIGN.md`. Feature code: `apps/web/src/features/it-calendar/`. Route: `apps/web/src/app/(application)/it-calendar/`. QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`. Rules: [README](README.md). Endpoints: [api.md](api.md).

The calendar is one screen with two dialogs. It is read only (BR2). Every holder of `ticketing:calendar:read` uses the same screen. The server sends only the fields that the keys of the viewer allow. So the screen hides nothing by key except the filter controls (BR9, BR11).

## Screen flow

```mermaid
flowchart LR
  menu(["Menu: Kalender IT (ticketing:calendar:read)"]) --> cal["/it-calendar"]
  cal -->|"bar: click or Enter"| sum{{"Summary dialog"}}
  cal -->|"+N lainnya"| day{{"Day dialog"}}
  day -->|"bar"| sum
  sum -->|"Buka Tiket (can_open)"| detail["/ticket/$number"]
  sum -->|"Tutup"| cal
```

Entry point: the menu item "Kalender IT" for the Requester, the IT Staff, and the IT Admin (BR20). The entry shows for a person who holds `ticketing:calendar:read`; the three presets hold it (`docs/modules/rbac/ui.md` → Menu, `apps/web/src/components/layout/sidebar.config.ts`). The calendar is not a home page (FRM §XVI).

## Screens

| Screen (README name) | Route | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|---|
| Kalender IT | `/it-calendar` (`app/(application)/it-calendar/index.tsx`) | See the IT work of a month or a week | `ticketing:calendar:read` (`requirePermission` in the route, `perm` of the menu entry) | none (read only) | implemented |
| summary dialog | on `/it-calendar` | The fields of one bar, and "Buka Tiket" | same | Buka Tiket (navigation only, when `can_open`) | planned |
| day dialog | on `/it-calendar` | Every bar of one day of the month view | same | none | planned |
| create ticket (S2) | `/ticket/new` | Changed: the helper text under "Judul" (BR19). Delta row 1 of the README | S2 | S2 | planned (S2 screen) |

## Elements

For the planned five type labels of the Jenis Permintaan select, see [ticket ui.md](../ticket/ui.md#software-request-types-and-categories).

### Kalender IT `/it-calendar`

Task: every user checks what IT works on now, a few times a week.

Floorplan: list report (DS-F01). The data region is a calendar instead of a table. The order is the title, the filter row, then the calendar (DS-F02). The page has no primary action (BR2, DS-B01). The desktop shows a month or a week grid. Below `md` (768 px) the screen shows a week agenda, and the view switch hides (BR12, Q10, DS-L07).

```wireframe
Sidebar @sidebar | Kalender IT @primary
Staf IT | Keterangan | Jenis Permintaan | Tiket Saya | Atur Ulang @muted
‹ @muted | Januari 2027 | › @muted | Hari Ini @muted | Bulan | Minggu
Sen | Sel | Rab | Kam | Jum | Sab | Min
Printer gudang · Rani Pratama | +2 lainnya @muted
Calendar grid @table
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title block | fixed text "Kalender IT" and "Pekerjaan tim IT dari tiket yang sudah ditugaskan." | – | `ticketing:calendar:read` | AC1 |
| Staf IT select | the options `id`, `name`; "Semua staf" means no filter | filter → `GET /api/app/it-calendar/entries?from&to&staff_id&label&type&mine`; options from `GET /api/app/it-calendar/it-staff` | `ticketing:calendar:read` | AC28 |
| Keterangan select | the four labels Dijadwalkan, Dikerjakan, Menunggu Pemohon, Selesai; "Semua keterangan" means no filter | filter → same request (`label`) | `ticketing:calendar:read` | AC29 |
| Jenis Permintaan select | the four types of S2; "Semua jenis" means no filter. Hidden for the Requester (DS-O03) | filter → same request (`type`) | IT Staff, IT Admin | AC25, AC26 |
| Tiket Saya switch | on: only the own tickets. Hidden for the IT Staff and the IT Admin | filter → same request (`mine=true`) | Requester | AC27 |
| Atur Ulang | – | clears `staff_id`, `label`, `type`, `mine`; shows only while a filter is active (DS-G01) | `ticketing:calendar:read` | AC36 |
| Sebelumnya, Berikutnya (icon buttons with `aria-label` and `Tooltip`) | – | move one month or one week; changes `date` in the URL, then reads the new window | `ticketing:calendar:read` | AC30 |
| Hari Ini | – | sets `date` to today in Asia/Jakarta | `ticketing:calendar:read` | AC30 |
| Period label | "Januari 2027", or "11–17 Jan 2027" for a week | – | `ticketing:calendar:read` | AC30 |
| Bulan, Minggu (tabs, desktop only) | the active view | changes `view` in the URL | `ticketing:calendar:read` | AC30, AC36 |
| Day header row | Sen, Sel, Rab, Kam, Jum, Sab, Min (week starts on Monday) | – | `ticketing:calendar:read` | AC30 |
| Day cell | the date number; for a holiday a grey background (`bg-muted`) and the holiday `name` | – | `ticketing:calendar:read` | AC32 |
| Bar | "`title` · `assignee.name`" with the label color and text (DS-A05). A bar covers each day from `start_date` to `end_date`. A bar that crosses a week edge continues on the next week row | click or Enter → summary dialog | `ticketing:calendar:read` | AC33, AC35, AC43, AC45 |
| +N lainnya (month view only) | the count of bars of that day beyond the first three | → day dialog | `ticketing:calendar:read` | AC34 |
| Empty state | "Belum ada pekerjaan IT pada periode ini." With an active filter: "Tidak ada pekerjaan yang cocok dengan filter." and "Atur Ulang" (DS-G06) | – | `ticketing:calendar:read` | AC37 |
| Error state | `Alert`: "Kalender belum dapat dimuat. Periksa koneksi, lalu coba lagi." and "Coba Lagi" | retry → same request | `ticketing:calendar:read` | AC38 |
| Too many entries state | `Alert`: "Terlalu banyak pekerjaan pada periode ini. Pilih tampilan Minggu atau saring per staf." | – | `ticketing:calendar:read` | AC41 |

Bar order inside a day: the earlier `start_date` first, then the longer bar, then the title. In the week view every bar shows; the cap of three is for the month view only (BR15). The grid keeps each bar in one lane for its whole week row.

Keyboard: every bar is a `Button` in the Tab order and opens with Enter (FRM §XVIII, BR16). The order is day by day, top to bottom. The grid does not use arrow-key navigation (the APG grid pattern is not used, so Tab follows FRM).

Phone (below `md`): the week agenda of Q10. Seven day sections Monday to Sunday. Each section shows the date, the holiday name when there is one, and the bars of that day as full-width rows. A day without a bar shows "Tidak ada pekerjaan." in `text-muted-foreground`. "Sebelumnya", "Berikutnya", and "Hari Ini" move one week.

Label colors (FRM §XIX mapped to the existing tokens, DS-C08): Dijadwalkan `info`; Dikerjakan `warning`; Menunggu Pemohon `warning` with a clock icon; Selesai `success` with a check icon. The text is always present (DS-A05).

### Summary dialog

Floorplan: dialog (DS-F04: no form, one group). One dialog on every size; full screen below `sm` (Q9, DS-L07). The dialog title is the ticket title as text (BR22).

```wireframe
Printer gudang
Dijadwalkan | 11–15 Jan 2027
Gudang | Rani Pratama
Tiket: TKT-1 | Sedang | Lewat Target
Tutup @muted | Buka Tiket @primary
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title | `title` | – | `ticketing:calendar:read` | AC43 |
| Keterangan | `label` as a pill | – | `ticketing:calendar:read` | AC45 |
| Tanggal | `start_date` to `end_date`, for example "11–15 Jan 2027", or one date when both are equal | – | `ticketing:calendar:read` | AC6 to AC14 |
| Departemen | `department.display_name`, else `department.slug`, else "Tanpa departemen" | – | `ticketing:calendar:read` | AC22 |
| Staf IT | `assignee.name` | – | `ticketing:calendar:read` | AC33, AC44 |
| Tiket (row label) | `detail.number` as `TKT-<number>`, `detail.priority`, and the "Lewat Target" badge when `detail.is_overdue`. The whole row is absent when `detail` is null | – | the Requester of the ticket, IT Staff, IT Admin (server decides) | AC18 to AC20 |
| Buka Tiket (primary) | – | → `/ticket/$number` by router navigation (the router `Link`, no page reload); shows only when `can_open` is true and `detail` is present | server decides (BR10) | AC23, AC24 |
| Tutup | – | closes the dialog; focus returns to the bar | `ticketing:calendar:read` | AC35 |

### Day dialog

Floorplan: dialog. It opens from "+N lainnya" in the month view (Q12).

```wireframe
Senin, 11 Januari 2027
Hari libur: <name> @muted
Printer gudang · Rani Pratama
VPN putus · Budi Santoso
Tutup @muted
```

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Title | the full date | – | `ticketing:calendar:read` | AC34 |
| Holiday line | the holiday `name`, only on a holiday | – | `ticketing:calendar:read` | AC32 |
| Bar rows | every bar of that day, in the order of the grid | click or Enter → summary dialog (replaces this dialog) | `ticketing:calendar:read` | AC34 |
| Tutup | – | closes the dialog | `ticketing:calendar:read` | AC34 |

### Create ticket (S2), changed element

| Element | Data shown (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Judul helper text | fixed text "Judul dapat dilihat semua karyawan di kalender IT. Jangan menulis data rahasia." under the input | – | Requester | AC39 |

## Permission matrix

| Action | Requester | IT Staff | IT Admin | No `ticketing:calendar:read` |
|---|---|---|---|---|
| open the calendar | allow | allow | allow | deny |
| read the five fields of every shown ticket | allow | allow | allow | deny |
| read number, priority, and "Lewat Target" of an own ticket | allow | allow | allow | deny |
| read number, priority, and "Lewat Target" of another person's ticket | deny | allow | allow | deny |
| filter by IT Staff | allow | allow | allow | deny |
| filter by Keterangan | allow | allow | allow | deny |
| filter by Jenis Permintaan | deny | allow | allow | deny |
| filter "Tiket Saya" | allow | deny | deny | deny |
| Buka Tiket on an own ticket | allow | allow when assigned (S6 BR3), else deny | allow | deny |
| Buka Tiket on another person's ticket | deny | allow when assigned (S6 BR3), else deny | allow | deny |
| change a ticket from the calendar | deny | deny | deny | deny |

The columns name the three Jabatan presets ([rbac README](../rbac/README.md)). A person with keys of several presets gets the union (rbac BR7). An `is_system` account without a key has the IT Admin column: `ticketing:calendar:read` and `ticketing:ticket:read-all` are not actor keys (rbac BR8).

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` | `staleTime` | Decided |
|---|---|---|---|---|---|
| Kalender IT | one window per request, no page (BR8, BR21) | – (at most 2 000 entries) | – | 60 s | 2026-12-16, user Q8 |

The web computes the window from `view` and `date`. Month: from the Monday on or before the first day of the month, to the Sunday on or after the last day (35 or 42 days). Week and phone: Monday to Sunday of the week of `date` (7 days). The IT Staff options have their own query with a `staleTime` of 5 minutes. The calendar does not poll: it reads again on window focus, on reconnect, and on navigation, after the data is stale (TanStack Query defaults).

## List state in the URL (FD04)

| URL param | Control | Default |
|---|---|---|
| `view` | Bulan, Minggu tabs | `month` (Q11). The phone ignores it and shows the week agenda |
| `date` | Sebelumnya, Berikutnya, Hari Ini | today in Asia/Jakarta |
| `staff_id` | Staf IT select | none |
| `label` | Keterangan select | none |
| `type` | Jenis Permintaan select (IT Staff, IT Admin) | none |
| `mine` | Tiket Saya switch (Requester) | off |

A URL with a filter that the keys of the viewer do not allow (for example `type` for a Requester) drops that parameter before the read, so the read never answers 403 to a shared link (AC26 tests the API path).

## States

- Loading: a skeleton in the calendar region only; the title and the filter row stay (DS-M04).
- Empty, no filter: "Belum ada pekerjaan IT pada periode ini." (BR18).
- Empty, with a filter: "Tidak ada pekerjaan yang cocok dengan filter." with "Atur Ulang" (DS-G06).
- Load failed: the `Alert` with "Coba Lagi" (BR18).
- Too many entries: the `Alert` of the table above (BR21, A2).
- No Ticketing key: the shell shows the Akses Ditolak page (S1).

## Planned start and finish

Planned change to S11 BR4. See [assignment BR29, BR34 and BR35](../ticket/assignment/README.md#planned-start-and-finish).
Keep the existing [screen flow](#screen-flow), list report, filters, dialogs and [permission matrix](#permission-matrix).
All calendar views use the same returned WIB date range. No edit action or new permission is added.

```wireframe
Kalender IT
11 Jan | 12 Jan | 13 Jan
       | HRIS — Dijadwalkan | HRIS — Dijadwalkan
```

| Element | Source and behavior | Action and endpoint | Permission | Assignment AC |
|---|---|---|---|---|
| Month, week, agenda and day | Scheduled bars start on the planned day. Without a start, retain the latest assignment day. Keep existing end rules. | Read `GET /api/app/it-calendar/entries` | `ticketing:calendar:read` | AC84, AC91 |
| Bar after work starts | Read the first actual start day, including early starts. Keep the existing last resolution day for completed bars. | Same entries request | `ticketing:calendar:read` | AC85 |
| Summary | Show the same date range as the bar. Do not expose the exact times through calendar data. | Open the selected entry | `ticketing:calendar:read` | AC84–AC85, AB21 |
| Buka Tiket | Show only when the entry permits navigation. Detail shows the planned times, even after an early start. | Open detail via `GET /api/app/tickets/:number` | Existing ticket reader scope | AC85, AB21 |
