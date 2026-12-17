# QA: dashboard-entry-d4

Date: 2026-12-18 · Branch: `bugfix/dashboard-entry-d4` · Plan: [2026-12-18-dashboard-entry-d4](../plans/2026-12-18-dashboard-entry-d4.md)
Modules: [rbac](../modules/rbac/README.md), [navigation](../modules/navigation.md)
Head commit: `8bdcb7a` · Team mode: team · QA holder: Mikael (holds SA, ARC, BE, FE, QA)
Result: PASS (automated BB and WB rows; no manual browser run) · Sign-off: Mikael Aditya N, 2026-12-18

## Environment

- API: none · Web: none (Vitest only; the user chose no browser run for this change) · Database: none
- Accounts per role: fixtures only (`makeSession`); the presets come from `@ticketing/shared/rbac/permission-presets`
- Tools: Vitest 5 with jsdom, `bun run --cwd apps/web test:logic` and `test:ui`

## Black box

Cases from rbac AC24, run as automated tests through the hook `useNavigation` and the component `SidebarNav`. This is not a manual run in the web app.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC24 | main | Session with the Pemohon preset; read the sidebar | No entry "Dashboard" | No `/` link | PASS | `use.navigation.test.tsx` → "hides Dashboard for Pemohon preset" |
| BB2 | AC24 | main | Staf IT preset | No entry "Dashboard" | No `/` link | PASS | same file → "hides Dashboard for Staf IT preset" |
| BB3 | AC24 | main | Admin IT preset | No entry "Dashboard" | No `/` link | PASS | same file → "hides Dashboard for Admin IT preset" |
| BB4 | AC24 | boundary | Combinations of presets and one ticket key: Pemohon and Staf IT, Staf IT and Admin IT, Pemohon and Admin IT, all three presets, only `ticket:read-own` | No entry "Dashboard" | No `/` link | PASS | same file → "hides Dashboard for Pemohon and Staf IT", "…for Staf IT and Admin IT", "…for Pemohon and Admin IT", "…for all three presets", "…for only ticket:read-own" |
| BB10 | AC24 | main | Greeting-page condition: a person whose home page is a ticket page (`ticket:read-own`) opens the sidebar in the component | Only "Tiket Saya"; no "Dashboard" | `linkNames()` is `["Tiket Saya"]` | PASS | `sidebar-nav.test.tsx` → "hides Dashboard from a person whose home page is a ticket page (AC24)" |
| BB5 | AC24 | main | Only `activity-log:read` | Entry shows, opens `/` | Links `/` and `/activity-log` | PASS | same file → "shows Dashboard for a person who holds only a foundation key" |
| BB6 | AC24 | main | `is_system` without a key | Entry shows | `/` is the first link | PASS | same file → "shows Dashboard for an is_system account without a ticket key, though the bypass adds ticket:read-all"; `sidebar-nav.test.tsx` → "shows Dashboard to an is_system account without a ticket key (AC24)" |
| BB7 | AC24 | negative | `is_system` with `ticket:read-own` | No entry "Dashboard" | No `/` link | PASS | `use.navigation.test.tsx` → "hides Dashboard for an is_system account that holds a ticket read key" |
| BB8 | AC24 | negative | Person with no key (Akses ditolak) | No entry "Dashboard" | Sidebar empty | PASS | `use.navigation.test.tsx` → "keeps the own-account link and shows no sidebar entry without permissions" |
| BB9 | AC24 | main | Menu search catalog | Lists `/` only when the entry shows | Matches | PASS | `use.navigation.test.tsx` → "keeps the menu search in step: the catalog lists / only when the entry shows" |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR12 | `apps/web/src/components/layout/sidebar.config.ts:155` (`isItemAllowed`) | `item.home` equals the given kind: show. Other kind or none: hide (fail closed) | `sidebar.permissions.test.ts` → "hides Dashboard when the home page is assignments", "…worklist", "…mine", "…denied" (one `it.each`); "hides Dashboard when the home kind is unknown, whatever keys the person holds"; "shows Dashboard when the home page is the greeting page, first in the menu" | PASS | |
| WB2 | BR12 | `apps/web/src/components/layout/use.navigation.ts:19` | No session gives no kind. The kind comes from `homeFor` on the session keys, not the effective keys | `use.navigation.test.tsx` → BB6 and BB7 (the bypass adds `ticket:read-all`, the kind stays `dashboard`) | PASS | One home rule: `homeFor` is the only copy |
| WB3 | BR12 | `apps/web/src/components/layout/use.navigation.ts:15,24` (`useMemo`) | The memo depends on `user`, so a changed session updates the menu | `use.navigation.test.tsx` → "updates visible menus after permission changes" | PASS | |
| WB4 | BR12 | `apps/web/src/components/layout/sidebar-nav.tsx:252`, `apps/web/src/components/layout/menu-search.tsx:19` (both call `useNavigation`) | The two views read the filtered groups. The active-entry code is not edited | `sidebar-nav.test.tsx` → "marks only the link of the current path as active" and "marks only Dasbor IT as current on /ticket/dashboard, not Tiket Saya"; `menu-search.test.tsx` → "shows all available destinations with their group"; `navigation-search.test.ts` → "lists every destination once" | PASS | Those tests set a session with a foundation key; assertions are unchanged |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-18-dashboard-entry-d4-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna`, round 1, verdict APPROVED after one low finding fixed, record `docs/reviews/2026-12-18-dashboard-entry-d4-r1.md`.

Gates run in this session: `bun run --cwd apps/web gate` exit 0; `test:logic` exit 0; `test:ui` exit 0; `check:security` PASS. `build` did not run: no route or config changed.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | Code review r1 | The preset table lacked two combinations | FE | fixed in `8bdcb7a` |

## Sign-off

- [x] Every BB and WB row is PASS (test titles checked against the test files after QA review round 1).
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.
- [ ] Manual black box run in the web app: not done. The BB rows are automated component and hook tests (Vitest). The orchestrator spec set no browser run for this change; the menu rule is covered by the hook and component tests.

QA sign-off: Mikael Aditya N, 2026-12-18 (the user signed in the orchestrator session after QA final review r4 was APPROVED and `ci-ok` was green on `9321165`).
