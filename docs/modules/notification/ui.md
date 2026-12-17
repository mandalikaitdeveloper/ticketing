# Notification — UI

Status: implemented (same as the [README](README.md); QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18; FE merged in PR #162, `52b6c74`).

Design rules: `docs/DESIGN.md`. Rules and examples: [README](README.md). Technical files: [api.md](api.md), [data.md](data.md), [flow.md](flow.md). Feature code: `apps/web/src/features/ticket/notification/` (provisional). The bell lives in the app shell: `apps/web/src/components/layout/topbar.tsx`. S9 adds no route. QA report (black box per AC): `docs/qa/2026-12-17-ticket-fe-takeover.md`.

## Screen flow

The bell is in the top bar of every page of the app shell. Every holder of `ticketing:notification:read` enters the same way. The panel is a popover, not a page (Q4).

```mermaid
flowchart LR
  shell["any page of the app shell"] -->|"bell"| panel{{"Notification panel (popover)"}}
  panel -->|"item: Requester"| reqdetail["/ticket/$number under Tiket Saya"]
  panel -->|"item: IT Admin"| admdetail["/ticket/$number under Penugasan Tiket"]
  panel -->|"item: assigned IT Staff"| stfdetail["/ticket/$number under Antrean Saya"]
  panel -->|"item: old IT Staff of a reassign"| queue["Antrean Saya (S6)"]
  panel -->|"Esc or click outside"| shell
```

Every reader of the ticket uses the same detail route `/ticket/$number` (S5 ui.md → Screens). The menu entry that shows as active follows the keys of the reader (`docs/modules/navigation.md` → Active entry). "Antrean Saya" is the IT Staff queue of S6. Its path comes from the S6 design. S9 builds in wave W5, after S6 (PRD → Build order, D11), so the route exists (BR16).

## Screens

| Place | Purpose | Read permission | Actions (permission) | Status |
|---|---|---|---|---|
| bell (top bar) | Show the count of unseen notifications | `ticketing:notification:read` | open the panel (same) | implemented |
| notification panel (popover) | Show the 20 latest notifications and open one | same | mark all seen on open, mark one read on click (same) | planned |

## Elements

### Bell (top bar)

Floorplan: an icon button in the app shell header, left of the account menu. It is not a page.

```wireframe
Sidebar @sidebar | Page title | Bell (3) @primary | Avatar
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Bell button | icon only. `aria-label` "Notifikasi" plus the count, for example "Notifikasi, 3 belum dilihat". `Tooltip` "Notifikasi" (DS-B05) | open → notification panel | `ticketing:notification:read` | AC27 |
| Count badge | `unseen_count`. Hidden at 0. "99+" above 99 | load and poll → `GET /api/app/notifications` every 60 seconds while the tab is visible, and at once when the tab is visible again | same | AC28, AC30, AC36 |

The bell shows for every person who holds `ticketing:notification:read` (BR10; `<Can anyOf>` in `apps/web/src/components/layout/topbar.tsx`). A person without a Ticketing key sees the "Akses Ditolak" page and has no app shell, so no bell shows. A failed poll keeps the last count and shows no message. The next poll tries again.

### Notification panel

Floorplan: popover list, anchored below the bell, aligned right. Width 360 px on a desktop. On a phone it fills the width of the screen less the page padding. The list scrolls inside the popover when it is taller than the window.

```wireframe
Notifikasi @primary
• TKT-4 ditugaskan ke Budi | Printer lantai 2 mati @muted | 16 Des 2026, 10.00 @muted
  Tiket baru TKT-9 masuk | Akses folder Gudang @muted | 16 Des 2026, 09.12 @muted
  Target TKT-7 terlewati | Laptop tidak menyala @muted | 15 Des 2026, 17.05 @muted
```

| Element | Data shown or sent (names) | Action → endpoint | Permission | AC |
|---|---|---|---|---|
| Panel header | the title "Notifikasi" | – | `ticketing:notification:read` | – |
| Panel open | the newest notification id in the list | open → `GET /api/app/notifications` (refetch), then `POST /api/app/notifications/seen` with `up_to_id` = the largest `id` in the list. Skipped when `unseen_count` is 0 | same | AC29, AC30 |
| Item | `type`, `audience`, `ticket` (`number`, `title`), `staff` (`name`) or null, `created_at`, `read_at`. Line 1: the event text of the table "Event text" below. Line 2: the current title, one line, cut with an ellipsis. Line 3: the time in Asia/Jakarta, format "16 Des 2026, 10.00". An unread item has a dot and a bold line 1 | click → `POST /api/app/notifications/:id/read` (skipped when `read_at` is set), then the link of BR16, then the panel closes | same | AC31, AC33, AC34, AC35, AC38 |
| Item list | up to 20 items, newest first. No pager, no "load more", no link to a full page | – | same | AC32 |
| Empty state | headline "Belum ada notifikasi". Description "Kejadian baru pada tiket Anda tampil di sini." No action (DS-W05: the user has no action here) | – | same | AC27 (Z) |
| Loading state | three skeleton rows inside the panel only (DS-M04) | – | same | – |
| Error state | `Alert` inside the panel: "Notifikasi gagal dimuat. Coba lagi beberapa saat lagi." with the button "Coba Lagi" (DS-M01, DS-W03) | retry → `GET /api/app/notifications` | same | – |

The click marks the item read before the web opens the link. A failed read request still opens the link: the read state is a convenience, and the next poll shows the true state. A link to a ticket that the person can no longer open shows the standard 403 or 404 page of the ticket detail (BR21). Every text shows as plain text, never as HTML (BR19).

### Event text

UI text is Indonesian. `{n}` is the ticket number. `{staf}` is the current name of `staff`. The text has no actor name, so a rename never makes an old item wrong.

| `type` | `audience` | Line 1 |
|---|---|---|
| `ticket_created` | `it_admin` | Tiket baru TKT-{n} masuk |
| `ticket_cancelled` | `it_admin` | TKT-{n} dibatalkan pemohon |
| `ticket_rejected` | `requester` | TKT-{n} ditolak tim IT |
| `ticket_rejected` | `assignee` | TKT-{n} yang ditugaskan kepada Anda ditolak |
| `ticket_assigned` | `requester` | TKT-{n} ditugaskan ke {staf} |
| `ticket_assigned` | `assignee` | TKT-{n} ditugaskan kepada Anda |
| `ticket_reassigned` | `requester` | TKT-{n} dialihkan ke {staf} |
| `ticket_reassigned` | `assignee` | TKT-{n} dialihkan kepada Anda |
| `ticket_reassigned` | `previous_assignee` | TKT-{n} dialihkan ke staf lain |
| `work_started` | `requester` | Pengerjaan TKT-{n} dimulai |
| `info_requested` | `requester` | Tim IT meminta informasi untuk TKT-{n} |
| `requester_replied` | `assignee`, `it_admin` | Pemohon membalas TKT-{n} |
| `it_replied` | `requester` | Tim IT membalas TKT-{n} |
| `it_replied` | `assignee` | Admin IT membalas TKT-{n} |
| `target_missed` | `assignee`, `it_admin` | Target TKT-{n} terlewati |
| `ticket_resolved` | `requester` | TKT-{n} selesai. Periksa hasilnya |
| `ticket_reopened` | `assignee`, `it_admin` | TKT-{n} dibuka kembali: masih bermasalah |
| `ticket_closed` | `requester`, `assignee` | TKT-{n} ditutup |
| `priority_reminder` | `requester` | Jawab TKT-{n} agar prioritasnya tidak turun |
| `priority_dropped` | `requester`, `assignee`, `it_admin` | Prioritas TKT-{n} turun menjadi {prioritas} |
| `ticket_closed_no_response` | `requester`, `assignee` | TKT-{n} ditutup tanpa tanggapan |

`{prioritas}` is the label of the item field `priority` (nullable `high`, `medium`, `low`; the new level; `ResponseNotificationDTO` of `@ticketing/shared`). The map is: `high` is "Tinggi", `medium` is "Sedang", `low` is "Rendah" (BR23, AC41). When `priority` is null (an old item with no history row) or holds an unknown value, the web shows the fallback line "Ada pembaruan pada TKT-{n}". The other types always have `priority` null and ignore the field.

A pair that the table does not list never exists (BR1). The web renders an unknown pair with the fallback "Ada pembaruan pada TKT-{n}", so a new type never breaks an older web build. The last three rows come from S10 ([automation/ui.md](../ticket/automation/ui.md) → Bell panel).

### Link per recipient

| `audience` | Link | Active menu entry |
|---|---|---|
| `requester` | `/ticket/{n}` | Tiket Saya |
| `assignee` | `/ticket/{n}` | Antrean Saya (S6) |
| `it_admin` | `/ticket/{n}` | Penugasan Tiket |
| `previous_assignee` | the route of Antrean Saya (S6) | Antrean Saya (S6) |

The active menu entry comes from the keys of the reader, as on every ticket detail (`docs/modules/navigation.md` → Active entry). The `audience` changes only the target of `previous_assignee` (BR16, user Q6).

## Permission matrix

| Action | Requester | IT Staff | IT Admin | No `ticketing:notification:read` |
|---|---|---|---|---|
| see the bell and the count | allow | allow | allow | deny |
| open the panel (list own) | allow | allow | allow | deny |
| mark own seen | allow | allow | allow | deny |
| mark own read | allow | allow | allow | deny |
| read or mark a notification of another person | deny | deny | deny | deny |

An `is_system` account passes the key check and acts on its own notifications (README → Actors). It gets no IT Admin notification (BR4), so its panel shows the empty state.

## List loading mode (user decision, FD04)

| Screen | Mode | Page size | `maxPages` | `staleTime` | Decided |
|---|---|---|---|---|---|
| notification panel | fixed list, no paging | 20 | – | 0 (the poll and the panel open decide the reads) | 2026-12-16, user Q4 |

## List state in the URL (FD04)

None. The panel is a popover and keeps no URL state.

## Forms

None. The panel has no form.
