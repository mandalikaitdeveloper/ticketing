# Frontend security evidence — ticket-holiday-category (FE slice S8)

Skill: frontend-security-review
Scope: apps/web/src/features/holiday, apps/web/src/features/category, apps/web/src/app/(application)/holiday, apps/web/src/app/(application)/category, apps/web/src/components/layout/sidebar.config.ts
Findings: none
Remediation: not needed
Re-review: not needed; the only later change is the FD05 loader fix (`queryClient.query`), which adds no security surface. Codex CODE review r2 approved it.
Status: PASS

Date: 2026-12-17. Branch: `feature/ticket-holiday-category-fe`. Reviewer: the building session (self-review of the FE position).

## Entry points reviewed: 7

| Entry | Chain | Backend route and key (`docs/modules/rbac/api.md`) |
|---|---|---|
| holiday list | `/holiday` → `useHolidays` → `holiday.service.list` | `GET /holidays`, `holiday:read` |
| holiday add | `HolidayAddDialog` → `useFormHoliday.create` → `holiday.service.create` | `POST /holidays`, `holiday:manage` |
| holiday rename | `HolidayRenameDialog` → `useFormHoliday.rename` → `holiday.service.rename` | `PATCH /holidays/:date`, `holiday:manage` |
| holiday delete | `HolidayDeleteDialog` (ConfirmDialog) → `useActionHoliday.remove` → `holiday.service.remove` | `DELETE /holidays/:date`, `holiday:manage` |
| category list | `/category` → `useCategories` → `category.service.list` | `GET /categories`, `category:manage` |
| category add, edit | `CategoryAddDialog`, `CategoryEditDialog` → `useFormCategory` → `category.service` | `POST /categories`, `PATCH /categories/:id`, `category:manage` |
| category activate, deactivate | row buttons → `useActionCategory` → `category.service` | `POST /categories/:id/(de)activate`, `category:manage` |

The routes were checked against `api.md` and `rbac/api.md`. They were not run against a live API (no dev server in this task). Item "verify after merge": the whole-branch review checks the route keys in the real route files.

## Checklist result

1. Authorization (FS01): pass. Each screen has the route guard, `<Can>`, and the sidebar `perm:`.
   - `/holiday`: `requirePermission(holidayRead)`; write controls in `<Can perm={holidayManage}>`; menu `holidayRead`.
   - `/category`: `requirePermission(categoryManage)`; write controls in `<Can perm={categoryManage}>`; menu `categoryManage`. `categoryRead` (form list) does not open the settings screen.
   - Every key comes from `PERMISSIONS.ticketing.*`. No role key, no `"*"` bypass, no inline super-admin logic.
2. Tokens and session (FS02, FA07): pass. The change touches no token, no Web Storage, and no server store. `DataTable` runs with `persistState={false}`, so it writes no table state to `localStorage`.
3. Transport (FS07, FS08, FD03): pass. All calls go through `apiFetch` in `*.service.ts`. No `fetch`, no try/catch in a service.
4. Env and bundle (FS05): pass. No `VITE_*` value added.
5. Untrusted content (FS03): pass. A holiday name and a category name render as React text in the table, the dialogs, and the confirm text. Tests `AB5` for both screens assert that markup in a name creates no element. No `dangerouslySetInnerHTML`, no print builder, no `href` from user data.
6. Redirects (FS04): pass. The route guard redirects to a fixed path `/`. No `return_to`, no `navigate` with a user value.
7. Errors (FS06): pass. Toasts show a fixed Indonesian text or `ApiClientError.message`. No stack, no body dump. A 409 message is built from `details.dates`, validated as a list of strings, and rendered as text.
8. Client trust and integrity (FF05, FS09 to FS11): pass.
   - The requests carry user input only: `start_date`, `end_date`, `name`, `sort_order`. The web sends no owner, no status, and no computed value.
   - The web keeps no date rule and no limit rule. `years`, `missing_years`, and `limit` come from the answer. The weekday label comes from the date string with integer arithmetic, no `Date` object (test guard in `holiday.labels.test.ts`).
   - The request schemas have no `idempotency_key`. A repeat of an add gets 409 from the server (holiday AC8). The submit button stays busy while the request runs.
   - URL holds `year` and `status` only. No personal data.
   - Delete goes through `ConfirmDialog` and an action hook. Activate and deactivate do not confirm by design (`category/ui.md`, DS-M03: no data loss, the opposite action undoes them).
9. Uploads and downloads: not applicable.
10. Dependencies: no package added.

## Coverage

- Authorization and IDOR: UI layers present; the boundary is the backend `requirePerm`.
- Idempotency and race: no `idempotency_key` in the contract; the date is the natural key of the add (holiday AC8).
- HTTP N+1: none. One list call per screen; a mutation calls one endpoint.
- Sensitive data: none shown or stored.
