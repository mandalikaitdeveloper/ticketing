# Plan: fix the bun audit advisories

Date: 2026-12-16 · Branch: `chore/fix-audit-advisories` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: `bun audit` reports 9 advisories (1 critical, 4 high, 4 moderate) in `cross-spawn`,
  `effect`, `minimatch`, `semver`, and `ws`. They come from the DRP foundation copy
  (`docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md` → finding 1).
- Expected result: `bun audit` prints only the `minimatch` residual (N2a). All gates and test
  suites stay green.
- Non-goals: other version bumps, a Prisma or BullMQ major version, a code change.

## Design

- Base: `refactor/rename-drp-to-ticketing` at `ffe3864` (rebased on its QA tip `1a0223d`), not `main`. A `main` base keeps the
  `@drp/*` workspace names in `bun.lock`, so the two branches conflict. Merge order: the rename
  branch, then `docs/team-holders`, then this branch (rebase on `main` first).
- N1, in range (`bun audit fix`): `cross-spawn` 7.0.6 → 7.1.x (`foreground-child` `^7.0.6`),
  `ws` 8.21.3 → 8.23.x (`@tanstack/devtools-event-bus` `^8.18.3`), `semver` 6.3.1 → 6.3.2
  (`@babel/core` `^6.3.1`).
- N2, root `overrides`: `effect` 3.22.6 (`@prisma/config` 7.10.1 pins `3.20.0`; no Prisma 7
  release fixes it). `effect` stays 3.x.
- N2a, residual (changed during T1): `minimatch` stays 10.2.6 with 2 moderate advisories. An
  override to 11.0.13 broke `check:arch`: archunit 2.5.4 calls `minimatch.makeRe`, which 11.x does
  not export. archunit 2.5.5 (newest) still asks `^10`, and no 10.x fix exists. Only dev tools use
  it (archunit, ts-morph), with glob patterns from our own code. Remove it when archunit supports 11.
- N3, `bullmq` 6.6.1 → 6.7.15 in `apps/api/package.json`: 6.6.1 pins `semver` `7.8.5`, 6.7.15
  pins `7.8.6`. A root override cannot fix it: `@babel/core` needs `semver` 6.x.
- Worktree environment (flow §6.4): the QA session uses `ticketing_test` and `REDIS_DB=1`. This
  worktree uses its own databases `ticketing_chore_audit` and `ticketing_chore_audit_test`
  (`createdb` asks), `REDIS_DB=3` (dev) and `REDIS_DB=4` (test) on `127.0.0.1:6390`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | tooling | `package.json` (`overrides`), `bun.lock` | `backend-verify`, `frontend-verify` | `bun audit` lists only `minimatch@10.2.6` (N2a) and `semver@7.8.5` (bullmq); `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`; `bun run --cwd apps/web gate`; `bun run --cwd packages/shared gate`; `bun run test:scripts` | – |
