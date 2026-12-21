# CODE review r1 — single IT dashboard

Stage: CODE (Standard, whole branch). Reviewer: codex:gpt-6-luna (effort medium), read-only.
Reviewed commit: 681d1f43. Base: 3888d521. Round 1 of 2.
Command: `codex exec -s read-only -c approval_policy=never -m gpt-6-luna -c model_reasoning_effort=medium`. Exit 0.

Verdict: REVISE

## Findings and dispositions

### F1 (high, FS01) — apps/web/src/features/auth/home-page.ts:25 — possible redirect loop for is_system with ticket keys

Reviewer claim: rows 2–4 read the raw session keys, while the route guards use effective keys and some ticket pages need actor keys. An is_system session "can" be sent to a page that denies it.

Disposition: **rejected** with evidence. No session reaches rows 2–4 with `is_system: true`:
- `packages/shared/src/rbac/scope.ts:7`: `effectiveKeys` adds every non-actor key for `is_system`.
- `packages/shared/src/rbac/permissions.ts:25`: `dashboardRead` has no `actor` flag, so it is non-actor.
- `apps/web/src/features/auth/home-page.ts:25`: row 1 tests the effective keys first, so every is_system session returns Dasbor IT. The Dasbor IT guard passes it through the `isSuperAdminAtom` bypass.
- For `is_system: false`, `effectiveKeys` returns the session keys unchanged (scope.ts:7–8), so rows 2–4 read the same keys that `requirePermission` checks.
The reviewer gave no concrete failing session. To pin the invariant, commit d40daaae adds a test: an is_system account with each ticket read key still gets Dasbor IT (`home-page.test.ts`, 11 pass; web typecheck 0). This is coverage, not a fix: the test passed on first run.
