# Plan: Mikael also holds QA

Date: 2026-12-17 · Branch: `docs/team-mikael-qa` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: Mikael holds `QA` too, next to `SA`, `ARC`, `BE`, and `FE` (user request 2026-12-17). Then Mikael can run the QA final review of a track that Mikael did not build, for example an `FE` track of Kujangga.
- Expected result: in `docs/team.md` → Positions, the `QA` row holds Ragel Listiyono and Mikael, and the holder notes say so. Ragel keeps `QA`.
- Limit: Review rules item 4 stays. A builder never reviews its own code. On a track that Mikael built, the QA final review goes to Ragel or to the agent reviewer of another model family. The next job, `bugfix/frm-audit-gaps` (audit items C1–C3), is such a track.
- Non-goals: the bugfix itself (it waits until this row is on `main`); other positions; a change of the review rules.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | team | `docs/team.md` (Positions table `QA` row, holder notes) | none | `bun run check:workflow`; `bun run check:positions -- --base <merge-base> --head HEAD`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0); push, ready PR; `ci-ok` green; after the merge, `bun run team:whoami` prints `SA, ARC, BE, FE, QA` | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Ya, setujui")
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
| T1 | T1 | claude:claude-opus-5-5 | caf786f → b3cb483 | `bun run check:workflow`; `bun run check:positions`; `git diff --check`; `parseTeam` of `scripts/team-config.ts` | 0; 0; 0; 0 | QA row: Ragel Listiyono, Mikael (2 emails, 2 logins); holder note with the Review rules item 4 limit |
| review-DESIGN r1 | T1 | codex:gpt-6-luna medium | b3cb483 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-team-mikael-qa-design-r1.md` |
| self-review ARC | T1 | claude:claude-opus-5-5 | b3cb483 → this commit | re-read the diff against the FE precedent (`2026-12-17-team-mikael-fe.md`) | 0 | Same row format as SA and FE; Ragel keeps QA |

## Record

QA report: n/a — team roster only, no endpoint, screen, or form

Lessons: none
