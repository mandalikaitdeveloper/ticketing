# Frontend security evidence — Ticket roles and department

Skill: frontend-security-review

Scope: apps/web/src/features/department, apps/web/src/features/me, apps/web/src/app/(application), apps/web/src/components/layout/sidebar.config.ts

Findings: none in the frontend track

Remediation: not needed

Re-review: Role, route, menu, dialog, and mutation tests passed. `security-quality: PASS (31 changed files, 1 security scope(s))` against `6da2cb6`.

Status: PASS

## FE self-review

- The department loader, menu entry, and rename controls use `PERMISSIONS.ticketing.roleItAdmin`.
- The shell reads the role from the session. `role: null` keeps the application menu unmounted and offers logout.
- The rename request sends only `display_name` through `apiFetch`. It encodes the department slug as one path segment.
- Role and permission decisions stay out of the mutation body. Confirm against the backend department routes after the BE merge.
- The list renders department values as text. Generic load and save errors use fixed messages.
- The dialog blocks repeat submission while a save is pending. The list cache uses the confirmed response and then revalidates.
- Session storage, refresh, URL return, and logout use the existing auth flow. This change adds no token storage or environment values.

## Verification limits

- Live ERP SSO and the department API require the BE track. Browser verification is pending.
- Web typecheck still reaches three API baseline errors. The frontend files have no reported type errors.
- Module parity reports the two expected department warnings until the BE track is integrated.

## Local verification

- Production build passed. Conventions reported zero errors and zero warnings.
- Logic passed 276 tests. UI passed 185 tests. Architecture passed 10 tests.
- The scan against `origin/main` returned `security-quality: PASS (66 changed files, 1 security scope(s))`.
