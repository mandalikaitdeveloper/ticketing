# Review: ticket-dashboard — PLAN r1

Reviewed commit: `c977799` · Reviewer: AGY CLI 1.5.32, model `gemini-4-neon-medium`, `agy --mode plan --sandbox --add-dir /tmp/ticket-dashboard` (user choice, DESIGN r1)
Author: Claude Code (`claude-opus-5-5`), inline, position ARC (Mikael) · Prompt: `/tmp/ticket-dashboard/review/plan-r1.agy.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: The plan covers the module contract, ownership boundaries, role matrix, and L120 test globs well, but has three medium defects in task ordering and verification completeness (T17/T18 dependency order when S12 is absent, missing `routeTree.gen.ts` and layout test updates in T18, and missing `apps/api build` / `prisma generate` in T4). Fix F1–F3 before the start bundle.

Findings:
- id: F1
  severity: medium
  rule: feature-plan (Task rules: Depends, Verification)
  path: docs/plans/2026-12-16-ticket-dashboard.md:54-55
  evidence: T17 (`Depends: T16`) edits `apps/web/src/features/ticket/dashboard/components/dashboard-page.tsx` ("one insert above the S12 blocks") and runs `visual: /ticket/dashboard` ("with and without the S12 blocks"). T18 (`Depends: T17`) is the task that creates both `apps/web/src/app/(application)/ticket/dashboard.tsx` and `dashboard-page.tsx` when S12 has not merged yet. In the without-S12 path, neither file nor route exists when T17 runs.
  fix: Run the conditional route/page-shell task before the card-wiring and visual task (mirroring S12 T17 → T18): make the route/menu/shell task depend on T16 (skipped when S12 is present), and make the cards + `dashboard-page.tsx` insert + `visual: /ticket/dashboard` task depend on it.

- id: F2
  severity: medium
  rule: L055, L148, frontend-route
  path: docs/plans/2026-12-16-ticket-dashboard.md:55
  evidence: When S12 has not merged, T18 creates the new file route `apps/web/src/app/(application)/ticket/dashboard.tsx` and adds the menu entry "Dasbor IT" to `apps/web/src/components/layout/sidebar.config.ts`. However, T18 omits `apps/web/src/routeTree.gen.ts` from `Files` and omits regenerating it (e.g. `bun run --cwd apps/web build`, as in S6 T27), even though Ownership (`:99`, `:103`) assigns `routeTree.gen.ts` to `fe`. T18 also omits `apps/web/src/test/layout/sidebar.permissions.test.ts` and `apps/web/src/test/layout/sidebar-nav.test.tsx` from `Files` and `Verification`; `sidebar.permissions.test.ts:38-44,53-54` asserts exact `ALL_TITLES` and `ALL_URLS` lists that will fail when "Dasbor IT" is added.
  fix: Add `apps/web/src/routeTree.gen.ts` (generated), `apps/web/src/test/layout/sidebar.permissions.test.ts`, and `apps/web/src/test/layout/sidebar-nav.test.tsx` to T18 `Files`, and add `bun run --cwd apps/web build` plus the two layout test commands (`test:logic` for `sidebar.permissions.test.ts` and `test:ui` for `sidebar-nav.test.tsx`) to T18 `Verification`.

- id: F3
  severity: medium
  rule: flow §6.2 step 1, L024
  path: docs/plans/2026-12-16-ticket-dashboard.md:41,81
  evidence: T4 edits `apps/api/prisma/schema.prisma` and runs `bun run --cwd apps/api test:migration`, `typecheck:heap`, and `bun run --cwd apps/web typecheck`, but neither T4 (`:41`) nor N3 (`:81`) runs `bunx prisma generate` (required by `docs/ai-development-flow.md:314`) or `bun run --cwd apps/api build` before `apps/web typecheck` (required by L024 and stated in the plan's own intro at `:34`). Additionally, `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api typecheck:heap` duplicates the `NODE_OPTIONS` already defined in `apps/api/package.json:16`.
  fix: Add `bun run --cwd apps/api build` (which runs `prisma generate` and builds `@ticketing/api` `dist/` per `apps/api/package.json:17`) before `bun run --cwd apps/web typecheck` in T4 Verification, and call `bun run --cwd apps/api typecheck:heap` without the redundant `NODE_OPTIONS` prefix.

- id: F4
  severity: low
  rule: H07, N7
  path: docs/plans/2026-12-16-ticket-dashboard.md:59,85
  evidence: T22 (`:59`) lists `bun scripts/check-parity.ts --strict` unconditionally and cites only `N9`, not `N7`. Meanwhile `N7` (`:85`) notes that strict parity fails until S12 `be` exists when "T18 creates them before S12", overlooking that T15 (`:52`) also creates `apps/web/src/features/ticket/dashboard/dashboard.utils.ts`, which creates the `features/ticket/dashboard/` directory scanned by `scripts/parity/module-parity.ts:43`.
  fix: Cite `N7` in T22 `Verification` next to `check-parity.ts --strict` (noting the wait/record behavior if S12 `be` is not merged yet), and mention both T15 and T18 in `N7`.

- id: F5
  severity: low
  rule: L007
  path: docs/plans/2026-12-16-ticket-dashboard.md:47,54
  evidence: T10 (`:47`) does not include explicit service test cases for three documented resolution-time edge cases: BR15 clamping negative durations to 0 (`docs/modules/ticket/summary/README.md:144`, `flow.md:62`), skipping a resolved ticket with no `assigned` history row (`flow.md:95`), and an empty 30-day window returning `overall.average_minutes: null` and `ticket_count: 0` (AC31 is listed only in FE tasks T15 and T17). Similarly, T17 (`:54`) does not mention testing the empty-category card headline `"Belum ada kategori."` (`ui.md:96`).
  fix: Add the clamp-to-0, missing-`assigned`-row, and empty-window (`overall` null / 0) cases to T10 `Verification`, and add the `"Belum ada kategori."` empty state case to T17 `Verification`.

- id: F6
  severity: low
  rule: github-tracking
  path: docs/plans/2026-12-16-ticket-dashboard.md:90
  evidence: N12 (`:90`) prescribes `gh pr create --base feature/s7-integration` and `gh pr merge <url> --merge` (raw `gh` CLI) alongside `bun .agents/skills/github-tracking/scripts/gh.ts issue close`. The repo uses `scripts/gh.ts` rather than the `gh` CLI (as modeled in S12 `plan.md:90`).
  fix: Replace `gh pr create` and `gh pr merge` in N12 with `bun .agents/skills/github-tracking/scripts/gh.ts pr create` and `pr merge`.

Coverage: Read the full plan (`docs/plans/2026-12-16-ticket-dashboard.md:1-157`), the post-design docs delta (`/tmp/ticket-dashboard/review/plan-r1.docs-delta.diff`), all S7 module docs (`README.md`, `api.md`, `data.md`, `flow.md`, `ui.md`) and ADR 0022, neighbour plans and docs (S12 `plan.md`, `dashboard-ui.md`; S6 `plan.md`, `work-flow.md`), workflow/team/testing rules (`feature-plan/SKILL.md`, `docs/team.md`, `docs/ai-development-flow.md` §5/§6/§7, `backend-dev-flow/references/rules.md`, `frontend-dev-flow/references/rules.md`, `docs/conventions/testing-policy.md`, `docs/lessons/README.md`), and codebase references (`apps/web/package.json`, `vitest.logic.config.ts`, `vitest.ui.config.ts`, `apps/api/package.json`, `sidebar-nav.tsx`, `sidebar.config.ts`, `sidebar.permissions.test.ts`, `sidebar-nav.test.tsx`, `scripts/parity/module-parity.ts`). Verified AC1–AC32, BR1–BR19, AB1–AB9 mapping, track ownership, §6.3 single-writer rules, S12 shared-page coordination, L120 script globs, TDD red-first steps, Start bundle notes, and Execution Context.
Limitations: No shell access (NO-SHELL RULE), so `git` history/commits (`c977799` vs `6d0bb1b`), `check:workflow`, `design-board`, and directory listings beyond the read files could not be executed.

## Dispositions (author)

- F1 (medium): accepted. The page shell task is now T17 (Depends T16, skipped when the S12 page exists), and the cards task is T18 (Depends T17). N11 follows the new order. Fixed in `6a93c04`.
- F2 (medium): accepted. T17 lists `routeTree.gen.ts`, `sidebar.permissions.test.ts` (exact `ALL_TITLES` and `ALL_URLS`, L148), and `sidebar-nav.test.tsx`, and runs both tests and `bun run --cwd apps/web build`. Fixed in `6a93c04`.
- F3 (medium): accepted. T4 runs `bun run --cwd apps/api build` (it runs `prisma generate`, `apps/api/package.json:17`) before the web type check. Every `typecheck:heap` call drops the duplicate `NODE_OPTIONS` (`apps/api/package.json:16`). Fixed in `6a93c04`.
- F4 (low): accepted. N7 names T15 and T17; T22 cites N7 at the strict parity check. Fixed in `6a93c04`.
- F5 (low): accepted. T10 adds the clamp to 0, the ticket without an `assigned` row, and the empty window; T18 adds "Belum ada kategori.". Fixed in `6a93c04`.
- F6 (low): accepted in part. N12 creates the PR with `gh.ts pr create`. `gh.ts` has no merge command (`.agents/skills/github-tracking/scripts/gh.ts:258-281` lists `pr create`, `pr checks`, `pr view`), so the merge stays `gh pr merge <url> --merge`, as the task brief says. Fixed in `6a93c04`.

Candidate lessons: none new. F2 is the case of L148 (exact-list test of a shared constant); the plan now names it.
