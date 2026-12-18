# Security review: ticket-software-types (FE, task T4)

Date: 2026-12-18 · Reviewer: claude:opus-5.5 (the builder, self-review of position FE) · Base: `2a2d784`, commit `886f5f0`.

Scope: apps/web (`features/ticket/ticket.labels.ts`, `features/ticket/components/ticket-fields.tsx`, `features/ticket/components/assignment/assignment-dialog.tsx`, `features/it-calendar/it-calendar.labels.ts`, `features/it-calendar/components/calendar-filters.tsx`; tests)
Skill: frontend-security-review
Findings: none
Remediation: none needed
Re-review: the checklist below was run on `git diff 2a2d784..886f5f0 -- apps/web`; the `bun run check:security` output is in the Scan section

Status: PASS

## Checklist walk

- Permission layers: no route guard, `<Can>`, or sidebar entry changed. The calendar type filter stays hidden for a Requester (`calendar-filters.test.tsx` AC26), and the API refuses it (AB18).
- Token storage, refresh, redirects, `return_to`: not touched.
- XSS and print: the new texts are static string literals rendered as React text. No `dangerouslySetInnerHTML`, no HTML string, no print path.
- `VITE_` env: no change.
- Error leakage: no error path changed.
- Client trust and integrity: the type stays a key from `TICKET_TYPE` of `@ticketing/shared`; the server validates it (AB17). The helper text is UX only; the API still requires `target_at` (AC71).
- Uploads and downloads: not touched.
- Dependencies: none changed; `bun audit` is not needed.
- Cross-feature import: `it-calendar` imports `ticket.labels.ts`, allowed by FA03; no `.service.ts` import (FS1); `ticket` does not import `it-calendar`, so the dependency stays acyclic.

## Scan

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` (base `97e2216`, run on the commit that added this file):

```
security-quality: PASS (50 changed files, 2 security scope(s))
```
