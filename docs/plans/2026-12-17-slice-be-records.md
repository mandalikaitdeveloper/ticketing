# Plan: records of the merged BE tracks of S1 to S12

Date: 2026-12-17 · Branch: `docs/slice-be-records` (flow §2.0) · Tier: Fast · Job: docs (ARC records)
Modules: `-`

## Brief

- Goal: every BE track of S1 to S12 (S4 removed) is merged on main, but `docs/prd/README.md` still lists `BE, FE` as `Next` for 9 rows. `bun run team:queue --mine` shows 11 BE items that are done.
- Expected result: each slice row keeps `contract-locked` and names `FE` as `Next`. Each slice plan has one ledger row for the BE hand-off with the merge commit and the PR number.
- Non-goals: `built` status (the FE tracks are not merged). Module docs `implemented`. QA rows. The `rbac` row and the foundation rows. Other plan text.

## Design

- Status stays `contract-locked`: `built` needs every track PR merged (`docs/prd/README.md` → Status values). The FE PRs #89, #103, #104, and #107 are open drafts.
- `Next` changes from `BE, FE` to `FE` in the 11 slice rows with an open FE track. S3 and S10 already name `FE`.
- Merge commits come from `gh pr view <n> --json mergeCommit`: S1 #106, S2 #108, S3 #110, S5 #109, S6 #112, S7 #113, S8 #111, S9 #116, S10 #120, S11 #117, S12 #114.
- One ledger row per plan, appended after the last row of `## Ledger`. A scratch script in `/tmp/par/records/` does the insert; it is not part of the product.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | records | `docs/prd/README.md`, `docs/plans/2026-12-16-*.md` (11 plans, one ledger row each) | `module-documentation` | `bun run team:queue --mine` shows no BE item for S1 to S12; `bun run check:workflow` | – |

## Execution Context

- Plan approved: user, 2026-12-17 (the orchestrator message that runs these small jobs in parallel; pre-release autonomy)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-sonnet-5-5
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + PR + CI check; the orchestrator merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-sonnet-5-5 | 578109d → df98e63 | `gh pr view` for 11 PRs; scratch insert script; `bun run team:queue --mine`; `bun run check:workflow` | 0; 0; 0; 0 | PRD `Next` set to `FE` in 11 rows; 11 plan ledger rows added; BE queue 0 waiting; workflow-check 0 error |
| self-review ARC | T1 | claude:claude-sonnet-5-5 | df98e63 | diff read against the Brief | 0 | pass: status unchanged, no `built`, no module doc or QA row touched |
| review CODE r1 | T1 | codex:gpt-6-luna medium | df98e63 | `codex exec -s read-only` | 0 | REVISE, 1 medium rejected with evidence (Status column unchanged); `docs/reviews/2026-12-17-slice-be-records-r1.md` |
| review CODE r2 | T1 | codex:gpt-6-luna medium | df98e63 | `codex exec -s read-only` | 0 | APPROVED, no findings; `docs/reviews/2026-12-17-slice-be-records-r2.md` |

## Record

QA report: n/a — docs-only records, no endpoint, screen, or form

Lessons: none
