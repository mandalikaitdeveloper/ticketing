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

## Record

QA report: PENDING

Lessons: PENDING
