# CODE review r1 (track be) — remove the integration API

Reviewed commit: aeece9d3 · Reviewer: codex:gpt-6-luna, effort medium · Builder: claude:sonnet worker

```text
Verdict: REVISE  
Summary: **[Certain]** The route removals and rate limiter changes match the requested behavior. The review artifacts do not meet the required security evidence format, and the new AC1 test does not show that an API key header alone receives 404.

Findings:
- id: F1
  severity: low
  rule: T02
  path: apps/api/src/test/app/removed-integration.route.test.ts:21
  evidence: The nested-path AC1 test sends both `X-API-Key` and an `Authorization` bearer header. It therefore does not prove 404 when the request has an API key header without a bearer token; the root-path test does cover the header alone.
  fix: Add a nested-path assertion with `X-API-Key` and no `Authorization` header.
- id: F2
  severity: low
  rule: -
  path: docs/reviews/2026-12-21-remove-integration-api-be-security.md:4
  evidence: The required `Findings:` field is present, but required fields `Remediation:`, `Re-review:`, and `Status: PASS` are absent as standalone labels. Their information appears inside combined lines, including `Status: PASS` appended to the `Re-review:` line.
  fix: Put `Remediation:`, `Re-review:`, and `Status: PASS` on separate lines, retaining the backend-security-review naming.
- id: F3
  severity: low
  rule: T02
  path: apps/api/src/test/auth/sso/sso.callback.test.ts:155
  evidence: The AC7 test supplies a removed integration permission, a valid `ticketing:holiday:read` permission, and an unknown key. It asserts that only the valid registry key remains in the session, `/api/app/me`, and the access token. AC7 coverage is meaningful.
  fix: -

Coverage: Reviewed the specified BE diff in six consecutive chunks of at most 150 lines, deleted-file list, security evidence, and applicable A/E/S/T rules. Checked app middleware order and mounts, `rateLimiter` removal and replacement test, edited test intent and assertions, AC1/AC2/AC7 coverage, and dangling references in the reviewed code and docs.
Limitations: Did not run tests or gates, as instructed. Did not review the complete repository or validate claims in the security evidence that depend on test or gate output.```

## Dispositions

Only low findings: the loop counts as APPROVED (`review-loop.md` step 6).

- F1 (low) accepted as a risk: the root-path case already sends `X-API-Key` without `Authorization` and gets 404; the nested-path case adds a bearer token. Both paths answer 404 because no route exists.
- F2 (low) rejected: the evidence file has `Remediation:` (line 7), `Re-review:` (line 8), and `Status: PASS` (line 9) as separate label lines.
- F3: a confirmation, no action.
