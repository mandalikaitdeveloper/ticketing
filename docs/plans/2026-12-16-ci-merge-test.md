# Plan: CI merge test without a git identity

Date: 2026-12-16 · Branch: `bugfix/ci-merge-test` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: `-`

## Brief

- Goal: the CI job `workflow` fails in `bun run test:scripts`, so `ci-ok` is red on every push and PR.
- Expected result: `mergeResolutionFiles (real git)` passes on a runner without a git identity, and `ci-ok` is green.
- Non-goals: the first-push `verify-greps` failure (base `0000000…`). It happens only on the first push to an empty repository.

## Design

- Symptom: run `49745711820` (`main@1aa9f2e`, ubuntu-24.04, git 2.56.1), job `workflow`, step "Root tooling and skill script tests": `error: Aborting commit due to empty commit message.` at `scripts/__tests__/check-positions.test.ts:613`. The test passes on macOS.
- Expected result: the test passes on any machine (source: the test's own intent, and `ci-ok` in `POLICY.md`).
- Reproduction: `GIT_CONFIG_GLOBAL=<file with user.useConfigOnly=true> GIT_CONFIG_NOSYSTEM=1 bun run test:scripts` gives 226 pass, 1 fail, with the same message at `:613`. git 2.56.1 with the normal identity passes, so the git version is not the cause.
- Root cause: `scripts/__tests__/check-positions.test.ts:610` starts the conflicting merge with `Bun.spawnSync(["git", "merge", …], { cwd })`. It does not pass the identity environment of the `run` helper (`:574`). Without a git identity, the merge stops before it writes `MERGE_HEAD` and `MERGE_MSG`. The `commit --no-edit` at `:613` then has no merge message.
- Fix: give that merge the same identity environment as `run`, through one shared constant. No other git spawn in `scripts/__tests__` or `.agents/skills` tests lacks it (`git grep`).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | tests | `scripts/__tests__/check-positions.test.ts`, `docs/lessons/` | `bug-fix`, `lessons-learned` | Fails first: `GIT_CONFIG_GLOBAL=/tmp/ci-merge-test/gitconfig-noident GIT_CONFIG_NOSYSTEM=1 bun test scripts/__tests__/check-positions.test.ts -t mergeResolutionFiles` (exit 1, `:613`); then passes. `bun run test:scripts` and `bun run typecheck:scripts` with and without the identity | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | CODE review (another model family) `APPROVED`. Push the branch, open the PR, `ci-ok` green on the PR head. Merge by the user | T1 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session), user choice at the Plan stop
- Code reviewer: codex:gpt-6-luna, effort low (user choice 2026-12-16; `scripts/` needs another model family, flow §2.0)
- Review cap: 5
- Finish: push + PR + CI check (user instruction 2026-12-16: "lanjut bugfix lalu PR docs")
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 RED | T1 | claude:claude-opus-5-5 | 6967147 | `GIT_CONFIG_GLOBAL=<noident> GIT_CONFIG_NOSYSTEM=1 bun test scripts/__tests__/check-positions.test.ts -t mergeResolutionFiles` | 1 | `error: Aborting commit due to empty commit message.` at `:613`, the CI symptom. git 2.56.1 (the runner version) with an identity passes, so the version is not the cause |
| T1 | T1 | claude:claude-opus-5-5 | 6967147 → T1 | same test; `bun run test:scripts` without and with the identity; `bun run typecheck:scripts`; `lessons.ts check` | 0; 0; 0; 0; 0 | 1 pass; 227 pass, 0 fail both ways; L163 |
| review CODE r1 | – | codex:gpt-6-luna low | 7a5c4b1 | `codex exec -s read-only` | 0 | REVISE, 1 medium (F1: lesson not in the fix commit), rejected with evidence (`git show --stat b45cbad` lists L163): `docs/reviews/2026-12-16-ci-merge-test-code-branch-r1.md` |
| review CODE r2 | – | codex:gpt-6-luna low | ec3f213 | `codex exec -s read-only` (delta `7a5c4b1..ec3f213`) | 0 | APPROVED, no findings; r1 F1 rejection confirmed: `docs/reviews/2026-12-16-ci-merge-test-code-branch-r2.md` |
| hand-off | T2 | claude:claude-opus-5-5 | ec3f213 | push, PR | – | Push `bugfix/ci-merge-test`, open the PR to `main`, wait for `ci-ok`. Merge by the user |

## Record

Bug: CI job `workflow` fails `mergeResolutionFiles (real git)` with `Aborting commit due to empty commit message.` at `scripts/__tests__/check-positions.test.ts:613` (run `49745711820`)
Root cause: the conflicting merge at `scripts/__tests__/check-positions.test.ts:610` ran without the git identity env; a runner has no identity, so the merge wrote no `MERGE_HEAD` or `MERGE_MSG` — evidence: reproduced with `user.useConfigOnly=true` (ledger T1 RED)
Fix: one `gitEnv` constant for the `run` helper and the conflicting merge (`b45cbad`)
Test: `mergeResolutionFiles (real git)` — failed before without an identity, passes after with and without one
Verification: `test:scripts` 227 pass without and with the identity; `typecheck:scripts` exit 0; `check:security`: `security-quality: PASS (4 changed files, 0 security scope(s))`. The full CI runs on the PR
Security: none — checked: test-only change, no production source, no secret, no network; the env values are fixed test literals
Review: `docs/reviews/2026-12-16-ci-merge-test-code-branch-r1.md` REVISE (F1 rejected with evidence), `docs/reviews/2026-12-16-ci-merge-test-code-branch-r2.md` APPROVED
Related risks: none found; no other git spawn in `scripts/__tests__` or the skill tests lacks the identity (`git grep`)

QA report: n/a — test-only change, no endpoint, screen, or form

Lessons: L163
