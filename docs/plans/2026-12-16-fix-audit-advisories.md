# Plan: fix the bun audit advisories

Date: 2026-12-16 · Branch: `chore/fix-audit-advisories` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: `bun audit` reports 9 advisories (1 critical, 4 high, 4 moderate) in `cross-spawn`,
  `effect`, `minimatch`, `semver`, and `ws`. They come from the DRP foundation copy
  (`docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md` → finding 1).
- Expected result: `bun audit` prints no advisory. All gates and test suites stay green.
- Non-goals: other version bumps, a Prisma or BullMQ major version, a code change.

## Design

- Base: `refactor/rename-drp-to-ticketing` at `ffe3864`, not `main`. A `main` base keeps the
  `@drp/*` workspace names in `bun.lock`, so the two branches conflict. Merge order: the rename
  branch, then `docs/team-holders`, then this branch (rebase on `main` first).
- N1, in range (`bun audit fix`): `cross-spawn` 7.0.6 → 7.1.x (`foreground-child` `^7.0.6`),
  `ws` 8.21.3 → 8.23.x (`@tanstack/devtools-event-bus` `^8.18.3`), `semver` 6.3.1 → 6.3.2
  (`@babel/core` `^6.3.1`).
- N2, root `overrides`: `effect` 3.22.6 (`@prisma/config` 7.10.1 pins `3.20.0`; no Prisma 7
  release fixes it) and `minimatch` 11.0.13 (`archunit` and `@ts-morph/common` ask `^10`; no
  10.x fix exists). Both cross no major used at run time: `effect` stays 3.x, and `minimatch`
  serves only dev tools (archunit, ts-morph) [Likely].
- N3, `bullmq` 6.6.1 → 6.7.15 in `apps/api/package.json`: 6.6.1 pins `semver` `7.8.5`, 6.7.15
  pins `7.8.6`. A root override cannot fix it: `@babel/core` needs `semver` 6.x.
- Worktree environment (flow §6.4): the QA session uses `ticketing_test` and `REDIS_DB=1`. This
  worktree uses its own databases `ticketing_chore_audit` and `ticketing_chore_audit_test`
  (`createdb` asks), `REDIS_DB=3` (dev) and `REDIS_DB=4` (test) on `127.0.0.1:6390`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | tooling | `package.json` (`overrides`), `bun.lock` | `backend-verify`, `frontend-verify` | `bun audit` lists only `semver@7.8.5` (bullmq); `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`; `bun run --cwd apps/web gate`; `bun run --cwd packages/shared gate`; `bun run test:scripts` | – |
| T2 | be | BE | jobs | `apps/api/package.json`, `bun.lock` | `backend-jobs`, `backend-verify` | `bun audit` prints 0 advisories; `bun run --cwd apps/api test` (serial, own test database and `REDIS_DB=4`) | T1 |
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

## Record

Fast: the verify output goes here.

QA report: n/a — dependency change, no endpoint, screen, or form

Lessons: PENDING
