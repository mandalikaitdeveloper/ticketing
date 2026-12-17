# Security review: sso-error-429-erp-label

Date: 2026-12-17 · Branch: `bugfix/sso-error-429-erp-label` · Plan: [plan](../plans/2026-12-17-sso-error-429-erp-label.md)

Scope: apps/api (modules/auth/sso: sso.route.ts, sso.controller.ts), apps/web (features/auth: auth.labels.ts)
Skill: backend-security-review, frontend-security-review
Findings: none blocking. One informational note (I1).
Remediation: none needed.
Re-review: `bun run check:security -- --base a781edf --head HEAD` printed `security-quality: PASS (9 changed files, 2 security scope(s))`. CODE r1 F1 later narrowed the `try/catch` in `sso.route.ts` to the limiter call (5b05a85). Re-checked: the redirect target is unchanged, the limiter still runs first, and a handler 429 stays JSON (guard test). The self-check fix (e65cb38) changed only tests and docs; no production source changed, so this review stands. Earlier final scan on 3aa23a8 (merge base a781edf): `security-quality: PASS (11 changed files, 2 security scope(s))`.
Status: PASS

## Security Review — SSO login and callback 429 redirect

Routes reviewed: 3 (`GET /api/auth/sso/login`, `GET /api/auth/sso/callback`, `POST /api/auth/sso/backchannel-logout`).

### 🔴 Must fix

None.

### 🟡 Should fix

None.

### Informational

- **I1 (S15, S26).** In production the IP limiter blocks an IP for 300 s after the window is full. The "Coba lagi" button on the error page starts a new login. That click gets the redirect again until the block ends. The page shows no wait time (user decision, option D: no new `reason`, no contract change). No data risk. The cost is UX only. A `rate_limited` reason is the follow-up if the product wants a wait message.

### Coverage (owasp.md)

- Idempotency: n/a: the change posts no stock, money, or document.
- Race conditions: n/a: no state change. The limiter keeps its atomic Lua script (unchanged).
- N+1: n/a: no query added.
- A01 Access control / API1 / API5 / API7: not found: the routes stay SSO protocol routes (S01 exception). Their authority is the state cookie or the signed logout token. The change adds no data access.
- A02 Misconfiguration / API8: not found: no env var, CORS, or header change. `env.ts`, `origin.ts`, and `app.ts` are untouched (track A1).
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a.
- A05 Injection: not found: the redirect URL is `WEB_APP_URL` plus a fixed path. The 429 branch adds no user value. `reason` stays a code constant on the other branches.
- A06 Insecure design / API6: not found: the limiter keeps its numbers (30 per 60 s, block 300 s in production). The redirect does not reveal an account.
- A07 Authentication / API2: not found: login, PKCE, nonce, and token checks are untouched. Back-channel logout keeps its JSON 429.
- A08 Data integrity: n/a.
- A09 Logging and alerting: not found: the limiter and its logging options are unchanged. The test log shows `GET /api/auth/sso/login 429` before the fix; after the fix the request logger sees the redirect status.
- A10 Exceptional conditions: not found: the wrapper catches only `AppError` with status 429. It re-throws every other error. Tests cover the login, callback, and back-channel cases.
- API3 Object properties: n/a: no response body.
- API4 Resource consumption: not found: the limiter runs first and is unchanged. A redirect is smaller than the JSON envelope.
- API9 Inventory: not found: no new route. `docs/modules/auth/api.md` lists the new 429 answer.
- API10 Third-party APIs: n/a: no ERP call changed.

### ✅ Checked, no issue

- Authorization: 3 SSO protocol routes (S01 exception) unchanged. The tests cover the 429 path for each.
- Redirect target (S26): fixed `WEB_APP_URL` + `/auth/sso-error`. No `return_to` or header value enters the redirect.
- Frontend (frontend-security-review): the change is one text constant (`SSO_ERROR_MESSAGES.provider_error`). The page renders only known strings. An unknown `reason` still shows the generic text and is never rendered. No token, storage, redirect, or env change.
- Header: `Retry-After` set by the limiter survives the redirect (test asserts `60`).

### Abuse-case walk

No mutating endpoint changed. `/backchannel-logout` is a POST; it keeps the plain limiter and its JSON 429 (tested). Questions 1, 2, 5, 6, and 7 are n/a. Question 3 and 4: n/a for a protocol route without an actor.
