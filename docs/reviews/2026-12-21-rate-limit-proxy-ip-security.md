# Backend security review for rate-limit-proxy-ip

Skill: backend-security-review
Scope: apps/api/src/lib/trusted-proxies.ts, apps/api/src/lib/client-ip.ts, apps/api/src/config/env.ts, apps/api/src/middleware/rate.limit.ts, apps/api/src/middleware/integration-auth.ts, apps/api/src/modules/auth/auth.shared.ts, apps/api/src/modules/auth/sso/sso.route.ts and their tests
Findings: one low finding (self-review, fixed): a link-local peer reported with a zone id (`fe80::1%en0`) failed address validation and fell back to `127.0.0.1`, which merged all such peers into one bucket and ignored the header rule. Fixed in `trusted-proxies.ts` (zone id dropped on the peer only; an entry of the header with a zone id stays invalid) with a test.
Remediation: zone id stripped from the peer address; test "a zone id on the peer address is dropped" added.
Re-review: `bun run --cwd apps/api test src/test/lib/trusted-proxies.test.ts` 24 pass; `bun run --cwd apps/api gate` 0 error, 22 arch tests pass, typecheck clean; `bun run check:security -- --base <merge-base> --head HEAD` PASS (see the ledger).
Status: PASS

## Coverage

Walk of the change: `clientIp(c)` → `resolveClientIp` → the three callers (limiters via `rateLimiter`, `getDevice`, `authenticateIntegration`) and the env parser. Business rules BR1–BR8 each have a test (plan AC1–AC14). The plan's abuse cases AB1–AB5 are covered by `trusted-proxies.test.ts` and `client-ip.test.ts`.

- Idempotency: n/a. No stock, money, or document POST. No route added or changed.
- Race conditions: n/a. The change adds no write path; the parsed list is cached by its string value in one process.
- N+1: not found. `clientIp` runs once per request and does no I/O; the walk ends at the first untrusted entry.
- A01 Access control / API1 / API5: not found. No route, permission, or scope changed. The header of an untrusted peer is never read (AC1, AC2).
- A02 Misconfiguration / API8: found, accepted risk, documented. `uniquelocal` trusts every private host, so the API port must be reachable only from the proxy (ADR 0026 → Consequences, `.env.example`, `docs/deploy.md`). A bad list stops the start (AC11); `/0` and `::ffff:0.0.0.0/96` are refused.
- A03 Supply chain: not found. No dependency added (`node:net` `isIP` and `hono/utils/ipaddr` helpers only).
- A04 Cryptography: n/a. No token or key handling changed.
- A05 Injection: not found. The text of a header entry is used as a bucket key or a stored IP only after it parses as a bare IP address and is re-rendered from its binary value (BR3, AC6); a port, brackets, a zone id, a CIDR, and leading zeros are refused. No SQL change.
- A06 Insecure design / API6: found, accepted, documented. The left-most rule for an all-trusted list (user decision) is safe only while every proxy overwrites a client `X-Forwarded-For`; Caddy does by default (ADR 0026 → Consequences). Users behind one NAT still share a bucket; the SSO limit rises to 120 per 60 s (BR8).
- A07 Authentication failures / API2: not found. The SSO and refresh IP limits stay; their key is now the client address. Back-channel limit unchanged (30 per 60 s, block 300 s). Login and callback default 120 per 60 s, block 60 s (user decision Q3), values validated as whole numbers of at least 1.
- A08 Data integrity: not found. No mutation, no activity-log path touched.
- A09 Logging: not found. `Rate limit exceeded` logs the client address as before; no secret logged. The env error names the bad `TRUSTED_PROXIES` entry only.
- A10 Exceptional conditions: not found. `resolveClientIp` never throws on request data; a bad entry gives the last trusted entry or the peer. The parser throws only at start.
- API3 property level: n/a. No response field changed.
- API4 Resource consumption: not found. The header is split only for a trusted peer; the walk stops at the first untrusted entry; the server caps the header size.
- API7 SSRF: n/a. No outbound call.
- API9 Inventory: n/a. No route added.
- API10 Unsafe consumption of APIs: n/a. No third-party response consumed.
- Residual risks: IPv6 clients that own a /64 can rotate addresses (non-goal, recorded). Device IP rows and key usage IPs written before the change keep the proxy address. Without a peer, the key usage IP is now `127.0.0.1` (was `null`); production always has a peer.
