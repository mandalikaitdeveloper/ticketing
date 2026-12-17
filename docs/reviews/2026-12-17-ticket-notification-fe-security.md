# Security review: ticket-notification (FE, tasks T18 to T21)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position FE) · Base: `8cbe4f9`, commits T18 (`cd1ebea`), T19 (`be8c6c6`), T20 (`51442fe`).

Scope: apps/web (`features/ticket/notification/` service, queries, hooks, labels, bell, panel, item; `components/layout/topbar.tsx`; `test/ticket/notification/`)
Skill: frontend-security-review
Findings: none of severity high or medium; no low finding
Remediation: none needed
Re-review: the checklist below was run on `git diff 8cbe4f9..HEAD -- apps/web`; the `bun run check:security` output is in the Scan section

Status: PASS

## Diff

Three service calls through `apiFetch` (list, seen, read). One query factory with a 60 000 ms poll. Three hooks. A label map for the event text, a link, and a time format. A bell with a popover in the top bar behind `<Can>`.

## Checks

- XSS and BR19 (as-typed text): the ticket title, the staff name, and every event line render as React text nodes. No `dangerouslySetInnerHTML`, no `innerHTML`. Test: a `<script>` title shows as text and no `script` element exists (AC38, AB3).
- Client-side authority (FS09): the seen request sends only `up_to_id`. The read request sends no body. The client sends no time, no person id, no `recipient_id`. The server clock sets `seen_at` and `read_at`. Test: exact call lists in `notification.service.test.ts`.
- Link safety: `notificationHref` builds `/ticket/{number}` from a `number` that the shared schema types as an integer, or the fixed path `/ticket/worklist`. No server string becomes a link target. The link is a relative path.
- Poll limit (AB7): one list request every 60 000 ms, only while the tab is visible (`refetchIntervalInBackground: false`). A visible tab refetches at once. The panel open adds one refetch and at most one seen request.
- Permission layers: the bell sits behind `<Can anyOf={[PERMISSIONS.ticketing.notificationRead]}>` (UX only). The backend gate is the authority. A 403 on the poll keeps the last count and shows no message. Test: no bell without the key.
- Cross-person data: the list holds only the own notifications of the session. The cache key has no person data. A new session starts with a new store and query cache (shell guard).
- Error leakage: the panel shows a fixed Indonesian sentence. It never renders `ApiClientError.message` or the body.
- Token storage and refresh: not touched. `apiFetch` keeps the Bearer and refresh-on-401 contract.
- Redirect safety (`return_to`, SSO loop breaker): not touched.
- Personal data in URLs: none. Only the ticket number is in the path.
- Env exposure (`VITE_`): not touched.
- Dependencies: no change, so `bun audit` is not needed.

## Findings

None.

## Remediation

None needed.

## Re-review

Same checks on the final diff. The result is the same: no finding.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `35e68c2`):

```
security-quality: PASS (167 changed files, 2 security scope(s))
```
