# Plan: fold the 18 active lessons

Date: 2026-12-17 · Branch: `docs/lessons-fold-2026-12-17` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: `lessons.ts check` warns at 18 active lessons (threshold 15). Fold every active lesson into the owner file where the agent meets the mistake (`lessons-learned` → Fold).
- Fold table: approved by the user on 2026-12-17 in the conversation. L159–L170 and L173–L178 fold; none stays active. L174, L175, L177, and L178 already have their owner line; L176 gets a full line in `backend-testing`, and `schedules.md` keeps its line.
- Owner files: `.agents/skills/backend-testing/SKILL.md`, `.agents/skills/feature-plan/SKILL.md`, `.agents/skills/backend-dev-flow/references/dependencies.md`, `.agents/skills/backend-module/SKILL.md`, `docs/testing/ci.md`, `docs/ai-development-flow.md` §8.1, `.agents/skills/orchestrator/SKILL.md`, `.agents/skills/branch-finish/SKILL.md`, `.agents/skills/bug-fix/SKILL.md`, `.agents/skills/feature-discovery/SKILL.md`, `.agents/skills/orchestrator/references/transports.md`.
- Non-goals: other skill text; a rewrite of historical records.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | lessons | the owner files above, `docs/lessons/README.md`, 18 `git rm` of `docs/lessons/L1*.md` | lessons-learned | `lessons.ts check` ok with 0 active; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0); push, ready PR, `ci-ok` green | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (fold table answer: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN
- Review cap: 2
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — lessons and skill text only

Lessons: none — a fold job; no incident
