# Navigation and menu search

Status: implemented on the Ticketing web app (`feature/ticket-fe`).
History: the first version came with the DRP foundation (task T22), and ADR 0011 renamed it. The slices S1 to S11 added the ticket, calendar, and settings entries. The keys come from ADR 0023 (per-action keys).
Code: `apps/web/src/components/layout/`. Tests: `apps/web/src/test/layout/`.
Binding rows: the tables "Destinations", "Counters", and "Home page" fix what the code does. Each table cites its code path. The route paths of other modules live in their own `ui.md`.

## Purpose and scope

A person finds every destination in the sidebar, the user menu, or the menu search. The shell shows only the destinations that the keys of the session allow. Menu search does not search business records or run actions. It does not store search history. The feature adds no API, permission key, or database model.

## Destinations

The sidebar config is `SIDEBAR_GROUPS` in `apps/web/src/components/layout/sidebar.config.ts`. The order below is the order on screen. An entry shows when the person holds the key (`hasAny`). An entry without a key always shows. The greeting entry "Dashboard" at `/` was removed (dashboard BR1, plan `2026-12-21-single-it-dashboard`); Dasbor IT is the single dashboard entry.

| Group (label) | Entry | Route | Permission key | Counter |
|---|---|---|---|---|
| (no label) | Dasbor IT | `/ticket/dashboard` | `ticketing:dashboard:read` | – |
| (no label) | Tiket Saya | `/ticket` | `ticketing:ticket:read-own` | `my_tickets` |
| (no label) | Antrean Saya | `/ticket/worklist` | `ticketing:ticket:read-assigned` | `worklist` |
| (no label) | Penugasan Tiket | `/ticket/assignment` | `ticketing:ticket:read-all` | `assignment_queue` |
| (no label) | Kalender IT | `/it-calendar` | `ticketing:calendar:read` | – |
| Administrasi | Integrasi API | `/integration-client` | `ticketing:integration:read` | – |
| Administrasi | Log Aktivitas | `/activity-log` | `ticketing:activity-log:read` | – |
| Pengaturan | Departemen | `/department` | `ticketing:department:read` | – |
| Pengaturan | Target Bawaan | `/ticket/target-default` | `ticketing:target-default:read` | – |
| Pengaturan | Hari Libur | `/holiday` | `ticketing:holiday:read` | – |
| Pengaturan | Kategori | `/category` | `ticketing:category:manage` | – |
| User menu | Profil | `/me` | none | – |
| User menu | Buka ERP | the `erp_web_url` of `GET /api/app/me` (an http or https URL; the item hides for any other value) | none | – |
| User menu | Keluar | none (ends the session, then goes to ERP) | none | – |

Rules:

- The permission keys come from `packages/shared/src/rbac/permissions.ts` (`PERMISSIONS.ticketing.<key>`). The sidebar uses no role and no `"*"` wildcard (`docs/modules/rbac/ui.md` → Menu).
- The user menu config is `ACCOUNT_MENU_ITEMS` in `account-menu.config.ts`; the items render in `account-menu-items.tsx` (shared by the sidebar footer and the topbar). Own-account pages live in the user menu, not in a sidebar group (DS-L06).
- The group "Pengaturan" is one group. It holds the entries of the departments (S1), the target defaults (S5), the holidays (S8), and the categories (S8).
- A group with no visible entry does not show, and a label with no visible entry after it does not show (`filterSidebarGroups`, `pruneOrphanLabels`).
- Kategori needs `category:manage`. The key `category:read` alone shows no entry.

### Active entry and the `except` option

An entry is active on its own `url` and on every path below it (`isPathActive`). Two options change that:

| Option | Meaning | Example in `SIDEBAR_GROUPS` |
|---|---|---|
| `except` | Path prefixes that another entry owns. The entry is not active on them, even below its own `url`. | "Tiket Saya" (`/ticket`) has `except: ["/ticket/assignment", "/ticket/dashboard", "/ticket/worklist", "/ticket/target-default"]`. The detail `/ticket/<number>` and `/ticket/new` stay with "Tiket Saya". |
| `activeOn` | Needed when the `url` of the entry redirects to another path (L060). The entry is also active on the target path. | No entry uses it now. `sidebar.redirect-active.test.ts` checks the rule. |

`match` adds extra path prefixes that also mark an entry active. No entry uses it now. Code: `isSidebarLeafActive` in `sidebar.config.ts`; the branch rule is in `sidebar-nav.tsx`. Tests: `sidebar.active-path.test.ts`, `sidebar-nav.test.tsx`.

## Counters

Three entries show a badge with the number of items that need action. The badge is a hint; the server computes the numbers.

| Entry | Counter key | Source |
|---|---|---|
| Tiket Saya | `my_tickets` | `GET /api/app/tickets/counters` (`ResponseTicketCountersDTO`) |
| Antrean Saya | `worklist` | same request |
| Penugasan Tiket | `assignment_queue` | same request |

