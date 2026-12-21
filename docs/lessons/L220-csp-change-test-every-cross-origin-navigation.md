# L220 — Test every cross-origin form and navigation after a CSP change

Date: 2026-12-21 · Area: frontend · Source: browser · Status: active
Keywords: csp, form-action, logout, end-session, security-headers

## Symptom

After PR #204 the Keluar button left an endless spinner on staging. Chromium logged `Sending form data to 'https://staging-erp.../api/oidc/logout' violates ... "form-action 'self'"`. The ERP session stayed alive, so a reload signed the user in again (Ragel #4).

## Cause

The FE security review assumed `form-action` does not apply to the logout, but the logout is a hidden form POST to the ERP origin. A unit test locked `form-action 'self'`, the logout test used a DOM stub, and the browser check T11 never pressed Keluar.

## Rule

After a CSP change, run every form submit and cross-origin navigation of the app in a production build.

## Guard

`security-headers.test.ts` and `server-entry.test.ts` assert the ERP origin in `form-action`; `auth.sso.test.ts` asserts the fallback on a `form-action` violation. The CSP row of `docs/testing/browser-ui.md` now requires Keluar in the production build.

## Evidence

`docs/plans/2026-12-21-logout-csp-form-action.md`; `docs/reviews/2026-12-21-logout-csp-form-action-code-r1.md`; commit `b1cf5441`.
