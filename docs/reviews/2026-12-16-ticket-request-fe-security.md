# Frontend security evidence — Ticket request

Skill: frontend-security-review

Scope: apps/web/src/features/ticket, apps/web/src/features/auth/require-role.ts, apps/web/src/app/(application)/ticket, and apps/web/src/components/layout

Findings: none in the local S2 frontend changes

Remediation: not needed

Re-review: The S2 route, service, form, mutation, and logout tests passed. `security-quality: PASS (48 changed files, 1 security scope(s))` against `5e49f27`.

Status: PASS

## FE self-review

- The requester role and permission gate every ticket route. The menu uses the same session role and permission.
- The server supplies the allowed edit and cancel actions. The frontend does not copy the status transition table.
- Requests use the shared DTOs. Create reuses its key on retry. Edit and cancel send the displayed version.
- Forms keep text in memory. The shared logout flag contains only a boolean. Cancel and logout require confirmation where the design calls for it.
- Ticket titles, descriptions, and history changes render as text. Unexpected backend errors use fixed UI messages.

## Local verification and limits

- The local base `5e49f27` combines the S2 contract with the S1 frontend. The integrated backend is pending.
- The full logic and UI suites passed. The S2 suites also passed after the final route test and conflict recovery update.
- Typecheck still reports the three API baseline errors. Parity reports four warnings for the missing Department and Ticket backend routes.
- The dependency audit reports the same two moderate `minimatch` findings on the local base and the feature lockfile.
- Live ERP, backend authorization, and browser verification of the implemented frontend remain pending.
