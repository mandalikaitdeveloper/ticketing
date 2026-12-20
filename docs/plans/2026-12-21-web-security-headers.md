# Web security headers and public /health

Job: bugfix · Branch: `bugfix/web-security-headers` · Tier: Standard (security trigger; backend and frontend tracks)
Source: QA finding #2, staging `ticket.mandalika.web.id`, 2026-12-21.

## Discovery

### Problem and impact

- **Problem 1.** The HTML pages of `apps/web` (TanStack Start on Nitro) send no security headers: no CSP, no `X-Frame-Options`, no `nosniff`. The API already sends them (`apps/api/src/app.ts:36`).
- **Problem 2.** `GET /health` is public. It shows the database and Redis flags, `uptime`, `requestId`, and the proxy peer IP (`apps/api/src/app.ts:92-123`).
- **Who.** Every employee who opens the web app (clickjacking, MIME sniffing). An outside scanner reads the internals of `/health`.
- **Outcome.** SSR HTML responses carry the header set. `/health` gives a liveness answer without internals.
- **Success signal.** `curl -sI` on the web origin shows the headers. `/health` body has no `ip`, `uptime`, `database`, or `redis`. A failed dependency still gives 503.
- **Non-goals.** Rate-limit and trusted-proxy IP work (finding #1, branch `bugfix/rate-limit-proxy-ip`). Caddy config changes. A report collector for CSP violations. Dark mode.
- **Affected.** `apps/web` server output, `apps/api/src/app.ts` (`/health` handler only), `docs/deploy.md`, `apps/api/docs/`, `docs/testing/`.

### Codebase findings

- [Certain] `/health` handler: `apps/api/src/app.ts:92-123`. It builds `checks` (`database`, `redis`, `timestamp`, `requestId`), throws `HTTPException(503, "Service Unhealthy")` when a check fails, and else returns `status`, the checks, `uptime`, and `ip` from `getConnInfo`.
- [Certain] The rate limiter skips `/health` (`apps/api/src/app.ts:85`). A test pins this string: `apps/api/src/test/ticket/dashboard/dashboard.route.test.ts:229-232` expects `skipPaths: ["/health"]`.
- [Certain] Readers of `/health` in the repo: docs only (`docs/prd/frm-it-03-rev01.md:271` lists it as a 401 exception; QA records `docs/qa/2026-12-16-rename-drp-to-ticketing.md:35` and `docs/qa/2026-12-18-e2e-v1-v2.md:90` quote the old body). `deploy.sh`, `ecosystem.config.cjs`, `docs/deploy.md`, and `.github/workflows/` do not call it (CI uses `pg_isready` and `redis-cli ping`). No test of the `/health` body found. A reader outside the repo (Caddy health check, uptime monitor) is unknown: ask the user.
- [Certain] The API CSP is `default-src 'self'; script-src 'self'; style-src 'self'; ...` (`apps/api/src/app.ts:36-52`). It fits JSON, not HTML.
- [Certain] Web server: Nitro through the `nitro()` Vite plugin (`apps/web/vite.config.ts:21`), run with `bun .output/server/index.mjs` (`apps/web/package.json`). There is no custom server entry, no `src/start.ts`, and no `routeRules`. `src/router.tsx` sets no `ssr.nonce`.
- [Certain] SSR HTML has inline `<script>` blocks (seroval stream bootstrap, router state). Seen with `curl` on the production build (`.output/server/index.mjs`, port 4091). `script-src 'self'` alone breaks hydration.
- [Certain] The installed TanStack packages support a nonce: `router.options.ssr.nonce` (`@tanstack/router-core` `router.d.ts:372`) feeds `createHydrationScripts`, `bodyScripts`, `ScriptOnce`, and a `<meta property="csp-nonce">` tag (`@tanstack/react-router` `headContentUtils.js:48-52`); the client reads it back (`load-client.js:1123`). `@tanstack/start-server-core` `request-handler.d.ts:3` accepts `context.nonce` on the handler call.
- [Likely] The handler does not copy `context.nonce` into `router.options.ssr` by itself: no `.js` file in `start-server-core` reads it. The design must set the nonce in `getRouter()` from a per-request value. Verify with a test or a probe in design.
- [Likely] Inline `style` attributes (Radix popovers, floating elements) need `style-src 'unsafe-inline'`. A nonce cannot cover style attributes. Verify in the design with a browser check.
- [Certain] The app has two print documents with inline `<script>` (`apps/web/src/lib/utils/print-report.ts:267,424`). They run in a window opened by the app, not in the page CSP. Check in design whether they use `document.write` into a same-origin window (then they inherit the CSP).
- [Certain] Dev server (`vite dev`) injects HMR inline scripts. Headers must apply to the production build only.
- [Not found] `Permissions-Policy` on any response. No `Content-Security-Policy-Report-Only` use. No CSP report endpoint.
- Practice: OWASP Secure Headers Project and OWASP Cheat Sheet "Content Security Policy" recommend a nonce-based `script-src` with `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, and a Report-Only rollout for an existing app [OWASP CSP Cheat Sheet, owasp.org]. Chosen as the source for the defaults below.
- Practice: `frame-ancestors` works only in the CSP header, not in a `<meta>` tag [MDN: CSP `frame-ancestors`]. `X-Frame-Options: DENY` stays for old browsers.

### Weak points of the request

1. [Likely] A CSP that enforces from day one can blank the staging app if one inline script or style is missed. Evidence: inline bootstrap scripts above, and I cannot drive a real browser in this session (Playwright MCP is down). Report-Only first removes the risk.
2. [Certain] Report-Only without a report endpoint gives no data except the browser console. The rollout needs a manual browser check on staging, then a follow-up PR to enforce.
3. [Certain] `/health` is the usual target of an external uptime or Caddy check. A body change is safe for a status-only check. A check on the string `healthy` or on JSON keys would break. Not visible from the repo.
4. [Certain] Hiding `ip` and the flags does not hide that `/health` exists. This is accepted: liveness stays public by design.
5. No other weak point found.

### Business rules and examples

| ID | Rule | Source |
|---|---|---|
| BR1 | Every SSR HTML response of the web app carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy: same-origin`. | QA finding #2; OWASP Secure Headers; API parity (`app.ts:36`) |
| BR2 | The web CSP allows inline scripts only with a per-request nonce, and sets `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. A nonce is random and different on every response. | OWASP CSP Cheat Sheet |
| BR3 | The CSP is enforced (`Content-Security-Policy`), not Report-Only. `script-src` never has `'unsafe-inline'`. `style-src` may have `'unsafe-inline'` only for inline style attributes. | User answer Q1, 2026-12-21 |
| BR4 | `GET /health` returns 200 with `{"status":"healthy"}` and no other field when the database and Redis answer. The value `healthy` stays, for unknown readers. | QA finding #2; user answer Q2 |
| BR5 | `GET /health` returns 503 when the database or Redis fails. The body has no dependency name, no IP, and no `requestId` detail beyond the standard error envelope. The server log keeps the cause. | QA finding #2; `app.ts:103-116` |
| BR6 | Static assets and the dev server are out of scope: headers apply to the production Nitro server. | Findings: dev HMR |

| ID | Rule | Example (Given / When / Then) |
|---|---|---|
| AC1 | BR1 | Given the production web server runs, when `GET /` is requested, then the response has the six headers of BR1. |
| AC2 | BR1 | Given a 404 HTML page, when it is requested, then it carries the same headers (a missed route must not skip them). |
| AC3 | BR2 | Given two requests to `/`, when the CSP headers are compared, then the nonces differ, each nonce is at least 128 bits, and every inline `<script>` in the body carries that response's nonce. |
| AC4 | BR2 | Given any response, when `script-src` is read, then it has no `'unsafe-inline'` and no `'unsafe-eval'`. |
| AC5 | BR3 | Given the production web server runs, when `GET /` is requested, then the response has `Content-Security-Policy` and no `Content-Security-Policy-Report-Only`. |
| AC6 | BR4 | Given database and Redis answer, when `GET /health`, then 200 and the body is exactly `{"status":"healthy"}`. |
| AC7 | BR5 | Given the database query fails, when `GET /health`, then 503 and the body has no `database`, `redis`, `ip`, `uptime`. |
| AC8 | BR5 | Given Redis ping fails, when `GET /health`, then 503, same body rule as AC7. |
| AC9 | BR6 | Given `vite dev`, when the app loads, then no CSP blocks the HMR scripts. |

### Abuse cases

- AA1. Clickjacking: a page on another origin frames the app. Expected: the browser refuses (`frame-ancestors 'none'`, `X-Frame-Options: DENY`).
- AA2. A scanner reads `/health` for the internal IP, uptime, and dependency state. Expected: only `status` on 200, nothing on 503.
- AA3. Nonce reuse or a guessable nonce lets injected script run. Expected: a fresh 128-bit random value per response (AC3).

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | QA finding #2 |
| C2 | Actors, permissions, scope | N/A | Public, unauthenticated surface; no permission key, no row scope |
| C3 | Scope and non-goals | Clear | Above; finding #1 excluded |
| C4 | Rules and examples | Clear | BR1–BR6, AC1–AC9 |
| C5 | Data, lifecycle, delete | N/A | No data change |
| C6 | States and transitions | N/A | None |
| C7 | UX flow and list mode | N/A | No screen change |
| C8 | Edge, failure, abuse | Clear | AC2, AC7, AC8, AA1–AA3 |
| C9 | Integrations and background | Clear | External readers unknown; compatibility kept (`status: healthy`, 200/503) per Q2 |
| C10 | Non-functional, privacy | Clear | Q1 answer |
| C11 | Impact on modules and contract | Clear | No `@ticketing/shared` change; `/health` is outside the wire contract |
| C12 | Terminology | Clear | Terms from the code |
| C13 | Completion signal | Clear | AC1–AC9 as automated tests; BB check on staging with `curl -sI` |

### Clarifications

### Session 2026-12-21

- Q1 CSP mode → Enforce now, nonce per request via `router.options.ssr.nonce`. Replaces the Report-Only default. Condition: before the PR, run the production build and open `/auth/signed-out`, an SSO error page, and `/` in the Orca browser. The console must show 0 CSP violations and the page must render. Keep screenshots and the console log in `docs/reviews/`. `style-src 'unsafe-inline'` is allowed; `script-src 'unsafe-inline'` is not. If the browser check fails completely, stop and ask.
- Q2 `/health` readers → The user is unsure. Keep compatibility: key `status` with value `healthy`, 200 when healthy, 503 as today (standard error body, no dependency detail). Remove `ip`, `uptime`, `database`, `redis`, `requestId`, `timestamp` from the public body. Record in `docs/deploy.md` that the body is only `{"status":"healthy"}`.
- Q3 HSTS → Same as the API: `max-age=63072000; includeSubDomains; preload`.
- Q4 GitHub tracking → No.

### Ready

Ready: 2026-12-21, user (through the coordinator).
