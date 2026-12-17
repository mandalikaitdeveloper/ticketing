# Plan: sso-error-429-erp-label

Date: 2026-12-17 · Branch: `bugfix/sso-error-429-erp-label` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [auth](../modules/auth/README.md)

## Brief

- Goal: close decision #8 (LG-07 label) and gap C8 (SSO 429 answers JSON to a browser) of FRM Rev.01 wave 1.
- Expected result: an ERP outage shows "ERP tidak dapat dihubungi" with a retry button. A 429 on `/api/auth/sso/login` or `/callback` redirects to the web error page.
- Non-goals: `config/env.ts`, `middleware/origin.ts`, `app.ts` (track A1). The `/backchannel-logout` 429 stays JSON (server-to-server). No change to the limiter numbers.

## Design

- Symptom (C8): `ipLimit` in `apps/api/src/modules/auth/sso/sso.route.ts:14` throws `AppError` 429. `errorHandler` turns it into a JSON envelope. A browser navigation shows raw JSON.
- Expected result: a redirect to `${WEB_APP_URL}/auth/sso-error`. Source: PRD §3.4 C8 and the user's task. The `Retry-After` header stays.
- Fix: a small wrapper in `sso.route.ts` for `/login` and `/callback`. It runs `ipLimit`, catches `AppError` with status 429, and answers `c.redirect(errorRedirect(...), 302)`. `errorRedirect` moves from `sso.controller.ts:22` to an export. `/backchannel-logout` keeps the plain limiter.
- Test note: the limiter returns early when `NODE_ENV=test` (`rate.limit.ts:119`). The test flips `env.NODE_ENV` to `production` like `rate.limit.test.ts` `runLimiter`, sends 31 requests, and cleans `ratelimit:*:sso-*` keys.
- Decision #8: label `provider_error` becomes "ERP tidak dapat dihubungi" (`auth.labels.ts:7`). Docs: `docs/modules/auth/ui.md:117`. The retry button exists: `SsoErrorPage` passes `actionLabel="Coba lagi"` to `AuthMessageCard`, which calls `startSsoLogin()`. No FE code change for the button.
- Reason for the 429 redirect: option D, chosen by the user at the Plan stop. The URL has no `reason`; the page shows the generic text. No contract change, so the Bug tier holds.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | labels, test, doc | `apps/web/src/features/auth/auth.labels.ts`, `apps/web/src/test/auth/sso-result-pages.test.tsx`, `docs/modules/auth/ui.md` | `frontend-dev-flow`, `frontend-testing` | `bun run --cwd apps/web test:logic` and `test:ui` on `sso-result-pages` (fails first) | – |
| T2 | be | BE | route, test, doc | `apps/api/src/modules/auth/sso/sso.route.ts`, `sso.controller.ts`, `apps/api/src/test/auth/sso/sso.rate-limit.route.test.ts`, `docs/modules/auth/api.md` | `backend-dev-flow`, `backend-endpoint`, `backend-testing` | `bun run --cwd apps/api test src/test/auth/sso/sso.rate-limit.route.test.ts` (login and callback 429 fail first) | – |
| T3 | be | BE | security evidence | `docs/reviews/2026-12-17-sso-error-429-security.md` | `backend-security-review`, `frontend-security-review` | `bun run check:security` | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop, flow §5). Reason for the 429 redirect: option D (no `reason`, generic text).
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet-5.5 (user, 2026-12-17)
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + draft PR + CI check (wave 1 spec)
- Team mode: team
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Ragel (out of scope)

A plan mini has no `Parallel executors`, `Doc reviewer`, `GitHub tracking`, `Base commit`, or
`Environment per track` field. `feature-execute` §1 checks only the fields above.

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — QA (Ragel) is out of scope for wave 1.

Lessons: none yet
