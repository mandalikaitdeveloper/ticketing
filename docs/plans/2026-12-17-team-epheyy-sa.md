# Plan: Epheyy holds SA

Date: 2026-12-17 · Branch: `docs/team-epheyy-sa` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: Epheyy holds `SA` (user request 2026-12-17), next to Mikael and Kujangga.
- Identity: GitHub login `Epheyy` (id 157876986), a repo collaborator with `write`. Git email `157876986+Epheyy@users.noreply.github.com`, the address of `ERP-FLAMBOYAN/docs/team.md` (`SA` row). The login is written lower case, as `scripts/team-config.ts:79` lowercases it.
- Expected result: in `docs/team.md` → Positions, the `SA` row adds Epheyy, the email, and the login; the holder notes say Epheyy holds `SA` and uses the noreply address.
- Non-goals: other positions.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | team | `docs/team.md` (Positions `SA` row, holder notes) | none | `bun run check:workflow`; `bun run check:positions -- --base <merge-base> --head HEAD`; `scripts/team-config.ts` parses the row (one probe in `/tmp/`) | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0); push, ready PR; `ci-ok` green | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael; `docs/team.md` belongs to ARC)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN
- Review cap: 2
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — team roster only

Lessons: none
