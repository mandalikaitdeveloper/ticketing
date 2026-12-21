# Backend security review: remove the integration API

Date: 2026-12-21 · Diff reviewed: `git diff c1b41370..54e9ed67 -- apps/api` (T7 commit and T8 commit)
Skill: backend-security-review
Scope: apps/api (app.ts, app.routes.ts, config/env.ts, types, lib/errors.ts, lib/client-ip.ts, the deleted integration modules, middleware, lib files, seed script, and the tests of the N3 list)
Findings: one low (F1, fixed in `ac1fbe1f`); one info (F2, owned by T16); no high or medium
Remediation: commit `ac1fbe1f` removes the `skip` option, its code path, and its comment from `src/middleware/rate.limit.ts`. The limiter test that used `skip` now tests the block `Retry-After` without it. The removed-integration route test now writes the removed paths as plain string literals (orchestrator O-F1).
Re-review: after `ac1fbe1f`, all exit 0: `cd apps/api && bun test --serial src/test/middleware/rate.limit.test.ts src/test/app/removed-integration.route.test.ts` (25 pass, 0 fail); `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` (conventions 0 error, arch 22 pass, tsc clean); the N6 grep for T7 matches only `src/test/app/removed-integration.route.test.ts` and `src/test/migration/drp-baseline.test.ts`, both accepted by the orchestrator (they assert the absence of the removed feature; AC9 says "outside migrations"). O7 runs `bun run check:security` and records its output in the ledger; branch scan: `security-quality: PASS (132 changed files, 2 security scope(s))`
Status: PASS

## Findings

- **F1 (low, S24, S20): the `skip` option of `rateLimiter` has no caller left.** `src/middleware/rate.limit.ts:22,103,115-116` keeps the option and a comment about "verified caller credentials". `app.ts` no longer passes it (AC3). Risk: a later change can pass `skip` and bypass the global limit for a request that carries a forged header. Proposed fix: remove the option and its test (`src/test/middleware/rate.limit.test.ts:259`), or keep it and write the rule in the comment. Disposition: fixed in `ac1fbe1f`. The option, its code path, and its comment are removed; the limiter test no longer depends on `skip`.
- **F2 (info, S24): the Postman collection still lists integration requests.** `apps/api/docs/postman/ticketing.postman_collection.json` holds 34 case-insensitive hits of "integration". It lies outside the `be` ownership row. T16 (ARC) owns the removal and runs `bun run --cwd apps/api postman:validate`. Not a defect of the code in `apps/api/src`. Disposition: owned by T16 (ARC); not changed in track be.

## Checklist

- **Routes reviewed.** Removed: `/api/integration/v1/*` (the router had no resource route) and `/api/app/integration-clients` (8 routes: list, create, detail, update, suspend, activate, create key, revoke key). No route was added. `app.routes.ts` keeps `authenticate` as the first middleware of every remaining mount, and the remaining routes keep their own `requirePerm`. `check:conventions` (R-rules, BSEC001-005) reports 0 error.
- **Authorization (S01, S20).** `/api/app/*` now accepts only a PASETO access token. No second credential kind exists, so the "one identity per route group" check has one group. A system token and a token with every registry key both get 404 on the removed paths (`src/test/app/removed-integration.route.test.ts`, AC2). Both integration paths answer 404 with an API key header (AC1).
- **Rate limit (S15, AB2, AC3).** The global `rateLimiter` in `app.ts` has no `skip`. A request with an integration header counts like any other request. After `ac1fbe1f`, `rateLimiter` has no `skip` option at all.
- **Stale permission grants (BR3, AB3, AC7).** `sso.callback.test.ts` proves that a token whose claims carry `ticketing:integration:read`, `ticketing:holiday:read`, and `unknown:key` keeps only the registry key in the stored session, in `GET /api/app/me`, and in the access token. A stale ERP grant gives nothing.
- **Credential storage (S25).** The key hashing code (`lib/integration-key.ts`) and the lookup (`lib/integration-auth-registry.ts`) are deleted. No code reads `integration_api_keys` any more. The tables leave the database through the ARC migration (outside this diff). Risk to note: the migration also deletes the key hashes; this is the intended outcome (BR4).
- **Secrets and config (S04, S07).** `INTEGRATION_RATE_LIMIT_PER_MIN` is removed from `env.ts`. `.env.example` never held it. No new variable, no new dependency, so `bun audit` is not needed. `CORS_ALLOWED_HEADERS` still lists only `Content-Type,Authorization`.
- **Logs (S03).** `SENSITIVE_KEY` in `lib/logger.ts` still redacts `api_key`; the pattern is generic and stays. The seed script that printed a key is deleted.
- **Errors (E04).** `integrationBusyError` and its code `INTEGRATION_BUSY` are removed. The error handler test uses `SERVICE_BUSY` for a generic 503 with `Retry-After`; its intent is unchanged.
- **Audit (S02).** The removed mutating handlers were the only code that wrote integration activity rows. No mutating handler was added or changed.
- **Tests.** The tests of removed routes are deleted. Other tests swap a sample key for a registry key and keep their intent. `start-session.test.ts` counts 30 registry keys (was 32). 752 affected tests pass; `bun run --cwd apps/api gate` is green.

## Coverage (owasp.md)

Integrity classes:
- Idempotency: n/a. No stock, money, or document write was added or changed.
- Race conditions: n/a. No state transition was added or changed.
- N+1: n/a. No query was added. The change deletes list and detail queries.

OWASP Top 10:2025 and API Top 10:2023:
- A01 Access control / API1 / API5 / API7: not found. The diff removes routes and adds none. Removed paths answer 404 for every token kind. No URL fetch.
- A02 Misconfiguration / API8: not found. `secureHeaders` and CORS are unchanged. One variable and one script are removed.
- A03 Supply chain: n/a. No dependency change.
- A04 Cryptography: not found. The only cryptographic code removed is the API key hashing. `PASETO_LOCAL_KEY` is unchanged.
- A05 Injection: n/a. No SQL or user text path was added.
- A06 Insecure design / API6: not found. A removed feature leaves no sensitive business flow.
- A07 Authentication / API2: not found. One credential type remains for `/api/app/*`. SSO routes are unchanged.
- A08 Data integrity: n/a. No history table or posted record was touched.
- A09 Logging and alerting: not found. Redaction is unchanged. Alerting has no rule in this repo.
- API3 Object properties: n/a. No response DTO was added.
- API4 Resource consumption: not found. The `skip` bypass of the global limit is gone (AC3); F1 removed the unused option.
- API9 Inventory: found, F2 (Postman collection, owned by T16). The module docs and the API docs no longer name the integration API (T8).
- API10 Third-party APIs: n/a. No outbound call was added.

## Abuse-case walk

| Case | Result |
|---|---|
| AB1: call the old integration API with a leaked API key | 404, no auth path exists (test AC1) |
| AB2: fake integration header to skip the global rate limit | The global limit applies; `app.ts` has no `skip` (AC3) |
| AB3: stale ERP grant of `ticketing:integration:manage` | The key is dropped at sign-in and grants nothing (test AC7) |
