# DESIGN review: chore/ci-split-gate-per-side, commit 9df2276, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Author: claude:claude-opus-5-5. Stage: DESIGN (workflow-docs review, flow §2.0).

## Reply of the reviewer (as received)

Verdict: REVISE  
Summary: **[Certain]** `frontend-gate` and `shared-gate` run for every code change, while `backend-gate` runs only when the `api` output is true. The filter matrix and `ci-ok` logic appear consistent with that split; I found one stale `sop-gate` job-name reference in a skill.

Findings:
- id: F1
  severity: low
  rule: -
  path: `.agents/skills/backend-testing/SKILL.md:75`
  evidence: The changed diff renames the active gate job, but this unchanged line still says “(L171)” for an env validation test. L171 is now “Give each side its own CI gate job”; the relevant lesson is stale and misleading.
  fix: Replace `(L171)` with the correct lesson reference, or remove it if no lesson applies.

Coverage: Read `AGENTS.md`, `.agents/prompt-review.md` (including the workflow-docs DESIGN prompt), the plan mini, and the supplied diff. Checked the workflow’s gate jobs and `ci-ok`, `scripts/ci-changes.ts`, `scripts/__tests__/check-bun-version.test.ts`, `docs/testing/ci.md`, `POLICY.md`’s Manual merge rule, lesson L171, and stale job-name references across relevant skills and docs. Compared the `api` and `gate` conditions against the documented path matrix.

Limitations: Did not run tests or gates, as requested. The supplied diff was truncated in the tool output, so I could not inspect every changed line in all 14 files or fully verify the requested package and config sources.
## Outcome

REVISE. F1 (low) accepted: skills from the DRP foundation already cite L171 with no lesson file. The new lesson moved to L173 in 7ef007b. The old citation in `.agents/skills/backend-testing/SKILL.md:75` is pre-existing and out of scope.
