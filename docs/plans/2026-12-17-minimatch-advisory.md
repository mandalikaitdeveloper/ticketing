# Plan: minimatch advisories GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4

Date: 2026-12-17 · Branch: `chore/minimatch-advisory` (flow §2.0) · Tier: Fast · Job: chore (dependency)
Modules: root `package.json` (`overrides`), tested only. No dependency change is kept.

## Design

- Problem: `bun audit` reports 2 moderate advisories for `minimatch@10.2.6` (output: `/tmp/par/minimatch/audit.txt`).
- GHSA-g3hv-75wg-m249 affects `>=7.0.0 <11.0.1`. GHSA-c859-jr93-m5j4 affects `>=7.4.0 <=11.0.7`. Only `minimatch` 11.0.8 or later closes both. The newest 10.x is 10.2.6, so no patched 10.x exists.
- Dependents (`bun why minimatch`, `/tmp/par/minimatch/why.txt`):

| Dependent | Locked | Range on minimatch | Newest version (npm) | Range in newest |
|---|---|---|---|---|
| `archunit` (dev, `apps/api` and `apps/web`, pinned `2.5.4`) | 2.5.4 | `^10.0.1` | 2.5.5 | `^10.0.1` |
| `@ts-morph/common` (through `ts-morph@28.0.0`, `~0.29.0`) | 0.29.0 | `^10.0.1` | 0.29.1 | `^11.0.1` |

- Option 1, patched 10.x: does not exist.
- Option 2, newer dependents: `@ts-morph/common@0.29.1` fits the `ts-morph` range and pulls `minimatch` 11. `archunit` has no release with a fixed range, so `archunit` keeps `minimatch@10.2.6` and the audit stays at 2.
- Lock evidence (`bun.lock`):
  - line 825: `"archunit": ["archunit@2.5.4", "", { "dependencies": { ... "minimatch": "^10.0.1", ... } }`
  - line 689: `"@ts-morph/common": ["@ts-morph/common@0.29.0", "", { "dependencies": { "minimatch": "^10.0.1", ... } }`
  - line 1189: `"minimatch": ["minimatch@10.2.6", "", { "dependencies": { "brace-expansion": "^5.0.8" } }`
- Option 3, root override `minimatch: 11.0.13`: tried on 2026-12-17 in this worktree. The trial output is not in git. To reproduce, start from a clean tree (`git status --short` prints nothing): add `"minimatch": "11.0.13"` to root `overrides`, run `bun install`, `bun audit`, then `bun run --cwd apps/api check:arch > /tmp/mm-api.txt 2>&1` and `bun run --cwd apps/web check:arch > /tmp/mm-web.txt 2>&1`. Read the captured files for `makeRe is not a function`. Revert with `git restore package.json bun.lock`, then `bun install --frozen-lockfile`. The call-site line is checkable in any install of `archunit@2.5.4` with `grep -n makeRe node_modules/.bun/archunit@2.5.4/node_modules/archunit/dist/src/common/regex-factory.js`. The test counts are observed values from that trial; the call-site line and the error text are the evidence that matters. Observed in the trial: `bun install` and `bun audit` exit 0 (no advisory); to record this, run each with `> /tmp/mm-install.txt 2>&1; echo $?`. The gates fail.
  - Call site: `node_modules/archunit/dist/src/common/regex-factory.js:116` (the package is under `node_modules/.bun/archunit@2.5.4/node_modules/archunit/`): `const ret = minimatch_1.minimatch.makeRe(pattern);`
  - `minimatch` 11 has no static `makeRe` on the `minimatch` function.
  - `apps/api` `check:arch`: `(fail) L3: *.controller.ts must not depend on route`, error `TypeError: minimatch_1.minimatch.makeRe is not a function. (In 'minimatch_1.minimatch.makeRe(pattern)', 'minimatch_1.minimatch.makeRe' is undefined)`. 6 tests pass, 9 fail, of 15.
  - `apps/web` `check:arch`: `FAIL  src/test/arch/layers.arch.test.ts > FL3: *.queries.ts must not depend on use.*.ts hooks`, error `TypeError: minimatch_1.minimatch.makeRe is not a function`. 3 of 10 tests fail.
- Decision: no safe option. Do not change the dependencies (L162). Override reverted; `package.json` and `bun.lock` are unchanged.

## Accepted risk

