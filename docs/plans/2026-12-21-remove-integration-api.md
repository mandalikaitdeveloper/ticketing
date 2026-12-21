# Plan: Remove the integration API

Date: 2026-12-21 · Branch: `feature/remove-integration-api` (flow §2.0) · Tier: Full (Prisma migration, contract change, RBAC keys, destructive operation, backend and frontend tracks)
Modules: none (platform change). The `integration-client` row of `docs/prd/README.md` has no module docs.

## Discovery

### Problem and impact

- Problem: Ticketing carries a server-to-server integration API that nobody uses. The user decided on 2026-12-21: "integrasi API tidak perlu".
- Who has it: the IT Admin sees the Integrasi menu and its permission keys; every agent sees `integration-client` as the reference module.
- Outcome: the integration API, its admin screens, its permission keys, and its tables no longer exist in Ticketing.
- Success signal: no route, screen, permission key, Prisma model, env variable, or agent reference to the integration API remains; every gate stays green.
- Non-goals: other platform modules (`activity-log`, `me`, `auth`). The historical records (ADRs 0001–0027, plans, reviews, lessons, QA reports) stay unchanged. No new ADR (user decision Q4).
- Affected modules and data: `apps/api` (integration-client module, `modules/integration`, integration middleware, env, rate-limit skip, test setup, seed script), `apps/web` (screens, feature folder, sidebar), `packages/shared` (`integration/` schemas, permission keys and their level and dependency maps), the ERP manifest, tables `integration_clients` and `integration_api_keys`, the skills and agent docs.

### Codebase findings

Evidence at `3888d521` (origin/dev). CodeGraph was not used for this platform sweep; `grep` over `apps/`, `packages/`, `docs/`, `.agents/`, and `scripts/` found the references.

- `apps/api/src/modules/integration/integration.routes.ts:19-21` mounts only `authenticateIntegration` and a rate limit. The router has no resource route. No external system can read or write Ticketing data through it [Certain].
- `apps/api/src/app.ts:14,21,85,120-124` imports the integration auth, skips the global rate limit for verified integration requests, and mounts `/api/integration/v1`.
- `apps/api/src/modules/application/app.routes.ts:6,20` mounts `/integration-clients` (list, create, detail, update, suspend, activate, create key, revoke key; `integration-client.route.ts:17-24`).
- `apps/api/src/middleware/integration-auth.ts`, `integration-scope.ts`, `apps/api/src/types/index.ts:16` (`IntegrationClientContext`) exist only for this feature.
- `apps/api/src/config/env.ts:120-121,151-152` define `INTEGRATION_RATE_LIMIT_PER_MIN`.
- `apps/api/package.json:28` and `apps/api/scripts/seed-integration-client.ts` seed a client.
- `apps/api/src/test/setup.ts:12-13` clears both tables before each suite.
- `apps/api/prisma/schema.prisma:33-76` holds `IntegrationClientStatus`, `IntegrationClient`, and `IntegrationApiKey`. No other model relates to them.
- `packages/shared/src/integration/` (`client/`, `scope.ts`) holds the wire schemas. `packages/shared/src/rbac/permissions.ts:42-43`, `permission-levels.ts:67-68`, and `permission-dependencies.ts:36-37` hold the two keys `ticketing:integration:read` and `ticketing:integration:manage`.
- `docs/integration/ticketing-permissions.json:252-264` lists both keys in the ERP manifest. `packages/shared/src/rbac/sso-manifest.test.ts:10` checks the manifest against the registry.
- `apps/web/src/app/(application)/integration-client/` (2 routes), `apps/web/src/features/integration-client/` (13 files), `apps/web/src/components/layout/sidebar.config.ts:99-101`, and 14 web test files in `apps/web/src/test/integration-client/`.
- 39 files in `.agents/`, `AGENTS.md`, and the convention and testing docs name `integration-client` (86 hits), mostly as the reference module "CRUD with status actions" (for example `.agents/skills/backend-module/SKILL.md:18,32`, `.agents/skills/backend-dev-flow/SKILL.md:40`).
- `apps/api/src/modules/auth/sso/sso.service.ts:110` keeps only registry keys from the ERP ID token (`isValidPermissionKey`, `packages/shared/src/rbac/permissions.ts:86`). A stale ERP grant of a removed key is dropped at sign-in [Certain].
- `apps/api/src/modules/application/category/category.route.ts:26-49` has list, create, update, deactivate, and activate: the same shape as `integration-client`. `department` has only list and `PATCH /:slug` (`department.route.ts:12-14`), because ERP owns the data.
- Practice: Remove unused entry points to reduce the attack surface ([OWASP Attack Surface Analysis Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Attack_Surface_Analysis_Cheat_Sheet.html)).
- Practice: A removed Prisma model makes `migrate` generate `DROP TABLE`; review the generated SQL before deploy ([Prisma, Customizing migrations](https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations)).

### Weak points

1. The agent docs use `integration-client` as the reference module. Without a replacement, later agents copy a module that does not exist. Answer: repoint to `category` (Q2).
2. `DROP TABLE` cannot be undone without a backup. The tables hold client records and API key hashes only, no ticket data (`schema.prisma:38-76`). Answer: drop them (Q1).
3. ERP keeps the two keys until an ERP admin uploads the new manifest. Until then ERP shows dead permissions; Ticketing ignores unknown keys. Answer: a manual release step (Q3).

### Actors and permissions

- IT Admin (or any account with `ticketing:integration:read|manage`) loses the Integrasi screens. No other actor changes.
- The keys leave the registry, the level map, the dependency map, and the ERP manifest.

