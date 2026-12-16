# L163 — Give every git call in a test the identity env

Date: 2026-12-16 · Area: tooling · Source: verify · Status: active
Keywords: git, identity, ci, spawnSync, merge, MERGE_MSG, runner

## Symptom

The first CI run on GitHub (run `49745711820`, ubuntu-24.04) failed `mergeResolutionFiles (real git)` with `error: Aborting commit due to empty commit message.` at `scripts/__tests__/check-positions.test.ts:613`. The test passed on macOS.

## Cause

The conflicting merge at `:610` called `Bun.spawnSync` without the identity env of the `run` helper. A runner has no git identity, so the merge stopped before it wrote `MERGE_HEAD` and `MERGE_MSG`. A developer machine has a global identity and hides the gap.

## Rule

Pass the git identity env to every git spawn in a test; CI runners have no git identity.

## Guard

One `gitEnv` constant feeds every git call of the test. Reproduce a CI-only git failure with `GIT_CONFIG_GLOBAL=<file with user.useConfigOnly=true> GIT_CONFIG_NOSYSTEM=1`. none yet for new tests: follow-up is a `backend-testing` or `test:scripts` note.

## Evidence

Plan `docs/plans/2026-12-16-ci-merge-test.md`; test `mergeResolutionFiles (real git)`.
