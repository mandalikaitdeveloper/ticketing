# Plan: role-wording-sweep

Date: 2026-12-18 · Branch: `docs/role-wording-sweep` (flow §2.0) · Tier: Fast · Job: docs
Modules: every folder of `docs/modules/` except `navigation.md` (FE track)

## Brief

- Goal: the module docs use the per-action keys of [rbac](../modules/rbac/README.md) (BR1 to BR14, [ADR 0023](../architecture/0023-per-action-permission-keys.md)). Ticketing has no role.
- Source: [2026-12-17-sa-decisions-rbac-rows](2026-12-17-sa-decisions-rbac-rows.md) → "For other positions" (`SA` sweep and four `ARC` rows).
- Expected result: a grep for `\brole\b` in `docs/modules` shows only the kept kinds. The ten notes ("read "role" as "the keys that the person holds"") and the older note of `department/README.md` are gone.
- Non-goals: no code, no test, no build. No edit of the rows of other tracks: notification README BR5, BR8, AC42, AC43 and `notification/flow.md` (BE, D1); dashboard README AC27 (BE); rbac README BR12 and AC24, `rbac/ui.md` Menu Dashboard row, `department/ui.md` Dashboard menu row, `navigation.md` (FE, D4).

## Design

Kept wording:

1. "Jabatan preset" names (Requester, IT Staff, IT Admin as preset names).
2. History records that describe the removed model as history.
3. The statements "Ticketing has no role".

Rewritten wording: a rule, a guard, an actor, or a matrix cell that names a role now names the full registry keys in backticks, as `packages/shared/src/rbac/permissions.ts` defines them (for example `ticketing:ticket:read-own`).

ARC rows:

- `category/flow.md`: four rows with "derived role IT Admin".
- `department/api.md`: the person item lists `role`; the code returns none.
- `SOP decisions` rows of department, holiday, it-calendar, notification, and summary.
- `rbac/ui.md`: `/ticket/assignments` becomes `/ticket/assignment` (the code, `home-page.ts`, and `assignment/ui.md` use it).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | SA, ARC | module docs | `rbac/*`, `department/*`, `holiday/*`, `category/*`, `auth/*`, `it-calendar/*`, `notification/*` (rows not owned by BE), `modules/README.md` | `module-documentation` | `grep -rniw role docs/modules`: only kept kinds; links and table columns; `bun run check:workflow`; `bun run check:positions` | – |
| T2 | docs | SA, ARC | module docs | `ticket/*` (README, api, flow, ui), `ticket/assignment`, `dashboard`, `work`, `reply`, `summary`, `automation` | `module-documentation` | As T1 | – |

## Execution Context

- Plan approved: user, 2026-12-17, in the orchestrator session (follow-up of PR #159; pre-release autonomy). Plan stop satisfied.
- Execution mode: 1 (Full execution)
- Transport: inline, with parallel forks that write files only (L196); the owner commits
- Main executor: claude:claude-sonnet-5-5
- Code reviewer: codex gpt-6-luna at effort medium, slices of at most 10 files, cap 5 rounds. A docs change to module docs needs no other-family reviewer by flow §2.0; the review runs on the follow-up instruction
- Finish: push + PR (no merge)
- Team mode: team. Holder of SA, ARC, BE, FE, QA: Mikael
- Positions: SA=Mikael; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| EXECUTE | T1, T2 | claude:claude-sonnet-5-5 (6 forks) | `6bf9409` → `a53ddc0` | edits by group; owner commit | – | 42 files |
| VERIFY | all | claude | same | `bun run check:workflow` | 0 | pass |
| VERIFY | all | claude | same | script `/tmp/role-sweep/check.ts` (relative links, table columns) | 0 | 2 reported links are quoted text for `ticket/api.md` rows, already on `main` |
| REVIEW | all | codex:gpt-6-luna | `a53ddc0` | 6 slices, effort medium | – | r1: 3 BLOCKED, 3 PASS; all findings fixed. See `docs/reviews/2026-12-18-role-wording-sweep-r1.md` |

## Record

QA report: n/a — docs only

Lessons: none — the review findings are wording slips of one step each, and rbac ASSUMPTION A5 already names the sweep
