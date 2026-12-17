# PLAN review r1: rbac-per-action-keys

- Reviewed commit: `ed9ff1b`
- Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only
- Author: Claude Code (Claude Sonnet 5.5)
- Target: `docs/plans/2026-12-17-rbac-per-action-keys.md` with `docs/modules/rbac/`
- Verdict: REVISE

## Reviewer reply

Verdict: REVISE
Summary: [Certain] The verification of the new migration test in T7 does not run it. The script `test` ignores all of `migration/**`, so the evidence for AC21 is not available at the task that creates the test.

Findings:

- id: F1
  severity: medium
  rule: feature-plan §Task rules 7; checklist
  path: docs/plans/2026-12-17-rbac-per-action-keys.md:46
  evidence: T7 lists `apps/api/src/test/migration/rbac-person-permissions.migration.test.ts` as a new file, but its verification uses `bun run --cwd apps/api test ... src/test/migration`. The script in `apps/api/package.json` runs `bun test` with `--path-ignore-patterns '**/migration/**'`, so the new migration test is ignored.
  fix: Add `bun run --cwd apps/api test:migration -- <path>` to the T7 verification, or move the migration verification to a task after the test file exists and make sure the command runs it.
  **Disposition: accepted.** Checked `apps/api/package.json:18-19`: `test` ignores `**/migration/**`, and `test:migration` runs `src/test/migration/`. T7 now runs `bun run --cwd apps/api test:migration` (RED first for AC21, then the old migration tests green). T4 also gets the same command, with the expected failures limited to the old migration tests of note N2.

Coverage: AGENTS.md, CLAUDE.md, product-context.md, ai-development-flow.md §§5–7, team.md, the feature-plan skill and template, the plan, the module docs, ADR 0023, the ERP change document, the package scripts of the API and the web app, and a symbol search for the removed names.
Limitations: The reviewer ran no test or gate. It did not review the content of every caller; the symbol search only compared the file coverage with the plan.

## Candidate lessons

- L120 already says "check the glob of the package script before you write a test path into a Verification". The author broke it again for the migration folder. The author proposes that the orchestrator adds the keyword `migration` to L120 (`test`, `path-ignore-patterns`). The author does not write `docs/lessons/` in this branch.
