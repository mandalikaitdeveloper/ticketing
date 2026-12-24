# L244 — Add the PRD row at discovery, also for a multi-module change

Date: 2026-12-25 · Area: process · Source: verify · Status: active
Keywords: prd, row, discovery, team:queue, multi-module, records

## Symptom

`branch-finish` §3 on fiori-data-table found no row for the change in `docs/prd/README.md`. The QA report was PASS, but `team:queue` could not show the change.

## Cause

The change spans five modules and the shared `DataTable`. Discovery wrote its rows into the plan only, because no single module folder owned the change. The PRD `Module` column takes one module (`scripts/team-queue.ts` reads `docs/modules/<module>/`).

## Rule

Add the PRD row at discovery, also for a change over several modules; name the main module.

## Guard

`branch-finish` §3 checks the PRD rows. Skill line: none yet; `feature-discovery` → "Where it writes" can name the main-module rule at the next fold.

## Evidence

Row added after the QA final review r1 (plan ledger row `finish`); `bun run team:queue` shows it as `qa-passed`.
