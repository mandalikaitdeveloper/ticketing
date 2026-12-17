# Plan: fix the DRP lesson citations and add the L174 guard

Date: 2026-12-17 · Branch: `docs/lesson-citations-guard` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Problem 1: the Ticketing and DRP lesson ids split at L159. Ticketing L159 and later are Ticketing's own lessons. Skills copied from DRP cite DRP lessons L170, L171, L172, and L176:
  - `.agents/skills/feature-discovery/SKILL.md:93` cites L170 for "read the code path before an option cites it". Ticketing L170 is a different lesson (draft PRs run no CI): a wrong pointer.
  - `.agents/skills/backend-testing/SKILL.md:75` (L171), `.agents/skills/orchestrator/references/transports.md:156` and `:308` (L172), `.agents/skills/backend-jobs/references/schedules.md:115` (L176): no lesson file in this repo.
- Fix 1: import the four DRP lessons with new Ticketing ids, keep their rule text, and point the citations at them:

| DRP id | Ticketing id | Rule | Citation |
|---|---|---|---|
| L170 | L175 | Read code before citing it | `feature-discovery/SKILL.md:93` |
| L176 | L176 | mock.module and shared singletons | `backend-jobs/references/schedules.md:115` (id unchanged) |
| L171 | L177 | Spawn env tests in apps/api | `backend-testing/SKILL.md:75` |
| L172 | L178 | Absolute Edit rules need `//` | `orchestrator/references/transports.md:156`, `:308` |

- Problem 2: lesson L174 (check the open PRs of the owning position) has no guard.
- Fix 2: add one step to `bug-fix` §4 "Trace the cause", and set the L174 Guard line.
- Non-goals: a renumber of existing Ticketing lessons; other skill text.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | lessons | `docs/lessons/L175-*.md` to `L178-*.md`, `docs/lessons/README.md`, the four citing skill files | lessons-learned | `bun run check:workflow`; `bun run test:scripts`; every `L17[0-8]` citation under `.agents/` points at a Ticketing lesson file with the same rule | – |
| T2 | docs | ARC | skill | `.agents/skills/bug-fix/SKILL.md`, `docs/lessons/L174-check-owner-open-prs.md` | lessons-learned | `bun run check:workflow`; `git diff --check` | T1 |
| T3 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0, `.agents/` changed); push, ready PR, `ci-ok` green | T2 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Setuju, 1 = Full execution")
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

Lessons: L175–L178 imported from DRP; L174 guard. Fold due: 18 active lessons (threshold 15), a separate `lessons-learned` → Fold job.
