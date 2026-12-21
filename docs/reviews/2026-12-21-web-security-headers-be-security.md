# Backend security review: public /health answer

Date: 2026-12-21 · Commit reviewed: `e9497c8c` (T7)
Skill: backend-security-review
Scope: apps/api (`src/app.ts` `/health` handler, `src/test/app/health.route.test.ts`)
Findings: one low (F1, accepted, not changed); no high or medium
Remediation: none needed for this change; F1 recorded as an open risk
Re-review: `NODE_ENV=test bun test --serial --timeout 60000 src/test/app/health.route.test.ts src/test/ticket/dashboard/dashboard.route.test.ts` 68 pass; `bun run --cwd apps/api gate` 0 error, 22 arch tests pass, typecheck clean
Status: PASS

Routes reviewed: 1 (`GET /health`, public by design: S01 lists `/health` as the one public infra route).

## Findings

- **F1 (low, S15, S22): `/health` runs `SELECT 1` and a Redis `PING` for every unauthenticated call, and the rate limiter skips it** (`apps/api/src/app.ts:85`, pinned by `apps/api/src/test/ticket/dashboard/dashboard.route.test.ts:229-232`). Pre-existing, not changed by this fix. Disposition: accepted. The two probes are cheap and bounded by the 60 s timeout. A limiter change belongs to finding #1 (`bugfix/rate-limit-proxy-ip`, `rate.limit.ts`), outside this plan's `May write`. Open risk in the PR.

## Abuse-case walk (`GET /health`, no mutation)

| Question | Result |
|---|---|
| Sensitive value in the body (IP, uptime, flags, request id, timestamp) | Removed. 200 body is exactly `{"status":"healthy"}` (test) |
| Dependency detail in the 503 body | None. Standard error envelope, message `Service Unhealthy`; the cause goes to the winston log only (E04, S03). Test asserts the absence of `database`, `redis`, `ip`, `uptime`, `timestamp`, and of the injected error text |
| Failure silently reads as healthy | No. A failed query or ping gives 503 (two tests; failure injected at `pg` `Client.prototype.query` and `redisClient.ping`, not on Prisma) |
| Caller identity, role, or body input used | None; the handler reads no input (S20, S10) |

## Checklist notes

- Authorization (S01): `/health` is the documented public route; no other route changed.
- SQL (D04): the one query is a tagged template `SELECT 1`; no dynamic input.
- Input (H02): none read. Data exposure (H04, E04): see the walk.
- Configuration (S04, S07): no env or CORS change; `secureHeaders` untouched. No dependency change, so `bun audit` not needed.
- Jobs, fraud, integrity (S10–S19, D12–D14): n/a, no write.
- Organization scope (S09): no tenant claim.
- Third-party, SSRF (S21, S23): none.

### Coverage (owasp.md)
- Idempotency: n/a: read-only route, no stock, money, or document write.
- Race conditions: n/a: no check-then-act and no state change.
- N+1: not found: two fixed probes per call, no loop over rows.
- A01 Access control / API1 / API5 / API7: not found: public by design (S01); nothing scoped or privileged is returned.
- A02 Misconfiguration / API8: found, fixed by this change: the body leaked the proxy IP, uptime, and per-dependency state. Headers of the API unchanged (`secureHeaders`).
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a.
- A05 Injection: not found: tagged template, no input.
- A06 Insecure design / API6: not found: liveness answer without internals is the intended design (ADR 0026).
- A07 Authentication / API2: n/a: unauthenticated by design; no credential handled.
- A08 Data integrity: n/a: no write.
- A09 Logging and alerting: not found: failures still log through winston (`Database health check failed`, `Redis health check failed`); no alerting exists (report only).
- A10 Exceptional conditions: not found: both probes are in `try/catch`; a failure gives 503, never a hang past the 60 s timeout, never a false 200.
- API3 Object properties: found, fixed: the response lost six fields; the 200 body has one.
- API4 Resource consumption: found (F1): unlimited unauthenticated probes, accepted and recorded.
- API9 Inventory: not found: route already listed as the public exception; `docs/deploy.md` update is task T14.
- API10 Third-party APIs: n/a.
