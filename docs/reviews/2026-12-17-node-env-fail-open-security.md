# Security review: node-env-fail-open

Date: 2026-12-17 · Branch: `bugfix/node-env-fail-open` · Plan: [2026-12-17-node-env-fail-open.md](../plans/2026-12-17-node-env-fail-open.md)

Scope: apps/api (`config/env.ts`, `middleware/origin.ts`, tests, `.env.example`)
Skill: backend-security-review
Findings: none that block (one residual risk and two notes below)
Remediation: none needed beyond the change itself (the change is the remediation of FRM Rev.01 decision 7)
Re-review: `bun run check:security -- --base a781edf --head HEAD` printed `security-quality: PASS (9 changed files, 1 security scope(s))`
Status: PASS

## Routes reviewed

No route is added or changed. The change touches the start-up config (`env.ts`) and one middleware (`originGuard`, mounted on `POST /api/auth/refresh` and `POST /api/auth/logout`).

## Root cause and fix

- Before: `NODE_ENV` defaulted to `development`. A host without the variable got `env.isDevelopment = true`.
- Effect of that value on such a host: origin guard off (`origin.ts:7`), CORS open to every origin (`app.ts:58`), global limiter relaxed (`app.ts:82-84`), and every `env.isProduction` read false (limiter blocking and logging, `secure` cookie flag, `allowInsecureRequests` in the OIDC client, https check of the ERP URLs).
- Note: envalid applies `devDefault` only when `NODE_ENV` is set (`envalid@9.0.0 core.js:61`). A host that omits `NODE_ENV` must therefore set `DEPLOYMENT_STAGE` and `ERP_OIDC_CLIENT_SECRET` (both required in production). Such a host is the realistic fail-open case.
- After: `env.ts` has no default, so a missing, empty, or unknown value stops the API and the worker at the start. `originGuard` reads `env.NODE_ENV` at request time and relaxes only for `development` and `test`.

## Readers of NODE_ENV and the mode flags (all checked)

| Reader | Effect when the value is wrong | After the fix |
|---|---|---|
| `config/env.ts:49` | default `development` | no default; start fails |
| `middleware/origin.ts:7` | guard off | guard off only for `development` or `test` |
| `app.ts:58` | CORS open to all | unreachable without an explicit `development` |
| `app.ts:82-88` | limiter relaxed, blocking off | same |
| `middleware/rate.limit.ts:119` | skips the limiter when `test` | unchanged; exact match on `test` |
| `modules/auth/auth.route.ts:16-17` | refresh limiter blocking off | same as above |
| `modules/auth/sso/sso.route.ts:15` (SSO track; not edited) | SSO limiter blocking off | same as above |
| `modules/integration/integration.routes.ts:15` | logging off | same as above |
| `modules/auth/auth.shared.ts:13`, `sso/sso.controller.ts:19` | cookie `secure` false | same as above |
| `modules/auth/sso/sso.shared.ts:111` | `allowInsecureRequests` on | same as above |
| `lib/logger.ts`, `middleware/error.handler.ts:55`, `config/queue.ts:18` | dev log format, stack in the server log, no `test-` queue prefix | same as above |
| `server.ts:16` | `!env.isDevelopment && !PASETO_LOCAL_KEY` | dead code (the key is validated in `env.ts`); reported, not edited |

## Findings

### 🔴 Must fix

None.

### 🟡 Should fix

1. **Residual risk: an explicit `NODE_ENV=development` on a production host still opens the bypasses (S04, S07).**
   Risk: operator error with a valid value. Fix (not in this branch): ARC decides a guard, for example a throw when `DEPLOYMENT_STAGE=production` and `NODE_ENV` is not `production`. Reported in the PR.
2. **Note: `error.handler.ts:55` reads `process.env['NODE_ENV']` raw and `logger.ts` reads `env.NODE_ENV`.**
   With the required value both agree. No change here.

## Coverage (owasp.md)

- Idempotency: n/a: no stock, money, or document effect.
- Race conditions: n/a: no shared state; the guard is a pure function of the request and the mode.
- N+1: n/a: no query.
- A01 Access control / API1 / API5 / API7: found, closed: the origin guard no longer relaxes on an unset mode. Checked: `originGuard` test in production (no Origin 403, unlisted Origin 403, listed Origin 200).
- A02 Misconfiguration / API8: found, closed: the fail-open default was a misconfiguration trap. CORS stays on `CORS_ORIGINS` outside development. `secureHeaders` is unchanged. Residual: explicit `development` (finding 1).
- A03 Supply chain: n/a: no dependency change; `bun audit` not required.
- A04 Cryptography: found, closed: the `secure` cookie flag (`auth.shared.ts:13`, `sso.controller.ts:19`) is on only when `NODE_ENV` is `production`. A missing mode no longer turns it off. Residual: an explicit `NODE_ENV=development` on a production host (finding 1).
- A05 Injection: n/a: no input path.
- A06 Insecure design / API6: found, closed: secure by default. A missing value now stops the start (pattern of `REDIS_DB`).
- A07 Authentication / API2: n/a: no change to the SSO flow. The refresh and logout origin check is the only touched control.
- A08 Data integrity: n/a.
- A09 Logging and alerting: n/a: the start failure comes from envalid on stderr.
- A10 Exceptional conditions: found, closed: a missing mode fails closed instead of open.
- API3 Object properties: n/a: no response change.
- API4 Resource consumption: n/a: the limiter now runs in its production mode on a host that omitted the value.
- API9 Inventory: n/a: no route change.
- API10 Third-party APIs: n/a.

## Checked, no issue

- Authorization: no route added or changed; the two routes with `originGuard` keep their refresh-cookie credential (S01 exception).
- Secrets: `.env.example` adds no secret. The S3 dummy values added to the local, gitignored `.env.test` are the CI dummy values.
- Tests: `env.defaults.test.ts` (missing, empty, `staging`, `Production` all fail) and `middleware/origin.test.ts` (4 cases).
- CI: `backend-integration` and `backend-migration` set `NODE_ENV: test`. `backend-gate` runs `check:arch` (the script sets it), conventions, and `tsc`.

## Abuse-case walk

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| POST /api/auth/refresh | ok: a forged Origin is refused in production | ok | ok | ok | n/a | n/a | n/a |
| POST /api/auth/logout | ok: same | ok | ok | ok | n/a | n/a | n/a |
