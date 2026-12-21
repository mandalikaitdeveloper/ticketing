# DESIGN+PLAN review r1 — single IT dashboard

Reviewed commit: 92a572a2 · Reviewer: codex:gpt-6-luna, effort medium (user choice 2026-12-21; docs review not independent, accepted by the user) · Authors: SA Codex GPT-6 (module docs), ARC claude:claude-opus-5-5 (plan)

Two earlier attempts ended BLOCKED without findings: the first because codex rejected its own approval requests (fixed with `-c approval_policy=never`), the second because the prompt asked for too many files. This round used a 10-file slice (`.agents/prompt-review.md` rule 8).

```text
Verdict: REVISE
Summary: [Certain] Home routing contradicts the approved destination order: `homeFor` ignores dashboard access and sends every non-ticket account with a Ticketing key to `/`. The plan also leaves unresolved work and gives test commands whose paths do not match the Vitest include globs.

Findings:
- id: F1
  severity: high
  rule: BR2, BR4
  path: apps/web/src/features/auth/home-page.ts:24
  evidence: `homeFor` checks ticket keys first, then returns `{ kind: "dashboard", path: "/" }` for any system account or any Ticketing key. It does not check `dashboard:read`, return `/ticket/dashboard`, or select the first visible sidebar destination and Profil as fallback.
  fix: Update the resolver inputs and priority to follow the approved rules: effective dashboard access first, then the ticket key order, then the first visible sidebar destination, then Profil; preserve denial for regular accounts without Ticketing keys.

- id: F2
  severity: high
  rule: AC2, AC3, AC4, AC8, AC9, AC12
  path: apps/web/src/app/(application)/index.tsx:30
  evidence: After the ticket cases, the route unconditionally renders the greeting `Dashboard`. It does not redirect to Dasbor IT or the other permitted destinations. AC2 and AC8 require `/ticket/dashboard` and `/activity-log` respectively; AC9 requires `/me`.
  fix: Replace the greeting fallback with the approved destination handling, including a non-looping denied dashboard path.

- id: F3
  severity: medium
  rule: N1, BR2
  path: apps/web/src/components/layout/sidebar.config.ts:14
  evidence: `home?: HomeKind` remains part of `SidebarItemConfig`, and the Dashboard item at line 78 uses `home: "dashboard"`. The plan says to remove the gate if no other item uses it, but T7 does not name `home-page.ts` or `sidebar.config.ts` cleanup of this type and its filter behavior.
  fix: Include this cleanup in T7, or state the condition and verification that determines whether the `home` gate can remain.

- id: F4
  severity: medium
  rule: -
  path: docs/plans/2026-12-21-single-it-dashboard.md:32
  evidence: T7 lists `apps/web/src/test/dashboard/dashboard.test.tsx` as a deletion candidate, but does not cover callers of the exported `Dashboard` symbol or removal of the `home` gate and `HomeKind`. The referenced current route still exports `Dashboard`, and `sidebar.config.ts` imports `HomeKind`.
  fix: Add a repository-wide caller check to T7 and explicitly list every affected caller or confirm none remain before deleting the export and type.

- id: F5
  severity: medium
  rule: -
  path: docs/plans/2026-12-21-single-it-dashboard.md:32
  evidence: T6 runs `test:logic src/test/auth/home-page.test.ts`, but the logic config includes `*.test.ts` files, not the supplied path argument as a matching test glob guarantee. T7 passes `src/test/dashboard src/test/layout` to both commands; the stated include globs do not include directory arguments as file patterns, so these commands do not reliably select the intended test files.
  fix: Use the repository’s supported Vitest file-filter syntax and verify each command selects the intended test files.

- id: F6
  severity: low
  rule: -
  path: docs/modules/dashboard/README.md:14
  evidence: The Codebase findings claim is pinned to `17807d27`, while the reviewed plan says it was rechecked at `3888d521`. The supplied review context identifies commit `92a572a2`; neither claim establishes that the cited `path:line` evidence matches the reviewed commit.
  fix: Update the findings evidence and cited line references to the reviewed commit, or record an explicit verification at that commit.

Coverage: Read in requested order: `docs/modules/dashboard/README.md`, `docs/modules/dashboard/ui.md`, `docs/plans/2026-12-21-single-it-dashboard.md`, `apps/web/src/features/auth/home-page.ts`, `apps/web/src/app/(application)/index.tsx`, `apps/web/src/components/layout/sidebar.config.ts` (lines 1–150), `apps/web/src/components/layout/use.navigation.ts`, `apps/web/src/features/auth/require-permission.ts`, `packages/shared/src/rbac/scope.ts`, `apps/web/vitest.logic.config.ts` and `apps/web/vitest.ui.config.ts` (include globs).

Limitations: Could not verify repository-wide callers or compare claims against commit `92a572a2`; review was limited to the requested files. No tests were run.```

## Dispositions

- F1 rejected. It describes the current code, which the change replaces: T6 rewrites `homeFor` for BR2–BR5 with failing tests first (plan T6, N1).
- F2 rejected. Same reason: T7 replaces the greeting fallback in `index.tsx` (plan T7, AC2, AC8, AC9, AC12; N2 covers the loop).
- F3 accepted. N1 now says T7 removes the `home` gate; T7 names it in `use.navigation.ts`; N3 lists the callers.
- F4 accepted. N3 lists every caller of `Dashboard`, `HomeKind`, and the `home` gate from a grep at `92a572a2`; N4 adds a scan to T7.
- F5 rejected. A positional argument of `vitest run` is a file filter: Vitest runs only the test files whose path contains the string, inside the config's `include` globs ([Vitest CLI, filters](https://vitest.dev/guide/cli)). `src/test/layout` and `src/test/auth/home-page.test.ts` match files that the logic and UI globs include.
- F6 accepted (low). The brief now records the recheck at `92a572a2`.

Candidate lessons: codex 0.179 `exec` in read-only mode needs `-c approval_policy=never`, or it rejects its own read commands and ends BLOCKED.
