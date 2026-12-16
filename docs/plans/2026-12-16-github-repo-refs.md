# Plan: GitHub repository references

Date: 2026-12-16 · Branch: `docs/github-repo-refs` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the repository moved to `mikaeladityan/ticketing` on GitHub (2026-12-16). Two files still name the DRP repository.
- Expected result: `POLICY.md` names the Ticketing repository and states the API answers checked on 2026-12-16. The orchestrator worktree example uses `../ticketing-<name>-be` and `../ticketing-<name>-fe`.
- Non-goals: history records that cite `drp-mwsh` as the origin of the copy (ADR 0011, module docs, plans, reviews, lessons). They stay as history.

## Design

- `POLICY.md:36-39` names `mandalikaitdeveloper/drp-mwsh` and says the protection API answers 404. For `mikaeladityan/ticketing` (private, GitHub Free), both the branch protection API and the rulesets API answer 403 "Upgrade to GitHub Pro or make this repository public to enable this feature." (`gh api`, 2026-12-16). `delete_branch_on_merge` is `false`. The manual merge rule stays the binding control.
- `.agents/skills/orchestrator/references/transports.md:16-17` uses the worktree path `../drp-mwsh-<name>-be` and `-fe`, a rename leftover. `start-feature` already uses `../ticketing-<short-name>`.
- `git grep drp-mwsh` finds these two places and history citations only. The module docs `docs/modules/auth/README.md:3,11`, `docs/modules/auth/api.md:68`, `docs/modules/auth/ui.md:5`, and `docs/modules/navigation.md:4` cite the DRP foundation plan and QA report "in `drp-mwsh`", where those records live. They stay unchanged (Non-goals).
- Merge after `bugfix/ci-merge-test`: before that fix, the `workflow` job of every PR is red.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `POLICY.md`, `.agents/skills/orchestrator/references/transports.md` | none (`docs/conventions/writing-standard.md`; docs-only checks of `docs/conventions/testing-policy.md`) | `bun run check:workflow`; `git diff --check origin/main..HEAD`; `git grep -n drp-mwsh -- POLICY.md .agents` prints nothing | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review (another model family) `APPROVED`. Rebase on `main` after the bugfix merge, push, open the PR, `ci-ok` green. Merge by the user | T1 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session), user choice at the Plan stop
- Code reviewer: codex:gpt-6-luna, effort low (user choice 2026-12-16; `POLICY.md` and `.agents/` need another model family, flow §2.0)
- Review cap: 2
- Finish: push + PR + CI check (user instruction 2026-12-16: "lanjut bugfix lalu PR docs")
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 23ee991 → T1 | `bun run check:workflow`; `git diff --check`; `git grep -n drp-mwsh -- POLICY.md .agents` | 0; 0; 1 (no match) | workflow-check 0 error; no whitespace error; no `drp-mwsh` left in `POLICY.md` or `.agents/` |
| review DESIGN r1 | – | codex:gpt-6-luna low | 7dfacbf | `codex exec -s read-only` | 0 | REVISE, 2 medium: F1 (API claims not verifiable: no network in the sandbox) accepted with host evidence; F2 (plan claim "only two places") accepted, plan sentence fixed: `docs/reviews/2026-12-16-github-repo-refs-design-r1.md` |
| review DESIGN r2 | – | codex:gpt-6-luna low | c4ddeba | `codex exec -s read-only` (delta `7dfacbf..c4ddeba`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-github-repo-refs-design-r2.md` |
| hand-off | T2 | claude:claude-opus-5-5 | c4ddeba | rebase on `main` after PR #1, push, PR | – | Waits for the bugfix merge: before it, the `workflow` job of every PR is red |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident in this job
