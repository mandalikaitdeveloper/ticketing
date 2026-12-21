# Frontend security evidence — logout blocked by CSP form-action

Date: 2026-12-21 · Commit reviewed: `b1cf5441`
Skill: frontend-security-review
Scope: apps/web/src/lib/security-headers.ts, apps/web/src/server.ts, apps/web/src/features/auth/auth.sso.ts (`goToEndSession`), their tests
Findings: none
Remediation: not needed
Re-review: `bun run check:security` → `security-quality: PASS (17 changed files, 1 security scope(s))` at `397ecb75` (12 files at `b1cf5441`); `bun run --cwd apps/web gate` exit 0 (121 files, 861 tests); production build CSP probe: `form-action 'self' https://staging-erp.mandalika.web.id` with `ERP_ORIGIN` set, `form-action 'self'` plus the error log when it is empty
Status: PASS

## Checklist

- **Change.** CSP `form-action` gets one extra origin (`ERP_ORIGIN`, the ERP that is already the OIDC provider). `goToEndSession` falls back to the incomplete-logout page on a `form-action` violation or after 10 s.
- **CSP widening.** `resolveApiOrigin` keeps only the origin of an http(s) URL, so a path, a query, or a `javascript:` value never enters the header. The allowed target is the trusted IdP; other directives are unchanged (`script-src`, `base-uri 'none'`, `frame-ancestors 'none'`).
- **Tokens (FS02).** `id_token_hint` still goes in the POST body, never in a URL. No Web Storage use. The fallback navigates to a fixed path with no token.
- **Redirects (FS04).** The fallback target is the constant `LOGOUT_INCOMPLETE_PATH`; no user value. It never starts the SSO login, so a blocked logout cannot sign the user in again.
- **Env (FS05).** `ERP_ORIGIN` is a server runtime value without the `VITE_` prefix; it is not in the client bundle. The error log prints no value.
- **Rendering (FS03).** No HTML rendering. `setTimeout` takes a function.
- **Authorization (FS01), integrity, uploads.** Not touched.
- **Dependencies.** None changed; `bun audit` not needed.

## Coverage (owasp.md)

- Broken access control: not touched (no route, guard, or `<Can>` change).
- Cryptographic failures: not touched.
- Injection / XSS: no new rendering; the CSP value comes from a parsed URL origin only.
- Insecure design: the logout now fails closed to the incomplete-logout page instead of an endless spinner.
- Security misconfiguration: the fix for this change; a missing `ERP_ORIGIN` logs an error at start.
- Vulnerable components: no dependency change.
- Auth failures: the ERP end-session POST runs again, so the ERP session ends at logout.
- Integrity / idempotency / race conditions: not applicable (no mutation from the browser body).
- N+1: not applicable (no new API call).
- Logging: one `console.error` without values.
- SSRF: not applicable (browser navigation only).
