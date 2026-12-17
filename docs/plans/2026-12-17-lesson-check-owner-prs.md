# Plan: lesson on open PRs of the owning position

Date: 2026-12-17 · Branch: `docs/lesson-check-owner-prs` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: record the mistake of PR #123 as lesson L174. The fix of `apps/web/src/test/auth/session.fixture.ts` was made without a check of the open FE PRs. Kujangga's PRs #89, #103, #104, and #107 already fixed the same file with `deriveRole`.
- Expected result: `docs/lessons/L174-check-owner-open-prs.md` and its row in `docs/lessons/README.md`. L171, L172, and L176 are skipped: skills from the DRP foundation cite them with no lesson file here.
- Non-goals: a skill edit (fold later with `lessons-learned`); a change to the four FE PRs (a clean merge from `main` keeps `deriveRole`).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | lessons | `docs/lessons/L174-check-owner-open-prs.md`, `docs/lessons/README.md` | lessons-learned | `bun run check:workflow`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | push, ready PR, `ci-ok` green; the user approves the PR (reviewer `none`, flow §2.0, `POLICY.md` item 3) | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (answer "1 ya" to the proposed lesson)
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael; `docs/lessons/**` is `all`, docs/team.md → Path ownership)
- Code reviewer: none (flow §2.0: a `docs` job that touches only `docs/lessons/` and `docs/plans/`)
- Finish: push + ready PR + CI check + merge after the user's approval
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | bb42b22 → 48a1c6a | `bun run check:workflow`; `git diff --check` | 0; 0 | L174 file and index row |

## Record

QA report: n/a — lesson only

Lessons: L174
