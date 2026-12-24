# Frontend security evidence — Fiori DataTable

Skill: frontend-security-review
Scope: `git diff 66d1af0d..b2b0d956 -- apps/web` and the connected routes, hooks, services, and authorization boundaries.
Findings: FE-01 (medium, FS11) and FE-02 (low, FF08) in the existing Activity Log flow.
Remediation: No change in this branch: FE-01 and FE-02 are pre-existing and deferred to follow-ups (dispositions below). The diff itself has no finding.
Re-review: The reviewed source commit passed both affected UI suites (484 and 55 tests) and typecheck. `bun scripts/check-parity.ts --strict` exited 0 (0 errors, 0 warnings). Both findings were present at the fork. Dispositions by the orchestrator (claude:opus-5-5) 2026-12-25. Orchestrator verify on feature/fiori-data-table 94f2e51f (merged b2b0d956): `bun run check:security` → `security-quality: PASS (53 changed files, 1 security scope(s))`; check 0 error 0 warn; test:ui 820; test:logic 857 (no logic file changed since); check-parity --strict 0.
Status: PASS

## Frontend security review

Entry points reviewed (6)

| Screen | Client path | Backend boundary |
|---|---|---|
| Kategori | `useCategories`, `useFormCategory`, `useActionCategory` → category service | Category list, create, edit, activate, and deactivate require `categoryManage` |
| Hari Libur | `useHolidays`, `useFormHoliday`, `useActionHoliday` → holiday service | Holiday list requires `holidayRead`. Create, rename, and delete require `holidayManage` |
| Log Aktivitas | `useActivityLogs`, `useActionCleanActivityLogs`, `useCleanStatus` → activity-log service | List requires `activityLogRead`. Cleanup and cleanup status require `activityLogClean` |
| Tiket Saya | `useTickets` → ticket service | Ticket list requires `ticketReadOwn`. The create entry point requires `ticketCreate` |
| Penugasan Tiket | `useTicketAssignments` and ticket action hooks → ticket and work services | Queue requires `ticketReadAll`. Assign, reassign, and change priority require `ticketAssign`. Reject requires `ticketReject`. Close uses either close permission and checks scope |
| Antrean Saya | `useTicketWorklist` and work action hooks → work service | Worklist requires `ticketReadAssigned`. Start requires `ticketWork`. Close uses either close permission and checks scope |

The route and sidebar permission keys match the list routes. Write controls use `Can` or permission-aware action menus.
The table stores column preferences. Pop-in cells render row content as React text. Ticket links use the fixed route and ticket number.

### Re-review of CODE r1 fixes (0b207495..211f534a)

The frontend-security-review checklist found no security issues in `git diff 0b207495..211f534a -- apps/web`. The diff adds no request, storage access, or redirect.

- `requester-cell.tsx` renders the requester name and department label as React text.
- `queue-rows.tsx` passes existing queue row data to `RequesterCell` and renders the department label as text in compact rows.
- `worklist-rows.tsx` passes existing worklist row data to `RequesterCell` and renders the department label as text in compact rows.
- `column-pin-control.tsx` uses a component ref to control tooltip focus return after outside dismissal. It handles local DOM events only.
- `category/components/index.tsx` updates a measurement comment only.
- `data-table-grid.test.tsx` adds pin and tooltip focus coverage with fixture data and simulated DOM events.

### Re-review of QA D4 fix (430cf753..b2b0d956)

The production diff changes only the pop-in threshold constants and their comments. Two UI tests cover the pop-in layout at 668 px.
The fix changes no requests, storage, redirects, or rendering logic. The re-review found no security issue.

### Findings

- **FE-01 · Medium · FS11** — `apps/web/src/features/activity-log/use.activity-log.ts:47`. The email filter enters the browser URL, API URL, and query key. Email addresses can reach browser history, shared links, and URL logs. Keep filter text in memory. Use a protected body-based filter and an opaque cache key.
  Disposition: deferred, not fixed in this branch. Evidence: the email filter in the URL exists unchanged at the base 4c3717e7 and at the fork 66d1af0d; this diff does not touch the file. A body-based filter needs an API change (new or changed endpoint), which BR8 of the plan excludes. Recorded as a follow-up for a separate branch.
- **FE-02 · Low · FF08** — `apps/web/src/features/activity-log/components/clean-dialog.tsx:92`. The age-based cleanup form queues permanent deletion on submit without a separate destructive confirmation. Present a destructive `ConfirmDialog` with the selected cutoff before calling the existing action hook. Preserve typed confirmation for full purge.
  Disposition: deferred, not fixed in this branch. Evidence: present unchanged at 4c3717e7; this diff does not touch the file. A separate destructive confirmation is a new dialog flow outside this branch scope (Discovery non-goals). Recorded as a follow-up.

### Coverage (owasp.md)

- Idempotency: not found. The diff adds no mutation. The connected work text form reuses its upload key for the same input.
- Race conditions: not found. Ticket transitions send a version. The backend checks it under a lock. The diff adds no submission path.
- N+1: not found. Cells render list response data. Existing list tests assert service calls. The diff adds no network call.
- A01 Access control / API1 / API5 / API7: not found. Checked route guards, sidebar permissions, menu gates, and backend permissions. Tenant isolation is n/a (S09).
- A02 Misconfiguration / API8: n/a. The diff changes no transport, headers, CORS, or deployment configuration.
- A03 Supply chain: n/a. The diff changes no dependencies.
- A04 Cryptography: n/a. The diff changes no secrets, tokens, cookies, or cryptographic code.
- A05 Injection: not found. React renders the affected values as text. No HTML, print, or CSV path was added.
- A06 Insecure design / API6: found. See FE-02 for the cleanup confirmation.
- A07 Authentication / API2: not found. The existing guard and API transport retain their session and refresh handling.
- A08 Data integrity: not found. The diff changes no request bodies or state transitions. Ticket permissions and versions remain server-checked.
- A09 Logging and alerting: found. See FE-01 for personal data in URLs. The diff changes no alerting or logging configuration.
- A10 Exceptional conditions: not found. The diff adds no raw error, stack, token, or response logging.
- API3 Object properties: not found. Display fields do not become request authority. Existing routes validate mutation input.
- API4 Resource consumption: n/a. The diff changes no request volume, pagination limits, upload behavior, or rate limits.
- API9 Inventory: n/a. The diff adds no route.
- API10 Third-party APIs: n/a. The diff adds no third-party call.
