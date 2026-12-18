# Security review: e2e-v1-v2-findings (FE, tasks T2 and T3)

Date: 2026-12-18 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position FE; Fast security check, flow §2.1) · Base: `5931ff9`, head: the branch tip. T1 is docs only.

Scope: apps/web (`lib/person-label.ts`, `assignment-dialog.tsx`, `queue-filters.tsx`, `components/ui/calendar.tsx`, `components/ui/form/date-picker.tsx`; tests)
Skill: frontend-security-review
Findings: none of severity high or medium
Remediation: none needed
Re-review: the checklist below was run on `git diff 5931ff9..HEAD -- apps/web`; the `bun run check:security` output is in the final report

Status: PASS

## Reviewed

- Data exposure: the option label adds `email` from `GET /api/app/persons?it_staff=true`. The assignment dialog and the queue filter are IT Admin screens (`ticketing:assignment:*` keys), and that endpoint already returns `email` to them. No new field and no new request.
- The IT calendar staff filter is not changed. Its endpoint returns `id` and `name` only, and the Requester can read it. Adding an email there needs a contract change and a privacy decision (open question in the plan report).
- Permission gating: no route, guard, `<Can>`, or `requirePerm` change. The backend stays the authority.
- Injection and XSS: the label is a React text node. No `dangerouslySetInnerHTML`, no URL, no HTML string.
- Tokens, storage, redirects, env: untouched.
- Dependencies: `react-day-picker/locale` is a subpath of the installed package. No dependency change, so `bun audit` is not needed.
- Client trust: the label is display only. The option value stays the person id.
