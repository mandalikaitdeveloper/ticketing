# Plan: Mikael also holds FE

Date: 2026-12-17 · Branch: `docs/team-mikael-fe` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: Mikael holds `FE` too, next to `SA`, `ARC`, and `BE` (user request 2026-12-17). Then Mikael can fix the web fixture that keeps `frontend-gate` red (`apps/web/src/test/auth/session.fixture.ts` has no `role` since contract lock `e68cf73`).
- Expected result: in `docs/team.md` → Positions, the `FE` row holds Mikael and Kujangga, and the holder notes say so. Kujangga keeps `FE`.
- Effect: on a track that Mikael builds, the human BE↔FE cross-review is gone; the agent reviewer of another model family is the CODE reviewer alone (`docs/team.md` → Review rules item 2).
- Non-goals: the fixture fix (a separate `bugfix/` branch after this row is on `main`); other positions.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | team | `docs/team.md` (Positions table `FE` row, holder notes) | none | `bun run check:workflow`; `bun run check:positions -- --base <merge-base> --head HEAD`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0); push, ready PR; `ci-ok` green; after the merge, `bun run team:whoami` prints `SA, ARC, BE, FE` | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael; `docs/team.md` belongs to ARC, docs/team.md → Path ownership)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN
- Review cap: 2
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 0ff5d71 → 4dcebe6 | `bun run check:workflow`; `bun run check:positions`; `git diff --check` | 0; 0; 0 | FE row: Mikael, Kujangga; holder note with the source of the row |
| review-DESIGN r1 | T1 | codex:gpt-6-luna medium | 4dcebe6 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; parser `scripts/team-config.ts` checked; `docs/reviews/2026-12-17-team-mikael-fe-design-r1.md` |

## Record

QA report: n/a — team roster only, no endpoint, screen, or form

Lessons: none
