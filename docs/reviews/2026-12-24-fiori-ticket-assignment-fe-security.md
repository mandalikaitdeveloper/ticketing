# Frontend security evidence — fiori-ticket-assignment, track fe

Skill: frontend-security-review
Scope: `git diff b09f11d8..0fffe9df -- apps/web` (20 files), with the affected route, permission, hook, service, and backend route chains.
Reviewer: Codex gpt-6.2-sol (FE self-review).

Findings: none.
Remediation: not needed.

## Entry points reviewed

| Entry point | Hook and service | Backend authorization |
|---|---|---|
| Penugasan Tiket | `useTicketAssignments` → `ticket.service.ts` assignments | `ticketReadAll` |
| Antrean Saya | `useTicketWorklist` → `work.service.ts` worklist | `ticketReadAssigned` |
| Ticket detail link | Ticket detail loader → `ticket.service.ts` detail | `ticketReadOwn`, `ticketReadAssigned`, or `ticketReadAll`, with ticket scope checks |
| Staff options | `useTicketStaffOptions` → person directory or `ticket.service.ts` assignees | `personRead` for directory, `ticketAssign` for assignees |
| Target suggestion | `useTicketTargetSuggestion` → `ticket.service.ts` targetSuggestion | `ticketAssign` |
| Assign, reassign, change priority | `useFormTicketAssign`, `useFormTicketReassign`, `useFormTicketChangePriority` → `ticket.service.ts` | `ticketAssign` |
| Reject | `useFormTicketReject` → `ticket.service.ts` reject | `ticketReject` |
| Close or close without response | `useActionTicketClose`, `useActionTicketCloseNoResponse` → `work.service.ts` | `ticketCloseAssigned` or `ticketCloseAll` |

## Checklist

- FS01: Queue and worklist guards and sidebar keys match their API routes. Queue controls use shared permission keys and server-provided `allowed_actions`.
- FS02, FA07: Added state holds layout measurements and pending filter choices. The diff adds no token storage or server-side store writes.
- FA02, FS07, FS08, FD03: Services use `apiFetch`. The auth bridge still refreshes and retries once on 401, and it propagates refresh 429.
- FS05: The diff adds no environment variable or secret.
- FS03: Ticket titles, requester names, and option labels render as React text. The detail link uses a fixed route and a ticket number.
- FS04: SSO keeps its same-origin return check and loop breaker. The diff adds no redirect.
- FS06: Staff load failure shows a fixed Indonesian message. Dialog submit paths preserve error handling. The diff adds no logging.
- FF05, FF07, FF08, FS09–FS11: Dialogs preserve action gating, confirmation, strict request validation, and version checks. The Sheet applies existing filters and the staff ID.
- FS10: The affected mutation schemas use version checks. They have no `idempotency_key` field.
- Uploads and downloads: The diff adds no file handling, print builder, or export.
- Dependencies: The diff changes no package or lockfile.

## Coverage (owasp.md)

- Idempotency: n/a. The reviewed mutations use version checks and have no idempotency-key contract.
- Race conditions: not found. Submit guards and server version checks still cover duplicate or stale writes.
- N+1: not found. Pop-in rendering reuses loaded row data. Staff options load through the existing query.
- A01 Access control / API1 / API5 / API7: not found. Checked route permissions, ticket scope, and action gates. Tenant isolation is n/a (S09).
- A02 Misconfiguration / API8: n/a. The diff changes no transport or security settings.
- A03 Supply chain: n/a. The diff changes no dependencies.
- A04 Cryptography: n/a. The diff changes no token or cryptographic code.
- A05 Injection: not found. Changed labels render as text. The ticket link uses a fixed route with a typed number.
- A06 Insecure design / API6: not found. The layout and focus changes preserve permission and action availability checks.
- A07 Authentication / API2: n/a. The diff changes no authentication or session flow.
- A08 Data integrity: not found. Route validation and version checks cover the existing mutation payloads.
- A09 Logging and alerting: n/a. The diff changes no logging or alerting.
- A10 Exceptional conditions: not found. Staff lookup and mutation error paths remain available.
- API3 Object properties: not found. The diff changes no request or response contract.
- API4 Resource consumption: not found. Paging still bounds rows. Pop-in rendering adds no endpoint call.
- API9 Inventory: n/a. The diff adds no route.
- API10 Third-party APIs: n/a. The diff changes no third-party API calls.

Re-review: integrated changes with T18 and CODE branch r2 fixes through `61695381`: `security-quality: PASS (37 changed files, 1 security scope(s))`. Track branch before integration at `17e6914c`: `security-quality: PASS (30 changed files, 1 security scope(s))`.

- `bun run --cwd apps/web test:ui src/test/ticket` exited 0 (395/395).
- `bun run --cwd apps/web test:ui src/test/components/table` exited 0 (50/50).
- `bun run --cwd apps/web typecheck` exited 0.
- `bun scripts/check-parity.ts --strict` exited 0 (0 error, 0 warn).
- `git diff --check b09f11d8..HEAD -- apps/web` exited 0 with empty output.
- The orchestrator owns the browser recheck for the updated threshold.

Status: PASS
