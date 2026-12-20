# Security review: assignee picker (retroactive review of `571264a`)

Date: 2026-12-21 · Reviewer: claude:claude-opus-5-5 (ARC, BE, FE, QA Mikael) · Reviewed commit: `571264a` (pushed to `dev` without a PR), base `6bf80b8`.

Scope: apps/api (`ticket.route.ts`, `ticket.controller.ts`, `ticket.service.ts` → `listAssignees`; tests), apps/web (`use.ticket.ts` → `useTicketStaffOptions`, `ticket.queries.ts`, `ticket.service.ts`, `assignment-dialog.tsx`, `queue-filters.tsx`, `lib/person-label.ts`; tests), packages/shared (`ResponseTicketAssigneeListSchema`)
Skill: backend-security-review, frontend-security-review
Findings: no high or medium finding. Low: L1 the Postman collection has no request for `GET /tickets/assignees` (S24, docs drift after #194). L2 process: a new endpoint and a shared schema reached `dev` without a PR, a contract lock, or this gate (`POLICY.md` → Manual merge rule). L3 the picker returns at most 100 workers (`take: 100`), the same cap as the S1 directory picker.
Remediation: L1 stays open as a low follow-up. L3 is accepted by the user on 2026-12-21: the IT team holds fewer than 100 people (`assignment/api.md`). L2 is closed by this branch and its PR (review, evidence, full CI).
Re-review: the checklist below was run on `git diff 6bf80b8..571264a`; the `bun run check:security` output is in the Scan section.

Status: PASS

## Routes reviewed

1 new route: `GET /api/app/tickets/assignees`, registered before `/:number` (`ticket.route.ts:46`).

## Checklist walk

- Authorization (S01): `requirePerm(PERMISSIONS.ticketing.ticketAssign)` is the first middleware. The service calls `requirePerson(sub)`, so a token without a person row answers 403. The route-key table row (`ticket-route-keys.table.ts`) runs the 401 and 403 cases of `route-keys.route.test.ts`. `ticket-assignees.route.test.ts` proves 403 for `ticket:read-all` with and without `person:read`, and for an unknown `sub`.
- Key and action: the picker serves the assign, reassign, and change-assignment dialogs, which `ticket:assign` already gates. `person:read` still gates `GET /persons` (test "an assignment permission cannot open the directory").
- Data exposure (H04): each item has `id`, `name`, `open_tickets`, and an optional `staff_hint` (job title, then department) only for namesakes. No email, `sub`, key list, or login time. The response schema is `.strict()` with `.max(100)`.
- Eligibility: the list uses `holdersOf(ticketWork)`, the same predicate as `requireEligibleStaff` in the assign write (BR5, AC70). The picker cannot offer a person that the write refuses.
- SQL and N+1 (D04, D09, D10): one `findMany` with two `_count` relations and a hard `take: 100`. No raw SQL, no loop query.
- Input (H02, H03): the route takes no body, param, or query.
- Integrity (S10–S14): read-only route; no write, no activity log needed (S02 covers mutations only).
- Frontend: `useTicketStaffOptions` reads `person:read` and `ticket:assign` from `usePermissions` to choose the endpoint. This is UX only; `requirePerm` on both endpoints is the authority. A 403 of the picker stays local; a 401 still throws to the session handler. Labels render as React text nodes; no `dangerouslySetInnerHTML`. No token, storage, redirect, or `VITE_` change.

## Coverage (owasp.md)

- Idempotency: n/a — read-only route.
- Race conditions: n/a — no write.
- N+1: not found — one query with `_count`.
- A01 Broken access control / API1 BOLA / API5 BFLA: not found — `requirePerm` plus person check; 401/403 tests.
- A02 Misconfiguration / API8: not found — no config change.
- A03 Supply chain: n/a — no dependency change.
- A04 Cryptographic failures: n/a.
- A05 Injection: not found — Prisma query only.
- A06 Insecure design: L2 (process), low.
- A07 Authentication failures / API2: not found — `authenticate` unchanged.
- A08 Integrity failures: n/a.
- A09 Logging failures: n/a — read-only route.
- A10 Exceptional conditions: not found — errors go through `AppError` and `errorHandler`.
- API3 Property-level authorization: not found — the strict schema returns no directory field.
- API4 Resource consumption: L3, low — bounded at 100.
- API6 Sensitive business flows: n/a.
- API7 SSRF: n/a.
- API9 Inventory: L1, low — Postman gap.
- API10 Unsafe API consumption: n/a.

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| GET /tickets/assignees | n/a (no input) | n/a (read) | ok, 403 | n/a (one list for all holders of `ticket:assign`) | n/a | n/a | n/a |

## Scan

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` on this branch: `security-quality: PASS (4 changed files, 0 security scope(s))`. The branch changes only tests and docs, so the scan finds no scope; this file is the record for the source of `571264a`.
