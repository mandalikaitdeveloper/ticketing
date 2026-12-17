# Security review: single-line-control-chars (BE, tasks T1 to T4)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `b4140f0`, commits `f830bd2`, `c98eb69`.

Scope: packages/shared (`lib/text.ts` and the request schemas of ticket, reply, department, integration client) and apps/api (SSO callback tests; `sso.schema.ts` is unchanged and calls `stripControlCharacters`)
Skill: backend-security-review
Findings: none of severity high or medium; one low note: F1 (accepted), see Findings
Remediation: none needed for the note
Re-review: the checklist and the walk below were run on the final diff `git diff b4140f0..HEAD`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new and no gate changed. Every route keeps its `requirePerm` and its `validate(...)`. The change widens one refusal in the request schemas: C1 and bidi controls, and, for a one-line field, a newline, a tab, and the other C0 controls.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| A one-line field refuses C0, DEL, C1, and bidi controls (422 on the field) | `ticket/ticket.text-control.route.test.ts`, `packages/shared/src/lib/text.test.ts` |
| A multi-line field refuses the same set except tab, LF, CR | same files |
| BR13: the display claims lose the set; the identity claims refuse it | `auth/sso/sso.callback.test.ts` |
| NUL still gives 422, never 500 | `ticket/ticket.text-nul.route.test.ts` |

## Findings

- **F1 (low, accepted, S26):** a multi-line field keeps tab, LF, and CR. A stored CR or LF can still forge a line in a plain-text log or a CSV cell. Disposition: accepted. The activity log writes JSON (an escaped value), and the multi-line fields are free text by design (BR20 shows them as typed). A CSV export must escape its cells; that is the export's rule (`export-csv`), not this schema's.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route added or regated. A refused request stops at `validate(...)`, after `requirePerm`, so a caller without the key still gets 403 first.
- SQL (D04, D09): no query changed. The check runs before any Prisma call.
- Input (S19, S26): the new checks are non-global regexes built from two constant strings (no `lastIndex` state, no backtracking). The one global regex is used only in `replace`. The messages name the field label only and never echo the input.
- Data exposure and logs (S03, S26): a refused request writes no activity log row. The 422 body holds the path and the fixed message. Bidi controls can no longer reverse the display of a stored title or name.
- Configuration and dependencies: none changed; `bun audit` is not needed.
- Fraud and integrity: no write path changed. Idempotency, locks, and races are untouched.
- Resource limits: the check is linear in the string length, which the schemas already cap.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket, reply, reject, department, integration client text, ERP claims | ok: the set gives 422 or is stripped | ok: refused each time, no row | ok: gate first | ok: unchanged | ok: length caps unchanged | n/a | ok: see F1 |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. No write changed.
- N+1: not found. No query changed.
- A03 Supply chain: n/a. No dependency changed.
- A05 Injection: not found. The change removes the log-line and display-reversal vectors for one-line fields.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` on the commit that holds this file:

```
security-quality: PASS (20 changed files, 0 security scope(s))
```
