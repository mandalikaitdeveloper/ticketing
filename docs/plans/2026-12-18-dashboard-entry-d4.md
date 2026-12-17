# Plan: dashboard-entry-d4

Date: 2026-12-18 · Branch: `bugfix/dashboard-entry-d4` (flow §2.0) · Tier: Fast (plan mini) · Job: bugfix
Modules: [rbac](../modules/rbac/README.md), [department](../modules/department/ui.md), [navigation](../modules/navigation.md)

## Brief

- Goal: apply decision D4 (user, 2026-12-17). The sidebar entry "Dashboard" shows only to a person whose home page is the greeting page.
- Bug: `sidebar.config.ts` shows the entry to every person.
- Binding rows: rbac BR12 and AC24; rbac `ui.md` → Menu (Dashboard row); department `ui.md` → Dashboard menu row.
- Non-goals: no contract change, no new route, no new permission key, no backend change. The home rule stays in `homeFor` (one copy).

## Design

- The entry gets a `home: "dashboard"` field in `SidebarItemConfig`.
- `filterSidebarItems` and `filterSidebarGroups` take the home kind of the person as an optional third argument. An entry with `home` shows only when the kinds are equal.
- `useNavigation` computes the home kind with `homeFor(session.permissions, session.is_system)`. It reads the keys of the session, not the effective keys, as the comment of `homeFor` requires.
- The menu search builds its catalog from the filtered groups. It follows the same rule without more code.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | logic + test | `sidebar.config.ts`, `use.navigation.ts`, `test/layout/*` | `frontend-testing`, `frontend-auth` | RED on AC24 assertion, then `bun run --cwd apps/web test:logic src/test/layout` and `test:ui` green | – |
| T2 | docs | FE + ARC | docs | `navigation.md`, rbac `README.md`, rbac `ui.md`, department `ui.md` | `module-documentation` | Status cells say "implemented"; no "planned" or "today" note for D4 | T1 |
| T3 | gates | FE | verify | – | `frontend-verify` | web gate, `test:ui`, `check:security` with evidence file | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-17, in the orchestrator session ("Merge FE first, then #159", then build D1 and D4 with QA; pre-release autonomy). This is the Plan stop approval.
- Execution mode: 1 (Full execution)
- Transport: inline
- Main executor: claude:claude-sonnet-5-5 (FE and ARC holder Mikael)