- Scope: dev tools only. Evidence:
  - Declaration: `archunit` (`2.5.4`) and `ts-morph` (`^28.0.0`) are in `devDependencies` of `apps/api/package.json` (lines 51, 54) and `apps/web/package.json` (lines 84, 86). `packages/shared/package.json` line 19 declares `ts-morph` in `devDependencies`.
  - Use in scripts: `archunit` runs through `check:arch` (`apps/api`: `bun test ... src/test/arch/`; `apps/web`: `vitest run ... src/test/arch/`). `ts-morph` runs through `check:conventions` (`bun scripts/check-conventions.ts` in `apps/api`, `apps/web`, `packages/shared`).
  - No product source imports them. Command: `grep -rEn "from ['\"](archunit|ts-morph)|require\(['\"](archunit|ts-morph)" apps/api/src apps/web/src packages/shared/src --exclude-dir=test`. Result: empty, exit 1. Matches exist only under `src/test/` and in `scripts/`.
  - Web build: `apps/web` `build` is `vite build` (`apps/web/vite.config.ts`: `tanstackStart` with `routesDirectory: 'app'`, so the entry is `src/app/` and what it imports). The grep shows `src/` imports neither package, so the bundle excludes them. The API runtime (`src/server.ts`) and the worker (`src/worker.ts`) are in the same `src/` scope of that grep.
- Reach (inference, not a proof): the advisory titles describe a glob pattern that amplifies work, and `minimatch.escape()` output that differs from its input. The patterns that `archunit` receives are string literals in `src/test/arch/*.test.ts` (for example `"src/features/**"`). Reviewers see them in the PR diff. The grep above finds no product source (outside `src/test/` and `scripts/`) that imports either tool. This bounds the claim to the searched imports and to the test and script use shown here. It is not a trace of every request path. Example patterns: `apps/web/src/test/arch/layers.arch.test.ts:36` passes `"src/features/**"` to `inFolder`, and line 37 passes `"*.queries.ts"` to `withName`. API example: `apps/api/src/test/arch/layers.arch.test.ts:10` passes `"*.schema.ts"` to `withName`. The call-site line and the trial results are observed values from 2026-12-17, labeled as such, with the commands above to reproduce them.
- Severity: moderate. Impact: CPU time in a local or CI run.
- Revisit when: `archunit` releases a version with `minimatch` `^11`. Unblock check, in order:
  1. Raise the `archunit` pin in `apps/api` and `apps/web`. Bump `ts-morph`/`@ts-morph/common` (0.29.1 or later) in the same job.
  2. Run `bun install` and `bun audit`. Expect no `minimatch` advisory.
  3. Run `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` and the same for `apps/web`. Both run `check:arch`.
  4. Run `bun run --cwd packages/shared gate`.
  5. Merge only when all four steps exit 0.
  A second option is a `bun patch` of `archunit` that uses the `makeRe` named export. That needs its own design.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | dependency | none kept | backend-dev-flow | evidence above; `git diff` of `package.json` and `bun.lock` is empty | – |

## Execution Context

- Plan approved: user, 2026-12-17. The user asked the orchestrator to run these small jobs in parallel. That message is the Plan stop approval (pre-release autonomy).
- Execution mode: 1
- Transport: inline
- Main executor: claude:sonnet (holder Mikael: SA, ARC, BE, FE, QA)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only). Records: `docs/reviews/2026-12-17-minimatch-advisory-r1.md`, `-r2.md`. Cap 5.
- Finish: push + ready PR + CI check; the orchestrator merges. Orchestrator ruling: accepted risk is the outcome.
- Team mode: team (`origin/main`)

## Ledger

| Stage | Task | Agent:model | Command | Exit | Evidence |
|---|---|---|---|---|---|
| baseline | T1 | claude:sonnet-5-5 | `bun audit` | 1 | 2 moderate, `minimatch@10.2.6` |
| T1 try | T1 | claude:sonnet-5-5 | override `minimatch` 11.0.13; `bun install`; `bun audit` | 0; 0 | audit clean |
| T1 try | T1 | claude:sonnet-5-5 | `apps/api` `gate` | 1 | `check:arch`: 9 of 15 fail, `makeRe is not a function` |
| T1 try | T1 | claude:sonnet-5-5 | `apps/web` `gate` | 1 | `check:arch`: 3 of 10 fail, same error |
| revert | T1 | claude:sonnet-5-5 | `git checkout package.json bun.lock` | 0 | no dependency diff |

## Record

Outcome: checkpoint. The two advisories stay as accepted risk (dev tools only).
Unblock: a new `archunit` release with `minimatch` `^11`, or a reviewed `bun patch` of `archunit`.
