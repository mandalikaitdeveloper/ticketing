# Frontend security evidence — SSO error page after Keluar

Date: 2026-12-21 · Commit reviewed: `8c32163c`
Skill: frontend-security-review
Scope: apps/web/src/features/auth/auth.sso.ts, auth.labels.ts, components/signed-out-page.tsx, components/sso-error-page.tsx, their tests
Findings: none
Remediation: not needed
Re-review: `bun run check:security` → `security-quality: PASS (12 changed files, 1 security scope(s))` at the final commit (10 files at `8c32163c`); `bun run --cwd apps/web gate` exit 0 (121 files, 863 tests); `bun run --cwd apps/web test:ui` 769 passed
Status: PASS

## Checklist

- **Redirects and the loop breaker (FS04).** The signed-out redirect no longer counts. A loop needs the callback to return to an app page; that page's guard still counts, so the breaker still stops at 2 attempts in 30 s. `startSsoLoginAfterSignOut` goes to the fixed SSO login URL with no `return_to` and keeps the one-navigation `leaving` guard.
- **Shared computer.** The signed-out page already started the SSO login before this change; ERP shows its login form because the ERP session ended. No new automatic login path.
- **Rendering (FS03).** The new reason maps to a constant text; an unknown `reason` still shows the generic text and is never rendered.
- **Tokens (FS02).** The counter still stores time stamps only. No token, URL, or Web Storage change.
- **Contract.** `auto_login_stopped` is web-only, like `logout_incomplete`; `SsoErrorReasonSchema` in `@ticketing/shared` is unchanged.
- **Authorization, integrity, uploads, env, dependencies.** Not touched.

## Coverage (owasp.md)

- Broken access control: not touched. Injection / XSS: constant text only. Insecure design: breaker kept, false trips removed.
- Auth failures: no new login path; logout flow unchanged. Misconfiguration, components, crypto, SSRF: not applicable.
- Idempotency / race conditions / N+1: not applicable (no mutation, no API call added). Logging: none added.
