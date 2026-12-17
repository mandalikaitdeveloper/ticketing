# Plan: upgrade vite past GHSA-p4f5-76q4-ffq7

Date: 2026-12-17 · Branch: `chore/vite-advisory` (flow §2.0) · Tier: Fast · Job: chore (dependency)
Modules: `apps/web` (dependency pin only)

## Design

- Problem: `bun audit` reports 1 critical advisory and 2 moderate advisories (output: `/tmp/par/vite/audit-before.txt`).
- Critical: Vite dev server remote code execution, GHSA-p4f5-76q4-ffq7, range `>=8.3.0 <8.3.7`. The lock holds `vite@8.3.5`, used by `@ticketing/web` and by its plugins (`@tailwindcss/vite`, `@tanstack/*`, `@vitejs/plugin-react`, `vitest`).
- Moderate: `minimatch@10.2.6` through `archunit` and `ts-morph`, dev dependencies of `@ticketing/api` and `@ticketing/web` (`bun audit` prints the `@ticketing/api` path) (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). Both fixes need `minimatch` 11. That crosses a major version. L162 forbids an override across a major without a dependent check. This job does not change it.
- Pin style: `apps/web/package.json` pins `vite` with a caret (`^8.3.5`). Keep the caret and raise the floor to `^8.3.7`, the first fixed version. `@vitejs/plugin-react` (`6.2.1`) and `vitest` (`5.1.0`) stay as they are.
- Stop rule: if no patch inside 8.x works or the build breaks, stop with Outcome: checkpoint.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | dependency | `apps/web/package.json`, `bun.lock` | frontend-dev-flow | `bun audit` shows no critical; web `gate`, `test:ui`, `build` exit 0 | – |
| T2 | fe | FE | hand-off | – | branch-finish | `check:security`; CODE review by another model family; push, ready PR; `ci-ok` green | T1 |

## Execution Context

- Plan approved: user, 2026-12-17. The user asked the orchestrator to run these small jobs in parallel. That message is the Plan stop approval (pre-release autonomy).
- Execution mode: 1
- Transport: inline
- Main executor: claude:sonnet (FE holder Mikael)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5
- Finish: push + ready PR + CI check; the orchestrator merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=n/a; BE=n/a; FE=Mikael; QA=n/a

## Ledger

| Stage | Task | Agent:model | Command | Exit | Evidence |
|---|---|---|---|---|---|
| baseline | T1 | claude:sonnet-5-5 | `bun audit` | 1 | 1 critical (`vite@8.3.5`), 2 moderate (`minimatch@10.2.6`) |
| T1 | T1 | claude:sonnet-5-5 | `bun install` | 0 | `vite@8.4.4` (caret `^8.3.7` resolves to the newest 8.x); `rolldown` 1.2 → 1.5, `postcss` 8.5.35 |
| verify T1 | T1 | claude:sonnet-5-5 | web `gate`; `test:ui`; `build`; `bun audit` | 0; 0; 0; 1 | `test:ui` 167 pass; build ok; audit 0 critical, 2 moderate |

## Record

Change: `apps/web/package.json` `vite` `^8.3.5` → `^8.3.7`; `bun.lock` resolves `vite@8.4.4`, same major.
Result: GHSA-p4f5-76q4-ffq7 (critical) is closed. `bun audit` shows 2 moderate advisories.
Remaining: `minimatch@10.2.6` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) comes from `archunit` and `ts-morph`, dev tooling in `apps/api` and `apps/web`. The fix needs `minimatch` 11, a major bump. L162 requires a dependent range check first. A separate job owns it.
Security: dependency bump only; no source, route, token, redirect, or env change.
