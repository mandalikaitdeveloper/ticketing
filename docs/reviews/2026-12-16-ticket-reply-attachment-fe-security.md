# Frontend security evidence — Ticket replies and attachments

Skill: frontend-security-review
Scope: apps/web/src/features/ticket, apps/web/src/app/(application)/ticket, apps/web/src/components/ui
Findings: No open security findings. The browser reported TXT files as `text/plain`, which the picker rejected.
Remediation: Compare base MIME types and still require a matching extension. Use base MIME types in the file chooser.
Re-review: `security-quality: PASS (91 changed files, 1 security scope(s))` against the merge base. All 19 ticket logic tests passed after the MIME fix.
Status: PASS

The ticket route keeps the Requester check. The reply form uses the server's `allowed_actions`. Delete controls use the item's `removable` flag.

The create and reply forms send user input and files through `apiFetch`. They reuse the idempotency key for retries of the same submission. Delete requests send the ticket version. The API decides file validity, ticket ownership, and permitted actions.

The reply thread renders text and file names through React text nodes. The link request runs on explicit user action. The viewer keeps the link in component state until it closes. The app does not cache or log the link. The link must use HTTPS unless the app page also uses HTTP. Links with embedded credentials are rejected.

The frontend service matches the planned S3 API contract. Verify the Requester gate, ticket scope, storage, and link expiry against the backend after integration. The frontend type check is blocked by three baseline errors in `apps/api`.
