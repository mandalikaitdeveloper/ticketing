# Frontend security evidence — logout redirect

Skill: frontend-security-review
Scope: apps/web/src/features/auth, apps/web/src/app/(application)/route.tsx, apps/web/src/components/layout/logout-menu-item.tsx
Findings: The API can return the Ticketing callback when ERP discovery fails. Automatic login in that case could reuse a live ERP session.
Remediation: Show the provider error for a direct callback or an invalid end-session URL. Keep automatic login behind the existing SSO attempt limit.
Re-review: The 111 focused tests passed. They cover concurrent 401 responses, hidden form submission, failed logout, provider fallback and automatic login.
Status: PASS

The spinner reads a browser-only logout flag. The flag holds no credentials.
The ERP end-session form keeps the token hint in the POST body.
The callback uses the configured login endpoint without a return path or URL parameters from the browser.

`security-quality: PASS (12 changed files, 1 security scope(s))`
