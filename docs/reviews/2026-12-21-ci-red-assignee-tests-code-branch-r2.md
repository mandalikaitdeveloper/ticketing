# CODE review r2: CI red after the assignee picker fix

- Stage: CODE, round 2 (delta only)
- Reviewed commit: `125c8a06` (delta `fb45340c..125c8a06`: the SSO session cleanup of T1 for L207, one ledger row, the r1 record)
- Previous round: `docs/reviews/2026-12-21-ci-red-assignee-tests-code-branch-r1.md` (APPROVED at `fb45340c`)
- Reviewer: `codex:gpt-6-luna`, effort medium, `codex exec -s read-only`, `CODEX_HOME=~/.codex`

## Verdict

```
Verdict: APPROVED
Summary: [Certain] Cleanup tracks every `request()` subject before token creation, including inline random subjects. It deletes matching sessions first; cascade removes refresh tokens, and remaining cleanup order stays valid.

Findings:
- None

Coverage: Delta cleanup scope and order, ledger row, r1 author note, `createSessionToken` behavior.
Limitations: Could not verify full call list or runtime behavior; limited to allowed files and supplied test report.
```

## Dispositions

None needed. The loop ends at this first `APPROVED` on the final code commit.

## Candidate lessons

None new beyond r1.
