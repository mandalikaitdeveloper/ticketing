# CODE review r1 — verify-greps all-zero base

Reviewed commit: `1b1e6c8` (branch `bugfix/ci-zero-base-greps`, base `origin/staging` `9018b7c`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · 2026-12-18

Verdict: APPROVED. No finding.

## Raw reply

Verdict: **APPROVED**

Findings: None.

**Coverage**

- **[Certain]** The fix in [verify-greps.ts](.agents/skills/frontend-verify/scripts/verify-greps.ts:176) maps an all-zero `--base` to `HEAD^`, matching [check-security-quality.ts](scripts/check-security-quality.ts:302). It is a minimal change.
- **[Certain]** The new test fails without the fix: the old code attempts to find a merge base with the all-zero SHA and exits before scanning. With the fix, it checks the added line, ignores the unchanged legacy line, and expects the finding exit code.
- **[Certain]** In `sop-gate.yml`, the frontend grep step passes `github.event.before` on pushes, and the security step receives the same value through `GITHUB_BASE_SHA`; the security script already handles it. The other `--base` usage is limited to pull requests.
- **[Certain]** L208 accurately records the incident and guard. Its index row matches the lesson’s rule and keywords.

**Limitations**

- I reviewed the diff and source; I did not run the test or lesson checker.