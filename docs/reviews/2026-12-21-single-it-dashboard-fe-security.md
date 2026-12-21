# Frontend security evidence — single IT dashboard

Skill: frontend-security-review
Scope: apps/web/src/features/auth/home-page.ts, apps/web/src/app/(application)/index.tsx, apps/web/src/components/layout/sidebar.config.ts, apps/web/src/components/layout/use.navigation.ts, and their tests (commits 2151982a, 73d2d483)
Findings: none
Remediation: not needed
Re-review: `bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` → `security-quality: PASS (25 changed files, 1 security scope(s))` at 2026-12-21; affected tests: test:logic 205 pass (layout, dashboard, auth), test:ui 777 pass, web gate 0, build 0
Status: PASS

## Entry points reviewed

- `/` (`(application)/index.tsx`) → `homeForSession` (`use.navigation.ts`) → `homeFor` (`home-page.ts`). No API call; it reads the `/me` session already loaded by the shell.
- Sidebar and menu search (`sidebar.config.ts`, `use.navigation.ts`) → `filterSidebarGroups` with the effective keys.
- `/ticket/dashboard` keeps `requirePermission(context.store, PERMISSIONS.ticketing.dashboardRead)`; the API keeps `requirePerm` on every dashboard route (no backend change).

## Checklist

- Authorization (FS01): no screen, key, or route was added. Dasbor IT keeps its route guard and sidebar `perm`. The home resolver is a hint; each destination keeps its own guard. Every sidebar destination that home can pick has a route guard with the same key as its `perm` (activity-log, it-calendar, department, holiday, category, ticket/target-default, ticket/dashboard), so a denied visit returns to `/` and home never picks it again: no redirect loop (AB1, plan N2). No inline `"*"` check: the system exception comes from `effectiveKeys` only.
- Tokens and session (FS02, FA07): no token, store write, or Web Storage use was added.
- Transport (FS07, FS08, FD03): no new API call.
- Env (FS05): no `VITE_*` change.
- Rendering (FS03): no HTML rendering; the greeting component was deleted.
- Redirects (FS04): `Navigate` targets are static paths from `SIDEBAR_GROUPS`, `/ticket/dashboard`, the ticket pages, or `/me`; no user value reaches a redirect.
- Errors (FS06): no new error path.
- Client trust (FS09–FS11): no request body; no personal data in a URL.
- Uploads, downloads, dependencies: none.

## Coverage (owasp.md)

- Idempotency: n/a, no mutation. Race conditions: n/a. N+1: n/a, no API call.
- A01 / API1 / API5: not found; the backend `requirePerm` is unchanged and remains the boundary.
- A02, A03, A04, A05, A07, A08, A09, API2, API3, API4, API6, API7, API8, API9, API10: n/a, the change touches only client navigation.
