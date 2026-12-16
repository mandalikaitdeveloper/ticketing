# Navigation and menu search

Status: implemented on `refactor/drp-foundation`.
Plan: [DRP foundation](../plans/2026-11-17-drp-foundation.md) (task T22).
Code: `apps/web/src/components/layout/`. Tests: `apps/web/src/test/layout/`.

## Purpose and scope

DRP users find every available destination in the sidebar, the user menu, or the menu search.
The shell shows destinations that the current session can access. Menu search does not search business
records, run actions, or store search history. The feature adds no API, permission, or database
model.

## Destinations

| Place | Item | Route | Permission key |
|---|---|---|---|
| Sidebar | Dashboard | `/` | none |
| Sidebar, group "Data master" | Daftar Produk | `/finished-goods` | `drp:finished-goods:read` |
| Sidebar, group "Data master" | Gudang ([warehouse](warehouse/ui.md#navigation)) | `/warehouse` | `drp:warehouse:read` |
| Sidebar, group "Data master" | Outlet ([outlet](outlet/ui.md#navigation)) | `/outlet` | `drp:outlet:read` |
| Sidebar, group "Data master" | FG Grouping ([fg-grouping](fg-grouping/ui.md#permission-matrix)) | `/fg-grouping` | `drp:fg-grouping:read` |
| Sidebar, group "Administrasi" | Log Aktivitas | `/activity-log` | `drp:activity-log:read` |
| Sidebar, group "Administrasi" | Integrasi API | `/integration-client` | `drp:integration:read` |
| User menu | Profil | `/me` | none |
| User menu | Keluar | none (ends the session, then goes to ERP) | none |

The sidebar config is `SIDEBAR_GROUPS` in `sidebar.config.ts`. The user menu config is
`ACCOUNT_MENU_ITEMS` in `account-menu.config.ts`. Own-account pages live in the user menu, not in
a sidebar group.

## User flow of menu search

1. Select **Cari menu**, or press Ctrl+K or Cmd+K.
2. Enter menu words, group words, or an alias.
3. Select a result, or use arrow keys and Enter.
4. Press Escape or select **Tutup** to close the dialog.

The empty query shows every available destination in its existing order. Each result shows its
title and parent context. The user menu destinations follow the sidebar groups under
**Akun Saya**. The search trigger sits below the sidebar logo, before Dashboard.

Opening focuses the search input and clears the previous query. Closing restores focus to the
control that opened the dialog. An unmatched query shows **Menu tidak ditemukan**. Enter then
does nothing.

The opening shortcut ignores text editing, composition, repeated key events, and another open
modal.

## Visibility

`useNavigation` applies the sidebar permission rules. The catalog includes only the permitted
descendants of permitted ancestors. An `is_system` session and the wildcard permission keep
their bypass. A group with no visible item does not show.

These rules are navigation UX only. The route guards and the backend `requirePerm` stay the
authorization boundary.

## Matching

Matching ignores case. It treats whitespace and punctuation as word separators. Every query
word must match the start of a word in the title, a parent label, or an alias. Matching keeps the
source order. It has no relevance ranking and no typo correction.

## Selection

Only a selection starts router navigation. Results are command items, without anchors or router
links. Opening, typing, hovering, and arrow movement do not preload a route. A selection closes
the dialog and, on mobile, the navigation drawer.

## Abuse cases

| Input | Result | Rule |
|---|---|---|
| Markup or an external URL in the query | Text matching cannot create a target or run HTML | FS03, FS04 |
| Hover or browse results | No navigation and no route preload | FA06 |
