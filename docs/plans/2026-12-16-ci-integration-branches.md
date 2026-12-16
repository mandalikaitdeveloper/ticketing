# Plan: CI on the slice integration branches

Date: 2026-12-16 · Branch: `chore/ci-integration-branches` (flow §2.0) · Tier: Fast · Job: chore
Modules: `-`

## Brief

- Goal: every pull request into a slice integration branch (`feature/s<N>-integration`) runs the `SOP Gate` workflow, the same as a pull request into `main`.
- Reason: the user chose a per-position PR flow (2026-12-16). Each slice has an integration branch. The ARC, BE, FE, and QA pull requests merge into it, and only the final pull request goes to `main`. `sop-gate.yml` listens to `main` only (`.github/workflows/sop-gate.yml:24-29`). So the ARC pull requests #72–#75 and #80–#85 merged without any check, and the BE and FE pull requests would too.
- Expected result: a ready pull request into `feature/s1-integration` … `feature/s12-integration` starts `SOP Gate` and reports `ci-ok`. Pushes to an integration branch start nothing (they come only from merged pull requests that CI already checked).
- Bootstrap: the existing integration branches hold the old `sop-gate.yml`. T3 merges `main` into each of them once after the merge.
- Non-goals: branch protection (GitHub Free on a private repository refuses it, `POLICY.md`); a merge rule for integration pull requests (`POLICY.md` → Manual merge rule keeps governing `main`); merging an earlier integration branch forward into a later one (an ARC records step, noted in `docs/testing/ci.md` only).
- Coverage: no `Missing` category. Trigger syntax: GitHub Actions `on.pull_request.branches` accepts glob patterns (https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#onpull_requestpull_request_targetbranchesbranches-ignore).

## Design

- `.github/workflows/sop-gate.yml`: `on.pull_request.branches` becomes `[main, 'feature/s*-integration']`. `on.push.branches` stays `[main]`. The header comment names both targets.
- Every job already reads the PR base from `github.event.pull_request.base.sha` (`changes`, `positions`, `verify-greps`, `security-quality`), so no job assumes `main` as the base. `scripts/ci-changes.ts` diffs `<base>...<head>` with the same input.
- `docs/testing/ci.md`: the trigger sentences (lines 4 and 18 and the retarget note at line 52) name the integration branches, and a short "Integration branches" note says: `ci-ok` on an integration pull request shows the real state; a contract lock leaves its known red items until the first BE and FE tasks fix them (flow §6.2 step 4); a later slice's integration branch starts from the earlier one, so it keeps the earlier red until the earlier fixes are merged forward.
- No test asserts the trigger list (`grep -rn "branches" scripts/__tests__` finds none), so no test changes.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | ci | `.github/workflows/sop-gate.yml`, `docs/testing/ci.md` | none (chore) | `bun -e` YAML parse of the workflow shows `pull_request.branches` = `main`, `feature/s*-integration`; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review (another model family) `APPROVED` on the final commit; push; PR to `main`; `ci-ok` green on the PR head; merge by the user | T1 |
| T3 | docs | ARC | bootstrap | the existing integration branches (no file edit) | none (git) | After the T2 merge: for each `feature/s*-integration` on origin, merge `origin/main` with a normal push (no force), then `git show origin/feature/s<N>-integration:.github/workflows/sop-gate.yml` shows the new trigger. GitHub reads a pull request's workflow from its merge commit, so an integration branch without the trigger starts no run (review r1 F1) | T2 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline (this session)
- Main executor: claude:claude-opus-5-5 (this session)
- Doc reviewer: codex:gpt-6-luna, effort medium (user choice at the Plan stop 2026-12-16; `.github/workflows/` needs another model family, flow §2.0)
- Review cap: 5
- Finish: push + PR + CI check
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:claude-opus-5-5 | 5de74ce → T1 | YAML parse; `check:workflow`; `test:scripts`; `git diff --check` | 0; 0; 0; 0 | `on.pull_request.branches` = `main`, `feature/s*-integration`; workflow-check 0 error; 227 pass, 0 fail |
| review DESIGN r1 | – | codex:gpt-6-luna medium | 74deb32 | `codex exec -s read-only` (Orca account 70a33276) | 0 | REVISE, 1 medium 1 low, both accepted: T3 bootstrap (merge `main` into each integration branch), shorter trigger sentence |
| review DESIGN r2 | – | codex:gpt-6-luna medium | 81f4eef | `codex exec -s read-only` | 0 | APPROVED; 1 low (long sentence in the Brief) fixed in the same commit |
