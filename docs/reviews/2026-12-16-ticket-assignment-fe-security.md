# Frontend security evidence — Ticket assignment

Skill: frontend-security-review
Scope: apps/web/src/app/(application)/ticket, apps/web/src/features/ticket, apps/web/src/features/department/person, apps/web/src/features/auth, apps/web/src/components
Findings: No open frontend security findings.
Remediation: None required.
Re-review: `security-quality: PASS (118 changed files, 1 security scope(s))` against the merge base. The scan against the S3 base passed for all 48 changed files.
Status: PASS

The assignment queue and target defaults require the derived IT Admin role and its permission. The shared detail route admits the Requester or IT Admin with the matching grant. The system bypass uses the existing permission atom and still requires the matching role.

The sidebar and controls use the same permission keys. The admin controls also use the server action list. The S3 reply and attachment requests stay on the Requester path under the S3 contract.

Each queue tab starts with its own column layout. The UI regression test checks that Aksi remains last when switching in either direction.

The services use `apiFetch`. Ticket writes send the captured version and user input. A target change sends an offset and omits the target when the server action list locks it. A request conflict invalidates the ticket queries. Target defaults send only the three hour values.

The detail and history render names, text, and denial reasons through React text nodes. No feature writes auth or form data to browser storage. The queue URL holds search text, filters, IDs, and pagination.

Verify role checks, ticket ownership, and mutation behavior against the backend after integration. The local web type check includes three baseline errors in `apps/api`.
