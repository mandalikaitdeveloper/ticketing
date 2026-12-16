# Review: rename-drp-to-ticketing — CODE branch r1 (3 slices)

Reviewed commit: `39ec187` (delta `fa42983..39ec187` plus the branch against the plan) · Reviewer: AGY CLI 1.5.28, model `gemini-4-neon-high`, effort `high`, `agy --mode plan --sandbox`
Author: Claude Code (`claude-opus-5-5`) · Prompts: `/tmp/rename-drp-to-ticketing/code-branch/slice{1,2,3}.spec.txt` (template `/tmp/rename-drp-to-ticketing/code-branch/template.txt`)

## Slice 1 reply (verbatim)

Verdict: REVISE
Summary: [Certain] The API code, test renames, and `sync-postman.ts` push guard in slice 1 (`39ec187`) are sound, with no runtime regression or broken code reference. Three medium documentation/contract contradictions remain in `ticketing.postman_collection.json` and `apps/api/README.md` (removed modules still advertised and the old `SSO-LOGIN` cookie still referenced), alongside four low-severity comment/test/timeout items.

Findings:
- id: F1
  severity: medium
  rule: S24
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/postman/ticketing.postman_collection.json:4
  evidence: "`info.description` still lists removed DRP modules: `\"Endpoints of Ticketing (from the DRP foundation): SSO session, own session identity, activity log, integration clients, the finished goods catalog, the warehouses, and the integration API auth. ...\"`. Those modules and their Postman folders were removed in T4 and T13 (ADR 0011 item 5; `apps/api/src/modules/application/app.routes.ts` mounts only `me`, `activity-logs`, and `integration-clients`)."
  fix: "Remove `, the finished goods catalog, the warehouses` from `info.description` so it lists only the kept surfaces (`SSO session, own session identity, activity log, integration clients, and the integration API auth`)."
- id: F2
  severity: medium
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/postman/ticketing.postman_collection.json:74
  evidence: "Lines 74 (`SSO login (start)`) and 107 (`SSO callback`) still reference the old cookie name `SSO-LOGIN` (`\"Sets the SSO-LOGIN cookie.\"` and `\"Needs the SSO-LOGIN cookie.\"`). The live cookie is `TICKETING-SSO-LOGIN` (`/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.controller.ts:14`, ADR 0011 item 3, plan AC4)."
  fix: "Replace `SSO-LOGIN` with `TICKETING-SSO-LOGIN` at lines 74 and 107 of `ticketing.postman_collection.json`."
- id: F3
  severity: medium
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/README.md:13
  evidence: "Under `## Features`, line 13 still states `- Read-only finished goods catalog from ERP-FLAMBOYAN.`, directly contradicting line 41 of the same file (`Ticketing calls no ERP Integration API: the catalog modules and ERP_INTEGRATION_* of the DRP foundation are removed (ADR 0011).`) and ADR 0011 item 5."
  fix: "Delete line 13 (`- Read-only finished goods catalog from ERP-FLAMBOYAN.`)."
- id: F4
  severity: low
  rule: G14
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.service.ts:28
  evidence: "JSDoc on `beginLogin` still names the old cookie: `/** Store the login record and build the ERP authorize URL (BR1). The login id goes into the SSO-LOGIN cookie. */`. The controller sets `TICKETING-SSO-LOGIN` (`sso.controller.ts:14`)."
  fix: "Update `SSO-LOGIN` to `TICKETING-SSO-LOGIN` in the JSDoc comment."
- id: F5
  severity: low
  rule: G14
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.ts:5-6
  evidence: "The top comment has duplicated wording left by the scripted rename: `There is no default UID: the DRP foundation default` / `of the DRP foundation pointed at its own collection (ADR 0011, plan AC10).`"
  fix: "Rewrite lines 5–6 cleanly (for example: `There is no default UID: the default of the DRP foundation pointed at its own collection (ADR 0011, plan AC10).`)."
