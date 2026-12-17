# Plan: web session fixture lacks the required role

Date: 2026-12-17 · Branch: `bugfix/web-session-fixture-role` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: `auth` (web test fixture only)

## Design

- Symptom: CI `frontend-gate` (and before it `sop-gate`) fails on every run since contract lock `e68cf73`: `src/test/auth/session.fixture.ts(4,3): error TS2322 ... role?: ... is not assignable to ... role: "it_admin" | "it_staff" | "requester" | null`. Example: run 49956646868 (PR #121), run 49918058828 (`main`).
- Trigger: `bunx turbo run typecheck --filter=@ticketing/web` (the web `gate` runs it).
- Expected result: the web gate passes. Source: `packages/shared/src/me/me.schema.ts:15-16` makes `role` required and nullable; "null means no role (BR3)". The shared test "requires the role field: null means no role, a missing field is an error" locks it.
- Failing check (RED): the web typecheck above, exit 1, one error. A typecheck error is the failing test here; no runtime test can show a type error.
- Root cause: `e68cf73` added the required `role` to `ResponseMeSessionSchema` but did not update the web fixture `makeSession()` (`apps/web/src/test/auth/session.fixture.ts:4-14`), which returns `ResponseMeSessionDTO` without `role`.
- Fix: `makeSession()` returns `role: null` by default (no role, BR3). A test that needs a role passes it through `overrides`.
- Note: a plain `bun run --cwd apps/web typecheck` without `apps/api/dist` shows three more errors in `apps/api` source. `@ticketing/api/client` reads its types from `dist/rpc.d.ts` (`apps/api/package.json` exports), which `turbo` builds first (`^build`). That is a local setup effect, not this bug.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | test fixture | `apps/web/src/test/auth/session.fixture.ts` | frontend-testing | `bunx turbo run typecheck --filter=@ticketing/web` exit 0 (was 1); `bun run --cwd apps/web test:logic`; `bun run --cwd apps/web test:ui` | – |
| T2 | fe | FE | hand-off | – | branch-finish | security check, CODE review by another model family, `frontend-verify`; push, ready PR; `frontend-gate` and `ci-ok` green | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "sonne saja executornya", read as approval with Sonnet as the executor)
- Execution mode: 1
- Transport: inline
- Main executor: claude:sonnet (subagent of the coordinator session claude:claude-opus-5-5; FE holder Mikael)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5 (bugfix)
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=n/a; ARC=n/a; BE=n/a; FE=Mikael; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1 | claude:claude-opus-5-5 | 3ae94df | `bunx turbo run typecheck --filter=@ticketing/web` | 1 | `session.fixture.ts(4,3) TS2322` |
| T1 | T1 | claude:sonnet | 238786e → 4c47ddd | `turbo run typecheck --filter=@ticketing/web`; `test:logic`; `test:ui` | 0; 0; 0 | 253 pass; 167 pass |
| verify T1 | T1 | claude:claude-opus-5-5 | 4c47ddd | `turbo run typecheck --filter=@ticketing/web --force`; `check:security` | 0; 0 | 2 of 2 tasks; PASS, 0 security scope |
| review-CODE r1 | T1 | codex:gpt-6-luna medium | 709e817 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-web-session-fixture-role-code-branch-r1.md` |

## Record

Bug: CI `frontend-gate` (before it `sop-gate`) red on every run since `e68cf73`: `session.fixture.ts(4,3) TS2322`, `role` missing.
Root cause: contract lock `e68cf73` made `ResponseMeSessionDTO.role` required (`packages/shared/src/me/me.schema.ts:16`); the web fixture `makeSession()` (`apps/web/src/test/auth/session.fixture.ts:4-14`) was not updated — evidence: run 49956646868, local `turbo run typecheck --filter=@ticketing/web` exit 1.
Fix: `makeSession()` returns `role: null` by default (no role, BR3); tests pass a role through `overrides` (4c47ddd).
Test: web typecheck — exit 1 with TS2322 before, exit 0 after (`turbo run typecheck --filter=@ticketing/web --force`, 2 of 2 tasks successful).
Verification: `test:logic` 253 pass (44 files); `test:ui` 167 pass (33 files); uncached web typecheck exit 0; `check:security` PASS (2 changed files, 0 security scope). The full `frontend-verify` gate follows on the final commit.
Security: none — checked: the diff changes one test fixture under `apps/web/src/test/`; no production source, route guard, token, redirect, env, or API call changed; `check:security` reports 0 security scope.
Review: see `docs/reviews/2026-12-17-web-session-fixture-role-code-branch-r1.md`
Related risks: none found; no test that uses `makeSession()` expected `role` to be absent.
Lessons: none — a contract lock leaves its known red items for the BE and FE tracks (`docs/ai-development-flow.md` §6.2 step 4), and L055 already covers the grep for affected tests; the gap was that the merges went on with the item open.
