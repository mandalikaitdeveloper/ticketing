# Security review: it-calendar (FE, tasks T15 to T20)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position FE) · Base: `8cbe4f9`, head: the commit of T20 (`ffe0469`) and the review fixes after it.

Scope: apps/web (`features/it-calendar/`, `app/(application)/it-calendar/index.tsx`, `components/layout/sidebar.config.ts`, `routeTree.gen.ts`, tests)
Skill: frontend-security-review
Findings: none of severity high or medium; one low note (see Findings)
Remediation: none needed
Re-review: the checklist below was run on the final diff `git diff 8cbe4f9..HEAD -- apps/web`; the `bun run check:security` output is in the Scan section

Status: PASS

## Diff

A read-only screen. It has two GET services, a route with a `calendar:read` guard, the grid, dialog, filter, and agenda components, and one menu entry. No mutation, no form, no token or session code, no new dependency.

## Checks

- No field filtering in the web: the web never decides which field a viewer may see. The summary dialog renders `detail` only when the server sent it, and "Buka Tiket" only when the server sent `can_open` (BR9, BR10). The web adds no field and derives none.
- XSS (AC43): every server string (`title`, `assignee.name`, department, holiday name) renders as a React text child. The grep for `dangerouslySetInnerHTML`, `innerHTML`, and `eval(` over `features/it-calendar` finds nothing. Tests `calendar-grid` and `calendar-dialogs` render a title with `<img onerror>` and find no `img` element.
- Link safety: the only link is `/ticket/${detail.number}`. `number` is a positive integer by the shared schema, and the path is relative. No server string builds a URL, so there is no open redirect and no `javascript:` link.
- Permission layers: the route guard uses `requirePermission(PERMISSIONS.ticketing.calendarRead)`. The sidebar item has the same `perm`. The filter controls follow keys (`type` needs `ticket:read-assigned` or `ticket:read-all`; `mine` needs `ticket:read-own`). A shared link with a forbidden filter drops it before the read (`dropForbiddenFilters` in the hook and in the loader). All three are hints. The backend `requirePerm` and `CALENDAR_FILTER_FORBIDDEN` decide.
- Token storage and refresh: not touched. The services use `apiFetch`, so the Bearer token and the refresh-on-401 stay in `lib/api.ts`. The grep for `localStorage` and `sessionStorage` over the feature finds nothing.
- Personal data in the URL: the search holds `view`, `date`, `label`, `type`, `mine`, and `staff_id` (an opaque id). It holds no name, no email, and no ticket title.
- Redirect safety (`return_to`, SSO loop breaker): not touched.
- Client trust and integrity: no write endpoint, so no idempotency key, owner, status, or total comes from the client.
- Error leakage: the error states show fixed Indonesian sentences. The code `CALENDAR_TOO_MANY_ENTRIES` selects a text and is never rendered. The API message is not shown.
- Env exposure (`VITE_`): not touched; the grep finds no `VITE_` in the feature.
- Uploads and downloads: none.
- Dependencies: no change, so `bun audit` is not needed.
- Design-system gates (grep over the feature): no native `select`, `button`, `input`, `title` attribute, or `window.confirm`; no `as any`; no `z.coerce`.

## Findings

- Low, accepted: the search schema `QueryCalendarViewSchema` is local to the feature, so `check:conventions` prints one F005 warning. It is URL state, not a wire schema. The wire schemas come from `@ticketing/shared`. Moving it to the shared package needs ARC.

## Remediation

None needed.

## Re-review

Same checks on the final diff. The result is the same: no finding above low.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `35e68c2`):

```
security-quality: PASS (184 changed files, 2 security scope(s))
```
