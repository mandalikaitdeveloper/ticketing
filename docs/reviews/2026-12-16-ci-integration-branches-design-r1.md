# Review: ci-integration-branches — DESIGN r1

Reviewed commit: `74deb32` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (user choice), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), position ARC · Prompt: `/tmp/ci-integration-branches/review-r1.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] The glob matches the named integration branch pattern, and the inspected jobs use the PR base SHA rather than assuming `main`. Existing integration branches may not run the new workflow until they contain it.

Findings:
- id: F1
  severity: medium
  rule: -
  path: .github/workflows/sop-gate.yml:28-30
  evidence: GitHub evaluates a `pull_request` workflow using the workflow file on the PR’s base branch. The listed integration branches already exist and may not contain this commit, so PRs into them will not start this workflow until the workflow file reaches those branches. The plan says the next BE or FE PR will check the trigger, but that PR may also have no run.
  fix: Add a bootstrap path that gets the workflow onto each existing integration branch before relying on its PR trigger, or use a trigger that can run from the workflow’s available branch state. Update the plan and docs to describe that bootstrap.
- id: F2
  severity: low
  rule: Writing standard
  path: docs/testing/ci.md:4-5
  evidence: The sentence at line 5 exceeds the 25-word descriptive sentence limit.
  fix: Split the trigger description and path-filter description into separate sentences.

Coverage: Reviewed the trigger glob, job base-SHA inputs and conditions, position-check job, permissions, `pull_request` event, docs, plan mini, manual merge policy, and writing standard.
Limitations: Did not run tests or validate the workflow with a parser, as requested.
## Dispositions (author)

Fixed in `e601efe`:

- F1 accepted: GitHub reads a pull request workflow from its merge commit, so the existing integration branches need the new trigger in their own file. Plan task T3 merges `main` into each `feature/s*-integration` once after the merge (normal push); `docs/testing/ci.md` → Integration branches says the same.
- F2 accepted: the trigger description is two sentences.

Result: REVISE at `74deb32`; round 2 checks the fixes.
