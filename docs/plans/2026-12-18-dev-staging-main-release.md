# Plan mini: dev, staging, main release model

Job type: `chore` (CI, scripts, agent docs, deploy) · Tier: Fast · Branch: `chore/dev-staging-main-release` (from `dev`, PR into `dev`)
Reviewer: Codex CLI `gpt-6-luna`, effort medium (another model family; the change steers every later job).
Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a — QA report: n/a — no endpoint, screen, or form change.
Replaces the model of `docs/plans/2026-12-18-staging-branch.md` (same day).

## User decisions (2026-12-18)

1. Three long-lived branches: `dev`, `staging`, `main`.
2. `dev` is the full source: code, docs, skills, tests, review records. Every work branch, `hotfix/` included, starts from `dev` and opens its PR into `dev`. `dev` is the GitHub default branch (done by the orchestrator).
3. `staging` is a clean copy of `dev` for the test server. It holds only the files that build and run the app. CI creates it after each green push to `dev`. Nobody edits it or opens a PR into it.
4. `main` is production. A manual workflow ("Promote to production") copies the tree of a tested `staging` commit to `main`, unchanged. Nobody edits it or opens a PR into it.
5. The servers pull with git and run `deploy.sh` from any folder (no `cd`). `deploy.sh` restarts the app with PM2 (`pm2 reload`).
6. Review records and plans stay on `dev`. Back-merges end: nothing flows from `staging` or `main` to `dev`.

## Facts that limit the change

- The repository is private on the free GitHub plan. Branch protection and rulesets need GitHub Pro. The guards are `POLICY.md`, `scripts/check-protected-branch.ts`, and the rule that only the promote workflows write `staging` and `main`.
- `staging` and `main` hold no `scripts/`, `.agents/`, or tests, so SOP Gate cannot run on them. SOP Gate runs on `dev` and on PRs into `dev`. The promote workflow builds the clean tree before it pushes.

## Tasks

| # | Owner | Change | Verification |
|---|---|---|---|
| T1 | ARC | Release manifest and builder: one allowlist of runtime paths, tests excluded; a script that writes the clean tree; tests. | `bun test` of the new script; build of the clean tree in a temp folder: `bun install --frozen-lockfile` and `bun run build` pass |
| T2 | ARC | `.github/workflows/promote.yml`: after a green SOP Gate push on `dev`, build the clean tree and commit it on `staging`; a manual job copies a `staging` commit tree to `main`. | `bun scripts/check-workflow.ts`; workflow lint if present; dry run of the commit logic in a test |
| T3 | ARC | `deploy.sh` and `ecosystem.config.cjs` (PM2: api, worker, web) in the clean tree. | `bash -n deploy.sh`; a dry-run flag that prints the steps |
| T4 | ARC | Branch base and guards: `scripts/branch-base.ts` (every PR base = `dev`), `check-protected-branch.ts` (no direct push to `dev`, `staging`, `main`), team policy from `origin/dev`, release state in `team-queue.ts`, SOP Gate triggers for `dev` only; tests. | `bun run test:scripts`; `bun run typecheck:scripts` |
| T5 | ARC | Docs: `docs/ai-development-flow.md` §2.0.1 owns the model; `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `POLICY.md`, testing docs, `docs/team.md`, skills, prompt files cite it. A short `docs/deploy.md` for the server setup. | `bun scripts/check-workflow.ts`; review |

## Ledger

| Date | Who | Step | Result |
|---|---|---|---|
| 2026-12-18 | Claude Sonnet (worker) | T1 manifest and builder | `scripts/release-manifest.ts`, `release-tree.ts`; 546 runtime files, 1.9 MB; `bun install --frozen-lockfile` and `bun run build` pass in `/tmp/release-proof/tree`; web starts from `.output/server/index.mjs` (HTTP 200) |
| 2026-12-18 | Claude Sonnet (worker) | T3 deploy | `deploy.sh` (`--dry-run`, `--branch`, `--force`), `ecosystem.config.cjs`; `.gitignore` no longer hides it; tests in `scripts/__tests__/deploy.test.ts` |
| 2026-12-18 | Claude Sonnet (worker) | T2 promote | `scripts/release-promote.ts` and `.github/workflows/promote.yml`; tests use a temporary bare remote (linear parent, skip on same tree, stale run, Source lines, rollback) |
| 2026-12-18 | Claude Sonnet (worker) | T4 guards | `branch-base.ts` (dev), `check-protected-branch.ts` (dev, staging, main), `policyFromDev`, `releasedDevSha`, SOP Gate triggers for `dev` only |
| 2026-12-18 | Claude Sonnet (worker) | T5 docs | Flow §2.0.1 rewritten; AGENTS, CLAUDE, GEMINI, POLICY, ci.md, team.md, prd, skills, `docs/deploy.md` |
