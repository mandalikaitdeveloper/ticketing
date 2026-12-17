# Frontend security evidence — ticket-dashboard-fe

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/summary, apps/web/src/features/ticket/dashboard, apps/web/src/components/layout (sidebar counters, Dasbor IT entry), apps/web/src/app/(application)/ticket/dashboard.tsx
Findings: none
Remediation: not needed
Re-review: See the checks below. The backend gate `ticketing:dashboard:read` and the null counters are checked against `docs/modules/rbac/api.md`; the strict check after the BE merge stays with the orchestrator. Re-review 2026-12-17 (dispatch 1): the new sidebar `except` option only changes which entry looks active. It reads no data, adds no request, and grants no access; the route guards and the backend `requirePerm` are unchanged. Status stays PASS.
Status: PASS

## Checks

1. **Authorization (FS01).** The route `/ticket/dashboard` calls `requirePermission` with `PERMISSIONS.ticketing.dashboardRead`. The sidebar entry "Dasbor IT" carries the same key. The badge and the guard are UX only. The backend `requirePerm` answers 403 and stays the authority. A route test checks the guard for dashboard:read, the system account, an IT Staff, a Requester, and an IT Admin without the key.
2. **Counters (ADR 0022 decision 2).** The sidebar reads `null` as "no badge". It never infers a right from a count. The counter request runs only for a person who holds `ticket:read-own`, `ticket:read-assigned`, or `ticket:read-all`.
3. **Tokens (FS02, FA07).** No change to token handling. No Web Storage write. The 60-second poll uses the TanStack Query timer and pauses while the tab is hidden.
4. **Transport (FS07, FS08).** Every call goes through a `*.service.ts` and `apiFetch`. Eight GET calls, no query string, no body. No new `fetch`.
5. **Rendering (FS03).** No `dangerouslySetInnerHTML`. A category name, a ticket title, and a person name render as React text. Two component tests assert `<b>x</b>` shows as text.
6. **URL and personal data.** The links hold only a ticket number, `view=assigned`, and the staff `assignee_id`. No token, no email, no name in the URL.
7. **Redirects (FS04).** `requirePermission` redirects to the fixed path `/`.
8. **Errors (FS06).** A failed card shows the fixed text "Data tidak dapat dimuat." and a retry button. No stack or body dump. A failed counter shows nothing and raises no toast.
9. **Client trust (FS09, FS10).** The web sends no authority field. It computes only the bar ratio. Counts, averages, and late minutes come from the server.
10. **Env and dependencies.** No new `VITE_*` value. No package change.
