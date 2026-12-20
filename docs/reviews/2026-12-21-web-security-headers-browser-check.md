# Browser check: web security headers (T11)

Date: 2026-12-21 · Commit under test: `c9068685`; the header probe and the nonce count were run again on the final build of `dfdf8001` (same result) · Browser: Orca built-in browser.
Setup: `bun run --cwd apps/web build`; `PORT=4091 bun apps/web/.output/server/index.mjs`; the API on `:4000` from `apps/api` (`WEB_APP_URL=http://localhost:4091`, no ERP, so SSO login ends in `provider_error`).
Condition from the user (Q1): enforced CSP, `script-src` without `'unsafe-inline'`, a rendered page, no CSP violation.

## Header probe (`curl -si`)

| URL | Status | CSP, XFO, nosniff, HSTS, Referrer-Policy, Permissions-Policy, COOP | Nonce in CSP | Inline `<script>` with that nonce |
|---|---|---|---|---|
| `/auth/signed-out` (two calls) | 200 | present | differs per call | 5 of 5 each; `<meta property="csp-nonce">` equals the CSP nonce |
| `/` | 200 | present | yes | – |
| `/no-such-page` | 404 | present | yes | – |
| `/auth/sso-error?reason=provider_error` | 200 | present | yes | – |

`Cache-Control: no-store` is set on each HTML page. `Content-Security-Policy-Report-Only` is absent. `GET http://127.0.0.1:4000/health` answers `{"status":"healthy"}`.

## Pages in the browser

| Page | Result | Evidence |
|---|---|---|
| `/auth/signed-out` | Loaded, hydrated, and the client moved on to `/api/auth/sso/login`, then to `/auth/sso-error?reason=provider_error` | A client redirect needs the hydration script to run, so the nonce scripts were not blocked |
| `/auth/sso-error?reason=provider_error` | Rendered: heading "Tidak bisa masuk ke Ticketing", text, button "Coba Lagi" | `assets/2026-12-21-web-security-headers/sso-error.png` |
| `/` | Redirected to the SSO login, then to the same error page | `assets/2026-12-21-web-security-headers/root.png` |
| `/no-such-page` | Rendered the 404 view "Halaman tidak ditemukan" | `assets/2026-12-21-web-security-headers/no-such-page.png` |
| `/auth/signed-out` (landing state) | The page ends on the error page above | `assets/2026-12-21-web-security-headers/auth-signed-out.png` |

Orca `console` output: 0 entries on every page.

## Control: does the check see a violation?

An inline script that the page injected by hand was blocked. A `securitypolicyviolation` listener received
`{"blocked":"inline","directive":"script-src-elem"}`. So the CSP is enforced in this browser.
The Orca `console` command still showed 0 entries after that violation. The console count alone is therefore not proof.
The proof used here is: the hydration and the client redirects ran, the pages rendered, and the control violation is real and visible only through the event.

## Limits

- The ERP is not running, so the signed-in application shell (Radix popovers, tables, dialogs) was not opened. Inline `style` attributes are allowed (`style-src 'unsafe-inline'`). Images, fonts, and `connect-src` for the signed-in pages stay unverified here. Check them on staging with the console open after the deploy.
- `connect-src` in this build lists `http://localhost:4000` because `apps/web/.env` sets `VITE_API_URL`. The staging build sets its own value.

Status: PASS with the limits above.