### Business rules

| ID | Rule | Source | Status |
|---|---|---|---|
| BR1 | Ticketing exposes no integration API: no `/api/integration/v1` route and no `/api/integration-clients` route. | User 2026-12-21, item 1 option 2 | planned |
| BR2 | Ticketing has no Integrasi screen and no sidebar or menu-search entry for it. | User 2026-12-21, item 1 option 2 | planned |
| BR3 | The permission keys `ticketing:integration:read` and `ticketing:integration:manage` do not exist in the registry or the ERP manifest. | Q3 | planned |
| BR4 | The tables `integration_clients`, `integration_api_keys`, and the enum `IntegrationClientStatus` are dropped by one migration. | Q1 | planned |
| BR5 | No code, env variable, script, or test refers to the integration API. | User 2026-12-21, item 1 option 2 | planned |
| BR6 | The agent docs name `category` where they named `integration-client` as the reference module. Other mentions are removed. | Q2 | planned |
| BR7 | The `integration-client` row leaves `docs/prd/README.md`. No ADR records the removal; this plan does. | Q4 | planned |

### Acceptance criteria

| ID | Rule | Given / when / then | Check |
|---|---|---|---|
| AC1 | BR1 | Given any request with an `Authorization` or API key header, when it calls `GET /api/integration/v1/anything`, then the API answers 404. | Route test |
| AC2 | BR1 | Given an IT Admin token, when it calls `GET /api/integration-clients`, then the API answers 404. | Route test |
| AC3 | BR1 | Given many requests from one IP, when the global rate limit applies, then no request skips it as an integration request. | Code check: `app.ts` has no `skip` for integration |
| AC4 | BR2 | Given a system account, when it opens the sidebar and menu search, then no Integrasi entry appears. | Sidebar and menu-search tests |
| AC5 | BR2 | Given a system account, when it opens `/integration-client` directly, then the not-found page appears. | Browser check (QA black box) |
| AC6 | BR3 | Given the registry, when `PERMISSIONS.ticketing` is listed, then it has no `integration*` key, and the manifest test passes without them. | `packages/shared` tests |
| AC7 | BR3 | Given an ERP ID token that still carries `ticketing:integration:read`, when the user signs in, then sign-in succeeds and the key grants nothing. | Existing unknown-key behavior; auth test |
| AC8 | BR4 | Given a database at the previous migration, when `migrate deploy` runs, then both tables and the enum are gone and `migrate status` is clean. | `test:migration` |
| AC9 | BR5 | Given the repo, when `grep -ri "integration-client\|integrationClient\|INTEGRATION_RATE_LIMIT" apps packages` runs, then it finds nothing outside migrations. | Grep in verify |
| AC10 | BR6 | Given the agent docs, when `grep -ri "integration-client" .agents AGENTS.md docs/conventions docs/testing` runs, then it finds nothing. | Grep in verify; DESIGN review |
| AC11 | BR7 | Given `docs/prd/README.md`, when `bun run team:queue` reads it, then no `integration-client` row appears and the command passes. | `team:queue` run |

### Abuse cases

| ID | Attempt | Expected result | Rule | Check |
|---|---|---|---|---|
| AB1 | Call the old integration API with a leaked API key. | 404; no auth path exists. | BR1 | AC1 |
| AB2 | Flood the API with a fake integration header to skip the global rate limit. | The global limit applies. | BR1 | AC3 |
| AB3 | Keep a stale ERP grant of `ticketing:integration:manage`. | The key grants nothing in Ticketing. | BR3 | AC7 |

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | User 2026-12-21 |
| C2 | Actors, permissions, scope | Clear | `permissions.ts:42-43`; Q3 |
| C3 | Scope and non-goals | Clear | User item 1 option 2; Q4 |
| C4 | Rules and examples | Clear | BR1–BR7, AC1–AC11 |
| C5 | Data, lifecycle, delete strategy | Clear | Q1: hard drop; no ticket data in the tables |
| C6 | States and transitions | N/A | The feature is removed; no state remains |
| C7 | UX flow and list mode | Clear | Screens removed; AC4, AC5 |
| C8 | Edge, failure, abuse cases | Clear | AB1–AB3 |
| C9 | Integrations and background work | Clear | The integration API is the subject; no BullMQ job uses it |
| C10 | Non-functional, privacy, compliance | Clear | Key hashes leave the database; activity log rows stay (S02) |
| C11 | Impact on modules and contract | Clear | Codebase findings |
| C12 | Terminology | Clear | No new term |
| C13 | Completion signal | Clear | AC1–AC11 |

### Clarifications

#### Session 2026-12-21

- Q0 Scope of "integrasi API tidak perlu" → remove the whole feature (item 1 option 2), not only the UI.
- Q1 Drop the two tables with a migration? → Yes, `DROP TABLE` and the enum.
- Q2 Which module replaces `integration-client` as the reference in the agent docs? → `category` (the user first chose `department`; the agent corrected its recommendation because `department` has no create or status actions).
- Q3 ERP manifest → remove both keys in this PR; release step: an ERP admin uploads the manifest and removes the keys from ERP roles.
- Q4 ADR and PRD → no ADR; remove the PRD row.

### Ready

Ready: 2026-12-21, user (SA mikaeladityan).

SA hand-off: self-review passed (every BR has an AC; AC1, AC2, AC3, AC7 are negative cases; no open question). No screen is added, so no `ui.md`. Next: ARC (mikaeladityan) writes the design notes and the plan in this file.
