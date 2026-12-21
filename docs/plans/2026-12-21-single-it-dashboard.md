# Plan: Single IT dashboard as the home page

Date: 2026-12-21 · Branch: `bugfix/single-it-dashboard` (flow §2.0; escalated to Standard by the discovery of 2026-12-20) · Tier: Standard (frontend only, one track)
Modules: [dashboard](../modules/dashboard/README.md) ([UI](../modules/dashboard/ui.md)); delta in [navigation](../modules/navigation.md), [rbac UI](../modules/rbac/ui.md), [ticket dashboard](../modules/ticket/dashboard/README.md).

## Change brief

- Remove the greeting page "Dashboard" and its sidebar and menu-search entry. `/` stays the home address and only chooses a destination (BR1).
- With effective `ticketing:dashboard:read`, home opens Dasbor IT, and Dasbor IT is the first sidebar entry (BR2). Otherwise the ticket order stays (BR3). Another Ticketing key opens the first visible sidebar destination, else Profil (BR4). No Ticketing key keeps Akses Ditolak (BR5). The dashboard guard and the API check stay (BR6).
- Why: the user sees two dashboard pages and wants one (2026-12-21 request item 2; Q1 of 2026-12-20).
- Codebase findings: `docs/modules/dashboard/README.md` → Codebase findings (evidence at `17807d27`). Rechecked at `92a572a2` (the merge of `origin/dev`): `home-page.ts:21-28`, `index.tsx:21-30`, and `sidebar.config.ts:78,91` match the findings; `git diff 3888d521..92a572a2` leaves these files unchanged.
- Contract lock: none. No Prisma, `@ticketing/shared`, endpoint, or permission change. The approved plan commit is the hand-off SHA.
- Reuse: `homeFor` (`apps/web/src/features/auth/home-page.ts`), `filterSidebarGroups` and `SIDEBAR_GROUPS` (`sidebar.config.ts`), `usePermissions` (effective keys), `requirePermission` on `/ticket/dashboard`.
- Non-goals: dashboard cards, ticket filters, ERP presets, API checks (`README.md` → Problem and impact).
- Conflict note: `feature/remove-integration-api` also edits `sidebar.config.ts` (removes "Integrasi API"). The branch that merges second resolves the one-hunk conflict.

## Per position

Hand-off order: SA → ARC → FE → ARC (records) → QA. Team mode; `BE` is `n/a`.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Kujangga | T1–T3 | Ready stop passed (2026-12-20, `f8817567`, `5ecee741`); SA hand-off note in `README.md` → Ready | ARC (Mikael) |
| ARC | Mikael | T4–T5, T10–T11 | Start bundle approved, `self-review ARC`, approved plan commit = hand-off SHA; records done | FE (Mikael); after T11: QA (Mikael) |
| FE | Mikael | T6–T9 | Logic and UI tests, web gate, and build green; security self-review | ARC (Mikael) |
| QA | Mikael | T12–T15 | CODE branch review `APPROVED`, QA report PASS, sign-off | User (end stop) |

