# Plan: misleading SSO error page after Keluar

Date: 2026-12-21 · Branch: `bugfix/sso-error-after-logout` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [auth](../modules/auth/README.md)

## Brief

- Goal: after Keluar, reopening Ticketing within 30 s shows "ERP tidak dapat dihubungi" although ERP works.
- Expected result: reopening Ticketing after Keluar goes to the ERP login form. When the loop breaker stops, the page says so, not that ERP is down.
- Non-goals: the loop breaker limits (2 attempts in 30 s); the API `reason` values; the `logout_incomplete` page.

## Design

- Symptom: staging `2964de52`, Keluar → ERP login form; open `https://ticket.mandalika.web.id/` → `/auth/sso-error?reason=provider_error`, "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi."
- Evidence: Orca popup trace. `/auth/signed-out` writes 1 attempt to `ticketing.sso.attempts`; one reopen writes the 2nd; the next open within 30 s trips the breaker.
- Root cause 1: `SignedOutPage` (`apps/web/src/features/auth/components/signed-out-page.tsx:16`) calls `autoSsoLogin`, which counts an attempt. That redirect is not a loop: it is the one planned step after the ERP logout.
- Root cause 2: the breaker sends `reason=provider_error` (`apps/web/src/features/auth/auth.sso.ts:8`). The page then blames ERP (`docs/modules/auth/ui.md` → SSO error).
- Fix 1: `SignedOutPage` calls a new `startSsoLoginAfterSignOut()`: same `leaving` guard, `location.replace`, no count. A real loop still trips: the callback returns to an app page, and the guard there counts.
- Fix 2: new web-only `reason=auto_login_stopped` for the breaker and for blocked storage. Text: "Masuk otomatis dihentikan karena terlalu banyak percobaan. Klik Coba Lagi untuk masuk." The page keeps the "Coba Lagi" button.
- Expected result source: `docs/modules/auth/ui.md` (signed-out: automatic redirect to ERP login; SSO error: the message names the real cause) and the user request (2026-12-21).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | feature service, component, labels | `apps/web/src/features/auth/auth.sso.ts`, `auth.labels.ts`, `components/signed-out-page.tsx`, `components/sso-error-page.tsx`, tests in `apps/web/src/test/auth/` | `frontend-auth`, `frontend-testing` | `bun run --cwd apps/web test:logic src/test/auth` and `test:ui src/test/auth` (fail first: signed-out counts an attempt; breaker sends `provider_error`) | – |
| T2 | docs | FE | module docs | `docs/modules/auth/ui.md` | `module-documentation` | doc text matches the labels | T1 |
| T3 | qa | QA | browser | staging after deploy | `frontend-testing` | Keluar, then open Ticketing twice within 30 s: ERP login form each time; a third open shows the new text, not "ERP tidak dapat dihubungi" | T1 |

## Execution Context

- Plan approved: user, 2026-12-21 (Plan stop, flow §5); finish: PR, merge, promote, deploy staging
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:opus-5.5 (this session)
- Code reviewer: codex:gpt-6-luna medium (user, 2026-12-21)
- Review cap: 5
- Finish: push, PR, merge with owner exception while billing blocks CI, promote, deploy staging (user, 2026-12-21)
- Team mode: team
- Positions: SA=mikaeladityan; ARC=mikaeladityan; BE=n/a; FE=mikaeladityan; QA=mikaeladityan

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1 | claude:opus-5.5 | 1e047272 → (uncommitted) | `bun run --cwd apps/web test:logic src/test/auth`; `vitest --config vitest.ui.config.ts src/test/auth/sso-result-pages.test.tsx` | 1 | 5 + 1 failed (breaker sends `provider_error`; signed-out counts; no text for `auto_login_stopped`) |
| GREEN | T1, T2 | claude:opus-5.5 | 1e047272 → 8c32163c | `bun run --cwd apps/web gate`; `test:ui` | 0 | 863 logic, 769 UI |
| security | T1 | claude:opus-5.5 | 8d15b45b | `bun run check:security` | 0 | `security-quality: PASS (10 changed files, 1 security scope(s))` |
| fix r1 | T1, T2 | claude:opus-5.5 | 8d15b45b → 29f2f6de | `bun run --cwd apps/web test:logic src/test/auth/auth.sso.test.ts`; `tsc --noEmit` | 0 | 43 passed; typecheck clean |
| CODE r1 | all | codex:gpt-6-luna medium | 8d15b45b | read-only review | 0 | REVISE, F1 accepted, F2 accepted in part |
| CODE r2 | all | codex:gpt-6-luna medium | a4af7d18 | read-only review | 0 | APPROVED |
| T3 | T3 | claude:opus-5.5 | staging `19d70819` (dev `c5c18926`) | Orca browser: `/auth/signed-out`, then open `/` three times within 30 s | 0 | signed-out and 2 opens → ERP login form; 3rd open → `reason=auto_login_stopped`, text "Masuk otomatis dihentikan karena terlalu banyak percobaan. Klik Coba Lagi untuk masuk.", no "ERP tidak dapat dihubungi" |
| self-review FE | T1, T2 | claude:opus-5.5 | a4af7d18 | diff read against plan Design | 0 | breaker kept; only the planned signed-out step is uncounted; shared contract unchanged |

## Record

Bug: after Keluar, opening Ticketing again within 30 s showed "ERP tidak dapat dihubungi" although ERP worked.
Root cause: `SignedOutPage` counted an attempt of the loop breaker, and the breaker used `reason=provider_error` — evidence: Orca popup trace on staging `2964de52` (signed-out wrote 1 attempt, one reopen the 2nd); RED tests.
Fix: `startSsoLoginAfterSignOut` (uncounted, same `leaving` guard); web-only `reason=auto_login_stopped` with its own text; unused `navigation` parameter removed (8c32163c, 29f2f6de).
Test: "does not count the SSO login of the signed-out page" (with the third-login trip), "says that the automatic login stopped ...", loop-breaker tests with the new reason — failed before, pass after.
Verification: web gate 863 tests, `test:ui` 769, typecheck clean, `check:security` PASS. T3 passed on staging `19d70819` (ledger row T3).
Security: none — checked: breaker still trips on a real loop, fixed SSO URL, constant text, no contract change; docs/reviews/2026-12-21-sso-error-after-logout-fe-security.md.
Review: docs/reviews/2026-12-21-sso-error-after-logout-code-r1.md (REVISE), docs/reviews/2026-12-21-sso-error-after-logout-code-r2.md (APPROVED).
Related risks: none known.

QA report: n/a — Bug tier; T3 black-box check on staging goes in the ledger

Lessons: none — a wrong reuse of one reason for two causes, caught by the user on first sight; the test now pins each reason
