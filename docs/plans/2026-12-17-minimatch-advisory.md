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
- Option 3, root override `minimatch: 11.0.13`: tried. `bun install` and `bun audit` exit 0 (no advisory). The gates fail. `archunit@2.5.4` calls `minimatch.makeRe(...)` (`regex-factory.js:116`). `minimatch` 11 has no static `makeRe` on the `minimatch` function. Result: `TypeError: minimatch_1.minimatch.makeRe is not a function`. `apps/api` `check:arch` runs 15 tests: 6 pass, 9 fail. `apps/web` `check:arch` has 3 of 10 tests failing.
- Decision: no safe option. Do not change the dependencies (L162). Override reverted; `package.json` and `bun.lock` are unchanged.

## Accepted risk

- Scope: dev tools only (`archunit` for arch tests, `ts-morph` for the convention checks). Neither is in the API runtime, the worker, or the web bundle.
- Reach: the advisories need an attacker to control a glob pattern or to call `minimatch.escape()`. Both tools read patterns from repo test files that reviewers see. No runtime path, no user input.
- Severity: moderate. Impact: CPU time in a local or CI run.
- Revisit when: `archunit` releases a version with `minimatch` `^11`; then raise the pin in `apps/api` and `apps/web`, and bump `ts-morph`/`@ts-morph/common` in the same job. A second option is a `bun patch` of `archunit` that uses the `makeRe` named export. That needs its own design.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | dependency | none kept | backend-dev-flow | evidence above; `git diff` of `package.json` and `bun.lock` is empty | – |

## Execution Context

- Plan approved: user, 2026-12-17. The user asked the orchestrator to run these small jobs in parallel. That message is the Plan stop approval (pre-release autonomy).
- Execution mode: 1
- Transport: inline
- Main executor: claude:sonnet (holder Mikael: SA, ARC, BE, FE, QA)
- Code reviewer: not run. The change is a record only (the stop rule of the job ends with Outcome: checkpoint).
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
