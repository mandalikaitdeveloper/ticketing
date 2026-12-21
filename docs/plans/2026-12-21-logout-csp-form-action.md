# Plan: logout blocked by the CSP form-action directive

Date: 2026-12-21 · Branch: `bugfix/logout-csp-form-action` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [auth](../modules/auth/README.md)

## Brief

- Goal: the Keluar button must end the ERP session again; the CSP of PR #204 blocks it (Ragel #4, U-01..U-03).
- Expected result: Keluar → ERP end-session POST → `/auth/signed-out` → ERP login form; a reload stays on the ERP login form.
- Non-goals: change logout to a GET (puts `id_token_hint` in the URL, FS02); W1 `TRUSTED_PROXIES`; W2 CI of `c2f8869`; L3 assignee paging.

## Design

- Symptom: after Keluar the shell hides and `LogoutSpinner` stays forever. A reload signs the user in again without credentials (ERP session still alive).
- Trigger: any user, staging `423edde`. Chromium console: `Sending form data to 'https://staging-erp.mandalika.web.id/api/oidc/logout' violates ... "form-action 'self'"`.
- Expected result source: module doc auth logout flow and the QA report `laporan-logout-appsec.md` §1 (repro with the ERP origin added to `form-action` passes U-01..U-03).
- Root cause: `apps/web/src/lib/security-headers.ts:46` sets `form-action 'self'`. `goToEndSession` (`apps/web/src/features/auth/auth.sso.ts:157-169`) submits a hidden form to the ERP origin. The browser blocks it; no fallback exists.
- Fix 1: `buildSecurityHeaders` takes `erpOrigin` and adds it to `form-action`. `src/server.ts` reads the runtime env `ERP_ORIGIN` of the web server (Bun loads `apps/web/.env`, like `API_URL`). Empty in production → `console.error` at start; the page still serves.
- Fix 2: `goToEndSession` listens for `securitypolicyviolation` with directive `form-action`, and sets a 10 s timeout. Either one → `window.location.replace(LOGOUT_INCOMPLETE_PATH)`, so the user sees that the ERP session can still be active.
- Ops: add `ERP_ORIGIN` to `apps/web/.env.example`, `docs/deploy.md`, and the staging server `apps/web/.env`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | lib, server entry | `apps/web/src/lib/security-headers.ts`, `apps/web/src/server.ts`, `apps/web/src/test/lib/security-headers.test.ts`, `apps/web/.env.example`, `docs/deploy.md` | `frontend-auth`, `frontend-testing` | `bun run --cwd apps/web test:logic src/test/lib/security-headers.test.ts` (fails first: `form-action` lacks the ERP origin) | – |
| T2 | fe | FE | feature service | `apps/web/src/features/auth/auth.sso.ts`, `apps/web/src/test/auth/auth.sso.test.ts` | `frontend-auth`, `frontend-testing` | `bun run --cwd apps/web test:logic src/test/auth/auth.sso.test.ts` (fails first: no fallback on violation or timeout) | – |
| T3 | qa | QA | browser | production build, staging after deploy | `frontend-testing` | Keluar on a production build: 0 CSP violations, ERP login form after reload | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-21 (Plan stop, flow §5); ERP_ORIGIN empty in production → log error, keep serving
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:opus-5.5 (this session)
- Code reviewer: codex:gpt-6-luna medium (user, 2026-12-21)
- Review cap: 5
- Finish: stop before push (default)
- Team mode: team
- Positions: SA=mikaeladityan; ARC=mikaeladityan; BE=n/a; FE=mikaeladityan; QA=mikaeladityan

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1, T2 | claude:opus-5.5 | c2f88697 → (uncommitted) | `bun run --cwd apps/web test:logic src/test/lib/security-headers.test.ts src/test/auth/auth.sso.test.ts` | 1 | 3 failed (form-action lacks ERP origin; no fallback on violation; no timeout) |
| GREEN | T1, T2 | claude:opus-5.5 | c2f88697 → b1cf5441 | `bun run --cwd apps/web gate`; `bun run --cwd apps/web build`; prod server CSP probe | 0 | 861 tests; `form-action 'self' https://staging-erp.mandalika.web.id` with ERP_ORIGIN, `'self'` + error log without |
| security | T1, T2 | claude:opus-5.5 | b1cf5441 | `bun run check:security` | 0 | `security-quality: PASS (12 changed files, 1 security scope(s))`; docs/reviews/2026-12-21-logout-csp-form-action-fe-security.md |
| CODE r1 | all | codex:gpt-6-luna medium | e0b2f466 | read-only review | 0 | REVISE, 2 accepted (docs/reviews/...-code-r1.md) |
| fix r1 | T2 | claude:opus-5.5 | e0b2f466 → a5c2f119 | `bun run --cwd apps/web gate`; build | 0 | 862 tests |
| CODE r2 | all | codex:gpt-6-luna medium | a5c2f119 | read-only review | 0 | APPROVED (docs/reviews/...-code-r2.md) |
| T3 | T3 | claude:opus-5.5 | staging `2964de52` (dev `f12d236d`) | Orca browser on `https://ticket.mandalika.web.id`: Keluar, reopen after 30 s, reload | 0 | ERP login form; reload stays there; no `/api/auth/sso/callback`; 0 CSP violations; header `form-action 'self' https://staging-erp.mandalika.web.id` |
| self-review FE | T1, T2 | claude:opus-5.5 | a5c2f119 | diff read against plan Design | 0 | fix at the cause (CSP builder), fallback only for the user; no other directive changed |

## Record

Bug: Keluar left an endless `LogoutSpinner`; the ERP session stayed active, and a reload signed the user in again without credentials (Ragel #4, U-01..U-03).
Root cause: `apps/web/src/lib/security-headers.ts:46` set `form-action 'self'` (PR #204), and `goToEndSession` posts a hidden form to the ERP origin — evidence: QA `chromium-plain.log` CSP violation, RED tests.
Fix: ERP origin in `form-action` from the runtime env `ERP_ORIGIN` (error log when empty in production); `goToEndSession` falls back to the incomplete-logout page on a `form-action` violation or when no navigation starts within 10 s (b1cf5441, a5c2f119).
Test: "adds the ERP origin to form-action only when one is given", "shows the incomplete-logout page when the CSP blocks the end-session form", "... after 10 s" — failed before, pass after; plus server-entry wrapper test and "does not cut off a slow ERP answer".
Verification: `bun run --cwd apps/web gate` exit 0 (121 files, 862 tests) on a5c2f119; `bun run --cwd apps/web build` ok; production server CSP probe as in the ledger; `check:security` PASS. The full gate follows in `branch-finish`. T3 passed on staging `2964de52` after `ERP_ORIGIN` was set in `apps/web/.env` (ledger row T3).
Security: none — checked: CSP widening to the IdP origin only (origin parsed, no path), token only in the POST body, constant fallback path, server-only env; docs/reviews/2026-12-21-logout-csp-form-action-fe-security.md.
Review: docs/reviews/2026-12-21-logout-csp-form-action-code-r1.md (REVISE, 2 accepted), docs/reviews/2026-12-21-logout-csp-form-action-code-r2.md (APPROVED).
Related risks: reopening Ticketing within 30 s after Keluar shows the loop-breaker page `sso-error?reason=provider_error` ("ERP tidak dapat dihubungi"); safe, but the text misleads. A browser extension that blocks the POST without a CSP event and without `beforeunload` falls to the 10 s timer; no browser e2e in CI yet.

QA report: n/a — Bug tier; T3 black-box pass on staging is in the ledger, QA input was Ragel's report

Lessons: L220
