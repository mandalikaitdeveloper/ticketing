# QA: web security headers and public /health

Date: 2026-12-21 · Branch: `bugfix/web-security-headers` · Plan: [2026-12-21-web-security-headers](../plans/2026-12-21-web-security-headers.md)
Modules: none (platform change, [ADR 0027](../architecture/0027-web-security-headers-and-public-health.md))
Code head: `dfdf8001`. Later commits change only `docs/` · Team mode: team, one holder · QA holder: mikaeladityan (agent claude:sonnet)
Result: PASS · Sign-off: see the end

## Environment

- Web: production build of `dfdf8001`, `PORT=4091 bun apps/web/.output/server/index.mjs`. Dev server: `vite dev --port 4093`.
- API: `127.0.0.1:4000` (smoke run), database `ticketing_webhdr` (tests: `ticketing_webhdr_test`), Redis `REDIS_DB` 8 (tests: 9).
- Browser: Orca built-in browser (`docs/reviews/2026-12-21-web-security-headers-browser-check.md`). No ERP account, so no signed-in screen.

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | `curl -si http://127.0.0.1:4091/auth/signed-out` | CSP, XFO DENY, nosniff, Referrer-Policy, HSTS, Permissions-Policy, COOP | All seven present with the ADR values | PASS | `curl` output, observed 2026-12-21 |
| BB2 | AC2 | negative | `curl -si http://127.0.0.1:4091/no-such-page` | 404 with the same headers | 404, all seven present | PASS | `curl` output |
| BB3 | AC3 | main | Two calls to `/auth/signed-out`; compare the nonce in the CSP, the `csp-nonce` meta tag, and the inline `<script>` tags | Nonces differ; every inline script has its response's nonce | Differ; 5 of 5 inline scripts carry the nonce, meta equals CSP nonce | PASS | browser-check record, header probe table; `server-entry.test.ts` "gives every request its own nonce" |
| BB4 | AC3 | negative | `curl -H 'x-csp-nonce: evil' /`; count `evil` in the response headers | The client value never appears and never becomes the nonce | 0 matches | PASS | `curl` count 0; `server-entry.test.ts` "overwrites a nonce header that the client sends" |
| BB5 | AC4 | main | Read `script-src` of the CSP | `'self'` and `'nonce-…'` only | `script-src 'self' 'nonce-…'` | PASS | `security-headers.test.ts` "allows scripts only from self and the nonce" |
| BB6 | AC5 | main | `curl -sI /` and grep `report-only` | No Report-Only header | 0 matches | PASS | `curl` grep count 0 |
| BB7 | AC6 | main | `curl -s http://127.0.0.1:4000/health` with Postgres and Redis up | 200, body `{"status":"healthy"}` | `{"status":"healthy"}` | PASS | `health.route.test.ts` "answers 200 with only the status"; live `curl` |
| BB8 | AC7 | negative | Database query fails (`pg` driver stub) | 503, no `database`, `redis`, `ip`, `uptime`, `timestamp`, no error text | 503; none present | PASS | `health.route.test.ts` "database query fails" |
| BB9 | AC8 | negative | Redis ping fails | 503, same rule | 503; none present | PASS | `health.route.test.ts` "Redis ping fails" |
| BB10 | AC9 | main | `curl -si http://localhost:4093/auth/signed-out` on `vite dev` | 200, no CSP | 200, 0 CSP headers (first run found a 500, fixed, L219) | PASS | dev probe; `docs/lessons/L219-server-entry-probe-dev-and-prod.md` |
| BB11 | AA1 | abuse | Check frame headers | `frame-ancestors 'none'` and `X-Frame-Options: DENY` | Both present | PASS | BB1 output |
| BB12 | AA2 | abuse | Read `/health` for IP, uptime, dependency state | None on 200 or 503 | None | PASS | BB7–BB9 |
| BB13 | AA3 | abuse | Inject an inline script by hand in the browser | Blocked and reported | `script-src-elem` violation for `inline` | PASS | browser-check record, control test |

## White box

| ID | BR | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/web/src/lib/security-headers.ts` `buildSecurityHeaders` | seven headers in one map | `security-headers.test.ts` "sets the six hardening headers", "enforces the CSP" | PASS | |
| WB2 | BR1 | `security-headers.ts` `withSecurityHeaders` | response rebuilt, so redirect, 404, and thrown error get headers | `server-entry.test.ts` 404, redirect, throw cases | PASS | |
| WB3 | BR2 | `security-headers.ts` `generateNonce`; `apps/web/src/router.tsx` `getCspNonce` | 16 random bytes per request; router stamps the nonce | `security-headers.test.ts` "returns a different base64 value"; BB3 | PASS | |
| WB4 | BR2 | `security-headers.ts` CSP string | `object-src`, `base-uri`, `frame-ancestors` closed | `security-headers.test.ts` "closes object, base, form, and frame-ancestors sources" | PASS | |
| WB5 | BR3 | `security-headers.ts` | only `Content-Security-Policy` | `security-headers.test.ts` "enforces the CSP and never uses the Report-Only header" | PASS | |
| WB6 | BR4 | `apps/api/src/app.ts` `/health` | 200 `{"status":"healthy"}` | `health.route.test.ts` | PASS | |
| WB7 | BR5 | `apps/api/src/app.ts` `/health` | `HTTPException(503)`; cause only in winston | `health.route.test.ts` two 503 cases | PASS | |
| WB8 | BR6 | `apps/web/src/server.ts` `import.meta.env.PROD` | wrapper only in production | BB10 | PASS | No unit test (build-time flag); covered by BB10 |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-21-web-security-headers-be-security.md` | 0 | PASS |
| fe | `docs/reviews/2026-12-21-web-security-headers-fe-security.md` | 0 | PASS |

DESIGN+PLAN review: `docs/reviews/2026-12-21-web-security-headers-design-plan.md` (APPROVED, round 3).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB10 | `vite dev` answered 500: the wrapper copied the request with `new Request()`. The ADR claimed dev was unaffected | FE | fixed in `dfdf8001`, lesson L219 |
| Q2 | low | BB13 | Orca `console` does not list CSP violations, even a deliberate one | QA | accepted; the browser check uses hydration and the violation event instead |
| Q3 | low | scope | The signed-in app shell is not opened under the CSP (no ERP locally) | QA | open risk; check on staging with the console open |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open (Q1 fixed).
- [x] No password, token, cookie, or secret appears in the evidence.

QA sign-off: mikaeladityan (QA, agent claude:sonnet), 2026-12-21, for the code head `dfdf8001`. The final CODE review and the full verify are recorded in the plan ledger.
