# Plan: Drop the slice integration branch trigger from CI

Date: 2026-12-17 · Branch: `chore/ci-drop-slice-integration` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: the per-slice integration branches `feature/s<N>-integration` were deleted on 2026-12-17 (`git ls-remote --heads origin 'feature/s*-integration'` returns none). The CI trigger and its docs still name them.
- Expected result: `.github/workflows/sop-gate.yml` runs pull requests into `main` only. `docs/testing/ci.md` has no integration-branch section. BE, FE, and QA PRs target `main` directly.
- Non-goals: `docs/plans/2026-12-16-ci-integration-branches.md` (history); `docs/reviews/`, `docs/lessons/L*.md`, module-doc history facts, and the `scripts/check-positions.ts` logic (a separate change).

## Design

- `sop-gate.yml`: `on.pull_request.branches` becomes `[main]`; the header comment names only `main`.
- `docs/testing/ci.md`: remove the "Integration branches" section and each sentence that names an integration branch. Keep the L165 and L173 lines.
- `git grep` found no other live reference in skills, the flow, `POLICY.md`, or `docs/team.md`. Hits in `scripts/check-positions.ts` and its test are code logic, not docs; they stay and go to the report.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | ci | ARC | workflow + docs | `.github/workflows/sop-gate.yml`, `docs/testing/ci.md` | none | `bun -e` YAML parse prints `["main"]`; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | – |
| T2 | ci | ARC | hand-off | – | none (hand-off) | CODE review by codex, push, PR, `ci-ok` green; the orchestrator merges | T1 |

## Execution Context

- Plan approved: user via the orchestrator, 2026-12-17 (small jobs run in parallel; pre-release autonomy)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-sonnet-5-5
- Code reviewer: codex:gpt-6-luna, effort medium (read-only)
- Review cap: 5
- Finish: push + PR + CI check; the orchestrator merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-sonnet-5-5 | 578109d → 24c538d | YAML parse; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | 0; 0; 0; 0 | `["main"]`; 0 error; 227 pass, 0 fail |
| review-CODE r1 | T1 | codex:gpt-6-luna medium | 24c538d | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-ci-drop-slice-integration-r1.md` |

## Record

QA report: n/a — CI configuration and docs only, no endpoint, screen, or form

Lessons: none yet
