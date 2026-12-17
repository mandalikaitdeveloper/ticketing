# QA final review: rev01-followups re-test on `2988db2`, round 4

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Started by the QA holder (Mikael) through the QA session. Stage: CODE (QA final review, team mode), delta round: the re-test change of `docs/qa/2026-12-17-rev01-followups.md` after PR #146. The reviewer read the new code with `git show origin/main:<path>`.
Reviewed commit: the uncommitted change on top of `0fb5da6` (committed right after this record). The reviewer was read-only and ran no test.

## Disposition (QA)

| Finding | Severity | Disposition |
|---|---|---|
| F1 | medium | Accepted. The Findings table kept the first-run descriptions of Q1 to Q3 beside a "fixed" status. QA added a paragraph under "## Findings": the descriptions are history, the Status column holds the state after the re-test. Round 5 checked it. |

Items 1 (citations and test titles on `origin/main`), 2 (Q1 and Q2 claims), 4 (evidence), and 5 (sentence length) had no finding.

Candidate lessons: none. One occurrence.

## Reply of the reviewer (as received)

Verdict: REVISE

Summary: The new citations and test names checked on `origin/main` support the report. However, Q1–Q3 remain listed with their original open-finding descriptions, so the Findings status conflicts with the Result and Sign-off statements.

Findings:
- id: F1
  severity: medium
  rule: -
  path: docs/qa/2026-12-17-rev01-followups.md:153
  evidence: Q1–Q3 statuses say "fixed," but their descriptions still state the original findings are present and prescribe fixes as if unresolved. This conflicts with "no finding open" and the checked sign-off statements.
  fix: Mark the original descriptions as historical first-run findings and state their fixed status consistently, or update the Findings section to distinguish resolved findings from open findings.

Checked: 1 ok; 2 ok; 3 F1; 4 ok; 5 ok
Coverage: the delta file; `origin/main` versions of `clock-default.offset.test.ts`, `origin.production.test.ts`, `reply.delete.route.test.ts`, `env.defaults.test.ts`, `apps/api/.env.example`, `docs/modules/auth/README.md`
Limitations: No items blocked.
