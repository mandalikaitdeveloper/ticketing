# Plan: page tests for the kept list screens

Date: 2026-12-16 · Branch: `refactor/rename-drp-to-ticketing` (flow §2.0) · Tier: Fast · Job: refactor (test-only follow-up)
Modules: `-` (foundation screens `activity-log`, `integration-client`)

## Brief

- Goal: close QA finding Q1 of `docs/qa/2026-12-16-rename-drp-to-ticketing.md`. The Log Aktivitas
  list and the Integrasi API list have no test that renders the full page.
- Expected result: one UI test per list page renders the page with a mocked session and shows the
  title, a data row, the permission-gated primary action, and the loading state.
- Non-goals: any change to production source under `apps/web/src/features/` or `apps/web/src/app/`.

## Design

Copy the pattern of `apps/web/src/test/integration-client/integration-client-detail.test.tsx`
(FQ03): mock the feature hook module (`use.activity-log`, `use.integration-client`), put a
session in a jotai store with `makeSession`, render the page component from
`features/<module>/components/index.tsx`. Each test asserts:

- the title (`Log Aktivitas` or `Integrasi API`),
- one row from the mocked list,
- the primary action, shown with the manage or clean key and hidden with the read key only,
- the loading state (skeleton, no row).

The code exists, so the tests are characterization tests and pass at once. To prove that a test can
fail, change its permission fixture once and see the test go red, then restore it.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | ui test | `apps/web/src/test/activity-log/activity-log-page.test.tsx` | `frontend-testing` | `bunx vitest run --config vitest.ui.config.ts src/test/activity-log/activity-log-page.test.tsx` from `apps/web`: pass; red once with a changed permission fixture | – |
| T2 | fe | FE | ui test | `apps/web/src/test/integration-client/integration-client-list.test.tsx` | `frontend-testing` | `bunx vitest run --config vitest.ui.config.ts src/test/integration-client/integration-client-list.test.tsx` from `apps/web`: pass; red once with a changed permission fixture | – |
| T3 | fe | FE | hand-off | QA report Q1 row, this ledger | `frontend-verify` | `bun run typecheck`; web `gate`; `test:ui`; CODE review of the new head `APPROVED`; then QA (Mikael) sets Q1 `fixed in <sha>` | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-16 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session; user choice 2026-12-16)
- Code reviewer: codex:gpt-6-luna, effort low (user choice 2026-12-16, after the AGY quota ran out; first choice was agy:gemini-4-neon-high high). The new head needs a new approval (`POLICY.md` → Manual merge rule item 3)
- Review cap: 5
- Finish: stop before push
- Team mode: solo
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=Mikael; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| approval | – | user | 24efa82 | Plan stop | – | Plan approved; Main executor claude:claude-opus-5-5 (this session) |
| T1 | T1 | claude:claude-opus-5-5 | 24efa82 → 7fdc998 | `bunx vitest run --config vitest.ui.config.ts src/test/activity-log/activity-log-page.test.tsx` | 0 (1 on the red probe) | 3 pass. Red probe: without `ticketing:activity-log:clean` the clean-action test fails; fixture restored. The first loading test used `data: undefined` (vacuous); it now keeps a row in `data` while `isLoading` is true. No lesson (fixed before commit) |
| T2 | T2 | claude:claude-opus-5-5 | 24efa82 → 7fdc998 | `bunx vitest run --config vitest.ui.config.ts src/test/integration-client/integration-client-list.test.tsx` | 0 (1 on the red probe) | 3 pass. Red probe: without `ticketing:integration:manage` the create-action test fails; fixture restored. No lesson |
| verify | T3 | claude:claude-opus-5-5 | 7fdc998 | `bun run typecheck`; web `gate`; `test:ui`; `test:scripts`; `check:security` | 0 | typecheck 4/4; gate 0 error, logic 253 pass; UI 33 files, 167 pass; scripts 227 pass; `security-quality: PASS (337 changed files, 2 security scope(s))`. Fast security check: test files only, no production source change |
| review CODE branch r4 | T3 | agy:gemini-4-neon-high high | 7fdc998 | write probe (AGY 1.5.31, L070); `agy --mode plan --sandbox` | 3 | Probe: no file written, shell denied. Run 1: `read_file` denied (worktree not in `--add-dir`). Run 2: quota 429, resets in about 3 h. Not a round. No lesson |
| review CODE branch r4 | T3 | codex:gpt-6-luna low | 7fdc998 | `codex exec -s read-only` (delta `b95c963..7fdc998`) | 0 | REVISE: 2 medium (F1 plan mini Record and Lessons placeholders; F2 QA report head, BB13, Q1 not updated), both accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r4.md`. Tests judged correct. No lesson |
| review CODE branch r5 | T3 | codex:gpt-6-luna low | 59a2c52 | `codex exec -s read-only` (delta `7fdc998..59a2c52`) | 0 | REVISE: r4 F1 fixed, r4 F2 in part; 1 medium (QA header and sign-off scope), accepted: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r5.md`. No lesson |
| review CODE branch r6 | T3 | codex:gpt-6-luna low | 5f23050 | `codex exec -s read-only` (delta `59a2c52..5f23050`) | 0 | APPROVED, no findings: `docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r6.md` |
| hand-off fe | T3 | claude:claude-opus-5-5 | 5f23050 | – | – | Q1 fixed in `7fdc998`; QA report updated and approved; next QA (Mikael): end stop |

## Record

Verify on `7fdc998` (ledger row `verify`): `bun run typecheck` 4/4; `apps/web gate` 0 error, logic 253 pass; `test:ui` 33 files, 167 pass; `test:scripts` 227 pass; `check:security` PASS (337 changed files). Each gated-action test went red once without its key. Production source unchanged.

QA report: `docs/qa/2026-12-16-rename-drp-to-ticketing.md`, Q1 fixed in `7fdc998`, BB13 updated

Lessons: none (no new mistake class; the vacuous loading assertion was caught before the commit, and the AGY `--add-dir` miss is covered by the transports row)