- id: F6
  severity: low
  rule: T01
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.test.ts:28-35
  evidence: "`\"a refused target makes no network call\"` only calls `pushCollection` with `DRP_COLLECTION_UID`. Plan T13 Verification and AC10 specify testing both an empty UID and the old DRP UID through `pushCollection` with a fake `fetch` (`an empty UID and the old DRP UID are refused with zero network calls (AC10)`). Missing/empty UIDs are currently asserted only on `resolvePushTarget` (lines 12–16)."
  fix: "Cover omitted (`{ POSTMAN_API_KEY: \"PMAK-dummy\" }`), empty (`\"\"`), and whitespace (`\"   \"`) `POSTMAN_COLLECTION_UID` in the `pushCollection` test alongside `DRP_COLLECTION_UID`, asserting `result.ok === false` and `fetchImpl` is never called."
- id: F7
  severity: low
  rule: C04
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.ts:43-47
  evidence: "`pushCollection` invokes `fetchImpl(...)` without a timeout (`signal: AbortSignal.timeout(...)`). Rule C04 requires timeouts on outbound `fetch` calls."
  fix: "Pass `signal: AbortSignal.timeout(30_000)` in the `fetchImpl` request options and update the call-shape assertion in `sync-postman.test.ts`."

Coverage:
- Requirements and standards read: [AGENTS.md](file:///Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md), [2026-12-16-rename-drp-to-ticketing.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md) (T13, T14, T15, AC1, AC4, AC5, AC10, AC11, N5, N8, Ownership, Ledger), [0011-ticketing-foundation.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0011-ticketing-foundation.md), [backend-code-review/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-code-review/SKILL.md), [rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-dev-flow/references/rules.md), [typescript-code.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-dev-flow/references/rules/typescript-code.md), [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md), and [2026-12-16-rename-drp-to-ticketing-code-be-r2.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-code-be-r2.md).
- Diffs and gate output read: [slice1.diff](file:///tmp/rename-drp-to-ticketing/code-branch/slice1.diff), [api-rest.diff](file:///tmp/rename-drp-to-ticketing/code-branch/api-rest.diff), [postman.diff](file:///tmp/rename-drp-to-ticketing/code-branch/postman.diff), and [parity.txt](file:///tmp/rename-drp-to-ticketing/code-branch/parity.txt) (`0 error, 0 warn`).
- Slice 1 files inspected in full at `39ec187`: [sync-postman.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.ts), [sync-postman.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.test.ts), [seed-integration-client.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/seed-integration-client.ts), [.gitignore](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/.gitignore), [seed-guard.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/lib/seed-guard.test.ts), [backchannel.route.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/auth/sso/backchannel.route.test.ts), [sso.callback.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/auth/sso/sso.callback.test.ts), [auth.service.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/auth.service.ts), [sso.service.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.service.ts), and [README.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/README.md).
- Cross-checked supporting API files and docs: [ticketing.postman_collection.json](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/postman/ticketing.postman_collection.json), [package.json](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/package.json), [sso.controller.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.controller.ts), [sso.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.route.ts), [auth.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/auth.route.ts), [app.routes.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/application/app.routes.ts), [activity-log.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/application/activity-log/activity-log.route.ts), [integration-client.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/application/integration-client/integration-client.route.ts), [me.route.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/application/me/me.route.ts), [env.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/config/env.ts), [seed-guard.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/lib/seed-guard.ts), [helpers.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/auth/sso/helpers.ts), [apps/api/docs/README.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/README.md), [CONVENTIONS.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/CONVENTIONS.md), [DATABASE.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/DATABASE.md), [ERROR_HANDLING.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/docs/ERROR_HANDLING.md), and [LICENCE.md](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/LICENCE.md).

Limitations:
- Read-only review per instructions: no shell commands, test suites, typechecks, `postman:validate`, `check:security`, or the N8 `git grep` scan were executed; relied on static file inspection at `39ec187`, the provided diffs, and the author-reported verification outputs.
- Slices 2 and 3 of the branch delta (root docs, `docs/`, `.agents/` skills, `.claude/`, `.gemini/`, and lessons L160–L161) are outside this slice and were not inspected.

## Slice 2 reply (verbatim)

Verdict: REVISE
Summary: Slice 2 has 5 medium findings and 4 low findings in the living docs and plan ledger at `39ec187`. The auth module docs still name the old `SSO-LOGIN` cookie and `:4001` callback proxy, `AGENTS.md` still pins Bun `1.3.14`, a scripted rename corrupted a historical date note in `docs/DESIGN.md`, and the plan ledger is missing the `T15 fix` row cited by `L160` and `L161`.

Findings:
- id: F1
  severity: medium
  rule: ADR 0011 item 3 / AC4
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/flow.md:40,43,44 (also /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/api.md:29 and /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/README.md:74)
  evidence: `docs/modules/auth/flow.md` lines 40, 43, and 44 still document the login cookie as `SSO-LOGIN` (`Set-Cookie SSO-LOGIN=<login id>`, `Cookie SSO-LOGIN`, `every response clears SSO-LOGIN`), contradicting line 109 of the same file (`TICKETING-SSO-LOGIN`). `docs/modules/auth/api.md:29` and `docs/modules/auth/README.md:74` (AC5) also still say `SSO-LOGIN`. Actual code in `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/modules/auth/sso/sso.controller.ts:14` sets `LOGIN_COOKIE_NAME = "TICKETING-SSO-LOGIN"`.
  fix: Replace `SSO-LOGIN` with `TICKETING-SSO-LOGIN` in `docs/modules/auth/flow.md:40,43,44`, `docs/modules/auth/api.md:29`, and `docs/modules/auth/README.md:74`.
- id: F2
  severity: medium
  rule: ADR 0011 item 3 / AC11
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/flow.md:42
  evidence: Line 42 of the login sequence diagram reads `E-->>U: 302 /api/auth/sso/callback?code&state (via the :4001 proxy)`. This contradicts lines 87 and 103 of the same file (`http://localhost:4000/api/auth/sso/callback`), `docs/modules/auth/api.md:33-35` (which states the Vite `/api` proxy returns 404 on browser navigations and dev uses `:4000`), and `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/config/env.ts:61`.
  fix: Update `docs/modules/auth/flow.md:42` so it reflects the API origin (`:4000` in development; web origin reverse proxy in production) instead of `(via the :4001 proxy)`.
- id: F3
  severity: medium
  rule: ADR 0011 item 7 / AC9
  path: /Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md:139
  evidence: The `## Stack` table still states `| Runtime and tooling | Bun 1.3.14 (pinned), Turborepo 2.x, TypeScript 7 |`, contradicting `/Users/mandalika/Documents/Mandalika/ticketing/package.json:5` (`"packageManager": "bun@1.4.5"`), ADR 0011 item 7, and AC9.
  fix: Update `AGENTS.md:139` to `Bun 1.4.5 (pinned)` (and update the Stack checked date if appropriate).
- id: F4
  severity: medium
  rule: N5 (historical meaning corrupted by scripted rename)
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md:866-867
  evidence: Lines 866-867 now read `Inventaris kode DRP foundation refactor/drp-foundation (dicek ulang 2026-11-17 setelah pemotongan Ticketing; sebelumnya main @ 1b4bbcff, 2026-10-14).` Replacing `pemotongan DRP` with `pemotongan Ticketing` makes the 2026-11-17 history factually wrong (Ticketing was copied from the DRP foundation on 2026-12-16).
  fix: Change `setelah pemotongan Ticketing` at `docs/DESIGN.md:867` to `setelah pemotongan DRP foundation` (preserves historical meaning and matches the N8 `(c)` origin phrase).
- id: F5
  severity: medium
  rule: Plan ledger / evidence integrity
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:223-224 (referenced by /Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L160-rename-scan-before-review.md:24 and /Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L161-typecheck-every-ts-task.md:24)
  evidence: Both `L160:24` (`Ticketing rename plan ledger row T15 fix; the scan output in the T15 commit message.`) and `L161:24` (`Ticketing rename plan ledger row T15 fix.`) point to a `T15 fix` row in the plan ledger. At `39ec187`, `docs/plans/2026-12-16-rename-drp-to-ticketing.md` ends at line 224 (`T14`, `11ee3dd → 8256d11`) and has no `T15 fix` row covering `8256d11..39ec187`.
  fix: Append the `T15 fix` ledger row in `docs/plans/2026-12-16-rename-drp-to-ticketing.md` with the `8256d11 → 39ec187` commit range, verification commands/results, and references to `L160` and `L161`.
- id: F6
  severity: low
  rule: ADR 0011 item 4 / AC4
  path: /Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md:358 (also /Users/mandalika/Documents/Mandalika/ticketing/docs/ai-development-flow.md:365)
  evidence: `AGENTS.md:358` states `(the name must contain _test)` and `docs/ai-development-flow.md:365` states `The test database name must contain _test: assertCurrentTestEnvironment() ... refuses any other name`. Under ADR 0011 item 4 and `/Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts:18-20,43`, the guard now rejects any `_test` name that does not match `ticketing…_test` (such as `drp_test` or `other_test`).
  fix: Update both sentences to state that the test database name must match `ticketing…_test`.
- id: F7
  severity: low
  rule: AC1 / repo identity clarity
  path: /Users/mandalika/Documents/Mandalika/ticketing/GEMINI.md:4
  evidence: Line 4 reads `Entry point for Google Antigravity (agy), the Antigravity IDE, and Gemini agents in **Ticketing** (drp-mwsh).` `drp-mwsh` is the upstream DRP repository (`docs/architecture/0011-ticketing-foundation.md:10`), not Ticketing (`package.json:2` is `"name": "ticketing"`).
  fix: Change `**Ticketing** (\`drp-mwsh\`)` to `**Ticketing** (\`ticketing\`)` or `**Ticketing**`.
- id: F8
  severity: low
  rule: Writing standard (`docs/conventions/writing-standard.md`)
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md:95
  evidence: Line 95 reads `1. Copy the API key immediately. The Ticketing shows the key one time only.` The scripted rename of `DRP` → `Ticketing` left the definite article `"The"` before `"Ticketing"`.
  fix: Change `The Ticketing shows the key one time only.` to `Ticketing shows the key one time only.`.
- id: F9
  severity: low
  rule: ADR 0011 traceability
  path: /Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md:146 (also /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/flow.md:116 and /Users/mandalika/Documents/Mandalika/ticketing/docs/modules/auth/README.md:9,34-35)
  evidence: `AGENTS.md:146` (`key prefix ticketing (ADR 0009)`) and `docs/modules/auth/flow.md:116` (`prefix ticketing (ADR 0009)`) attribute the `ticketing` BullMQ prefix only to ADR 0009, which still records `drp` as history (compare `apps/api/src/config/queue.ts:15` which cites `(ADR 0009, ADR 0011)`). Similarly, `docs/modules/auth/README.md:9` cites only `0007-drp-foundation` and lines `34-35` still describe permissions as an ERP-side copy rather than referencing ADR 0011 and `docs/integration/ticketing-permissions.json`.
  fix: Add `ADR 0011` alongside `ADR 0009` in `AGENTS.md:146` and `docs/modules/auth/flow.md:116`, and link `0011-ticketing-foundation` plus the manifest workflow in `docs/modules/auth/README.md:9,34-35`.

Coverage: Checked `/tmp/rename-drp-to-ticketing/code-branch/slice2.diff`, `/tmp/rename-drp-to-ticketing/code-branch/docs-rest.diff`, `/tmp/rename-drp-to-ticketing/code-branch/parity.txt`, the full plan (`docs/plans/2026-12-16-rename-drp-to-ticketing.md`), `docs/conventions/writing-standard.md`, and all 10 listed slice files in full (`docs/architecture/0011-ticketing-foundation.md`, `docs/product-context.md`, `AGENTS.md`, `docs/modules/auth/flow.md`, `docs/modules/README.md`, `docs/modules/navigation.md`, `apps/web/README.md`, `docs/lessons/L160-rename-scan-before-review.md`, `docs/lessons/L161-typecheck-every-ts-task.md`, `docs/DESIGN.md`). Cross-checked claims against live code and config (`package.json`, `packages/shared/package.json`, `docs/integration/ticketing-permissions.json`, `apps/api/src/config/env.ts`, `apps/api/src/config/queue.ts`, `apps/api/src/modules/auth/sso/sso.controller.ts`, `apps/api/src/modules/auth/auth.controller.ts`, `apps/api/src/modules/auth/auth.shared.ts`, `apps/api/src/test/test-environment.ts`, `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/components/layout/account-menu.config.ts`, `apps/web/src/lib/brand.ts`, `apps/web/.env.example`, `apps/web/src/app/(application)/index.tsx`, `apps/web/src/app/(auth)/auth/{sso-error,signed-out}.tsx`, `apps/web/src/features/auth/auth.labels.ts`, `docs/modules/auth/{README,api,ui}.md`, `docs/architecture/README.md`, `docs/ai-development-flow.md`, `GEMINI.md`, `CLAUDE.md`, `.claude/CLAUDE.md`).
Limitations: Read-only review without shell access, so tests, gates, `git log`, commit messages (including the T15 commit message cited by `L160`), and the N8 whole-tree grep could not be executed independently. Slice 1 and slice 3 files (e.g., Postman collection/scripts, `.agents/` skills, API code AC1 scan fixes) were outside this slice and not inspected.

## Slice 3 reply (verbatim)

Verdict: REVISE
Summary: Core renamed identifiers, `gh.ts`, `frontend-verify`, `backend-jobs/references/setup.md`, and `print-report/references/frontend.md` match the code at `39ec187`, and strict parity is clean. Five medium findings remain where `AGENTS.md` and skill files still contradict ADR 0011 or the updated code (Bun 1.3.14 pin, superseded ADR 0007 RBAC flow and optional `group`, `REDIS_DB` and `test-environment.ts` guard rules/line refs, deleted `VITE_GOOGLE_*_SHEET_URL` vars, and wrong domain wording from the scripted rename).

Findings:
- id: F1
  severity: medium
  rule: ADR 0011 item 7 / AC9
  path: /Users/mandalika/Documents/Mandalika/ticketing/AGENTS.md:139
  evidence: The Stack table still says `| Runtime and tooling | Bun 1.3.14 (pinned), Turborepo 2.x, TypeScript 7 |`, contradicting `/Users/mandalika/Documents/Mandalika/ticketing/package.json:5` (`"packageManager": "bun@1.4.5"`), ADR 0011 Decision item 7 (`Bun pin: bun@1.4.5`), and Plan AC9.
  fix: Update `AGENTS.md:139` to `Bun 1.4.5 (pinned)` and update the Stack checked date on line 135.

- id: F2
  severity: medium
  rule: ADR 0011 Supersedes & item 2 / T12, T14
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-auth/SKILL.md:45-55
  evidence: `backend-auth/SKILL.md:46-47` treats `group` on `CATALOG` leaves as optional (`(add group when the module groups its keys in the UI)`), and `.agents/skills/backend-auth/references/rbac.md:24-25,32` omits `group` from the `CATALOG` snippet and documents `getAllPermissions()` as `[{ key, description, module, group? }]`; in code, `/Users/mandalika/Documents/Mandalika/ticketing/packages/shared/src/rbac/permissions.ts:8-9,35` now requires `group: string` on every leaf (`satisfies`) and returns `group: string`. In addition, `backend-auth/SKILL.md:52-55,101`, `backend-auth/references/rbac.md:7,38-39,59`, and `.agents/skills/frontend-auth/SKILL.md:92-94` still state `The ERP registry comes first (ADR 0007). Add the same key to the ERP registry before Ticketing uses it`, contradicting ADR 0011 lines 3–6 (explicitly supersedes that statement in favor of the manifest file) and `docs/product-context.md:44-45`, while omitting `bun run --cwd packages/shared manifest` and `docs/integration/ticketing-permissions.json`.
  fix: Update `backend-auth/SKILL.md` (Checklist A and Common mistakes), `backend-auth/references/rbac.md`, and `frontend-auth/SKILL.md` (Checklist A) to require `group` on every `CATALOG` leaf, type `getAllPermissions()` with required `group`, and document regenerating `docs/integration/ticketing-permissions.json` via `bun run --cwd packages/shared manifest` for ERP admin upload per ADR 0011. Update the matching "a real key needs the ERP registry first" notes in `backend-dev-flow/references/rules/security.md:222`, `backend-module/templates/06-tests.md:150`, `export-csv/references/reference-implementations.md:14`, `import-pipeline/templates/import.schema.md:111`, `print-report/SKILL.md:56`, and `sheet-sync/references/backend.md:123`.

- id: F3
  severity: medium
  rule: ADR 0011 items 4 & 9 / T5, T14
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/start-feature/SKILL.md:125-127
  evidence: Skills contradict the T5 changes in `apps/api/src/config/env.ts` and `apps/api/src/test/test-environment.ts`: (1) `.agents/skills/backend-dev-flow/references/bootstrap.md:55` claims `env.ts` has `Required: DATABASE_URL, PASETO_LOCAL_KEY (64 hex chars). Defaults for the rest.`, contradicting `apps/api/src/config/env.ts:45` (`REDIS_DB` is required with no default). (2) `start-feature/SKILL.md:125-127`, `.agents/skills/backend-testing/SKILL.md:55-57`, `.agents/skills/feature-execute/SKILL.md:66-68`, `.agents/skills/orchestrator/SKILL.md:87-89`, and `.agents/skills/orchestrator/references/transports.md:35-37` state the guard requires only `_test`, omitting the `ticketing…_test` rule (`test-environment.ts:18-20`) and non-empty `REDIS_DB` rule (`:31-36`). (3) Line citations shifted: `start-feature/SKILL.md:127`, `orchestrator/SKILL.md:168`, and `transports.md:37` cite `test-environment.ts:18-24` for the equal-targets check (now lines `21-28`, while `18-20` is the `ticketing…_test` check); `feature-execute/SKILL.md:68` cites `:15-31` (now `:15-36`).
  fix: Add `REDIS_DB` (no default) to `backend-dev-flow/references/bootstrap.md:55`; document the `ticketing…_test` naming rule and required `REDIS_DB` in `start-feature/SKILL.md`, `backend-testing/SKILL.md`, `feature-execute/SKILL.md`, `orchestrator/SKILL.md`, and `orchestrator/references/transports.md`; update the `test-environment.ts` line citations (or cite `assertTestEnvironment` by name).

- id: F4
  severity: medium
  rule: T8, T14 / FS05
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-dev-flow/references/rules.md:122
  evidence: Rule FS05 lists `Allowed public values (apps/web/.env.example): VITE_API_URL, VITE_API_PREFIX, VITE_GOOGLE_FG_SHEET_URL, VITE_GOOGLE_RM_SHEET_URL, VITE_BRAND_NAME.`, and `.agents/skills/frontend-dev-flow/references/setup.md:102` lists `VITE_GOOGLE_FG_SHEET_URL, VITE_GOOGLE_RM_SHEET_URL` under `apps/web/.env.example`. Both variables were removed in T8; `/Users/mandalika/Documents/Mandalika/ticketing/apps/web/.env.example:1-24` now defines only `VITE_API_URL`, `VITE_API_PREFIX`, `API_URL`, and `VITE_BRAND_NAME`.
  fix: Remove `VITE_GOOGLE_FG_SHEET_URL` and `VITE_GOOGLE_RM_SHEET_URL` from `frontend-dev-flow/references/rules.md:122` and `frontend-dev-flow/references/setup.md:102`, and add `VITE_BRAND_NAME` to the `setup.md` environment table.

- id: F5
  severity: medium
  rule: T14 / docs/product-context.md
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-dev-flow/references/rules/security.md:119-120
  evidence: Scripted `DRP` → `Ticketing` substitution produced wrong meaning in four places: (1) `security.md:119-120` states `Ticketing holds, or will hold, stock positions, replenishment plans, and demand forecast values (the modules do not exist yet)`, contradicting `docs/product-context.md` (Ticketing is an IT service desk app). (2) `.agents/skills/backend-jobs/references/long-running.md:1` H1 reads `# Long-Running Jobs — Ticketing Runs, Large Exports, Progress`, whereas lines 23, 32–37, 54 and `backend-jobs/SKILL.md:20` use `planning-run` / `planning runs`. (3) `.agents/skills/frontend-design/references/ux-writing.md:16` says `Keep abbreviations to the domain terms users already know (SKU, Ticketing)` — `Ticketing` is not an abbreviation. (4) `.agents/skills/frontend-dev-flow/references/anti-patterns.md:19-20` says `Seen in modules removed in the Ticketing cut (flow trial 2026-10-20 copied it)` — on 2026-10-20 Ticketing did not exist (row 18 above kept `DRP foundation`).
  fix: Rewrite `security.md:119-120` to describe fraud/integrity rules generically or in Ticketing terms (noting illustrative supply-chain examples where used); change `backend-jobs/references/long-running.md:1` to `# Long-Running Jobs — Planning Runs, Large Exports, Progress`; replace `(SKU, Ticketing)` in `ux-writing.md:16` with real Ticketing abbreviations (e.g., `IT`, `SSO`); restore `DRP foundation` (an N8 origin phrase) in `anti-patterns.md:19-20`.

- id: F6
  severity: low
  rule: docs/conventions/writing-standard.md
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/SKILL.md:50
  evidence: Scripted `DRP` → `Ticketing` replacement left ungrammatical articles: `an Ticketing block` (`frontend-design/SKILL.md:50,156`), `an Ticketing adaptation` (`frontend-design/references/object-and-form.md:40`), `an Ticketing action` (`module-documentation/SKILL.md:83`), `The Ticketing keeps its identity` (`frontend-design/SKILL.md:24`), `What the Ticketing takes` / `The Ticketing uses` (`frontend-design/references/visual-alignment.md:3,50`), and `The Ticketing shows the key one time only.` (`docs/conventions/writing-standard.md:95`).
  fix: Replace `an Ticketing` with `a Ticketing` and remove the stray `the`/`The` before `Ticketing`.

- id: F7
  severity: low
  rule: ADR 0011 item 4
  path: /Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-verify/scripts/backend-verify.ts:100-108
  evidence: `isTestDatabase` cites `src/test/test-environment.ts` (line 100) but checks only `/_test(?:$|_)/` (line 104) instead of `TICKETING_TEST_DATABASE_PATH` (`ticketing…_test`). An exported `DATABASE_URL` pointing to `drp_test` is not stripped by `testEnv()` (`:134-137`) and is accepted by `migrateCommands` (`:146`) for `prisma migrate status` (read-only; `preload.ts` still blocks destructive `test` runs).
  fix: Update `isTestDatabase` in `backend-verify.ts:104` to match `/^\/ticketing(?:_[a-z0-9]+)*_test(?:_[a-z0-9]+)*$/` and update the error text on line 146 to mention `ticketing…_test`.

Coverage: Read in full at commit `39ec187`: `AGENTS.md`, plan `docs/plans/2026-12-16-rename-drp-to-ticketing.md`, `docs/architecture/0011-ticketing-foundation.md`, `docs/conventions/writing-standard.md`, `docs/product-context.md`, `.agents/skills/backend-code-review/SKILL.md`, `/tmp/rename-drp-to-ticketing/code-branch/slice3.diff`, `/tmp/rename-drp-to-ticketing/code-branch/skills-rest.diff` (all 4,919 lines), `/tmp/rename-drp-to-ticketing/code-branch/parity.txt`, all 10 named slice-3 files (`start-feature/SKILL.md`, `github-tracking/SKILL.md`, `github-tracking/scripts/gh.ts`, `backend-jobs/references/long-running.md`, `backend-jobs/references/setup.md`, `frontend-verify/SKILL.md`, `print-report/references/frontend.md`, `backend-auth/SKILL.md`, `frontend-auth/SKILL.md`, `backend-testing/SKILL.md`), plus cross-checked source and related skill files (`packages/shared/src/rbac/permissions.ts`, `packages/shared/package.json`, root `package.json`, `apps/api/package.json`, `apps/api/src/config/env.ts`, `apps/api/src/config/queue.ts`, `apps/api/src/test/test-environment.ts`, `apps/api/scripts/prisma-test-target.sh`, `apps/web/public/print-host.html`, `apps/web/.env.example`, `.claude/CLAUDE.md`, `.gemini/settings.json`, `docs/lessons/README.md`, `github-tracking/scripts/gh.test.ts`, `backend-auth/references/rbac.md`, `backend-dev-flow/references/bootstrap.md`, `backend-dev-flow/references/rules/security.md`, `backend-verify/SKILL.md`, `backend-verify/scripts/backend-verify.ts`, `feature-execute/SKILL.md`, `frontend-design/SKILL.md`, `frontend-design/references/{object-and-form,ux-writing,visual-alignment}.md`, `frontend-dev-flow/references/{anti-patterns,rules,setup}.md`, `frontend-security-review/SKILL.md`, `frontend-testing/scripts/browser_session.py`, `frontend-verify/scripts/verify-greps.ts`, `module-documentation/SKILL.md`, `orchestrator/SKILL.md`, `orchestrator/references/transports.md`).
Limitations: Read-only review; no shell commands, git scans (N8), tests, or typechecks were executed. Slices 1 and 2 of the branch review (living docs under `docs/`, Postman collection and `sync-postman.ts`, and T15 API/doc edits and lessons L160–L161) were not part of this slice's diff and were not exhaustively audited beyond the cross-checks listed above.

## Dispositions (author)

All findings accepted. Fix commits: `650760d` (API: Postman push timeout and test coverage, cookie name in the collection and a JSDoc, README features), `ced15a8` (living docs and the T15 fix ledger row), and the skills commit after it.

| Finding | Severity | Fix |
|---|---|---|
| S1-F1 collection description lists removed modules | medium | description lists the kept surfaces only |
| S1-F2 collection names `SSO-LOGIN` | medium | `TICKETING-SSO-LOGIN` |
| S1-F3 API README feature line for the catalog | medium | line removed |
| S1-F4 JSDoc names `SSO-LOGIN` | low | renamed |
| S1-F5 duplicated comment wording | low | rewritten |
| S1-F6 push test covers only the DRP UID | low | missing, empty, blank, and DRP UID through `pushCollection` |
| S1-F7 push has no timeout (C04) | low | `AbortSignal.timeout(30_000)`, asserted in the test |
| S2-F1 auth docs name `SSO-LOGIN` | medium | flow, api, README AC5, data docs renamed |
| S2-F2 flow says the callback comes via the `:4001` proxy | medium | the API origin, `:4000` in development |
| S2-F3 / S3-F1 AGENTS.md pins Bun 1.3.14 | medium | Bun 1.4.5, Stack checked 2026-12-16 |
| S2-F4 DESIGN.md history wording changed meaning | medium | "pemotongan DRP foundation" |
| S2-F5 ledger row `T15 fix` missing | medium | added |
| S2-F6 guard rule says only `_test` | low | `ticketing…_test` and a set `REDIS_DB` in AGENTS.md and the flow |
| S2-F7 GEMINI.md names `drp-mwsh` as Ticketing | low | `ticketing` |
| S2-F8 / S3-F6 article errors after the rename | low | fixed in the writing standard and five skill files |
| S2-F9 ADR 0011 not cited for the queue prefix and the permission source | low | cited in AGENTS.md, the auth flow, and the auth README |
| S3-F2 auth skills keep "ERP registry first" and an optional `group` | medium | checklists use the manifest workflow and a required `group`; the same note in eight skill files |
| S3-F3 skills state only `_test`, line citations stale, `REDIS_DB` not listed as required | medium | guard rule stated; cited by `assertTestEnvironment` name; bootstrap lists `REDIS_DB` |
| S3-F4 FS05 and setup list the removed sheet URLs | medium | removed; `VITE_BRAND_NAME` listed |
| S3-F5 wrong meaning after the rename (security intro, long-running title, abbreviations, anti-patterns) | medium | rewritten |
| S3-F7 `backend-verify.ts` accepts any `_test` database | low | `ticketing…_test` pattern; `--only migrate` green on `ticketing_test` |

Verification after the fixes: `sync-postman.test.ts` 6 pass; API `tsc` clean; `postman:validate`; `test:scripts` 227 pass; `check:workflow` 0 error; `lessons.ts check` ok; `backend-verify --only migrate` green.
