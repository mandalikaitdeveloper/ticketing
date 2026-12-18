# Frontend security evidence — e2e-v1-v2-findings

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position FE; Fast security check, flow §2.1) · Base: `5931ff9`, head: the branch tip. T1 is docs only.

Skill: frontend-security-review
Scope: apps/web/src/lib/person-label.ts, apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx, apps/web/src/features/ticket/components/queue/queue-filters.tsx, apps/web/src/components/ui/calendar.tsx, apps/web/src/components/ui/form/date-picker.tsx
Findings: none of severity high or medium
Remediation: not needed
Re-review: the checks below were run on `git diff 5931ff9..HEAD -- apps/web`; `bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` printed `security-quality: PASS (15 changed files, 1 security scope(s))`

Status: PASS

## Checks

- Permission layers: no route guard, `<Can>`, sidebar `perm`, or `requirePerm` change. The backend stays the authority.
- Token storage and refresh: not touched. No `localStorage`, `sessionStorage`, or cookie code in the diff.
- Redirect safety (`return_to`, SSO loop breaker): not touched.
- XSS and HTML: the new option label is a React text value. The diff has no `dangerouslySetInnerHTML`, `innerHTML`, or HTML string.
- Env exposure (`VITE_`): not touched.
- Error leakage: no new error state or message.
- Personal data: the label adds `email` from `GET /api/app/persons?it_staff=true`. The assignment dialog and the queue filter are IT Admin screens, and that endpoint already returns `email` to them. No new field, no new request, no email in a URL (the option value stays the person id).
- IT calendar staff filter: not changed. Its endpoint returns `id` and `name` only, and the Requester can read it. An email there needs a contract and privacy decision (plan report, open question 1).
- Client trust and integrity: the label is display only. No owner, status, total, or idempotency key comes from it.
- Uploads and downloads: none.
- Dependencies: no change. `react-day-picker/locale` is a subpath of the installed package, so `bun audit` is not needed.