| T2 | be | BE | jobs | `apps/api/package.json`, `bun.lock` | `backend-jobs`, `backend-verify` | `bun audit` lists only `minimatch@10.2.6` (N2a); `bun run --cwd apps/api test` (serial, own test database and `REDIS_DB=4`) | T1 |
| T3 | be | BE | hand-off | – | none (hand-off) | Fresh verify on the final commit: `check:bun`, the three gates, the API, web logic, web UI, shared, and scripts tests, `bun run --cwd apps/web build`, `check:parity --strict`, `check:security`, `bun audit`. Stop before push. Merge after the rename branch and `docs/team-holders` | T2 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session), user choice at the Plan stop
- Code reviewer: none (chore job outside the flow §2.0 reviewer paths: only `package.json` and `bun.lock` change)
- Review cap: 2
- Finish: stop before push
- Team mode: solo (current `origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=Mikael; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| baseline | – | claude:claude-opus-5-5 | 2eb08aa | `bun run --cwd apps/api test` | 0 | 451 pass, 0 fail on `ticketing_chore_audit_test`, `REDIS_DB=4` |
| T1 | T1 | claude:claude-opus-5-5 | 2eb08aa → T1 | `bun audit fix`; `bun audit`; the api, web, shared gates; `test:scripts` | 0; 1; 0; 0; 0; 0 | `cross-spawn` 7.1.1, `ws` 8.23.0, `semver` 6.3.2, `effect` 3.22.6. Audit: 3 moderate left (`minimatch` 10.2.6 ×2, N2a; `semver` 7.8.5, T2). The `minimatch` 11.0.13 override failed `check:arch` (`makeRe is not a function`) and was removed. Web gate first failed on `apps/api` source types: a fresh worktree has no `apps/api/dist/rpc.d.ts`; green after `turbo run typecheck` built it (`frontend-verify` runs turbo for this). Web 253 + 10, shared 76, scripts 227 pass |
| T2 | T2 | claude:claude-opus-5-5 | fb4b2d0 → T2 | `bun audit`; `bun run --cwd apps/api test`; api gate; `bun src/worker.ts` (12 s, `REDIS_DB=3`) | 1; 0; 0; 0 | `bullmq` 6.7.15 brings `semver` 7.8.6, `cron-parser` 5.10.7, `msgpackr` 2.1.4. Audit: only `minimatch` 10.2.6 ×2 (N2a). API 451 pass, 0 fail. Worker registered `activity-log-cleanup` and `session-cleanup` with their schedulers under `ticketing:*`, then shut down clean. The `msgpackr-extract` postinstall stays blocked as before (optional native addon; prebuilt `@msgpackr-extract/*` packages load) |
| T3 | T3 | claude:claude-opus-5-5 | 6b71b7d | `check:bun`; `turbo run typecheck --force`; api, web, shared gates; api test; web `test:ui`; `test:scripts`; `typecheck:scripts`; web build; `check-parity --strict`; `check:security --base ffe3864`; `bun audit` | 0 ×12; 1 | Typecheck 4/4; API 451, web logic 253 + arch 10, web UI 161, shared 76, scripts 227 pass, 0 fail; parity 0 error; `security-quality: PASS (4 changed files, 0 security scope(s))`; audit: `minimatch@10.2.6` ×2 moderate only (N2a) |
| self-review BE | – | claude:claude-opus-5-5 | 6b71b7d | plan-mini checklist | 0 | Only `package.json`, `apps/api/package.json`, `bun.lock`, the plan, and L162 change; no source change; Redis indexes 3 and 4 were empty before use (`dbsize` 0 except the worker's own 14 `ticketing:*` keys in index 3) |
| hand-off | – | claude:claude-opus-5-5 | 6b71b7d | – | – | End stop before push. Merge order: `refactor/rename-drp-to-ticketing`, `docs/team-holders`, then this branch after a rebase on `main` |
| rebase | – | claude:claude-opus-5-5 | d4dfd06 | `git rebase refactor/rename-drp-to-ticketing` (`ffe3864` → `1a0223d`, the QA tip; then `84e3f11`, docs only); `bun install --frozen-lockfile`; web `test:ui`; `lessons.ts check`; `check:security --base 1a0223d`; `bun audit` | 0; 0; 0; 0; 0; 1 | No conflict. Web UI 167 pass (the 6 QA page tests included); `security-quality: PASS (6 changed files, 0 security scope(s))`; audit: `minimatch` ×2 moderate only (N2a) |

## Record

Fast: verify output in ledger row T3. Residual: `minimatch` 10.2.6 (N2a), 2 moderate advisories.

QA report: n/a — dependency change, no endpoint, screen, or form

Lessons: L162. Repeated without a new lesson: L024 (web typecheck in a new worktree needs `apps/api/dist`) and L105 (`dbsize` before a `REDIS_DB` index); `lessons.ts find` was not run before T1. Follow-up for both: a `start-feature` step 2B line, on a `docs/` branch with a cross-family review
