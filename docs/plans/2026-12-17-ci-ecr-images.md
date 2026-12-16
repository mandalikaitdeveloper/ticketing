# Plan: CI service images from the ECR Public mirror

Date: 2026-12-17 · Branch: `chore/ci-ecr-images` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: `backend-integration` and `backend-migration` fail at "Initialize containers". Docker Hub refuses the runner pulls of `postgres:16` (`toomanyrequests: too many failed login attempts`, `unauthorized: incorrect username or password`), also after three re-runs of run 49898970166 (2026-12-17).
- Expected result: the three service images in `.github/workflows/sop-gate.yml` come from `public.ecr.aws/docker/library/` (the ECR Public mirror of the Docker official images), with the same tags `postgres:16` and `redis:7`.
- Non-goals: other workflow changes; Docker Hub credentials.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | ci | ARC | workflow | `.github/workflows/sop-gate.yml` | none | `bun run check:workflow`; `git diff --check`; CI of this PR: `backend-integration` and `backend-migration` pass "Initialize containers" | – |
| T2 | ci | ARC | hand-off | – | none (hand-off) | Push, PR, CODE review by codex, merge (user instruction 2026-12-17: merge everything in order) | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 ("kerjakan semuanya otomatis hingga selesai ... dan lanjut merge semuanya"); a CI fault blocks every BE merge
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (orchestrator session, ARC holder Mikael; `.github/` belongs to ARC, docs/team.md → Path ownership)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only)
- Review cap: 2
- Finish: push + PR + CI check + merge
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | a24855b → 1f5b459 | `bun run check:workflow`; `git diff --check` | 0; 0 | three image lines + one comment line per service block |
| review-CODE r1 | T1 | codex:gpt-6-luna medium | 1f5b459 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-ci-ecr-images-code-r1.md` |

## Record

QA report: n/a — CI configuration only, no endpoint, screen, or form

Lessons: candidate — Docker Hub can refuse anonymous runner pulls for a long time; use the ECR Public mirror for service images.
