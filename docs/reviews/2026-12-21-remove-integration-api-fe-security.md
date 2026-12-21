# Frontend security evidence — remove the integration API (track fe)

Skill: frontend-security-review
Scope: apps/web (git diff c1b41370..HEAD -- apps/web; T11 commit)
Findings: none
Remediation: not needed
Re-review: no fix was needed. `bun run check:security -- --base 3888d521d659da0dcdaa688d562c792e927533b6 --head HEAD` printed `security-quality: PASS (36 changed files, 1 security scope(s))`.
Status: PASS

## What the diff changes

- Deletes the `integration-client` routes, feature folder, and tests (39 files, 1496 deletions, 61 insertions).
- Removes the "Integrasi API" entry and the unused `PlugZap` import from `sidebar.config.ts`.
- Regenerates `routeTree.gen.ts` with the router plugin (`bun run --cwd apps/web build`). No hand edit.
- Moves the sample keys and routes of 14 tests to other registry keys and routes (N4).
- Adds the AC4 cases to `sidebar.permissions.test.ts`, `navigation-search.test.ts`, and `menu-search.test.tsx`.

## Checked, no issue

1. Authorization (FS01). The change adds no screen, route, or write control. It removes the `/integration-client` screens, so no
   guard, `<Can>`, or sidebar `perm:` is lost for a screen that still exists. Every remaining sidebar entry keeps its `perm:` key
   from `PERMISSIONS`. The removed keys `integrationRead` and `integrationManage` leave no reference in `apps/web/src`.
   Backend `requirePerm` routes of the integration API go away in task T7 (verify after the `be` merge).
2. Tokens and session (FS02, FA07). No change to `auth.*`, the jotai store, or any storage call. The only
   `localStorage` use in `apps/web/src/app` is the sidebar collapsed flag in `(application)/route.tsx` (UI state, not in this diff).
3. Transport (FA02, FS07, FS08). The diff adds no `apiFetch`, no `fetch`, and no `Authorization` header. It deletes the
   integration-client service, so one API caller less exists. It adds no wildcard (`"*"`) logic.
4. Env and bundle (FS05). The diff adds no `import.meta.env` value.
5. Rendering (FS03). The diff adds no `dangerouslySetInnerHTML`, no print builder, and no `href` from user data.
   The deleted API key dialog showed a one-time plain key. Its removal lowers the exposure of secrets in the browser.
6. Redirects (FS04). No `return_to`, `navigate`, or `window.location` change. A direct visit to `/integration-client` falls
   through to the router not-found page (AC5; the QA black box checks it in a browser).
7. Errors (FS06). No new `console.*` call and no error rendering.
8. Client trust (FF05, FS09, FS10, FS11). The diff adds no mutation, no form, and no URL value. No `idempotency_key` change.
9. Uploads and downloads. None in the diff.
10. Dependencies. `package.json` and the lock file do not change, so `bun audit` is not needed.

## Verify after merge

- The `be` track removes the integration API routes (T7). After the merge, confirm that no web service still calls a
  removed route (the grep of N6 for T11 returns nothing in `apps/web/src`).
