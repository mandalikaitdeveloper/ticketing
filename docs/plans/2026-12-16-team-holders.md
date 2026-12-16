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
- `team:whoami` reads `origin/main`, so the change takes effect only after the merge. The merge
  needs a reviewed PR and `ci-ok` (`POLICY.md`), so it waits for a GitHub remote.
- Order (user decision 2026-12-16): this branch merges after `refactor/rename-drp-to-ticketing`.
- N1: The identity check runs `bun -e` with `parseTeam` and `positionsOf` / `positionsOfLogin`
  from `scripts/team-config.ts` on the working tree file. The base guard
  (`check-positions --base`) cannot prove it: a `solo` base skips the position check.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/team.md` | none (`docs/team.md` → Positions holder rules; docs-only checks of `docs/conventions/testing-policy.md`) | `bun run check:workflow`; `git diff --check main..HEAD`; links resolve; identity check (N1): `parseTeam` on the branch `docs/team.md` gives `team` mode, `SA, ARC, BE` for `mikaeladityan.99@gmail.com`, `SA, FE` for both Kujangga emails, `QA` for Ragel's email, and the same positions for the logins `mikaeladityan`, `kujangga`, `ragellistiyono` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review (workflow docs) by codex `APPROVED`. End stop before any push: the merge waits for a reviewed PR and `ci-ok` (`POLICY.md` → Manual merge rule), so it needs a GitHub remote. After the merge, `bun run team:whoami` prints `SA, ARC, BE` for Mikael's email | T1 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-opus-5-5 (this session), user choice at the Plan stop
- Code reviewer: codex:gpt-6.2-astra (codex default), effort high (workflow-docs DESIGN review, flow §2.0)
- Review cap: 2
- Finish: stop before push
- Team mode: solo (current `origin/main`); this plan switches it to `team`
- Positions: SA=Mikael; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | bdf5170 → 5c7eee4 | `check-positions --base main --head HEAD`; `test:scripts` | 0; 1 | Guard exit 0 (solo base skips the check). `test:scripts`: 225 pass, 1 fail (`frontend-test-partition` cannot load `vitest`: no `bun install` yet; environment). Replaced by the docs-only checks below |
| review DESIGN r1 | – | codex:gpt-6.2-astra high | 5c7eee4 | `codex exec -s read-only` | 0 | REVISE, 7 findings (1 high), all accepted: `docs/reviews/2026-12-16-team-holders-design-r1.md` |
| T1 fix | T1 | claude:claude-opus-5-5 | 5c7eee4 → afb2aa5 | `bun run check:workflow`; `git diff --check main..HEAD`; `parseTeam` identity check | 0; 0; 0 | workflow-check 0 error. Mode `team`; Mikael email and login → SA, ARC, BE; both Kujangga emails and login → SA, FE; Ragel email and login → QA |
| review DESIGN r2 | – | agy:gemini-4-neon-high high | 8e8203f | `agy --mode plan --sandbox` | 0 | APPROVED, 3 low findings: `docs/reviews/2026-12-16-team-holders-design-r2.md`. Two Codex attempts failed on quota (not rounds) |
| self-review ARC | – | claude:claude-opus-5-5 | 8e8203f | plan-mini checklist | 0 | Plan stop recorded; one product file changed (`docs/team.md`); identities match ERP; end stop before push; merge after `refactor/rename-drp-to-ticketing` and only through a reviewed PR with `ci-ok` |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident
