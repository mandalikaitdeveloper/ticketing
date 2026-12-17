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
| build | T1 | claude:sonnet-5.5 | a781edf → 02e8173 | `bun run --cwd apps/web test:ui src/test/auth/sso-result-pages.test.tsx` | 1 → 0 | RED then GREEN; no lesson |
| build | T2 | claude:sonnet-5.5 | 02e8173 → 85b3ebf | `bun run --cwd apps/api test src/test/auth/sso/sso.rate-limit.route.test.ts` | 1 → 0 | RED then GREEN; env gap: `S3_*` missing in the slot env (reported, no lesson file) |
| security | T3 | claude:sonnet-5.5 | 85b3ebf → 8698f7e | `bun run check:security -- --base a781edf --head HEAD` | 0 | `docs/reviews/2026-12-17-sso-error-429-security.md` |
| code review | CODE | codex:gpt-6-luna medium | 338bb6f → 5b05a85 | `codex exec -s read-only` r1 (BLOCKED, then REVISE F1), r2 | 0 | APPROVED at 5b05a85; `docs/reviews/2026-12-17-sso-error-429-code-r2.md` |
| fix dispatch | self-check F1–F4 | claude:sonnet-5.5 | a4ff0ab → e65cb38 | `bun run --cwd apps/api test src/test/auth/sso`; `apps/api gate` | 0 | tests for the request after the block (mutant check RED), auth BR12/AC8/AC9, ui.md, PRD C8; no production source change |
| code review | CODE r3 | codex:gpt-6-luna medium | a4ff0ab → e65cb38 | `codex exec -s read-only` (attempt 1 BLOCKED by a bad path, attempt 2) | 0 | APPROVED at e65cb38; `docs/reviews/2026-12-17-sso-error-429-code-r3.md` |
| self-review BE, FE | T1–T3 | claude:sonnet-5.5 | 8698f7e | security checklist | 0 | no open finding |

## Record

QA report: n/a — QA (Ragel) is out of scope for wave 1.

Bug: (a) FRM LG-07 label reads "ERP tidak bisa dihubungi", the FRM text is "ERP tidak dapat dihubungi" (decision #8). (b) C8: an IP limit 429 on `GET /api/auth/sso/login` and `/callback` answers a JSON envelope to a browser navigation.
Root cause: (a) `auth.labels.ts:7` held the old text. (b) `ipLimit` in `sso.route.ts` throws `AppError` 429; `errorHandler` maps it to JSON, and the routes have no redirect for it — evidence: `/tmp/frm-wave1/sso/t2-red.log` (`Expected: 302, Received: 429`).
Fix: label text changed (02e8173). `navigationLimit` wrapper in `sso.route.ts` redirects a 429 to `${WEB_APP_URL}/auth/sso-error` with no `reason`; `errorRedirect` is exported from the controller (85b3ebf). `/backchannel-logout` keeps the JSON 429.
Test: `sso-result-pages.test.tsx` (provider_error text) and `sso.rate-limit.route.test.ts` (login 429, callback 429, back-channel stays 429 JSON) — failed before, pass after (`t1-red.log`, `t2-red.log`; `t1-green.log`, `t2-green2.log`).
Verification: `bun run --cwd apps/web test:ui src/test/auth/sso-result-pages.test.tsx` exit 0; `bun run --cwd apps/api test src/test/auth/sso` exit 0 (with dummy `S3_*` passed on the command line: the slot env files lack them); `apps/api gate` conventions 0 error, arch 15 pass, typecheck exit 0 after one test-type fix. Final verify on 3aa23a8 (dummy `S3_*` on the command line): `backend-verify --skip migrate,shared,security` exit 0 (bun, prisma, conventions 0 error, arch, typecheck, test 2515 pass 0 fail, parity 0 error, web typecheck); `apps/web gate` exit 0 (0 error 0 warn, logic 253 pass); `test:ui` 167 pass; `verify-greps` no hit; `check:security` PASS (11 changed files, 2 security scope(s)). Skipped: migrate and shared (no schema or contract change), web build (no route, config, or dependency change), `bun audit` (no dependency change).
Security: none blocking — checked: redirect target, limiter order, error catch scope, frontend label (`docs/reviews/2026-12-17-sso-error-429-security.md`; `check:security` PASS).
Review: codex:gpt-6-luna medium. r1 attempt 1 BLOCKED (reviewer ran `git`; rerun by user choice with a no-git rule), attempt 2 REVISE (F1 medium, accepted as hardening, commit 5b05a85), r2 APPROVED at 5b05a85 (`docs/reviews/2026-12-17-sso-error-429-code-r1.md`, `-r2.md`).
Related risks: during a production block (300 s) the retry button gets the redirect again; the page has no wait text (option D, no new `reason`). A `rate_limited` reason is the follow-up. The slot `.env`/`.env.test` miss `S3_*` variables.
Lessons: candidate — a slot env file made before an `env.ts` change can miss new required variables; report to the orchestrator.
