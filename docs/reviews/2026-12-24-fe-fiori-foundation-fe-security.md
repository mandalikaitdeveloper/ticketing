# Frontend security evidence — fe-fiori-foundation, track fe

Skill: frontend-security-review
Scope: `git diff 4caa6872..84b14acd -- apps/web` (73 files), with the affected route, permission, hook, service, and backend route chains.
Reviewer: Codex gpt-6.2-sol (FE self-review).

Findings: none.
Remediation: not needed.

## Entry points reviewed

| Entry point | Hook and service | Backend authorization |
|---|---|---|
| Category add and edit | `useFormCategory` → `category.service.ts` create/update | `categoryManage` |
| Holiday add and rename | `useFormHoliday` → `holiday.service.ts` create/rename | `holidayManage` |
| Department rename | `useFormDepartment` → `department.service.ts` rename | `departmentManage` |
| Activity log clean | `useActionCleanActivityLogs` → `activity-log.service.ts` clean/status | `activityLogClean` |
| Ticket create and edit | `useFormTicketCreate`, `useFormTicketEdit` → `ticket.service.ts` create/edit | `ticketCreate`, `ticketUpdateOwn` |
| Ticket assignment and classification | `useFormTicketAssign`, `useFormTicketReassign`, `useFormTicketChangePriority`, `useFormTicketChangeType` → `ticket.service.ts` | `ticketAssign`, `ticketReclassify` |
| Reject ticket | `useFormTicketReject` → `ticket.service.ts` reject | `ticketReject` |
| Work text dialogs | Work action hooks → `work.service.ts` requestInfo/resolve/reopen | `ticketWork`, `ticketReopenOwn` |
| Close without response | `useActionTicketCloseNoResponse` → `work.service.ts` closeWithoutResponse | `ticketCloseAssigned` or `ticketCloseAll` |
| Notification bell | `useNotifications`, `useActionNotificationSeen`, `useActionNotificationRead` → `notification.service.ts` | `notificationRead` |

## Checklist

- FS01: The sidebar permission filter, route guards, and action gates retain their existing permission keys. Backend route registrations retain their permission middleware.
- FS02, FA07: The added state consists of local dialog and tooltip state. No token, user persistence, or server-side store write is added.
- FA02, FS07, FS08: Existing service calls use `apiFetch`. Auth refresh, retry, security headers, and request transport are unaffected by the diff.
- FS05: The diff adds no environment variable or secret.
- FS03: Labels and names render as React text. The diff adds no HTML injection, dynamic code execution, or user-derived URL.
- FS04: The 404 action uses a fixed `/` route. Existing notification navigation uses the existing `notificationHref` helper.
- FS06, FD03: Form error handlers remain on the submit paths. The added confirmation shows static Indonesian text.
- FF05, FF07, FS09–FS11: Request DTOs, server validation, version checks, and permission checks remain in the existing chains. The discard confirmation calls the local close callback.
- FS10: `useTicketUploadKey` retains the key on retry and regenerates it for a changed payload. Existing submitting refs remain on the submit handlers.
- Uploads: `FileDropzone` keeps its hidden file input and Button trigger. Ticket upload services use multipart requests and backend upload limits.
- Dependencies: No dependency change.

## Coverage (owasp.md)

- Idempotency: not found. Existing upload key lifecycle and retry tests remain intact.
- Race conditions: not found. Submit refs, version fields, and backend mutation paths retain their existing behavior.
- N+1: not found. No new HTTP request or per-row query is introduced.
- A01 Access control / API1 / API5 / API7: not found. Permission keys and route middleware match the affected actions. Tenant isolation is n/a (S09).
- A02 Misconfiguration / API8: n/a. No transport or security configuration change.
- A03 Supply chain: n/a. No package or lockfile change.
- A04 Cryptography: n/a. No token or cryptography change.
- A05 Injection: not found. No raw HTML, dynamic execution, or new user-derived URL in added lines.
- A06 Insecure design / API6: not found. The discard guard controls local form dismissal. Work action emphasis preserves permission and action availability checks.
- A07 Authentication / API2: n/a. No session or authentication flow change.
- A08 Data integrity: not found. No payload field, persistence path, or mutation lifecycle change.
- A09 Logging and alerting: n/a. No logging or alerting change.
- A10 Exceptional conditions: not found. Existing form and mutation error handling is retained.
- API3 Object properties: not found. No request or response DTO changes.
- API4 Resource consumption: not found. Upload limits remain in place. No additional endpoint calls are introduced.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a. No third-party API consumption change.

Re-review: Source commit `84b14acd` passed the FE track checks. `gate` exited 0 (conventions 0 error, 0 warn; architecture 10/10; typecheck pass; logic 856/856). `test:ui` exited 0 (775/775). `verify-greps.ts --include-ui` exited 0 (no hit, 533 added lines). `check-parity.ts --strict` exited 0 (0 error, 0 warn). The orchestrator runs the security-quality scan and cross-model CODE review at the checkpoint.
Status: PASS
