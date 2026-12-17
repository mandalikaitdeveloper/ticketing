# Plan: one CI gate job per side

Date: 2026-12-17 · Branch: `chore/ci-split-gate-per-side` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: the CI check name tells which side failed. Today one job, `sop-gate`, runs `bunx turbo run gate` for `apps/api`, `apps/web`, and `packages/shared`. A red `sop-gate` does not say which side failed. Example: since contract lock `e68cf73`, every run fails `sop-gate` on one web typecheck error (`apps/web/src/test/auth/session.fixture.ts` has no `role`). The user read this as a broken CI.
- Model: RUST-TURBO `.github/workflows/ci.yml` runs one job per side (`backend`, `frontend`). Ticketing keeps its own jobs (`changes`, `workflow`, `positions`, `SECURITY QUALITY`, `backend-integration`, `frontend-ui`, `backend-migration`, `ci-ok`).
- Expected result: `sop-gate` is replaced by three jobs:

| Job | Runs when | Steps |
|---|---|---|
| `backend-gate` | `api` | `bunx prisma generate` → `bunx turbo run gate --filter=@ticketing/api` (conventions, arch, typecheck) |
| `frontend-gate` | `gate` | `bunx prisma generate` → `bunx turbo run gate --filter=@ticketing/web` (conventions, arch, typecheck, `test:logic`) → frontend canonical greps |
| `shared-gate` | `gate` | `bunx turbo run gate --filter=@ticketing/shared` (conventions, typecheck, tests) → `check-parity.ts --strict` |

- `frontend-gate` runs on `gate`, not on `web`: the web typecheck reads the API route types (`@ticketing/api/client`), so an `apps/api` change can break it. `shared-gate` holds the BE↔FE parity check, because parity reads both apps.
- Keep the workflow name `SOP Gate` and the check name `ci-ok` (`POLICY.md` → Manual merge rule). `scripts/ci-changes.ts` keeps its four outputs; only the comments change.
- Cost: two more jobs per code PR (each job bills at least one minute, L065). Accepted for a clear check name.
- Non-goals: the fix of the web fixture (position `FE`, Kujangga); a change to `backend-integration`, `backend-migration`, `frontend-ui`, `positions`, or `SECURITY QUALITY`; a deploy job.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | ci | ARC | workflow | `.github/workflows/sop-gate.yml`, `scripts/__tests__/check-bun-version.test.ts` (setup-bun count 8 → 10), `scripts/ci-changes.ts` (comments only) | none | `bun run check:workflow`; `bun run test:scripts`; `bun run typecheck:scripts`; `git diff --check`; local `bunx turbo run gate --filter=<pkg>` per job: api and shared pass, web fails only on the known fixture error | – |
| T2 | ci | ARC | docs | `docs/testing/ci.md`, `POLICY.md`, `docs/conventions/check-conventions.md`, `docs/conventions/frontend-check-conventions.md`, `.agents/skills/backend-dev-flow/references/dependencies.md`, `.agents/skills/frontend-verify/SKILL.md`, `.agents/skills/frontend-dev-flow/references/setup.md`, `apps/api/src/test/preload.ts` (comment only) | none | `git grep -n "sop-gate"` outside history records names only the file `sop-gate.yml`; `bun run check:workflow` | T1 |
| T3 | ci | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family on the final commit (flow §2.0); push, ready PR; CI shows `backend-gate` and `shared-gate` green and `frontend-gate` red on the known fixture error | T2 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael; `.github/` and `scripts/` belong to ARC, `apps/api/**` to BE, both held by Mikael; docs/team.md → Path ownership)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only)
- Review cap: 2
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=Mikael (one comment line); FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | bb80232 → 691d945 | `bun run check:workflow`; `bun run test:scripts`; `bun run typecheck:scripts`; `git diff --check`; `bunx turbo run gate --filter=<pkg>` ×3; `check-parity.ts --strict` | 0; 0; 0; 0; api 0, shared 0, web 1; 0 | 227 pass; web fails only on `session.fixture.ts(4,3) TS2322` (known, FE) |
| T2 | T2 | claude:claude-opus-5-5 | 691d945 → 9df2276 | `git grep -n sop-gate` (no job-name hit outside records); `bun run check:workflow` | 1 (no match); 0 | ci.md, POLICY.md, 5 skill/convention files, L171 |
| review-DESIGN r1 | T1–T2 | codex:gpt-6-luna medium | 9df2276 | `codex exec -s read-only` | 0 | REVISE, F1 low; `docs/reviews/2026-12-17-ci-split-gate-per-side-design-r1.md` |
| fix r1 | T2 | claude:claude-opus-5-5 | 9df2276 → 7ef007b | `bun run check:workflow` | 0 | lesson renumbered L171 → L173 |
| review-DESIGN r2 | T1–T2 | codex:gpt-6-luna medium | 7ef007b | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-ci-split-gate-per-side-design-r2.md` |
| gates | T3 | claude:claude-opus-5-5 | 7ef007b | `check:positions`; `check-commit-msg.ts`; `check:security` | 0; 0; 0 | 0 error; subjects ok; PASS (0 security scope) |

## Record

QA report: n/a — CI configuration only, no endpoint, screen, or form

Lessons: L173 (one CI gate job per side). L171 and L172 are skipped: skills from the DRP foundation already cite them with no lesson file here (also L176, L197).
