# QA: logout redirect

Date: 2026-12-18 · Branch: `bugfix/logout-redirect` · Plan: [2026-12-18-logout-redirect](../plans/2026-12-18-logout-redirect.md)
Modules: [auth](../modules/auth/README.md)
Head commit: `da6fed3` (merged into `dev` as `d9b4176` through PR #186) · Team mode: team · QA holder: Mikael (claude:claude-opus-5-5 under QA)
Result: PASS · Sign-off: Mikael, 2026-12-18

## Environment

- API: `http://127.0.0.1:4000` and web: `http://localhost:4001` (vite dev), both from the PR worktree at `da6fed3`.
- Database: `ticketing_qa186`, a scratch database created by `prisma migrate deploy` and dropped after the run. Redis DB 13, flushed after the run.
- ERP: not running. The API therefore returns its fallback `ERP_POST_LOGOUT_REDIRECT_URI` from `POST /api/auth/logout`. BB4 replaces that URL with a fake ERP end-session endpoint (Playwright `route`) that answers 302 to `/auth/signed-out`.
- Account: persona Rina Pratama (Pemohon preset), a session made with `startSession` in a scratch script. No token appears in this report.
- Tools: Playwright (Chromium) through the Playwright MCP server, 1280 × 800.
- Screenshots: `/tmp/logout-redirect/qa/` (scratch, not committed).

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC24 | negative (ERP down) | Signed in on `/ticket`, Akun → Keluar, no interception | Page `/auth/sso-error?reason=logout_incomplete`, "Keluar belum selesai", the warning text, no button, session ended, no further navigation | Exactly that; `POST /api/auth/refresh` → 401; Back does not return to the app | PASS | `bb1-logout-incomplete.png` |
| BB2 | AC24 | main (unsaved text) | `/ticket/new`, type a title, Akun → Keluar | Dialog "Keluar dari Ticketing?" with "Isian tiket yang belum dikirim akan hilang.", Batal, Keluar | Shown as expected | PASS | `bb2-confirm.png` |
| BB3 | AC24 | negative (logout fails) | BB2, then Keluar in the dialog; `/api/auth/logout` answers 500 after 1.2 s | Spinner "Kembali ke halaman masuk…" hides the form; then toast "Gagal keluar. Coba lagi.", the form returns with the same title | Spinner shown, form hidden; toast shown; title "Printer lantai 2 macet QA186" kept; one logout call | PASS | `bb3-spinner.png`, `bb3-restored.png` |
| BB4 | AC24, AC25 | main | Signed in on `/ticket`, Akun → Keluar; the real logout runs, its `end_session_url` is swapped for the fake ERP endpoint | Hidden form POST to ERP, ERP 302 to `/auth/signed-out`, then `GET /api/auth/sso/login` without a click; the signed-out entry is not kept in history | Navigations: `POST :3000/api/oidc/session/end` → `GET /auth/signed-out` → `GET :4000/api/auth/sso/login` → `/auth/sso-error?reason=provider_error` (ERP down, expected locally); history grew by 1 (the ERP POST); refresh → 401 | PASS | `bb4-after-signed-out.png` |

Not run in a browser: a real ERP login page after the redirect, and the bfcache restore (Chromium under Playwright gives no reliable bfcache). WB4 covers bfcache with tests.

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR5, AC24 | `apps/web/src/features/auth/auth.sso.ts` → `goToEndSession` | http(s) URL → hidden POST form; not http(s) → `logout_incomplete`; path `/auth/signed-out` (any origin, trailing slash, query) → `logout_incomplete` | `auth.sso.test.ts` → "posts a hidden form…", "shows the incomplete-logout page…" (7 cases) | PASS | |
| WB2 | BR5, AC25 | `apps/web/src/features/auth/components/signed-out-page.tsx` | effect → `autoSsoLogin(undefined, "replace")`, loop breaker applies | `sso-result-pages.test.tsx` → "shows a spinner and replaces the callback…" | PASS | |
| WB3 | BR5, AC24 | `apps/web/src/app/(application)/route.tsx` → `AppShellGate` | `endingSessionAtom` true → spinner, shell hidden by `Activity`; false → same content | `application-shell.test.tsx` → "hides the shell during logout and restores the same content on failure" | PASS | |
| WB4 | BR5 | `auth.sso.ts` → `reloadIfRestoredWhileLeaving` | `persisted` and (ending or leaving) → reload; otherwise no reload | `auth.sso.test.ts` → `reloadIfRestoredWhileLeaving` (4 cases); `application-shell.test.tsx` → "reloads the page when the browser restores it…" | PASS | |
| WB5 | BR5, AC24 | `apps/web/src/features/auth/use.auth.ts` → `logout` | `onMutate` sets the flag; `onError` clears it and shows the error; a 401 of another request during logout starts no SSO login | `use.auth.test.tsx` → logout cases | PASS | |
| WB6 | BR5 | `apps/web/src/features/auth/components/sso-error-page.tsx` | `logout_incomplete` → warning, no action; other reasons → "Coba Lagi" | `sso-result-pages.test.tsx` → "warns that the ERP session can still be active…" | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-18-logout-redirect-fe-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna` medium, round 1, verdict APPROVED for every slice, record
`docs/reviews/2026-12-18-logout-redirect-code-r1.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | QA review of PR #186 | The fallback page offered "Coba Lagi" while the ERP session could still be active | FE | fixed in `1166c00` |
| Q2 | medium | QA review of PR #186 | The fallback check compared the origin; a different configured origin or a trailing slash missed it | FE | fixed in `1166c00` |
| Q3 | low | QA review of PR #186 | bfcache restore kept the logout spinner with no way out | FE | fixed in `6b5c5cf` |
| Q4 | low | QA review of PR #186 | The `buildEndSessionUrl` comment and `flow.md` still described the old signed-out page | BE, ARC | fixed in PR `docs/logout-fallback-records` (`positions` check moved it out of #186) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael, 2026-12-18. Open before production: a check against a live ERP (the real ERP login page after the redirect).
