# Plan: records of the backend waves (lessons, ADR 0014 amendment)

Date: 2026-12-17 · Branch: `docs/ticketing-be-records` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the overnight BE run (waves W1 to W5, merged 2026-12-17) left incidents without a lesson, and ADR 0014 names `Bun.S3Client.presign()` although the code uses the AWS SDK presigner.
- Expected result: lessons L165 to L170 with evidence; an amendment section in ADR 0014.
- Non-goals: the per-slice ARC records tasks (plan ledgers, module-doc deltas, Postman, issue ticks, PRD status); they stay with each plan's records task. The fold of L002 (review slice size) into `.agents/` needs its own reviewed change.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/lessons/L165-*` to `L170-*`, `docs/lessons/README.md`, `docs/architecture/0014-attachment-storage-and-delivery.md` | `lessons-learned` | `lessons.ts check`; `bun run check:workflow`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | Push, PR, `ci-ok`, merge (user instruction 2026-12-17) | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 ("kerjakan semuanya otomatis hingga selesai ... dan lanjut merge semuanya")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (orchestrator session, ARC holder Mikael)
- Code reviewer: none (docs job outside the flow §2.0 reviewer paths: `docs/lessons/`, `docs/architecture/`, this plan)
- Review cap: 2
- Finish: push + PR + CI check + merge
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 2afee16 | `lessons.ts check`; `bun run check:workflow`; `git diff --check` | 0; 0; 0 | 6 lessons, 0 errors (warning L124 existed before); ADR amendment section appended |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form

Lessons: L165, L166, L167, L168, L169, L170