The full gate (`frontend-verify`) runs once on the final commit in `branch-finish` §2. It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/dashboard/README.md`, `docs/modules/dashboard/ui.md` | `feature-discovery`, `module-documentation` | – | Done: `f8817567`, `5ecee741`; Ready 2026-12-20 | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`, copied from the SA hand-off note | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Next ARC (Mikael). SA stops | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC`: plan checklist; AC1–AC13 map to a Verification | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Approved plan commit is the hand-off SHA; next FE (Mikael). ARC stops | T4 |
| T6 | fe | FE | logic | `apps/web/src/features/auth/home-page.ts`, `apps/web/src/test/auth/home-page.test.ts` | `frontend-auth`, `frontend-testing` | FS01, FT05 | Cases fail first for BR2 (dashboard key and system account first), BR3, BR4 (first visible destination, then Profil), BR5: `bun run --cwd apps/web test:logic src/test/auth/home-page.test.ts`; `bun run --cwd apps/web typecheck` (see N1) | T5 |
| T7 | fe | FE | route, ui | `apps/web/src/app/(application)/index.tsx`, `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/components/layout/use.navigation.ts` (remove the `home` gate, N3), `apps/web/src/test/dashboard/home-redirect.test.ts`, `apps/web/src/test/dashboard/dashboard.test.tsx` (delete with the greeting), `apps/web/src/test/layout/{sidebar.permissions,navigation-search,navigation-target,sidebar.active-path}.test.ts`, `apps/web/src/test/layout/{use.navigation,menu-search,sidebar-nav}.test.tsx`, `apps/web/src/test/ticket/ticket-route.test.ts` (the tab title of `/`; added during T7) | `frontend-route`, `frontend-auth`, `frontend-ui`, `frontend-testing` | FA01, FS01, FT05, DS-F01 | Cases fail first for AC1 (no greeting link), AC3, AC4 (one Dasbor IT entry, first), AC8, AC9, AC11 (no redirect while pending), AC12 (denied bookmark lands without a loop), AC13: `bun run --cwd apps/web test:logic src/test/dashboard src/test/layout`; `bun run --cwd apps/web test:ui src/test/layout src/test/dashboard`; `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web build`; the scan of N4 | T6 |
| T8 | fe | FE | self-review | – | `frontend-security-review` | – | Affected tests, web typecheck, build green; security evidence file; ledger row `self-review FE` | T7 |
| T9 | fe | FE | hand-off | – | none (hand-off) | – | FE commits on the plan branch; next ARC (Mikael). FE stops | T8 |
| T10 | docs | ARC | docs | `docs/modules/dashboard/{README,ui}.md` (status `implemented`), `docs/modules/navigation.md` (Home page, D4 replaced), `docs/modules/rbac/ui.md` (home table and flowchart), `docs/modules/rbac/README.md` (BR12 and AC24 superseded notes), the home banners and greeting rows of `docs/modules/{auth/ui,department/ui,ticket/ui,ticket/assignment/ui,ticket/dashboard/ui}.md`, `docs/modules/ticket/dashboard/README.md` (S12 Q8 superseded note), `docs/modules/README.md` (index row), `docs/prd/README.md` (old greeting row closed; new row `qa`, `Next: QA`) | `module-documentation` | – | Links resolve; `bun run team:queue` passes; committed before the CODE branch review | T9 |
| T11 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit; next QA (Mikael). ARC stops | T10 |
| T12 | qa | QA | black box | `docs/qa/2026-12-21-single-it-dashboard.md` → Black box | `frontend-testing` | – | One BB case per AC1–AC13; AC2, AC5, AC10, AC12 by a browser check with the presets; every row PASS | T11 |
| T13 | qa | QA | white box | same file → White box, Security review | `frontend-security-review`, `frontend-code-review` | – | One WB row per BR1–BR6 with `path:line` and its test; security evidence PASS; CODE branch review `APPROVED` | T11 |
| T14 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` | T12, T13 |
| T15 | qa | QA | hand-off | same file → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`; end stop. QA stops | T14 |

Notes:
- N1 (home inputs): BR2 reads the effective dashboard key (the session key, or the system exception of `packages/shared/src/rbac/scope.ts:6`), while BR3 keeps the session ticket keys (the system bypass must not pick Penugasan Tiket, `home-page.ts:15-17`). BR4 needs the visible sidebar order. Pass these as inputs to `homeFor`; keep it a pure function. The `home` gate of `SidebarItemConfig` loses its only user (the greeting entry, `sidebar.config.ts:78`), so T7 removes it with its filter arguments (see N3).
- N3 (callers of removed symbols, grep at `92a572a2`): `Dashboard` from `(application)/index.tsx` has one caller, `test/dashboard/dashboard.test.tsx:5`, deleted in T7. `HomeKind` and the `home` gate: `sidebar.config.ts:16,60,78,153-155,182,210`, `use.navigation.ts:19-22`, `test/layout/sidebar.permissions.test.ts:10,17,187`. T7 removes the gate, the `home` argument of `filterSidebarGroups` and `filterSidebarItems`, and the `"dashboard"` member of `HomeKind` if `homeFor` no longer returns it. Verification adds the grep of N4.
- N4 (scan): `grep -rnE "home: \"|HomeKind|from \"@/app/\(application\)/index\"" apps/web/src` lists only the files that T6 and T7 keep on purpose; the T7 self-review row records the list.
- N2 (loop guard, AB1): `requirePermission` sends a denied dashboard visit to `/` (`require-permission.ts:45`). Home picks Dasbor IT only with the effective key, so a denied visitor never returns to the dashboard.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| fe | FE (Mikael) via this session, `claude:claude-opus-5-5` | `bugfix/single-it-dashboard` | `apps/web/src/features/auth/home-page.ts`, `apps/web/src/app/(application)/index.tsx`, `apps/web/src/components/layout/`, `apps/web/src/test/auth/home-page.test.ts`, `apps/web/src/test/dashboard/`, `apps/web/src/test/layout/` | `apps/api/`, `packages/` |
| docs | ARC (Mikael), this session | same branch, after T9 | `docs/modules/`, `docs/prd/README.md`, the plan ledger | `apps/`, `packages/` |
| qa | QA (Mikael) | same branch, after T11 | `docs/qa/2026-12-21-single-it-dashboard.md`, its review records, the plan ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Execution mode: `1` (Full execution; start bundle approved by the user 2026-12-21)
- Transport: `inline`
- Orchestrator: none
- Doc author: SA Kujangga (Codex GPT-6, per the SA hand-off note); ARC this session `claude:claude-opus-5-5` (plan)
- Doc reviewer: `codex:gpt-6-luna`, effort medium, for the combined DESIGN+PLAN review (user choice 2026-12-21; the user accepted that the module docs review is not independent: SA wrote them with Codex GPT-6)
- Main executor (fe): this session, `claude:claude-opus-5-5` (user choice 2026-12-21)
- Parallel executors: none
- Code reviewer: `codex:gpt-6-luna`, effort medium (user choice 2026-12-21)
- Review cap: Standard, PLAN 2, CODE branch 2
- Finish: push + draft PR + CI check (user choice 2026-12-21)
- GitHub tracking: `no`
- Team mode: `team`
- Positions: `SA=Kujangga; ARC=Mikael; BE=n/a; FE=Mikael; QA=Mikael`
- QA report: `docs/qa/2026-12-21-single-it-dashboard.md` (scope: AC1–AC13, BR1–BR6 of the module README)
- Contract SHA: `n/a`
- Fork SHA: `n/a` (one track on the plan branch)
- Base commit: `PENDING`
- Environment per track: `n/a` (Vitest only; no database)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | codex:gpt-6 (Kujangga) | 5ecee741 | – | – | Copied from the SA hand-off note: each rule has an example; ui.md covers AC1–AC13; boundary cases (mixed keys, missing keys, pending session, empty navigation, denied bookmark); permission matrix 7 actions × 7 accounts |
| merge dev | – | claude:claude-opus-5-5 | 5ecee741 → 70d6ee84 | `git merge --no-edit origin/dev` | 0 | Branch was 123 commits behind; docs-only branch, no conflict |
| self-review ARC | – | claude:claude-opus-5-5 | 70d6ee84 → plan commit | feature-plan checklist | – | Every task has Owner, skill, rules, Verification; AC1–AC13 map to T6, T7, T12; BR1–BR6 map to T13; no contract; one track owns every app path |
| DESIGN+PLAN r1 | – | codex:gpt-6-luna (medium) | 92a572a2 | codex exec -s read-only -c approval_policy=never | 0 | Two BLOCKED attempts (approval rejects; prompt too wide), then REVISE: F3, F4, F6 accepted; F1, F2, F5 rejected with evidence; fixed in b49fceac |
| DESIGN+PLAN r2 | – | codex:gpt-6-luna (medium) | b49fceac | codex exec -s read-only -c approval_policy=never | 0 | APPROVED |
| FE | T6 | claude:claude-opus-5-5 | 6d5023b5 → 2151982a | `bun run --cwd apps/web test:logic src/test/auth/home-page.test.ts` | 1 → 0 | RED 5 fail → GREEN 10 pass; no lesson |
| FE | T7 | claude:claude-opus-5-5 | 2151982a → 73d2d483 | test:logic layout, dashboard, auth; test:ui; web gate; build | 0 each | RED 4 fail with the old index → GREEN; 205 logic, 777 ui; ticket-route.test.ts title added to T7 Files; no lesson |
| security | T6, T7 | claude:claude-opus-5-5 | 73d2d483 → 1af24dff | frontend-security-review; check:security | 0 | docs/reviews/2026-12-21-single-it-dashboard-fe-security.md: no findings, PASS (25 files) |
| self-review FE | – | claude:claude-opus-5-5 | 1af24dff | frontend-security-review checklist | – | Guard keys of every sidebar destination match its `perm`, so no redirect loop; no `"*"` logic, effectiveKeys only |
| hand-off FE | – | claude:claude-opus-5-5 | 1af24dff | – | – | FE → ARC (Mikael, same holder): records T10 |
| ARC records | T10 | claude:claude-opus-5-5 | 1af24dff → fb8b2f38 | `bun run team:queue`; link targets exist | 0 | dashboard docs implemented; navigation.md and rbac/ui.md home tables rewritten; rbac/README.md BR12/AC24 and ticket/dashboard S5 D1/AC4/Q8 marked superseded (rbac/README.md added to T10 Files); old greeting PRD row removed (no "removed" status exists), its history moved to the new row, now `qa`, Next QA; no lesson |
| hand-off ARC | T11 | claude:claude-opus-5-5 | fb8b2f38 | – | – | ARC → QA (Mikael, same holder): CODE branch review, QA report |
| CODE r1 | – | codex:gpt-6-luna (medium) | 681d1f43 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (high, FS01) rejected with evidence (scope.ts:7, permissions.ts:25); invariant test added in d40daaae (11 pass, typecheck 0); docs/reviews/2026-12-21-single-it-dashboard-code-r1.md |
| CODE r2 | – | codex:gpt-6-luna (medium) | a532b8e8 | codex exec -s read-only -c approval_policy=never | 0 | APPROVED, no findings; docs/reviews/2026-12-21-single-it-dashboard-code-r2.md |
| QA | T12, T13 | claude:claude-opus-5-5 | deeccc23 | evidence read from the tests; CODE r2 APPROVED | – | docs/qa/2026-12-21-single-it-dashboard.md: 13 BB + 6 WB PASS in Vitest; Q1 (medium) open: browser check of AC2, AC5, AC10, AC12 not run (needs user yes + live ERP); Result PENDING |
| QA final r1 | – | codex:gpt-6-luna (medium) | 7481d4ce | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (head commit) rejected, wording fixed in 6de4950e |
| QA final r2 | – | codex:gpt-6-luna (medium) | 6de4950e | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium, Result format and test titles) accepted and fixed; Result FAIL (Q1 open) |
| final verify | – | claude:claude-opus-5-5 | 6de4950e | check:bun; protected-branch; commit-msg; web gate; test:ui; build; parity --strict; check:security | 0 each | gate 861 logic, 777 ui; security-quality: PASS (33 changed files, 1 security scope(s)) |
| QA final r3 | – | codex:gpt-6-luna (medium) | 680bcac7 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium, AC1 shell proof) accepted |
| FE fix | – | claude:claude-opus-5-5 | 680bcac7 → baa3197f | `bun run --cwd apps/web test:logic src/test/dashboard/home-redirect.test.ts`; web typecheck | 1 → 0; 0 | RED on the old index.tsx (5 fail) → GREEN 11 pass; test-only delta, reviewed in QA final r4 (CODE cap 2 already used); no lesson |
| QA final r4 | – | codex:gpt-6-luna (medium) | 504a24f5 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium, BB1 system-account sidebar and search) accepted |
| FE fix | – | claude:claude-opus-5-5 | 504a24f5 → 83f88417 | `bun run --cwd apps/web test:logic src/test/layout/use.navigation.test.tsx`; web typecheck | 1 → 0; 0 | RED on the 3888d521 navigation code → GREEN 14 pass; test-only delta reviewed in QA final r5; no lesson |
| QA final r5 | – | codex:gpt-6-luna (medium) | 870d6886 | codex exec -s read-only -c approval_policy=never | 0 | REVISE: F1 (medium, Result line format) accepted and fixed; cap 5 reached, no round 6 (stop rule: user decides) |
| self-review QA | T14 | claude:claude-opus-5-5 | – | docs/qa/README.md checklist | – | 13 BB + 6 WB PASS in Vitest; security PASS; CODE r2 APPROVED; Result FAIL only for Q1 (browser check not run) |
| QA browser | – | claude:claude-opus-5-5 | be7fd027 | Playwright Chromium on scratch API/web, sessions minted with startSession | 0 | Q1 fixed: browser cases PASS; QA Result PASS; scratch DB dropped, Redis db 5 flushed |
| QA final r6–r7 | – | codex:gpt-6-luna (medium) | 201c3bb4, 3d4e6f1a | codex exec -s read-only -c approval_policy=never | 0 | r6 REVISE (BB12 wording) fixed; r7 APPROVED; past the cap on the user's merge instruction |
| merge dev | – | claude:claude-opus-5-5 | e64a43bf → 64d9f59e | `git merge --no-edit origin/dev` (after #212) | 0 | Conflicts in sidebar.config.ts, 5 layout tests, auth/ui.md, navigation.md, prd/README.md resolved to keep both removals; restored the `filterSidebarItems` tests that T7 had dropped |
| FE fix | – | claude:claude-opus-5-5 | 64d9f59e → 67ea6c36 | web gate; test:ui; build; parity --strict; check:security | 0 each after the fix | test:ui 1 fail (option count 12) → 754 pass; gate 849 logic; `security-quality: PASS (33 changed files, 1 security scope(s))` |
| CODE delta | – | codex:gpt-6-luna (medium) | 67ea6c36 | codex exec -s read-only -c approval_policy=never | 0 | APPROVED, no findings |
