# Security review: qa-low-followups (Fast security check)

Date: 2026-12-21 · Reviewer: claude:claude-opus-5-5 (FE, BE, QA Mikael) · Base: `b220a5d`, commits `52c7a91`..`b0a9f3f`.

Scope: apps/web (`features/ticket/components/ticket-history.tsx`, `lib/utils/index.ts` → `ParseDateMilliseconds`; tests), apps/api (tests only: `ticket.route.test.ts`, `ticket.read.service.test.ts`, `migration/ticket-helpers.migration.test.ts`)
Skill: frontend-security-review, backend-security-review
Findings: none
Remediation: none needed
Re-review: the checklist below was run on `git diff b220a5d..b0a9f3f`; the `bun run check:security` output is in the Scan section.

Status: PASS

## Checklist walk

- Permission layers: no route guard, `<Can>`, sidebar entry, `requirePerm`, or permission key changed.
- Token storage, refresh, redirects, `return_to`, `VITE_` env: not touched.
- XSS and print: the new history text comes from `Intl.DateTimeFormat` and renders as a React text node. No HTML string, no `dangerouslySetInnerHTML`, no print path.
- Error leakage, client trust, integrity: no request, mutation, or error path changed. The history is read-only text.
- Backend: no source change. The test changes add a bound case, a SQL-count spy that `mockRestore` removes in `finally`, and a migration case inside a rolled-back fixture.
- Dependencies: none added.

## Scan

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD`: `security-quality: PASS (11 changed files, 1 security scope(s))`.
