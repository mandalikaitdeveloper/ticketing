# Plan: team mode and position holders

Date: 2026-12-16 · Branch: `docs/team-holders` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: Ticketing has three people, but `docs/team.md` still says `solo` with Mikael in every
  position.
- Expected result: `Mode: team`. SA: Mikael, Kujangga. ARC: Mikael. BE: Mikael. FE: Kujangga.
  QA: Ragel Listiyono. `bun run team:whoami` prints the positions of each git email after the
  merge to `main`.
- Non-goals: the plan `2026-12-16-rename-drp-to-ticketing` (its branch updates its own
  `Positions` line after this merge); a GitHub remote; CI login checks.

## Design

- Source of the identities: `ERP-FLAMBOYAN/docs/team.md` → Positions (user instruction
  2026-12-16). Kujangga: `kujanggumelar@gmail.com`, `77563399+kujangga@users.noreply.github.com`,
  login `kujangga`. Ragel Listiyono: `143491291+ragellistiyono@users.noreply.github.com`, login
  `ragellistiyono`. Mikael: `mikaeladityan.99@gmail.com`, login `mikaeladityan`.
- Change only `docs/team.md`: the `Mode:` line, the five Positions rows, and the holder notes under
  the table. No other file names a holder (`git grep -E "mikaeladityan|kujang|ragel"`).
- `team:whoami` reads `origin/main`, so the change takes effect only after the user merges and
  pushes `main` to `origin` (the local bare repo).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/team.md` | `module-documentation` | `bun scripts/check-positions.ts --base main --head HEAD` exits 0 (the `docs/team.md` guard, policy from `main`); `bun run test:scripts` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review (workflow docs) by codex `APPROVED`; end stop: the user merges `docs/team-holders` into `main` and pushes; then `bun run team:whoami` prints `ARC, BE, SA` for Mikael's email | T1 |

## Execution Context

- Plan approved: PENDING
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: PENDING
- Code reviewer: codex:gpt-6.2-astra (codex default), effort high (workflow-docs DESIGN review, flow §2.0)
- Review cap: 2
- Finish: stop before push
- Team mode: solo (current `origin/main`); this plan switches it to `team`
- Positions: SA=Mikael; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident
