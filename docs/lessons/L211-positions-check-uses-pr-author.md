# L211 — Positions check uses the PR author

Date: 2026-12-18 · Area: process · Source: verify · Status: active
Keywords: positions, check-positions, pr-author, ownership, foreign-pr, docs-qa, BE, ARC, QA

## Symptom

CI `positions` failed twice on PR #186 after the QA holder pushed fixes to it.
The job printed `✗ apps/api/src/modules/auth/sso/sso.service.ts belongs to BE (Mikael); PR author kujangga holds SA, FE`.
It printed the same for `docs/modules/auth/flow.md` (ARC), and later for `docs/qa/2026-12-18-logout-redirect.md` (QA).

## Cause

The agent assumed that the pusher's positions cover the files it adds. `scripts/check-positions.ts`
(`checkPr`) requires that the PR author and the pusher both own every changed path. The PR author
held SA and FE only, so a BE, ARC, or QA file can never pass in that PR.

## Rule

Before you push to another holder's PR, run check-positions with its author; move unowned paths to your own PR.

## Guard

Run `bun scripts/check-positions.ts --base <merge-base> --head HEAD --pr-author <author> --actor <you>`
before the push. It prints the same errors as CI. A Bug job needs no QA report inside the PR (`POLICY.md` → Manual merge rule, item 4).
The report can go to the follow-up PR.
No skill step runs this yet. Follow-up: fold the rule into `docs/team.md` → Position boundary
with a cross-model review (flow §2.0).

## Evidence

PR #186 CI runs on `a51a075` and `000f357` (job `positions` failed). Fix: `da6fed3` and `c3f74c7`
moved the files out; PR #188 (`ef1dd68`) added them back under the holder of BE, ARC, and QA.
