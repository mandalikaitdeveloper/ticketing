# Frontend security evidence — logout redirect

Skill: frontend-security-review
Scope: apps/web/src/features/auth, apps/web/src/app/(application)/route.tsx, apps/web/src/components/layout/logout-menu-item.tsx
Findings: The API can return the Ticketing callback when ERP discovery fails. Automatic login in that case could reuse a live ERP session.
Remediation: Show the incomplete-logout page for the callback fallback or an invalid end-session URL. Keep automatic login behind the existing SSO attempt limit.
Review r1 (QA, 2026-12-18): The fallback check compared the origin, so a different configured origin or a trailing slash missed it. The fallback page also offered "Coba Lagi" while the ERP session could still be active.
Remediation r1: Match the fallback by path only, with a trailing slash removed. Show `reason=logout_incomplete`: a warning that the ERP session can still be active, with no login action.
Review r1, low: Back from ERP could restore the page from the back-forward cache with the spinner and no way out.
Remediation r1, low: A `pageshow` listener reloads a restored page while the logout or the SSO login is in progress. The flag holds no credentials.
Re-review: The auth logic (98) and auth and layout UI (72) tests passed after r1. Earlier, the 111 focused tests passed. They cover concurrent 401 responses, hidden form submission, failed logout, provider fallback and automatic login.
Status: PASS

The spinner reads a browser-only logout flag. The flag holds no credentials.
The ERP end-session form keeps the token hint in the POST body.
The callback uses the configured login endpoint without a return path or URL parameters from the browser.

`security-quality: PASS (12 changed files, 1 security scope(s))`
