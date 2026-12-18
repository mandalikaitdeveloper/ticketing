# Plan mini: staging integration branch

Job type: `chore` (CI, scripts, agent docs) · Tier: Fast · Branch: `chore/staging-branch`
Reviewer: Codex CLI `gpt-6-luna`, effort medium (another model family; the change steers every later job).
Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a — QA report: n/a — no endpoint, screen, or form change.

## User decisions (2026-12-18)

1. Add a long-lived branch `staging` as the integration branch, as in ERP-FLAMBOYAN. This replaces the
   decision "trunk-based branching, `main` only" in `AGENTS.md`.
2. Work branches (`feature/`, `bugfix/`, `refactor/`, `chore/`, `docs/`) start from `staging` and open
   their PR into `staging`.
3. A release is a PR from `staging` into `main`, merged with a merge commit.
4. A `hotfix/` branch starts from `main` and opens its PR into `main`. After the merge, a PR from `main`
   into `staging` brings the fix back.
5. CI "SOP Gate" runs on every push to `main` or `staging` and every ready PR into either.
   No direct push to `staging`, as for `main`.
6. `docs/team.md` (mode and holders) is read from `origin/staging`. Before `staging` exists, the
   scripts fall back to `origin/main`.
7. After this PR merges into `main`, the orchestrator creates `staging` from `main` and sets the
   GitHub default branch to `staging`.

## Facts that limit the change

- The repository is private on the free GitHub plan. Branch protection and rulesets need GitHub Pro
  (API answers 403). The only guards are `POLICY.md` and `scripts/check-protected-branch.ts`.

## Tasks

| # | Owner | Change | Verification |
|---|---|---|---|
| T1 | ARC | `scripts/check-protected-branch.ts` and its test: `staging` is protected like `main`. | `bun test scripts/__tests__/check-protected-branch.test.ts` |
| T2 | ARC | `.github/workflows/sop-gate.yml`: triggers for `main` and `staging`; comments. `scripts/ci-changes.ts` if it names `main`. | `bun scripts/check-workflow.ts`; `bun test scripts` |
| T3 | ARC | Team config source: `scripts/team-config.ts`, `check-positions.ts`, `team-queue.ts` and tests read `origin/staging`, fall back to `origin/main`. | `bun test scripts`; `bun run team:whoami` |
| T4 | ARC | Base branch in verify scripts and skills: the PR base (`staging`; `main` for `hotfix/` and the release PR). | `bun test` of the touched skill scripts; typecheck of `scripts` |
| T5 | ARC | Docs: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `POLICY.md`, `docs/ai-development-flow.md` §2.0, `docs/testing/ci.md`, `docs/team.md`, skills, prompt files. | `bun scripts/check-workflow.ts`; review |

## Ledger

| Date | Who | Step | Result |
|---|---|---|---|
| 2026-12-18 | Claude Sonnet (worker) | T1 `a2c0b9e` | `check-protected-branch` refuses `staging` and `main`; test added |
| 2026-12-18 | Claude Sonnet (worker) | T4 `894de4d` | `scripts/branch-base.ts` is the one PR-base rule; verify scripts and `gh.ts` use it |
| 2026-12-18 | Claude Sonnet (worker) | T3 `13b292d` | Team policy from `origin/staging`, fallback `origin/main`; tests for both |
| 2026-12-18 | Claude Sonnet (worker) | T2 `e15c970` | SOP Gate triggers for `main` and `staging` |
| 2026-12-18 | Claude Sonnet (worker) | T5 `4df2187` | Docs and skills: flow §2.0.1 owns the model; others cite it |
| 2026-12-18 | Claude Sonnet (worker) | review r1 F1 | `prBaseBranch("main")` is `staging` (back-merge); tests for main, staging, hotfix, feature, fallback |
| 2026-12-18 | Claude Sonnet (worker) | review r1 F2 | `team-queue` holders come from `holderConfig(policyFromStaging())`; test added |
| 2026-12-18 | Claude Sonnet (worker) | review r1 F3 | Long `positions` row in `docs/testing/ci.md` and a `branch-finish` sentence split |
