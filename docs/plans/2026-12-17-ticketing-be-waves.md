# Plan: Ticketing backend build waves

Date: 2026-12-17 · Branch: `docs/ticketing-be-waves` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: `docs/prd/README.md` → Delivery slices has no build order for the `be` tracks. The `Depends` column names the V1 release for S8, S9, S11, and S12.
- Expected result: decision D11 and the section "Build order" (waves W1 to W6) in `docs/prd/README.md`. The `Depends` column lists code dependencies. The module docs that cite the V1 release as the build gate cite the wave.
- Non-goals: a release branch or feature flags; the `fe` order; any plan of S1 to S12 (approved records stay as they are).

## Design

- Source: user decisions of 2026-12-17 in the orchestrator session: "Gelombang" (W1 S1 → W2 S2 → W3 S3 ∥ S5 → W4 S6 ∥ S8 → W5 S7 ∥ S9 ∥ S11 ∥ S12 → W6 S10), then "Tetap urutan awal" after the orchestrator showed that S8, S9, S11, and S12 then build before the V1 release.
- Consequence, recorded in D11: the repo has only `main`, so a V1 deploy after S7 holds the W4 and W5 slices that merged before it. The V1 regression must cover them.
- Module docs changed (one sentence each): `docs/modules/holiday/README.md`, `docs/modules/notification/README.md`, `flow.md`, `ui.md`, `docs/modules/it-calendar/README.md`, `docs/modules/ticket/dashboard/README.md`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | SA | docs | `docs/prd/README.md`, the six module doc files above | none (`docs/conventions/writing-standard.md`; docs-only checks of `docs/conventions/testing-policy.md`) | `bun run check:workflow`; `git diff --check origin/main..HEAD`; `grep -rn 'V1 release' docs/modules docs/prd` shows only the release sentences and the it-calendar history line | – |
| T2 | docs | SA | hand-off | – | none (hand-off) | Push, open the PR, `ci-ok` green. Merge by the user | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 ("iya, kerjakan PR docs urutan gelombang"; wave content approved in the same session)
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (orchestrator session)
- Code reviewer: none (docs job outside the flow §2.0 reviewer paths: only `docs/prd/`, `docs/modules/`, and this plan change)
- Review cap: 2
- Finish: push + PR + CI check
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=n/a; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 69203aa → e283b80 | `bun run check:workflow`; `git diff --check`; `grep -rn 'V1 release' docs/modules docs/prd` | 0; 0; 0 | `workflow-check: 0 error`; no whitespace error; one hit left, the it-calendar history line ("said … before D11") |
| self-review SA | T1 | claude:claude-opus-5-5 | e283b80 | checklist | 0 | D11 matches the two user answers; the wave table matches the `Depends` column; each changed module sentence keeps its conclusion; writing standard kept |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident in this job
