# Plan: Ticketing delivery slices

Date: 2026-12-16 · Branch: `docs/ticketing-slices` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the service desk rows of `docs/prd/README.md` have no build order. The user split them into 12 slices with one GitHub milestone each (2026-12-16).
- Expected result: `docs/prd/README.md` → "Delivery slices" lists S1–S12 with the plan topic, the milestone link, the scope, the transitions, the dependencies, and the open decisions.
- Non-goals: discovery of any slice; module folders; issues (they come with each approved plan, `github-tracking`).

## Design

- Source: the SA slicing of 2026-12-16 (outside the repo), approved by the user ("Kita bagi langsung S1-S12 dan buat dengan milestone").
- Milestones #1–#12 exist on `mikaeladityan/ticketing`. Each title equals the plan topic, so `gh.ts milestone create` at plan approval returns the same number.
- Deviation, user decision 2026-12-16: `github-tracking` creates a milestone only at plan approval. The milestones exist before the plans; issues still wait for each approved plan.
- New open decision D1: Ticketing has no person table (`apps/api/prisma/schema.prisma:84`, `SsoSession`), so the assign dialog and the department settings have no list of people.
- D1 decided 2026-12-16 by the user: Ticketing keeps a local person table that each login updates. A person shows in lists only after the first login. No ERP change.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-sonnet-5-5 | 44f84b6 → (this commit) | `bun run check:workflow`; `git diff --check origin/main..HEAD`; `gh api repos/mikaeladityan/ticketing/milestones/<1..12>` | 0 | `workflow-check: 0 error`; no whitespace error; 12 milestone titles match the slice table |
| self-review SA | T1 | claude:claude-sonnet-5-5 | – | checklist | 0 | Section matches the 12 milestones; each slice has scope, depends, decisions; D1 decided and recorded; writing standard kept |
| hand-off | T2 | claude:claude-sonnet-5-5 | – | push, PR, `ci-ok`, merge by the user | – | T2 waits for push, PR, and green CI; the user merges |
| T1 | docs | SA | docs | `docs/prd/README.md` | none (`docs/conventions/writing-standard.md`; docs-only checks of `docs/conventions/testing-policy.md`) | `bun run check:workflow`; `git diff --check origin/main..HEAD`; each milestone link resolves (`gh api repos/mikaeladityan/ticketing/milestones/<n>`) | – |
| T2 | docs | SA | hand-off | – | none (hand-off) | Push, open the PR, `ci-ok` green. Merge by the user | T1 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-sonnet-5-5 (subagent), user choice at the Plan stop
- Code reviewer: none (docs job outside the flow §2.0 reviewer paths: only `docs/prd/README.md` and this plan change)
- Review cap: 2
- Finish: push + PR + CI check
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=n/a; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: none — no incident in this job
