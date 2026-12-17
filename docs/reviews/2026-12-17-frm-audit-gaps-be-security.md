# Security review: frm-audit-gaps (BE, tasks T6 to T8)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `ec2922a`, commits T6 to T8.

Scope: apps/api (`ticket/summary`, `ticket/dashboard`, `it-calendar` default clock; `lib/document-file.ts` extension check; `middleware/request.logger.ts` query redaction)
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted, see Findings)
Remediation: none needed for the note
Re-review: the checklist and the walk below were run on the final diff `git diff ec2922a..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

## Routes reviewed

No route is new and no gate changed. The reads `GET /api/app/tickets/counters`, `/dashboard/*`, `/api/app/tickets/dashboard/*`, and `GET /api/app/it-calendar/entries` keep their `requirePerm` or `requireAnyPerm` gate and `requireRole`. The upload paths (ticket create, reply, work posts) reach `checkDocumentFile` through `attachment.shared.ts` and keep their gates. `requestLogger` is a global middleware.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| automation BR22, AC36 (C1) | `ticket/clock-default.offset.test.ts` (4 route cases through `app.request`), run by `clock-default.test.ts` |
| reply BR13, AC67 (C2) | `lib/document-file.test.ts`, `ticket/reply/reply.post.service.test.ts` |
| auth BR10, AC6 (C3) | `middleware/request.logger.test.ts` |

## Findings

- **F1 (low, accepted, S19):** the `.jpeg` extension is allowed for JPEG in a local list of `lib/document-file.ts`. The contract map `TICKET_ATTACHMENT_KIND_MAP` keeps one extension per kind, so the stored object key still ends in `.jpg`. Disposition: accepted by the plan (N2); no contract change.

No finding of severity high or medium.

## Remediation

None needed. During the build, one existing test (`ticket.create.files.service.test.ts`, AB3) posted PNG bytes under the name `virus.pdf`. The new rule refuses that name, so the test now uses `foto.png`. The spoof case itself (a PNG named `.pdf` is refused) is tested in `document-file.test.ts` and `reply.post.service.test.ts` (AC67). This is a test change that follows the rule change, not a weaker test.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route added or regated. The clock change touches only the `now` argument. Checked: the summary, dashboard, and calendar services still scope by the session actor and role.
- SQL (D04, D09): no query changed. `now` is still a bound parameter in the tagged templates. No new loop with `await`.
- Input (S19): the upload check runs size, content, then the extension. Order of checks is the same for the error codes: reason `kind` maps to 422 with the file index; `too_large` to 413. The name is the cleaned base name (no path, no control characters, 255 code points); the extension is read after the last dot of that name, lower case, against a fixed allowlist. A name with no dot, an empty name, `.`, `..`, or a path-only name is refused. The stored key never uses the name (BR17).
- Data exposure and logs (S03, S26): the logged `query` replaces the values of `code`, `state`, and `session_state` with `[REDACTED]` on every path, validated or raw, success or refusal. The values stay out of the message string, which holds only method, path, status, and duration. The body and error logs are not changed, so the `code` field of an error log stays visible (N3). The SSO controller and service log no query value (`logLoginFailure` logs the reason and a fixed detail).
- Configuration: no variable, dependency, or CORS change; `bun audit` is not needed.
- Fraud and integrity: no mutating endpoint changed. Idempotency, races, and state transitions are untouched.
- Time (S25): the business clock covers only ticket services. Sessions, tokens, rate limits, and `created_at` defaults keep the real clock (ADR 0021 decision 4). The default `now` now equals the clock of the list and the detail, so a counter or a card cannot disagree with them.

### Abuse-case walk (changed upload path)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket create, reply, work post (file part) | ok: kind comes from the bytes, the extension must match, the key is random (S19) | ok: unchanged (idempotency key and request hash) | ok: unchanged gates | ok: unchanged | ok: size check first, 5 MB limit | n/a | ok: `laporan.html`, a PNG named `.pdf`, no extension, and a path-only name are refused (AC67) |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. No write path changed.
- N+1: not found. No query changed.
- A01 / API1 / API5: not found. No gate or scope changed.
- A02 Misconfiguration / API8: not found. No config change.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptographic failures: n/a. No token or key code changed.
- A05 Injection: not found. No raw SQL built from input; the extension is compared against fixed strings.
- A06 Insecure design: not found. Rule S19 (extension allowlist plus magic bytes) now holds in both parts.
- A07 Authentication failures / API2: not found. The SSO flow is unchanged; the log no longer holds its one-time values.
- A08 Integrity failures: n/a.
- A09 Logging failures: found and fixed (C3, T8). The callback query no longer reaches a log line in clear text. Note F1 of S03 (body fields) is unchanged.
- A10 Exceptional conditions: not found. No error path changed.
- API3 Object property level authorization: not found or n/a. No new resource.
- API4 Resource consumption: not found or n/a. No new resource.
- API6 Sensitive business flows: not found or n/a. No new resource.
- API7 SSRF: not found or n/a. No new outbound call.
- API9 Inventory: not found or n/a. No inventory change.
- API10 Unsafe consumption of APIs: not found or n/a. No new outbound call.

Correction (2026-12-18, audit #148 item A16): the six rows above replace one merged line, so each API item has its own row (`backend-security-review`: "Never drop a line"). Each row keeps the reason of the merged line. The correction runs no new check and changes no verdict.

## Scan

Output of `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD`: `security-quality: PASS (19 changed files, 1 security scope(s))`, exit 0.

Status: PASS
