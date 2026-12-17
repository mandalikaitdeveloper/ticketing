# Security review: schema-messages-id (BE, tasks T1 and T2)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `68f8dc0`, commits `1531afc` (T1), `1134da0` (T3 docs), `d7c3b9a` (round 1 fixes).

Scope: `packages/shared` request, query, and param schemas (message text, `zChoice`, `queryPage`, `queryTake`, `querySearch`, the object-level error callbacks), one API route test, new tests.
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted)
Remediation: none needed for the note
Re-review: the checklist below was run on `git diff 68f8dc0..d7c3b9a`; the scan output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. No `requirePerm`, `validate`, or handler changed. A request that was valid before is valid now, and a request that was refused before is refused now with the same status and `code`. Only the `message` of an issue changed (`VALIDATION_ERROR` details).

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| No Zod default message reaches a user | `packages/shared/src/test/request-messages.test.ts` (58 schemas, bad input at the root and at each field; compares with the English locale of Zod) |
| N4: empty pick of type and category | `field-messages.test.ts`; `apps/api/src/test/ticket/ticket.validation-messages.route.test.ts` |
| N9: field label on request info, resolve, reopen | `field-messages.test.ts`; `ticket.text-control.route.test.ts`; `ticket.validation-messages.route.test.ts` |
| The same input gives the same accept or refuse | the existing 2756 API tests and 724 shared tests, run unchanged except the two tests that pin a message |

## Findings

- **F1 (low, accepted, S03):** a few messages name an input parameter (`Parameter return_to tidak valid`, `Parameter logout_token wajib diisi`). The text names the field, not its value. No user input is reflected. Disposition: accepted; the name is part of the public protocol.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route or gate changed.
- SQL (D04, D09): no query changed.
- Input (S06): no limit, type, key set, or strictness changed. The SSO query schemas and `RequestRefreshSchema` stay non-strict, so the callback still answers with a redirect. A DTO (`z.input`) is the same for every Request schema.
- Data exposure and logs (S03, S26): a message is a fixed string. The `zChoice` and category callbacks read `issue.input` only to choose between two fixed strings. They never put the input in the text. The 422 `details` carry no `input` (`reportInput` is off in `validate`).
- Configuration: no variable, no dependency, no CORS change.
- Fraud and integrity: no write path changed.
- Resource limits: the scan test runs inside the existing shared test run in about 0.4 s.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| validation of every request | ok: same accept and refuse rules | n/a | ok: unchanged gates | ok: unchanged scope | ok: unchanged limits | n/a | ok: the multipart parts are the same |

### Coverage (owasp.md)

- Idempotency, race conditions, N+1: not found. No effect path changed.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed.
- A02 Misconfiguration / API8, A03 Supply chain, A04 Cryptography, A07 Authentication / API2: n/a. Nothing changed.
- A05 Injection: not found. No raw SQL.
- A06 Insecure design / API6, A08 Data integrity, A09 Logging, A10 Exceptional conditions: not found.
- API3 Object properties: found, low (F1): a message names a parameter.
- API4 Resource consumption, API9 Inventory, API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `68f8dc0`, run on `4ac7ba0`, after CODE review r1 and r2; the file count grew by the tests, the QA report, and the review records, not by source):

```
security-quality: PASS (29 changed files, 0 security scope(s))
```
