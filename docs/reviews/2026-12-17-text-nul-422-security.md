# Security review: text-nul-422 (BE, tasks T1 to T3)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `8180f11`, commits `8e7e700`, `8aaf20a`, `8263796` and the lesson fix.

Scope: apps/api (`category.service.ts`, `holiday.service.ts`, `modules/auth/sso/sso.schema.ts`) and packages/shared (`lib/text.ts` and the request schemas of ticket, reply, department, category, holiday, integration client)
Skill: backend-security-review
Findings: none of severity high or medium; two low notes: F1 (accepted) and F2 (fixed), see Findings
Remediation: none needed for the notes
Re-review: the checklist and the walk below were run on the final diff `git diff 8180f11..HEAD`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new and no gate changed. Every route keeps its `requirePerm` and its `validate(...)`. The change only adds one refusal (a NUL byte, or a control character for a name) to the request schemas, so the answer is 422 where it was 500.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| NUL gives 422 on the field, never 500 (browser QA F2) | `ticket/ticket.text-nul.route.test.ts` (title, description, edit, reject reason, close reason, reply and work bodies, department name and slug, integration client fields) |
| The helper refuses NUL and control characters, with the field name in the message | `packages/shared/src/lib/text.test.ts` |
| Category and holiday keep S26 (control characters give 422 on `name`) | `category/category.route.test.ts`, `holiday/holiday.route.test.ts` (unchanged, green) |
| A NUL in a query param stays 400 INVALID_INPUT | `ticket.text-nul.route.test.ts` (query cases) |

## Findings

- **F1 (low, accepted, S19):** category and holiday moved their control-character check from the service to the schema. The schema trims first and then checks, as the service did, so the same inputs are refused with the same field path and message. The service no longer holds a second copy. Disposition: accepted; the S26 route tests stay green.
- **F2 (low, fixed, S19):** a value from the ERP ID token (person name, division, position) is written at login, not through a request schema, so a NUL in a claim gave 500 at the callback. Disposition: fixed in the delta of the merge `beefa09`. `IdTokenClaimsSchema` (`sso.schema.ts`) strips control characters from `name`, `erp_division`, and `erp_position`, and refuses them in `sub`, `sid`, and `email` with the existing `invalid_request` redirect. Tests: `sso.callback.test.ts` (BB15 to BB17 of the QA report). The refusal of the identity claims keeps a forged line out of the session and activity log fields.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route added or regated. A refused request stops at `validate(...)`, after `requirePerm`, so a caller without the key still gets 403 first.
- SQL (D04, D09): no query changed. The check runs before any Prisma call, so a NUL never reaches Postgres.
- Input (S19, S26): the new check is a literal `includes("\u0000")` or a non-global regex (no `lastIndex` state, no backtracking). The message names the field label only and never echoes the input.
- Data exposure and logs (S03, S26): a refused request writes no activity log row. The 422 body holds the path and the fixed message.
- Configuration and dependencies: none changed; `bun audit` is not needed.
- Fraud and integrity: no write path changed. Idempotency, locks, and races are untouched.
- Resource limits: the check is linear in the string length, which the schemas already cap.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket, reply, reject, department, integration client text | ok: NUL gives 422 | ok: refused each time, no row | ok: gate first | ok: unchanged | ok: length caps unchanged | n/a | ok: file names already drop control characters (`document-file.ts`) |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. No write changed.
- N+1: not found. No query changed.
- A03 Supply chain: n/a. No dependency changed.
- A05 Injection: not found. The change removes one way to crash the database write with input.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` on the commit that holds this file:

```
security-quality: PASS (24 changed files, 1 security scope(s))
```
