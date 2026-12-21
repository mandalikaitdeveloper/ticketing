# Frontend security review for the ticket creation footer

Skill: frontend-security-review
Scope: apps/web/src/features/ticket, apps/web/src/components/ui/file-dropzone.tsx and the associated web tests
Findings: none in the changes from f2554eb0 to 2f82596e
Remediation: none needed
Re-review: 28 tests passed for the creation page, attachments, discard dialog and form warnings. Running `bun run check:security -- --base origin/dev --head HEAD` returned `security-quality: PASS (7 changed files, 1 security scope(s))`.
Status: PASS

## Coverage

The review followed TicketCreatePage through useFormTicketCreate and ticket.service.create to POST /api/app/tickets. The attachment component also retains the existing picker for replies and work dialogs.

- Idempotency: useTicketUploadKey reuses the key on retry for unchanged inputs and files. It resets after success or conflict.
- Race conditions: the submitting ref guards repeat submissions. The footer uses the same submit handler and pending state.
- N+1: file rows use local state without network calls.
- A01 Access control / API1 / API5 / API7: the list link, route guard and API check ticketCreate. The sidebar retains ticketReadOwn for the list. No user-controlled destination was added.
- A02 Misconfiguration / API8: no environment or deployment changes.
- A03 Supply chain: no dependency changes.
- A04 Cryptography: no changes to token or key handling.
- A05 Injection: React renders file names and errors as text. File names never become browser paths.
- A06 Insecure design / API6: adding or removing a local file cannot submit the form.
- A07 Authentication / API2: no changes to session storage, refresh or redirects.
- A08 Data integrity: the picker and drop handler both check the proposed file list before updating state.
- A09 Logging and alerting: no new logs or sensitive error details.
- A10 Exceptional conditions: rejected files leave accepted files intact. Form errors retain the draft.
- API3 Object properties: the service sends the same form fields, files and idempotency key. The server derives the actor from the session.
- API4 Resource consumption: server checks in attachment.shared.ts enforce the file count, format and size independently of the displayed counter.
- API9 Inventory: no endpoint changes.
- API10 Third-party APIs: no external integration changes.
