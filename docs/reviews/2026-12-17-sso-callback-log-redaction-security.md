# Security review: sso-callback-log-redaction (BE, tasks T1 to T3)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `a781edf`, commits `65470c4`, `ed2b961`, `bb5784e`.

Scope: apps/api (`app.ts` logger wiring; `middleware/request.logger.ts` query redaction; `lib/document-file.ts` name cut)
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted, see Findings)
Remediation: none needed for the note
Re-review: the checklist and the walk below were run on the final diff `git diff a781edf..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section
Status: PASS

## Routes reviewed

No route is new and no gate changed. The change touches the global logger lines (`app.ts`) and one upload helper. The upload routes (ticket create, reply, work post) keep their `requirePerm` gate, validators, and 401/403 tests.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| auth BR10, AC6, QA Q1 (the whole app log) | `test/app/log-redaction.test.ts` (spies on every logger level; markers in lower-case, upper-case, percent-encoded, and repeated keys; a 3,000-character `code`) |
| auth BR10, QA Q3 (key case) | `test/middleware/request.logger.test.ts` → "matches the key names in any case (Q3)" |
| reply BR17, QA Q2 | `test/lib/document-file.test.ts` (255, 256, 300, 5000 characters; case; emoji at the cut; wrong or missing extension); `test/ticket/reply/reply.post.service.test.ts` (stored name at most 255, ends `.pdf`) |

## Findings

- **F1 (low, accepted, S26):** the redaction works on the text of a log line. A query value that is not under a redacted key stays readable (for example `iss`, `from`, `to`). This is the design (BR10 names only `code`, `state`, `session_state`). The test "the other query values stay readable" locks it.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route added or regated. The SSO callback keeps its S01 exception: its credential is the state cookie (QA BB38 shows 302 to `invalid_request` with no cookie).
- SQL (D04, D09): no query changed. No new loop with `await`.
- Input (S19): the upload order stays empty, size, content, extension. A name over 255 characters now passes only when the bytes match the kind and the extension of the cut name matches the kind. The object key stays a random UUID (BR17), so a long or crafted name never reaches a path. A tail over 10 characters is no extension and gets the plain cut, then fails the extension check. `lib/document-file.ts` keeps cutting by code point, so the 255-character column holds.
- Data exposure and logs (S03, S26): every Hono logger line goes through `redactQueryInLine`. It splits the query at the first space, decodes each key (`%63ode` is `code`, `+` is a space), and compares the lower-case key with the shared set. A key with no `=` has no value to hide. The pairs split on `&` and on `;`, and a key matches after its trailing bracket group is dropped (`code[]`, `State[0]`); the logged `query` metadata applies the same rule to each string value, because Hono's parser splits on `&` only and `?x=1;code=S` reaches the metadata as the value `1;code=S` of `x` (QA self-check F1, fixed). Double-encoded keys (`%2563ode`) decode to `%63ode`, which is also what the server reads as the key name, so no value under `code` escapes. Other log sites read: `error.handler.ts` and `sso.service.ts` log a reason and a fixed detail (QA WB16); `sanitizer.ts` names the key only in its message, never the value; `rate.limit.ts` logs the path, not the query.
- Configuration: no variable, dependency, or CORS change; `bun audit` is not needed.
- Fraud and integrity: no mutating endpoint changed. Idempotency, races, and state transitions are untouched. The request hash reads `baseFileName`; a name over 255 characters now hashes its kept-extension cut. Such a name was refused before, so no stored hash changes.

### Abuse-case walk (changed upload path)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket create, reply, work post (file part) | ok: kind comes from the bytes, the extension must match, the key is random (S19) | ok: unchanged (idempotency key and request hash) | ok: unchanged gates | ok: unchanged | n/a | n/a | ok: a 5,000-character name is cut to 255; a wrong extension is refused (tests) |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. No write path changed.
- N+1: not found. No query changed.
- A01 / API1 / API5: not found. No gate or scope changed.
- A02 Misconfiguration / API8: not found. No config change.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptographic failures: n/a. No token or key code changed.
- A05 Injection: not found. No raw SQL; the log line function builds text only and the extension is compared against fixed strings.
- A06 Insecure design: found and fixed (QA Q1). The log line of Hono's logger held the callback values.
- A07 Authentication failures / API2: not found. The one-time code and state no longer reach a log line at any level.
- A08 Integrity failures: n/a. No deserialization or update path changed.
- A09 Logging failures / API9: found and fixed (Q1, Q3). Redaction now covers the message string and ignores key case.
- A10 Exceptional conditions: not found. `decodeURIComponent` failure falls back to the raw key; the logger never throws.
- API3 Property level authorization: n/a. No response changed.
- API4 Resource consumption: not found. The line function is linear in the line length; the query is bounded by the URL limit.
- API6 Sensitive flows: not found. No flow changed.
- API7 SSRF: n/a. No outbound call.
- API10 Unsafe consumption: n/a. No third-party response read.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `a781edf`), exit 0, run on the final commit after the review records and the plan were added (the first run, before them, printed 10 changed files):

```
security-quality: PASS (12 changed files, 1 security scope(s))
```
