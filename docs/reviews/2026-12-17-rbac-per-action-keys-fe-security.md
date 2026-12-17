# Frontend security evidence — rbac per-action keys (fe track)

Skill: frontend-security-review
Scope: apps/web/src/features/auth, apps/web/src/components/auth, apps/web/src/shared/permissions.ts, apps/web/src/test/auth, apps/web/src/test/layout
Findings: none
Remediation: not needed
Re-review: see "Re-review log" below.
Status: PASS

## Permission layers (FS01)

Client gating is a UX hint only. Three layers exist and only the third is the boundary.

1. Route `beforeLoad` with `requirePermission`. It now reads the effective keys (`permissionsAtom`, `effectiveKeys` of `@ticketing/shared`).
2. `<Can>` and the sidebar `perm:` gate. Both read `usePermissions`, which reads the same atom.
3. Backend `requirePerm` or `requireAnyPerm` on every route. It decides each request (S01).

## Checked

- Authorization: one derivation source for the guard, `<Can>`, and the sidebar. The `is_system` bypass follows BR8: it adds non-actor keys and never an actor key. The wildcard `"*"` gives no bypass (the backend has none). `isSuperAdminAtom` is removed, so no inline bypass logic remains.
- Keys: every key comes from `PERMISSIONS` of `@/shared/permissions`. No raw key string in source. The key prefix check in `homeFor` is a prefix constant only.
- Home page: `homeFor` only chooses a route. A wrong or forged `permissions` list in the browser shows a page whose requests the server answers with 403. It grants no data.
- Akses Ditolak page: static text, one action (`logout` mutation through `useActionAuth`). No user data rendered.
- Tokens: no change to `accessTokenAtom`, the refresh cookie, or `resolveAuthToken`. No Web Storage added. No server write to `jotaiStore`.
- Transport: no new `fetch`; no new service. No `VITE_*`, `dangerouslySetInnerHTML`, redirect, or URL data added.
- Client trust: no role, permission, or owner field goes to the API. The `role` field is gone from the `/me` type (N2).
- Dependencies: none added, `bun audit` not needed.

## Verify after merge

- Each ticket route calls `requirePerm` with the key of `docs/modules/rbac/api.md`. The ticket screens do not exist yet; the home paths in `homeFor` are provisional (ui.md).
- The `/` resolver does not use `homeFor` yet. It is deferred to the ticket FE slices, because the ticket routes do not exist on main.

## Re-review log

Command: `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD`
Output: `security-quality: PASS (40 changed files, 1 security scope(s))`, exit 0, base 5b46f76 (after T15b).
Gate: `bun run --cwd apps/web gate` exit 0. `test:ui` exit 0. `build` exit 0. `check:parity` 0 error, 0 warn.
QA fix re-check (Q5, commit `d35c32b`): the change renames wording in one web test file; no production code changed. Scan of the whole branch after the QA fixes: `security-quality: PASS (215 changed files, 2 security scope(s))`, exit 0. `bun run --cwd apps/web gate` exit 0.
T15b re-check: the shell gate (`apps/web/src/app/(application)/route.tsx`) reads `currentUserAtom` and `homeFor`. It renders static text and one logout action. It adds no request, storage, redirect, or user data in a URL. The guard stays a UX hint; the backend answers 403.
