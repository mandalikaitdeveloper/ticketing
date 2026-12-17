# Frontend security evidence — sidebar entry Dashboard, decision D4 (FE)

Skill: frontend-security-review
Scope: apps/web/src/components/layout/sidebar.config.ts, apps/web/src/components/layout/use.navigation.ts
Findings: none.
Remediation: not needed. Checked items:

- FS01 authorization: the change only hides one menu entry. It adds no route, no action, and no permission key. The backend `requirePerm` and the route guards stay the authority. The entry is a hint (S01).
- Fail-closed: an entry with a `home` gate shows only when the home kind equals the gate. A missing session gives no kind, so the entry stays hidden.
- One home rule: `useNavigation` calls `homeFor` on the keys of the session and `is_system`. No second copy of the rule exists. The effective keys are not used, so the `is_system` bypass cannot pick a ticket home page.
- FS02, FS07: no token, Web Storage, or cookie code added.
- FA02: no new API call.
- FS03: no `dangerouslySetInnerHTML`, no `eval`.
- FS04: no redirect added.
- FS05: no `VITE_*` value added.
- Menu search: the catalog is built from the filtered groups, so the hidden entry is not searchable. A test checks it.

Re-review: `bun run --cwd apps/web gate` (exit 0), `bun run --cwd apps/web test:ui` (exit 0), `bun run --cwd apps/web test:logic` (exit 0).
Status: PASS
