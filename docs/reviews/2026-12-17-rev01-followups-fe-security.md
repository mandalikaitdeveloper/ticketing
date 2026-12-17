# Security review: rev01-followups (FE, task T10)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position FE) · Base: `55904ee`, commit T10 (`03b3e7c`).

Scope: apps/web (`features/auth/auth.labels.ts` text of the `provider_error` message; `test/auth/sso-result-pages.test.tsx` expected text)
Skill: frontend-security-review
Findings: none of severity high or medium; no low finding
Remediation: none needed
Re-review: the checklist below was run on the final diff `git diff 55904ee..HEAD -- apps/web`; the `bun run check:security` output is in the Scan section

Status: PASS

## Diff

One string literal changed in `auth.labels.ts` ("tidak bisa" to "tidak dapat") and the same string in its test. No route, guard, service, token, redirect, or env change.

## Checks

- XSS (F-rules on rendering): `ssoErrorMessage(reason)` still parses `reason` with `SsoErrorReasonSchema.safeParse`. A known value maps to a constant text. An unknown value maps to `SSO_ERROR_GENERIC_MESSAGE`. The `reason` search param is never rendered raw. The test for an unknown reason (`boom`) still passes.
- Token storage and refresh: not touched.
- Redirect safety (`return_to`, SSO loop breaker): not touched.
- Permission layers: no route or `<Can>` change.
- Error leakage: the text is a fixed Indonesian sentence. It carries no provider detail.
- Env exposure (`VITE_`): not touched.
- Dependencies: no change, so `bun audit` is not needed.

## Findings

None.

## Remediation

None needed.

## Re-review

Same checks on the final diff. The result is the same: no finding.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `a781edf`):

```
security-quality: PASS (35 changed files, 2 security scope(s))
```
