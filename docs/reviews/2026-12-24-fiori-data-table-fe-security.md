# Frontend security evidence — Fiori DataTable

Skill: frontend-security-review
Scope: `git diff 66d1af0d..6b283030 -- apps/web` and the connected routes, hooks, services, and authorization boundaries.
Findings: FE-01 (medium, FS11) and FE-02 (low, FF08) in the existing Activity Log flow.
Remediation: Proposed below. Both findings remain open for orchestrator disposition.
Re-review: The reviewed source commit passed both affected UI suites (484 and 55 tests) and typecheck. `bun scripts/check-parity.ts --strict` exited 0 (0 errors, 0 warnings). Both findings were present at the fork.
Status: OPEN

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

### Findings

- **FE-01 · Medium · FS11** — `apps/web/src/features/activity-log/use.activity-log.ts:47`. The email filter enters the browser URL, API URL, and query key. Email addresses can reach browser history, shared links, and URL logs. Keep filter text in memory. Use a protected body-based filter and an opaque cache key.
- **FE-02 · Low · FF08** — `apps/web/src/features/activity-log/components/clean-dialog.tsx:92`. The age-based cleanup form queues permanent deletion on submit without a separate destructive confirmation. Present a destructive `ConfirmDialog` with the selected cutoff before calling the existing action hook. Preserve typed confirmation for full purge.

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