Rules (code: `sidebar-nav.tsx`, `features/ticket/summary/use.summary.ts`, `summary.queries.ts`, `summary.utils.ts`):

- The request runs only for a person who holds at least one of `ticket:read-own`, `ticket:read-assigned`, or `ticket:read-all` (`COUNTER_PERMISSIONS`). Without a key there is no request.
- A count of 0 or `null` shows no badge. A count above 99 shows "99+". The link has an accessible name such as "Antrean Saya, 3 perlu ditindaklanjuti".
- The counters refresh on every resolved route change, every 60 seconds while the tab is visible (`COUNTERS_POLL_MS`), and right after the own ticket change of the person (create, edit, cancel, assign, work action, reply).
- The collapsed rail shows the badge on the icon.

## Home page

The route `/` decides where a person lands (`docs/modules/dashboard/README.md` → BR2–BR5). It waits for `GET /api/app/me` and never redirects before the keys are known. It shows no page of its own. Code: `homeFor` in `apps/web/src/features/auth/home-page.ts`, `homeForSession` in `apps/web/src/components/layout/use.navigation.ts`, and `apps/web/src/app/(application)/index.tsx`.

The first matching row decides:

| Row | Condition | Result |
|---|---|---|
| 1 | effective keys hold `dashboard:read` (the session key, or `is_system`) | redirect to `/ticket/dashboard` (Dasbor IT) |
| 2 | session keys hold `ticket:read-all` | redirect to `/ticket/assignment` |
| 3 | session keys hold `ticket:read-assigned` | redirect to `/ticket/worklist` |
| 4 | session keys hold `ticket:read-own` | redirect to `/ticket` |
| 5 | another key with the prefix `ticketing:`, and a visible sidebar destination exists | redirect to the first visible sidebar destination (`firstSidebarDestination`) |
| 6 | another `ticketing:` key, and no visible sidebar destination | redirect to `/me` (Profil) |
| 7 | none of the above | Akses Ditolak page |

Rows 2–4 read the session keys, not the effective keys: the `is_system` bypass of BR8 adds ticket keys that must not pick a ticket page. Row 1 reads the effective keys, so an `is_system` account lands on Dasbor IT. This replaces the greeting page and decision D4 (2026-12-18).

## User flow of menu search

1. Select **Cari menu**, or press Ctrl+K or Cmd+K.
2. Enter menu words, group words, or an alias.
3. Select a result, or use arrow keys and Enter.
4. Press Escape or select **Tutup** to close the dialog.

The empty query shows every available destination in its existing order. Each result shows its title and parent context. The group of the result is its sidebar label, or "Umum" for the group without a label. The user menu destinations follow the sidebar groups under **Akun Saya**. The search trigger sits below the sidebar logo, before the first entry.

Opening focuses the search input and clears the previous query. Closing restores focus to the control that opened the dialog. An unmatched query shows **Menu tidak ditemukan**. Enter then does nothing. The opening shortcut ignores text editing, composition, repeated key events, and another open modal. Code: `menu-search.tsx`, `menu-search-trigger.tsx`, `navigation-search.ts`.

## Visibility

`useNavigation` (`use.navigation.ts`) applies the permission rules to the sidebar and the user menu. It uses one snapshot of the effective keys (`usePermissions().hasAny`). The catalog of the menu search includes only the permitted entries.

The home gate of the removed "Dashboard" entry (D4) is gone. Every entry, Dasbor IT included, follows only its key. The menu search lists Dasbor IT once.

An `is_system` account passes every key except an actor key (BR8, `docs/modules/rbac/README.md`). In the sidebar it sees every entry of the table except "Tiket Saya" and "Antrean Saya", which need actor keys. The user menu does not depend on a key: "Profil" and "Keluar" always show. "Buka ERP" shows when `erp_web_url` is a valid http or https URL.

These rules are navigation UX only. The route guards (`requirePermission`) and the backend `requirePerm` are the authorization boundary.

## Matching

Matching ignores case. It treats whitespace and punctuation as word separators. Every query word must match the start of a word in the title, a parent label, or an alias (`keywords`). Matching keeps the source order. It has no relevance ranking and no typo correction.

## Selection

Only a selection starts router navigation. Results are command items, without anchors or router links. Opening, typing, hovering, and arrow movement do not preload a route. A selection closes the dialog and, on mobile, the navigation drawer.

## Abuse cases

| Input | Result | Rule |
|---|---|---|
| Markup or an external URL in the query | Text matching cannot create a target or run HTML | FS03, FS04 |
| Hover or browse results | No navigation and no route preload | FA06 |
| An entry whose key the person lacks | The entry is not in the sidebar and not in the search results. A typed URL still reaches the route guard | FS01 |
