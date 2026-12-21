# QA: remove the integration API

Date: 2026-12-22 · Branch: `feature/remove-integration-api` · Plan: [2026-12-21-remove-integration-api](../plans/2026-12-21-remove-integration-api.md)
Modules: platform change without a module folder; requirements in the plan → Discovery (BR1–BR7, AC1–AC11, AB1–AB3)
Head commit: `9680cf16` (the last code commit QA tested; later commits change only this report, review records, and ledger rows) · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-22

## Environment

- API: `bun test --serial` with `app.request()` on the test database `ticketing_rmint_contract_test`, Redis 127.0.0.1:6390 db 1 (scratch Redis, never the main one).
- Web: Vitest 5 logic and UI suites (jsdom); router tests with `createMemoryHistory` and the real `routeTree`.
- Migration: `bun run --cwd apps/api test:migration` on a disposable `_test` database.
- Accounts per role: PASETO tokens from `encryptAccess` (system token, token with every registry key) and session fixtures; no real account.
- Browser verification (2026-12-22): Chromium (Playwright), web of this branch on :4102 with a scratch API and database; `is_system` session minted with `startSession`, browser bootstrapped through the refresh cookie. `/integration-client` shows "404 · Halaman tidak ditemukan"; the sidebar has no Integrasi entry.

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | negative | `GET /api/integration/v1/<any>` and the root, with an API key header | 404 | 404 | PASS | `apps/api/src/test/app/removed-integration.route.test.ts` → "GET /api/integration/v1/<any> with an API key header answers 404 (AC1)", "GET /api/integration/v1 root with an API key header answers 404 (AC1)" |
| BB2 | AC2 | permission | `GET /api/app/integration-clients` with a system token, with a token of every registry key, and without the `/app` prefix | 404 | 404 | PASS | same file → "the admin module path answers 404 for a system token (AC2)", "… for a token that holds every registry key (AC2)", "the admin module path without the /app prefix answers 404 for a system token (AC2)" |
| BB3 | AC3 | negative | Read the global limiter mount | Only `/health` skips the limit; no integration skip | `skipPaths: ["/health"]` only | PASS | `apps/api/src/app.ts:82`; `apps/api/src/test/middleware/rate.limit.test.ts` → "forged bearer and forwarded headers cannot create separate quotas" |
| BB4 | AC4 | permission | System account and every key holder open the sidebar and Cari menu | No Integrasi entry | None | PASS | `apps/web/src/test/layout/sidebar.permissions.test.ts` → "AC4: shows no Integrasi API entry and no integration link to a system account or any other key holder"; `menu-search.test.tsx` → "shows all available destinations with their group" (asserts no "Integrasi API" option) |
| BB5 | AC5 | negative | System account opens `/integration-client` and `/integration-client/example_client` | No route of the app matches, so the router falls back to its not-found handling | Only `__root__` matches; control `/category` matches its route. Browser: the 404 page "Halaman tidak ditemukan" renders | PASS | `apps/web/src/test/integration-removed/removed-integration-route.test.ts` → "matches no route for %s, even for a system account (AC5)", "still matches a kept screen, so the check above can fail" |
| BB6 | AC6 | main | List the registry and the manifest | No `integration*` key; manifest has 30 keys | As expected | PASS | `packages/shared/src/rbac/permissions.test.ts` → "the catalog has no integration key and PERMISSIONS has no integration leaf (BR3, AC6)"; `sso-manifest.test.ts` → "lists 30 keys: the 2 foundation keys and the 28 per-action keys, and no role or integration key (AC20, BR15, AC6)" |
| BB7 | AC7 | negative | SSO login whose `app_permissions` hold `ticketing:integration:read`, `ticketing:holiday:read`, `unknown:key` | Login succeeds; session, `/me`, and the access token keep only `ticketing:holiday:read` | As expected | PASS | `apps/api/src/test/auth/sso/sso.callback.test.ts` → "keeps only registry keys in the session, GET /api/app/me, and the access token; a removed key and an unknown key drop (AC7, AB3)" |
| BB8 | AC8 | main | Deploy the migrations on a disposable database | Both tables and the enum are gone; status clean | As expected | PASS | `apps/api/src/test/migration/drp-baseline.test.ts` → "drops the two integration tables and the enum IntegrationClientStatus (remove_integration_api, AC8)"; test:migration 207 pass; `migrate status` clean on dev and test databases (O7) |
| BB9 | AC9 | main | Grep `apps packages scripts` for the removed names | No live reference | Hits only in tests that assert absence and in the unrelated `requireScopeAfterLock` | PASS | `docs/reviews/2026-12-21-remove-integration-api-code-r1.md` → author grep |
| BB10 | AC10 | main | N6 grep for T15 over `.agents AGENTS.md docs/ai-development-flow.md docs/conventions` | Empty | Empty | PASS | Ledger row T15; DESIGN r2 APPROVED |
| BB11 | AC11 | main | `bun run team:queue` | Passes; no `integration-client` row | As expected | PASS | Ledger row T16 |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/api/src/app.ts`, `apps/api/src/modules/application/app.routes.ts` | No integration route group or module is mounted | `removed-integration.route.test.ts` (5 tests) | PASS | Module, middleware, and lib files are deleted (49 files) |
| WB2 | BR2 | `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/routeTree.gen.ts` | No Integrasi item; no route | `sidebar.permissions.test.ts` AC4; `removed-integration-route.test.ts` | PASS | |
| WB3 | BR3 | `packages/shared/src/rbac/permissions.ts`, `apps/api/src/modules/auth/sso/sso.service.ts:110` | Registry without the keys; login drops keys outside the registry | `permissions.test.ts` (BR3, AC6; AB6); `sso.callback.test.ts` (AC7) | PASS | |
| WB4 | BR4 | `apps/api/prisma/migrations/20261221234420_remove_integration_api/migration.sql` | Drop FK, two tables, enum; nothing else | `drp-baseline.test.ts` (AC8) | PASS | Checksum matched on the dev database (contract ledger row) |
| WB5 | BR5 | `apps/api/src/config/env.ts`, `apps/api/package.json` | No integration env variable or script | api gate 0; author grep | PASS | |
| WB6 | BR6 | `.agents/skills/`, `AGENTS.md`, `docs/conventions/` | Examples point to `category` or another real file | DESIGN r1–r2 (`…-t15-design-r1.md`) | PASS | |
| WB7 | BR7 | `docs/prd/README.md` | Row removed; no ADR | `bun run team:queue` | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-21-remove-integration-api-be-security.md` | 0 | PASS |
| fe | `docs/reviews/2026-12-21-remove-integration-api-fe-security.md` | 0 | PASS |

Branch scan: `security-quality: PASS (132 changed files, 2 security scope(s))`.
CODE review (another model family): `codex:gpt-6-luna` (medium), whole branch round 1, verdict APPROVED, record
`docs/reviews/2026-12-21-remove-integration-api-code-r1.md`. Per-track: `…-code-be-r1.md`, `…-code-fe-r1.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | BB5 | The plan asked a browser check for AC5. A router test with the real route tree replaces it; no real browser ran, and no test renders the not-found component (`src/router.tsx` → `defaultNotFoundComponent`) | QA | fixed 2026-12-22: browser run shows the 404 page |

## Release note

Before the deploy, the ERP integration admin uploads the regenerated manifest (30 keys; 2 retired keys). See
`docs/integration/ticketing-rbac-erp-change.md` → Follow-up 2026-12-21.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-22.
