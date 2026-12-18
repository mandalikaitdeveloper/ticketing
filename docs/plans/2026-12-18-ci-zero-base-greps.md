# Plan mini (Bug): verify-greps fails on the push that creates a branch

Job type: `bugfix` · Tier: Bug · Branch: `bugfix/ci-zero-base-greps` (from `staging`, PR into `staging`)
Reviewer: Codex CLI `gpt-6-luna`, effort medium (`bug-fix` §7). QA report: n/a — CI script only, no endpoint, screen, or form.

## Bug report

- Symptom: SOP Gate run 50228763150 on the new branch `staging` (commit `9018b7c`) failed in `frontend-gate`: "verify-greps: cannot find a merge base with 0000000000000000000000000000000000000000". The `main` run of the same commit passed.
- Root cause: a push that creates a branch sends `github.event.before` as 40 zeros. `sop-gate.yml:211` passes it as `--base`. `check:security` maps it to `HEAD^` (`scripts/check-security-quality.ts:302`); `verify-greps.ts` did not.
- Fix: map an all-zero `--base` to `HEAD^` in `verify-greps.ts`, the same rule as `check:security`.

## Tasks

| # | Change | Verification |
|---|---|---|
| T1 | Failing test, then the fix in `.agents/skills/frontend-verify/scripts/verify-greps.ts` | `bun test ./.agents/skills/frontend-verify/scripts/verify-greps.test.ts` (RED 28/1, GREEN 29/0) |
| T2 | Lesson L208 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` |

## Ledger

| Date | Who | Step | Result |
|---|---|---|---|
| 2026-12-18 | orchestrator | T1 RED, fix, GREEN | 29 pass; `test:scripts` 240 pass; `typecheck:scripts` exit 0 |
| 2026-12-18 | orchestrator | T2 | lessons: ok (202) |
