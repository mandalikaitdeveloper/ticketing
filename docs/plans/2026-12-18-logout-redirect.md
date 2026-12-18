# Plan: logout redirect

Date: 2026-12-18 · Branch: `bugfix/logout-redirect` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [auth](../modules/auth/README.md)

## Brief

- Goal: after "Keluar", the user stops on a static signed-out card and must click "Masuk lagi".
- Expected result: a spinner covers the screen during logout, and the browser goes to the ERP
  login without a click (AC24, AC25 as changed by the user on PR #186).
- Non-goals: no API, permission, cookie, or `@ticketing/shared` contract change.
- Follow-up: the `flow.md` logout section (ARC) and the `buildEndSessionUrl` comment (BE) move to a
  separate PR by their holder. The `positions` check refuses them in a PR by an SA and FE holder.

## Design

Symptom: `/auth/signed-out` shows a card with "Masuk lagi"; the shell stays visible during logout.
Expected result source: the user request on PR #186 (SA holder), recorded in `docs/modules/auth/ui.md`.
Fix: `endingSessionAtom` drives a spinner in `AppShellGate`; `Activity` hides the shell and keeps
unsaved form state when logout fails. `SignedOutPage` calls `autoSsoLogin(undefined, "replace")`.
Fallback: `buildEndSessionUrl` returns `ERP_POST_LOGOUT_REDIRECT_URI` when ERP discovery fails
(`apps/api/src/modules/auth/sso/sso.service.ts`). The ERP session is then still active, so
`goToEndSession` matches that path (any origin, trailing slash removed) and shows
`/auth/sso-error?reason=logout_incomplete`: a warning with no login action.
bfcache: a `pageshow` listener reloads a page restored while the logout or the SSO login runs.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | auth flow + shell | `apps/web/src/features/auth/`, `apps/web/src/app/(application)/route.tsx`, `apps/web/src/components/layout/logout-menu-item.tsx`, tests in `apps/web/src/test/auth/`, `apps/web/src/test/layout/` | `frontend-auth`, `frontend-testing` | `bun run --cwd apps/web test:ui src/test/auth src/test/layout` (fails first) | – |
| T2 | fe | FE | review r1 fixes | `auth.sso.ts`, `auth.labels.ts`, `components/sso-error-page.tsx`, `components/auth-message-card.tsx`, `route.tsx`, tests | `frontend-auth`, `frontend-testing` | `bun run --cwd apps/web test:logic src/test/auth/auth.sso.test.ts` (fails first) | T1 |
| T3 | docs | FE | docs | `docs/modules/auth/{README,ui}.md` | `module-documentation` | read the diff | T2 |

## Execution Context

- Plan approved: user, 2026-12-18 (review findings 1–4 on PR #186, "perbaiki temuan 1, 2, 4 langsung di branch", "perbaiki temuan 3 juga")
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: T1 kujangga (model not recorded); T2, T3 claude:claude-opus-5-5
- Code reviewer: codex:gpt-6-luna medium (user choice, 2026-12-18)
- Review cap: 5
- Finish: push + PR merge, when CI and QA pass (user, 2026-12-18)
- Team mode: team
- Positions: SA=mikaeladityan; ARC=mikaeladityan; BE=mikaeladityan; FE=mikaeladityan; QA=mikaeladityan

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| build | T1 | kujangga | `5931ff9` → `3a18e1b` | CI `SOP Gate` run 50273001295 | 0 | `ci-ok` green |
| build | T2 | claude:claude-opus-5-5 | `3a18e1b` → `6b5c5cf` | `bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui` | 0 | 786 logic, 679 UI tests passed |
| security | T1–T3 | claude:claude-opus-5-5 | `6b5c5cf` | `bun run check:security -- --base 5931ff9 --head HEAD` | 0 | `security-quality: PASS` (see the r1 split row) |
| self-review FE | T1–T3 | claude:claude-opus-5-5 | `6b5c5cf` | diff read against `frontend-dev-flow` rules | – | no open finding |
| security | r1 split | claude:claude-opus-5-5 | `a51a075` → `da6fed3` | `bun run check:security -- --base 5931ff9 --head HEAD`; `bun scripts/check-positions.ts --base 5931ff9 --head HEAD --pr-author kujangga --actor mikaeladityan` | 0 | `security-quality: PASS (16 changed files, 1 security scope(s))`; positions 0 errors |
| code review | T1–T3 | codex:gpt-6-luna medium | `a51a075`, `da6fed3` | `codex exec -s read-only`, 3 slices | 0 | APPROVED, `docs/reviews/2026-12-18-logout-redirect-code-r1.md` |
| qa | T1–T3 | claude:claude-opus-5-5 (QA) | `da6fed3` | Playwright black box BB1–BB4 on scratch DB `ticketing_qa186`; CI `ci-ok` green | 0 | PASS, `docs/qa/2026-12-18-logout-redirect.md` |

## Record

Bug report (`bug-fix` §8):
- Symptom: after logout the user waits on a static card; the shell stays visible during logout.
- Repro: `sso-result-pages.test.tsx` (SignedOutPage), `application-shell.test.tsx` (spinner).
- Root cause: `SignedOutPage` rendered `AuthMessageCard` with a manual action; no logout state reached the shell.
- Failing tests: the tests above, and in r1 `auth.sso.test.ts` (fallback path, bfcache reload).
- Security: the fallback must not start a login while the ERP session is still active
  (`docs/reviews/2026-12-18-logout-redirect-fe-security.md`). The flag holds no credentials.

QA report: `docs/qa/2026-12-18-logout-redirect.md`

Lessons: none — L024 (API `dist` before the web typecheck in a new worktree) already covers the one tooling slip.
