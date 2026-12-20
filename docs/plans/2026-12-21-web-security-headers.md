# Plan: Web security headers and public /health

Date: 2026-12-21 · Branch: `bugfix/web-security-headers` (flow §2.0) · Tier: Standard (escalated from Bug: security trigger, backend and frontend tracks)
Modules: none (platform change). Design: [ADR 0027](../architecture/0027-web-security-headers-and-public-health.md).

## Change brief

- Add the missing security headers to the SSR HTML of `apps/web`, with an enforced nonce-based CSP, through a Start server entry (`apps/web/src/server.ts`) and `getRouter()` `ssr.nonce` (ADR 0027 decisions 1–5).
- Make `GET /health` public-safe: body `{"status":"healthy"}` only, 503 error envelope on failure, no internals (ADR 0027 decision 6).
- Why: QA finding #2 on staging `ticket.mandalika.web.id`.
- Findings and BR/AC rows: `## Discovery` below. Non-goals: rate-limit and proxy-IP work (finding #1, other branch), Caddy config, a CSP report collector.
- Contract lock: none. No Prisma change, no `@ticketing/shared` change (`/health` is outside the wire contract). Inspected: `apps/api/src/app.ts:92-123`.
- Reuse: `secureHeaders` stays on the API. The web builder is a small pure function; the API `/health` keeps its `HTTPException(503)` path.
- Enforced CSP is a user decision (Q1). Condition: the production build passes a real browser check (T11) before the PR.

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA. Team mode; this session's git email holds every position.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | mikaeladityan | T1–T3 | Ready stop passed (2026-12-21); self-review row | ARC (mikaeladityan) |
| ARC | mikaeladityan | T4–T6, T14–T15 | Start bundle approved, `self-review ARC`, records done (ADR Accepted, `docs/deploy.md`, API docs) | BE, FE; then QA |
| BE | mikaeladityan | T7–T9 | `/health` tests and API typecheck green, security self-review | ARC |
| FE | mikaeladityan | T10–T13 | Web tests, typecheck, build green; browser check evidence; security self-review | ARC |
| QA | mikaeladityan | T16–T19 | CODE review `APPROVED`, QA report PASS, sign-off | User (end stop) |

The full gate (`backend-verify`, `frontend-verify`) runs once on the final commit in `branch-finish` §2. It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/plans/2026-12-21-web-security-headers.md` (`## Discovery`) | `feature-discovery` | – | Done: commit `e63dc0df`; Ready 2026-12-21 | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`: every BR has an AC; AC2, AC7, AC8 are negative cases; no open question | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Next ARC (mikaeladityan); SA stops | T2 |
| T4 | docs | ARC | design | `docs/architecture/0027-web-security-headers-and-public-health.md`, `docs/architecture/README.md` | `feature-design` | – | Done: commit `f8a56534`; links resolve | T3 |
| T5 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC`: plan checklist; every AC maps to a `Verification` | T4 |
| T6 | docs | ARC | hand-off | – | none (hand-off) | – | No contract lock; approved plan commit is the hand-off SHA; next BE and FE (mikaeladityan) | T5 |
| T7 | be | BE | endpoint | `apps/api/src/app.ts` (`/health` handler only), `apps/api/src/test/app/health.route.test.ts` | `backend-endpoint`, `backend-testing` | E04, S24, T02, T03 | Test fails first (AC6, AC7, AC8, plus a Redis-ok/DB-fail case that injects the failure at the driver with `spyOn(PgClient.prototype, "query").mockRejectedValueOnce`, see N3): `cd apps/api && NODE_ENV=test bun test --serial --timeout 60000 src/test/app/health.route.test.ts src/test/ticket/dashboard/dashboard.route.test.ts`; `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | T6 |
| T8 | be | BE | self-review | – | `backend-security-review` | – | `bun run --cwd apps/api test` green; security evidence file `docs/reviews/2026-12-21-web-security-headers-be-security.md`; ledger row `self-review BE` | T7 |
| T9 | be | BE | hand-off | – | none (hand-off) | – | Same branch (no track branch); next ARC for records. BE stops | T8 |
| T10 | fe | FE | server entry | `apps/web/src/lib/security-headers.ts`, `apps/web/src/server.ts`, `apps/web/src/router.tsx`, `apps/web/src/test/lib/security-headers.test.ts`, `apps/web/src/test/lib/server-entry.test.ts` | `frontend-route`, `frontend-testing` | FA07, FT01, F001 | Tests fail first (AC1–AC5; two calls give two different 128-bit nonces; client-sent `x-csp-nonce` is overwritten; headers also on a 404 and a thrown error): `cd apps/web && bunx vitest run --config vitest.logic.config.ts src/test/lib/security-headers.test.ts src/test/lib/server-entry.test.ts` (both paths match the `**/*.test.ts` include of `vitest.logic.config.ts`); `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` | T9 |
| T11 | fe | FE | verify | `docs/reviews/2026-12-21-web-security-headers-browser-check.md`, screenshots under `docs/reviews/assets/2026-12-21-web-security-headers/` | `frontend-testing`, `orca-cli` | – | `bun run --cwd apps/web build`, run `bun apps/web/.output/server/index.mjs`, `curl -sI` shows AC1/AC5; Orca browser opens `/auth/signed-out`, `/auth/sso-error?reason=provider_error` (route `apps/web/src/app/(auth)/auth/sso-error.tsx`), and `/`: console 0 CSP violations and page rendered (AC3, AC4, AC9 for dev). Screenshots and console log kept. A total failure stops and asks | T10 |
| T12 | fe | FE | self-review | – | `frontend-security-review` | – | `bun run --cwd apps/web test:ui` and `gate` green; evidence file `docs/reviews/2026-12-21-web-security-headers-fe-security.md`; ledger row `self-review FE` | T11 |
| T13 | fe | FE | hand-off | – | none (hand-off) | – | Same branch; next ARC for records. FE stops | T12 |
| T14 | docs | ARC | docs | `docs/deploy.md`, `apps/api/docs/README.md`, `docs/testing/browser-ui.md`, `docs/architecture/0027-web-security-headers-and-public-health.md` (Status Accepted), `docs/architecture/README.md` | `module-documentation` | – | Links resolve; `docs/deploy.md` states the `/health` body `{"status":"healthy"}` and the Caddy note; `bun run check:parity` not needed (no module); `bun scripts/check-workflow.ts` if available | T13 |
| T15 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit; next QA (mikaeladityan) | T14 |
| T16 | qa | QA | black box | `docs/qa/2026-12-21-web-security-headers.md` → Black box | `frontend-testing`, `backend-testing` | – | One BB case per AC1–AC9 with the command and the observed output; AA1–AA3 as negative cases | T15 |
| T17 | qa | QA | white box | `docs/qa/2026-12-21-web-security-headers.md` → White box, Security review | `backend-security-review`, `frontend-security-review` | – | One WB row per BR1–BR6 with `path:line` | T16 |
| T18 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`: every AC has a BB case, every BR a WB row | T17 |
| T19 | qa | QA | hand-off | `docs/qa/2026-12-21-web-security-headers.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish` and the end stop | T18 |

Notes:
- N1 (T10): the server entry wraps Start's `createStartHandler(defaultStreamHandler)` and clones the request with `x-csp-nonce`. The wrapper always overwrites a client value. `getRouter()` reads the header only on the server, through `createIsomorphicFn`. If the probe shows that `getRequest()` does not see the cloned header, fall back to `context.nonce` through a Start request middleware, and update ADR 0027 in the same commit.
- N2 (T11): a check fails when the console shows a CSP violation, the page is blank, or hydration does not finish (no interactive element). `style-src 'unsafe-inline'` is already allowed; a `script-src` violation is never fixed with `'unsafe-inline'`.
- N3 (T7): the health failure body stays the standard error envelope from `errorHandler`; the test asserts the absence of `database`, `redis`, `ip`, `uptime`. Failures are injected at the external IO boundary, never on the Prisma client: DB failure with `spyOn(PgClient.prototype, "query").mockRejectedValueOnce(new Error("db down"))` (the `pg` driver is the boundary; precedent `apps/api/src/test/ticket/summary/summary.fixture.ts:88-104`), Redis failure with `spyOn(redisClient, "ping").mockRejectedValueOnce(...)` (precedent `apps/api/src/test/integration/integration-auth.test.ts:108`). Each spy is restored in `finally` or `afterEach`. The injected rejection returns at once, so no test waits on a real timeout. T04 holds: Prisma is not mocked.
- N4: a single holder runs all positions inline on one branch, so BE and FE work have no track branch and no peer PR review (`docs/team.md`, solo-by-one-holder). The CODE review by `codex:gpt-6-luna` covers the whole branch.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | n/a | – | – | – |
| be | BE holder | `bugfix/web-security-headers` | `apps/api/src/app.ts` (`/health` handler only), `apps/api/src/test/app/health.route.test.ts` | `apps/api/src/middleware/rate.limit.ts`, `apps/api/src/modules/auth/auth.shared.ts`, `apps/api/src/middleware/integration-auth.ts`, `apps/api/src/config/env.ts` (finding #1 worker), `apps/web/` |
| fe | FE holder | `bugfix/web-security-headers` | `apps/web/src/lib/security-headers.ts`, `apps/web/src/server.ts`, `apps/web/src/router.tsx`, `apps/web/src/test/lib/`, evidence under `docs/reviews/` | `apps/api/`, `packages/shared/` |
| docs | ARC | `bugfix/web-security-headers`, after the tracks | `docs/deploy.md`, `apps/api/docs/README.md`, `docs/testing/browser-ui.md`, `docs/architecture/`, the plan's ledger | `apps/*/src/` |
| qa | QA holder | `bugfix/web-security-headers`, after records | `docs/qa/2026-12-21-web-security-headers.md`, `docs/reviews/`, the plan's ledger | `apps/`, `packages/` |

## Execution Context

- Execution mode: `1` (full execution). User decision 2026-12-21 04:31 through the coordinator: finish everything without stops except a hard blocker
- Transport: `inline`
- Orchestrator: none
- Doc author: claude:sonnet (this worker)
- Doc reviewer: `codex:gpt-6-luna`, effort medium, read-only. Command prefix: `CODEX_HOME=/Users/mikaeladityan/.codex`
- Main executor (contract, or the only track): claude:sonnet (this worker)
- Parallel executors: `be = claude:sonnet (this worker); fe = claude:sonnet (this worker)`
- Code reviewer: `codex:gpt-6-luna`, effort medium, read-only
- Review cap: 5
- Finish: push + draft PR into `dev` + CI check. Never merge
- GitHub tracking: no
- Team mode: team
- Positions: `SA=mikaeladityan; ARC=mikaeladityan; BE=mikaeladityan; FE=mikaeladityan; QA=mikaeladityan`
- QA report: `docs/qa/2026-12-21-web-security-headers.md`
- Contract SHA: n/a (no contract lock)
- Fork SHA: n/a (inline, one branch)
- Base commit: `ec7de0df` (`origin/dev`)
- Environment per track: dev DB `ticketing_webhdr`, test DB `ticketing_webhdr_test`, `REDIS_DB` 8 (dev) and 9 (test), API port 4000, Vite port 4001; preview server port 4091

## Ledger

Format and writer: `docs/ai-development-flow.md` §7.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| discovery | T1 | claude:sonnet | ec7de0df → e63dc0df | – | 0 | Ready stop 2026-12-21, answers Q1–Q4 in `## Discovery` |
| design | T4 | claude:sonnet | e63dc0df → f8a56534 | – | 0 | ADR 0026 (Proposed) |
| self-review SA | – | claude:sonnet | – | – | 0 | Every BR has an AC; negative cases AC2, AC7, AC8; no open question |
| self-review ARC | – | claude:sonnet | – | – | 0 | Plan checklist run: owners, skills, rules, Verification, ACs mapped (AC1–AC5 → T10, AC6–AC8 → T7, AC9 → T11) |
| review DESIGN+PLAN | T5 | codex:gpt-6-luna (medium) | d6276922 → 740d86cf | `codex exec -s read-only` ×3 | 0 | APPROVED at round 3; `docs/reviews/2026-12-21-web-security-headers-design-plan.md` |
| red-green | T7 | claude:sonnet | d59e1c54 → e9497c8c | `bun test --serial src/test/app/health.route.test.ts` | 1 → 0 | RED: 200 test got 500 (`getConnInfo` without a server), 503 test found `requestId` rule too strict and the DB stub needed the `pg-pool` callback form; GREEN 3 pass; with dashboard test 68 pass; `apps/api gate` 0 error. no lesson (one-step slips) |
| red-green | T10 | claude:sonnet | e9497c8c → c9068685 → dfdf8001 | `vitest run --config vitest.logic.config.ts src/test/lib/security-headers.test.ts src/test/lib/server-entry.test.ts` | 1 → 0 | RED: module missing; GREEN 17 pass. `curl` on `vite dev` found a 500 from `new Request()` and a wrong ADR claim, fixed in `dfdf8001`; lesson L217. Web gate: 10 arch, 855 logic pass |
| verify | T11 | claude:sonnet | c9068685 | `curl`, Orca browser | 0 | `docs/reviews/2026-12-21-web-security-headers-browser-check.md`: header probe, nonce 5/5, pages rendered, control violation blocked. Re-probed at `dfdf8001` by `curl` |
| security | T8, T12 | claude:sonnet | e9497c8c, c9068685 → 4b866a21 | `bun run check:security -- --base ec7de0df --head HEAD` | 0 | `security-quality: PASS (18 changed files, 2 security scope(s))`; evidence `…-be-security.md`, `…-fe-security.md`; self-review BE and FE |
| docs | T14 | claude:sonnet | 4b866a21 → 7a4dd265 | – | 0 | `docs/deploy.md`, `apps/api/docs/README.md`, `docs/testing/browser-ui.md`, ADR 0026 Accepted |
| review CODE | – | codex:gpt-6-luna (medium) | bf954e67 → 128a2583 | `codex exec -s read-only` ×3 (one void: diff saved against moved `origin/dev`) | 0 | Round 1 REVISE F1–F3 (F1 rejected with evidence, F2 test added, F3 build grep), round 2 APPROVED; `docs/reviews/2026-12-21-web-security-headers-code-r1.md` |
| qa | T16–T19 | claude:sonnet | dfdf8001 | `curl`, tests | 0 | `docs/qa/2026-12-21-web-security-headers.md` PASS; self-review QA: every AC has a BB case, every BR a WB row |
| verify (after merge) | all | claude:opus | 79b2235f → 1a45600f | api gate, api test, parity, web gate, web test:ui, web build, check:security, commit-msg | 0 | 3175 api pass 0 fail; 856 + 767 web pass; build ok; security PASS (2 scopes); parity 0/0; merge review `docs/reviews/2026-12-21-web-security-headers-code-merge-r1.md` APPROVED |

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
