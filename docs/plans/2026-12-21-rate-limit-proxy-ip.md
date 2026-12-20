# Plan: rate-limit-proxy-ip

Date: 2026-12-21 · Branch: `bugfix/rate-limit-proxy-ip` (flow §2.0) · Tier: Standard (security trigger: rate limiting, client identity, new env vars) · Job: bugfix
Modules: [auth](../modules/auth/README.md) (platform change; the design is [ADR 0026](../architecture/0026-trusted-proxies-client-address.md))

## Change brief

- What: one `clientIp(c)` in `apps/api/src/lib/client-ip.ts` picks the client address behind a trusted proxy. The rate limiters, `getDevice`, and the integration key usage stamp call it. The SSO login and callback limit becomes env-configurable with new defaults (120 per 60 s, block 60 s).
- Why: QA finding #1. Behind Caddy every user shares the proxy address, so UAT users lock each other out for 5 minutes.
- Design: [ADR 0026](../architecture/0026-trusted-proxies-client-address.md); docs delta in [auth README](../modules/auth/README.md) BR14, BR15, AB9, AB10 and [auth api](../modules/auth/api.md) → Client address and rate limit. Findings: `## Discovery` below.
- No contract lock: no Prisma change, no `@ticketing/shared` change, no endpoint change, no web change (inspected: the change touches only `apps/api/src/{lib,config,middleware,modules/auth}`).
- Non-goals: `apps/api/src/app.ts` and `/health` (parallel branch `bugfix/web-security-headers`; a follow-up makes `/health` call `clientIp`); a bucket per IPv6 /64; the global, refresh, and back-channel limit values.
- Server step after merge (the user's step, listed in the PR body): `TRUSTED_PROXIES=loopback,uniquelocal` in `apps/api/.env` of each server, restart API and worker. Caddy needs no change while it is the only edge.
- Note N1: `sso.route.ts`, `auth.route.ts`, and `app.ts` are not edited for the import: `rate.limit.ts` re-exports `clientIp`. Only `sso.route.ts` changes, for the limit values (T9).

## Per position

Hand-off order: SA → ARC → BE → ARC (records) → QA. FE is `n/a`.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | mikaeladityan | T1–T3 | Ready stop passed (2026-12-21); self-review in the ledger | ARC (mikaeladityan) |
| ARC | mikaeladityan | T4–T5 | DESIGN+PLAN review approved, start bundle approved, `self-review ARC` row | BE (mikaeladityan) |
| BE | mikaeladityan | T6–T11 | `be` tasks in the ledger, affected tests and API type check green, security checklist, security evidence file | ARC (mikaeladityan) for records |
| ARC (records) | mikaeladityan | T12–T13 | Docs status `implemented`, ADR `Accepted`, deploy doc and `.env.example` current | QA (mikaeladityan) |
| QA | mikaeladityan | T14–T17 | CODE review `APPROVED`, QA report PASS, sign-off | User (end stop) |

The full gate (`backend-verify`) runs once on the final commit in `branch-finish` §2.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/plans/2026-12-21-rate-limit-proxy-ip.md` → Discovery | `feature-discovery` | – | Ready stop recorded (done: commit `a0805052`) | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`: every BR has an AC, every AC has a negative or boundary case | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Hand-off note: commit `a0805052`, next ARC (mikaeladityan). SA stops | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: plan checklist; no contract lock needed (no schema, no shared, no web) | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Hand-off message: approval commit, next BE (mikaeladityan). ARC stops until T11 | T4 |
| T6 | be | BE | lib | `apps/api/src/lib/trusted-proxies.ts`, `apps/api/src/test/lib/trusted-proxies.test.ts` | `backend-dev-flow`, `backend-testing`, `backend-auth` | A03, A08, S15 | `bun run --cwd apps/api test src/test/lib/trusted-proxies.test.ts` (fails first). Covers AC1–AC11 through the pure functions: untrusted peer, trusted chain, split headers, bad entry, all-trusted, IPv6, mapped IPv6, presets, parser errors | T5 |
| T7 | be | BE | config | `apps/api/src/config/env.ts`, `apps/api/.env.example`, `apps/api/src/test/lib/trusted-proxies.env.test.ts` | `backend-dev-flow`, `backend-testing` | S04, A06 | `bun run --cwd apps/api test src/test/lib/trusted-proxies.env.test.ts` (fails first): child process with `TRUSTED_PROXIES` bad entries stops the start (AC11); `SSO_RATE_LIMIT_*` of `0` or `abc` stops the start; defaults 120, 60, 60 (pattern of `lib/env.defaults.test.ts`) | T6 |
| T8 | be | BE | callers | `apps/api/src/lib/client-ip.ts` (new), `apps/api/src/middleware/rate.limit.ts`, `apps/api/src/modules/auth/auth.shared.ts`, `apps/api/src/middleware/integration-auth.ts`, `apps/api/src/test/middleware/rate.limit.test.ts`, `apps/api/src/test/integration/integration-auth.test.ts`, `apps/api/src/test/auth/auth.shared.device.test.ts` (new), `apps/api/src/test/lib/client-ip.test.ts` (new), `apps/api/src/test/helpers/peer.ts` (new) | `backend-endpoint`, `backend-auth`, `backend-testing` | S01, S15, A08 | `bun run --cwd apps/api test src/test/lib/client-ip.test.ts src/test/middleware/rate.limit.test.ts src/test/integration/integration-auth.test.ts src/test/auth/auth.shared.device.test.ts`. The three tests (fail first): two trusted-peer clients get two `sso-login` buckets and the first locks alone (AC12); the session device IP and the key `last_used_ip` hold the client address (AC13); an untrusted peer with a forged header keeps the peer bucket (AC2). Peer injected with `app.request(url, init, { server: { requestIP } })` | T7 |
| T9 | be | BE | route | `apps/api/src/modules/auth/sso/sso.route.ts`, `apps/api/src/test/auth/sso/sso.rate-limit.route.test.ts` | `backend-endpoint`, `backend-testing` | S15 | `bun run --cwd apps/api test src/test/auth/sso/sso.rate-limit.route.test.ts` (fails first): the 121st request redirects, `Retry-After: 60` (the window), and the Redis block key `rateLimitBlockKey("sso-login", ip)` has a TTL of at most 60 and above 0 (the block length), and with `SSO_RATE_LIMIT_BLOCK_SEC=7` set in the test env the TTL is at most 7; `SSO_RATE_LIMIT_MAX` read from `env`; the back-channel route still blocks at the 31st (AC14) | T8 |
| T10 | be | BE | self-review | – | `backend-security-review` | S15, S01 | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate`; affected tests green; `bun run check:security` evidence file `docs/reviews/2026-12-21-rate-limit-proxy-ip-security.md`; ledger row `self-review BE` | T9 |
| T11 | be | BE | hand-off | – | none (hand-off) | – | Hand-off: last BE commit, next ARC (mikaeladityan). BE stops | T10 |
| T12 | docs | ARC | docs | `docs/deploy.md`, `docs/modules/auth/README.md`, `docs/modules/auth/api.md`, `docs/architecture/0026-trusted-proxies-client-address.md`, `docs/architecture/README.md`, `apps/api/docs/` (only if a file describes the rate limit) | `module-documentation` | – | `docs/deploy.md` has the one-line server step and the reason; auth rows `implemented`; ADR `Accepted`; links resolve; committed before the CODE review | T11 |
| T13 | docs | ARC | hand-off | – | none (hand-off) | – | Hand-off message: records commit, next QA (mikaeladityan). ARC stops | T12 |
| T14 | qa | QA | black box | `docs/qa/2026-12-21-rate-limit-proxy-ip.md` → Black box | `backend-testing` | – | One BB case per AC1–AC14 (negative and boundary included), run on the test DB and Redis; every row PASS | T13 |
| T15 | qa | QA | white box | `docs/qa/2026-12-21-rate-limit-proxy-ip.md` → White box, Security review | `backend-security-review`, `backend-code-review` | – | One WB row per BR1–BR8 with `path:line` and its test; security evidence PASS; CODE branch review `APPROVED` | T13 |
| T16 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` | T14, T15 |
| T17 | qa | QA | hand-off | `docs/qa/2026-12-21-rate-limit-proxy-ip.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T16 |

Notes:
- N2: two lib files, to avoid an import cycle (`env.ts` calls the parser). `trusted-proxies.ts` holds the pure parser and resolver (no env). `client-ip.ts` (T8) holds `clientIp(c)`: it reads `env.TRUSTED_PROXIES` and caches the parsed list by its string, so a test can set the value. `lib/` imports `config/env` already (`lib/clock.ts`).
- N3: the limiter skips itself when `NODE_ENV=test`. T8 and T9 flip `env.NODE_ENV` as `rate.limit.test.ts` does.
- N4: `env.NODE_ENV=test` runs use the default `SSO_RATE_LIMIT_*`; the T9 test reads `env.SSO_RATE_LIMIT_MAX` and does not hard-code 120.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| be | BE holder (mikaeladityan), main executor | `bugfix/rate-limit-proxy-ip` | the T6–T9 files above | `apps/web/`, `packages/`, `apps/api/src/app.ts`, `apps/api/prisma/` |
| docs | ARC holder (mikaeladityan), inline | `bugfix/rate-limit-proxy-ip` | `docs/modules/auth/`, `docs/architecture/`, `docs/deploy.md`, `apps/api/docs/`, the plan's ledger | `apps/*/src/`, `packages/` |
| qa | QA holder (mikaeladityan) | `bugfix/rate-limit-proxy-ip`, after the records commit | `docs/qa/2026-12-21-rate-limit-proxy-ip.md`, `docs/reviews/`, the plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Execution mode: `1` (Full execution), approved 2026-12-21
- Transport: `inline`
- Orchestrator: `none`
- Doc author: `claude:sonnet`
- Doc reviewer: `codex:gpt-6-luna`, effort medium, read-only (`CODEX_HOME=/Users/mikaeladityan/.codex`)
- Main executor (contract, or the only track; solo: may also run `be`): `claude:sonnet` (this worker; the coordinator named it)
- Parallel executors: `be = none (the main executor runs it); fe = none (no frontend track)`
- Code reviewer: `codex:gpt-6-luna`, effort medium, read-only
- Review cap: 5
- Finish: push, draft PR into `dev`, CI check. Never merge
- GitHub tracking: `no`
- Team mode: `team`
- Positions: `SA=mikaeladityan; ARC=mikaeladityan; BE=mikaeladityan; FE=n/a; QA=mikaeladityan`
- QA report: `docs/qa/2026-12-21-rate-limit-proxy-ip.md`
- Contract SHA: `n/a`
- Fork SHA (track worktrees start here): `n/a` (inline)
- Base commit: `ec7de0df` (`origin/dev`)
- Environment per track: development database `ticketing_proxyip`, test database `ticketing_proxyip_test`, `REDIS_DB` 6 (dev) and 7 (test), API port 4000 (no server run planned)

## Ledger

Format and writer: `docs/ai-development-flow.md` §7.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | – | claude:sonnet | – → `a0805052` | checklist: every BR has an AC; every AC has a negative or boundary case; sources cited per `Practice:` line | 0 | BR1–BR8 map to AC1–AC14; negatives AC2, AC6, AC11; boundary AC4, AC8; abuse cases AB1–AB5 |

## Discovery

### Problem and impact

- Problem: behind a reverse proxy the API reads the peer address only. Every caller shares the proxy address, so the per-IP rate limiters count all users in one bucket.
- Source: QA finding #1 of Ragel on staging `ticket.mandalika.web.id`, 2026-12-21: "The staging API still sees the same proxy IP. When UAT users log in at the same time, they can all get a 429 lock for 5 minutes."
- Evidence: `GET /health` on staging answers `"ip":"172.18.0.3"` (a Docker bridge address, the Caddy peer) for every caller. The response header says `via: 1.1 Caddy`.
- Actors: every user of a deployment behind a proxy (staging now, production later); the operator who sets the server `.env`.
- Outcome: each client gets its own rate-limit bucket, and the session device IP and the integration key usage IP show the client, not the proxy.
- Success signal: two requests with different client addresses behind a trusted proxy use two buckets. A request with a forged `X-Forwarded-For` from an untrusted peer keeps the peer bucket.
- Non-goals: a change of the global, refresh, or back-channel limit values; a bucket per IPv6 /64; a change of `apps/app.ts` (`/health`, owned by the parallel branch `bugfix/web-security-headers`); trust of `Forwarded` (RFC 7239) or `X-Real-IP`.
- Affected modules and data: `middleware/rate.limit.ts` (all limiters: global fallback, `sso`, `auth-refresh-ip`, ticket limiters), `modules/auth/auth.shared.ts` (`getDevice` → `sso_sessions` device IP), `middleware/integration-auth.ts` (key usage IP), `modules/auth/sso/sso.route.ts` (the login and callback limit becomes configurable, BR8). No migration, no `@ticketing/shared` change.

### Codebase findings

- `apps/api/src/middleware/rate.limit.ts:36-43`: `clientIp(c)` returns `getConnInfo(c).remote.address`, else `127.0.0.1`. The comment says `x-forwarded-for` can be spoofed. That is correct for a direct peer.
- Users of `clientIp`: `modules/auth/sso/sso.route.ts:16` (`identify: clientIp`, 30 per 60 s, block 300 s in production) and `modules/auth/auth.route.ts:16` (`auth-refresh-ip`, 120 per 60 s). `rateLimiter` calls it for the default identity at `rate.limit.ts:125`, so the global limiter and the ticket limiters use it too.
- Two more peer-only readers: `auth.shared.ts:18-30` (`getDevice`) and `integration-auth.ts:55-60` (touch key usage). `app.ts:118` (`/health`) is the fourth; it is out of scope for this branch.
- `getConnInfo` of `hono/bun` throws when the server object is missing (a test call through `app.request` without the second argument) and returns `{ remote: {} }` when Bun has no peer. Both fall back to `127.0.0.1` today. A test can set the peer with `app.request(url, init, { server: { requestIP: () => ({ address, family, port }) } })` (`hono/dist/adapter/bun/conninfo.js`).
- `rateLimiter` returns at once when `NODE_ENV` is `test`. The existing test `src/test/middleware/rate.limit.test.ts` flips `env.NODE_ENV` in `runLimiter` to run the real limiter against the test Redis. New limiter tests reuse that pattern.
- `hono@4.13.16` ships the address helpers that `hono/ip-restriction` uses: `hono/utils/ipaddr` exports `convertIPv4ToBinary`, `convertIPv6ToBinary`, `convertIPv6BinaryToString`, `distinctRemoteAddr`, `isIPv4MappedIPv6`, `convertIPv4MappedIPv6ToIPv4`. The CIDR matcher of `ip-restriction` is private, so the repo needs a small matcher of its own. No new dependency.
- `config/env.ts` uses `envalid` with `makeValidator` helpers and post-parse checks that throw (`INTEGRATION_RATE_LIMIT_PER_MIN`). The API and the worker both import it, so a throw stops both.
- Deploy: PM2 on the host and Caddy in front (`docs/deploy.md`); the repo holds no Caddyfile. `docs/deploy.md` has no section about the proxy.
- Practice: Caddy `reverse_proxy` sets or augments `X-Forwarded-For` and ignores the incoming value unless `trusted_proxies` is set. Source: <https://caddyserver.com/docs/caddyfile/directives/reverse_proxy> → Headers → Defaults. With the default Caddy as the only edge, the header holds exactly one address, the client.
- Practice: for security use (rate limiting) take only addresses added by a trusted proxy. Method "trusted proxy list": search the list from the right, skip trusted addresses, the first other address is the client. Treat several `X-Forwarded-For` headers as one list. A value that is not a valid address must not be trusted. If the server is reachable from the internet directly, no part of the header is safe. Source: <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For> → Parsing, Selecting an IP address.
- Practice: Express `trust proxy` takes preset names and CIDR ranges: `loopback` (127.0.0.0/8, ::1/128), `linklocal` (169.254.0.0/16, fe80::/10), `uniquelocal` (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7). It walks the address chain from the right to the first untrusted address, and it warns that a hop count breaks silently when the topology changes. Source: <https://expressjs.com/en/5x/guide/behind-proxies/>.
- Practice: prefer a proxy list over a hop count; the right-most address that a trusted proxy added is the safe pick. Source: <https://adam-p.ca/blog/2022/03/x-forwarded-for/>.
- Practice: Caddy `addForwardedHeaders` (`reverseproxy.go`) drops the client `X-Forwarded-For` unless the peer is in `trusted_proxies`, then sets the client address itself. Source: <https://caddyserver.com/docs/caddyfile/directives/reverse_proxy> and the Caddy source.
- Practice: Hono has no trust-proxy option; `getConnInfo` gives the peer address only. Source: <https://hono.dev/docs/helpers/conninfo>.
- `sso.route.ts:15-16`: `ipLimit` is one helper for login, callback, and back-channel logout (30 per 60 s, block 300 s, block only in production). `navigationLimit` turns a 429 of login and callback into a redirect (auth BR12). The test `src/test/auth/sso/sso.rate-limit.route.test.ts` has `LIMIT = 30`.
- `config/env.ts` already has `positiveInt` for whole numbers of at least 1.
- `Headers.get()` joins repeated headers with `, `, so `c.req.header("x-forwarded-for")` already gives the single list.

### Weak points of the request

1. The fix cannot help users behind one office NAT. They reach Caddy from one public address, so they still share one bucket (30 per 60 s; one login costs two requests, so about 15 logins per minute). Evidence: the limiter key is the address only (`sso.route.ts:16`). No per-user key exists before login: there is no identity yet and a cookie is chosen by the caller. After login the global limiter is already per account (`rate.limit.ts` `rateLimitIdentity`). Decision Q3: make the login and callback limit configurable and raise the default to 120 per 60 s with a 60 s block (BR8).
2. Opt-in with an empty default means staging stays broken until the operator edits `.env`. This is the safe choice: a default that trusts a private range would let any host on the bridge network forge the header. The change of the server is part of the deliverable.
3. The Docker bridge address of Caddy (`172.18.0.3`) can change when the container is recreated, so the user chose presets: `TRUSTED_PROXIES=loopback,uniquelocal`. `uniquelocal` trusts every private-range host. Any such host that can reach the API port can forge the header. The deploy doc must say this.
3a. With `uniquelocal`, a client on the private LAN reaches Caddy with a private address. Caddy puts that address in `X-Forwarded-For`, and the walk skips it as trusted. User decision (start bundle, 2026-12-21): follow Express `proxy-addr` and take the left-most entry when every entry is trusted. Reason: Caddy discards a client-supplied `X-Forwarded-For` unless `trusted_proxies` is set and writes the address it saw itself (Caddy docs; `reverseproxy.go` `addForwardedHeaders`), so every entry came from a trusted hop. Condition: every proxy in the chain discards or overwrites a client header. Review R1 F1 asked for the peer instead; the user decided otherwise. Deployment: cloud VPS, clients reach Caddy over the internet.
4. `X-Forwarded-For` is trustworthy only when Caddy is the only way to the API port. The API binds `HOSTNAME=127.0.0.1` by default. A staging host that binds `0.0.0.0` (the peer `172.18.0.3` shows that Caddy reaches the API over a bridge network, not over loopback) needs a firewall rule. [Guessing] about the staging bind address; the operator must confirm.
5. A per-address bucket is easy to rotate for an IPv6 client that owns a /64. This already holds for the peer address today. Non-goal, recorded as a risk.
6. The change also moves the session device IP and the integration key usage IP. That is wanted (both show the proxy today), but the stored values change format for IPv4-mapped IPv6 peers (`::ffff:1.2.3.4` becomes `1.2.3.4`). Old rows keep the old text. No consumer parses it.

### Business rules

| ID | Rule | Source |
|---|---|---|
| BR1 | The client address of a request is the peer address of the connection when `TRUSTED_PROXIES` is empty, or when the peer is not trusted. The API ignores `X-Forwarded-For` in these cases | MDN XFF → Security; existing comment `rate.limit.ts:35` |
| BR2 | When the peer is trusted, the API joins all `X-Forwarded-For` header lines, splits on commas, and trims each entry. It walks the list from the right, skips trusted entries, and takes the first untrusted entry | Express guide; MDN XFF → Parsing, Selecting an IP address; user decision Q1 |
| BR3 | The walk stops at an entry that is not a valid IP address. The client address is then the last entry examined and found trusted (the entry right of the bad one), or the peer address when the bad entry is the right-most. The API never uses the text of a bad entry as a bucket key | MDN XFF → Parsing; `proxy-addr` reference behavior; user decision (start bundle) |
| BR4 | When the peer is trusted and the header is missing or empty, the client address is the peer address. When every entry is trusted, the client address is the left-most entry (Express `proxy-addr` semantics) | `proxy-addr`; Caddy `addForwardedHeaders`; user decision (start bundle) |
| BR5 | One client has one text form: an IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) becomes `a.b.c.d`; other IPv6 addresses become lower-case, compressed text. Matching uses the binary value, so a peer `::ffff:172.18.0.3` matches `172.16.0.0/12` | user decision Q1; one bucket per client |
| BR6 | `TRUSTED_PROXIES` is a comma-separated list of preset names (`loopback`, `linklocal`, `uniquelocal`) and IPv4 or IPv6 CIDR ranges. A single address means /32 or /128. The default is empty. An unknown name, an invalid address, a prefix out of range, or a `/0` prefix stops the API and the worker at start, with a message that names the entry | Express guide; user decisions Q1, Q2; a `/0` range trusts every peer |
| BR7 | The rate limiters, the session device IP, and the integration key usage IP use the same function | `auth.shared.ts:18`, `integration-auth.ts:55` |
| BR8 | The limit of `GET /api/auth/sso/login` and `GET /api/auth/sso/callback` comes from three env vars, each a whole number of at least 1: `SSO_RATE_LIMIT_MAX` (default 120), `SSO_RATE_LIMIT_WINDOW_SEC` (default 60), `SSO_RATE_LIMIT_BLOCK_SEC` (default 60). An invalid value stops the API and the worker at start. The back-channel logout limit stays 30 per 60 s with a 300 s block | user decision Q3 |

### Acceptance criteria

| ID | Rule | Example |
|---|---|---|
| AC1 | BR1 | Given `TRUSTED_PROXIES` is empty and the peer is `203.0.113.7`, when the request sends `X-Forwarded-For: 198.51.100.9`, then the client address is `203.0.113.7` |
| AC2 | BR1 (negative) | Given `TRUSTED_PROXIES=loopback,uniquelocal` and the peer is `203.0.113.7`, when the request sends `X-Forwarded-For: 198.51.100.9`, then the client address is `203.0.113.7` (spoofed header from an untrusted peer) |
| AC3 | BR2 | Given `TRUSTED_PROXIES=loopback,uniquelocal`, the peer `172.18.0.3`, and the header `198.51.100.9`, then the client address is `198.51.100.9` |
| AC4 | BR2 | Given the same list, the peer `172.18.0.3`, and the header `6.6.6.6, 198.51.100.9, 172.18.0.5`, then the client address is `198.51.100.9` (the left entry is forged by the client) |
| AC5 | BR2 | Given two header lines `6.6.6.6` and ` 198.51.100.9 ` (with spaces), then the client address is `198.51.100.9` |
| AC6 | BR3 (negative) | Given the peer is trusted and the header is `6.6.6.6, not-an-ip`, then the client address is the peer address. Given `6.6.6.6, not-an-ip, 172.18.0.5`, then it is `172.18.0.5` (the last trusted entry before the bad one) |
| AC7 | BR4 | Given the peer is trusted and the header is missing or empty, then the client address is the peer address |
| AC8 | BR4 | Given the peer `172.18.0.3` and the header `192.168.1.5`, then the client address is `192.168.1.5`. Given the header `10.0.0.99, 192.168.1.5`, then it is `10.0.0.99` (every entry is trusted: left-most). Given `loopback` only and the header `10.0.0.99`, the peer `127.0.0.1`: `10.0.0.99` is untrusted, so it wins by BR2 |
| AC9 | BR5 | Given `TRUSTED_PROXIES=2001:db8::/32`, the peer `2001:db8::1`, and the header `2001:DB8:AAAA::0001`, then the client address is `2001:db8:aaaa::1` |
| AC10 | BR5 | Given `TRUSTED_PROXIES=uniquelocal` and the peer `::ffff:172.18.0.3`, when the header is `::ffff:198.51.100.9`, then the client address is `198.51.100.9`. Given `TRUSTED_PROXIES=fc00::/7`, the peer `fd00::1`, and the header `2001:4860::8888`, then the address is `2001:4860::8888` |
| AC11 | BR6 (negative) | Given `10.0.0.0/33`, `10.0.0.1/abc`, `0.0.0.0/0`, `::/0`, `banana`, or `Loopback`, then the parser throws and names the entry. `loopback, uniquelocal`, `203.0.113.9`, and `2001:db8::/32` are accepted; a single address means /32 or /128 |
| AC12 | BR7 | Given a trusted peer, two requests with the headers `198.51.100.9` and `198.51.100.10` use two `sso-login` buckets: the first gets 429 after the limit and the second still gets 302 |
| AC13 | BR7 | Given a trusted peer, the session row of a login holds the client address as device IP, and the integration key `last_used_ip` holds the client address |
| AC14 | BR8 | With the defaults, the 121st login request in 60 s from one address answers 302 to the error page with `Retry-After: 60` (the window), and the Redis block key lives at most 60 s (the block). With `SSO_RATE_LIMIT_MAX=5` the 6th request does. `SSO_RATE_LIMIT_MAX=0` or `abc` stops the start. The back-channel route still blocks at the 31st request |
### Abuse cases

| ID | Abuse | Expected | Rules | Test |
|---|---|---|---|---|
| AB1 | A client sends a forged `X-Forwarded-For` straight to the API port to dodge the limiter | The peer is not trusted: the header is ignored (AC2) | BR1 | unit |
| AB2 | A client behind the real proxy sends `X-Forwarded-For: <victim>` to fill the victim's bucket | The proxy appends the real client on the right; the right-most untrusted entry is the client, not the victim (AC4) | BR2 | unit |
| AB3 | A client sends a very long or garbage header | An entry that is not an IP gives the peer address; no text is used as a key (AC6). The header size is capped by the server | BR3 | unit |
| AB4 | An operator sets `TRUSTED_PROXIES=0.0.0.0/0` | The API does not start (AC11) | BR6 | unit |
| AB5 | A client on the LAN, or a hop deeper, writes a private address to the header | Caddy discards a client header, so the entry is the address Caddy saw. When a hop does not discard it, the left-most entry of an all-trusted list can be forged: the operator must keep every proxy on overwrite (ADR 0026 → Consequences). AC8 pins the rule | BR4 | unit |

### Coverage

| # | Category | Status |
|---|---|---|
| C1 | Problem and outcome | Clear (QA finding; evidence above) |
| C2 | Actors, permissions, scope | N/A: no endpoint and no permission change. No organization boundary is assumed (S09) |
| C3 | Scope and non-goals | Clear (Problem and impact) |
| C4 | Rules and examples | Clear (BR1–BR8, AC1–AC14) |
| C5 | Data, lifecycle, delete strategy | N/A: no table. Old device IP rows keep the old text |
| C6 | States and transitions | N/A |
| C7 | UX flow and list mode | N/A: no screen. The 429 page of auth BR12 is unchanged |
| C8 | Edge, failure, and abuse cases | Clear (AB1–AB5) |
| C9 | Integrations and background work | Clear: Caddy only; the worker only reads the env check |
| C10 | Non-functional, privacy, compliance | Clear: shared NAT → BR8 (user decision Q3); IPv6 /64 rotation is a non-goal (Q4) |
| C11 | Impact on modules and the contract | Clear: no `@ticketing/shared` change, no migration |
| C12 | Terminology | Clear: "peer address", "client address", "trusted proxy" are new terms of this change |
| C13 | Completion signal | Clear (AC1–AC14 are automated tests) |

### Clarifications

Session 2026-12-21 (user answers, relayed by the coordinator):

- Q1 mechanism → opt-in `TRUSTED_PROXIES`, empty by default, in the format of Express `trust proxy`: preset names and CIDR ranges, a single address as /32 or /128. The user does not list proxy IPs one by one. Servers set `TRUSTED_PROXIES=loopback,uniquelocal`. No hop-count option. (BR1–BR6)
- Q2 invalid entry or `/0` → the API and the worker refuse to start and name the entry. (BR6)
- Q3 one office NAT → no per-user key exists before login. Make the login and callback limit configurable by env; defaults 120 per 60 s per IP, block 60 s. The back-channel limiter stays. (BR8)
- Q4 IPv6 /64 rotation → non-goal, recorded as a risk (weak point 5).
- Q5 GitHub tracking → no.
- Case not stated at the Ready stop, decided at the start bundle: the peer is trusted and every entry is trusted → the left-most entry (BR4). An invalid entry met during the walk → the last trusted entry examined, or the peer (BR3). Implementation: native code in `client-ip.ts`, no `express`, no `proxy-addr`.

### Ready

Ready: 2026-12-21, user (relayed by the coordinator)
| review DESIGN+PLAN r1 | – | codex:gpt-6-luna (medium) | `a115da43` | `codex exec -s read-only` | 0 | REVISE, F1–F3 accepted: `docs/reviews/2026-12-21-rate-limit-proxy-ip-design-r1.md` |
| review DESIGN+PLAN r2 | – | codex:gpt-6-luna (medium) | `94ad27e9` | `codex exec -s read-only` (delta) | 0 | APPROVED: `docs/reviews/2026-12-21-rate-limit-proxy-ip-design-r2.md` |
| self-review ARC | – | claude:sonnet | – → `94ad27e9` | plan checklist: every task has skill and Verification; no file owned by two tasks; no contract lock needed (no schema, shared, web) | 0 | T6–T9 own disjoint files; `app.ts` untouched |
| review DESIGN+PLAN r3 (delta, user decision) | – | codex:gpt-6-luna (medium) | `5aaf19ad` | `codex exec -s read-only` (delta) | 0 | APPROVED: `docs/reviews/2026-12-21-rate-limit-proxy-ip-design-r3.md` |
| start bundle | – | user | – | relayed by the coordinator, 2026-12-21 | 0 | approved; mode 1 (Full execution); main executor claude:sonnet |
| T6 RED | T6 | claude:sonnet | `4220f59f` | `bun run --cwd apps/api test src/test/lib/trusted-proxies.test.ts` (stub) | 1 | 16 fail on assertions, 7 pass |
| T6 GREEN | T6 | claude:sonnet | `4220f59f` → T6 commit | same test; `bunx tsc --noEmit` in apps/api | 0 | 23 pass, 0 fail; typecheck clean |
| T7 | T7 | claude:sonnet | `d848c60c` → T7 commit | `bun run --cwd apps/api test src/test/lib/trusted-proxies.env.test.ts` (RED: 5 fail on assertions; GREEN) | 0 | 41 pass with trusted-proxies.test.ts and env.defaults.test.ts |
| T8 | T8 | claude:sonnet | T7 → T8 commit | RED: 2 fail in client-ip.test.ts, 3 in callers; GREEN: `bun run --cwd apps/api test src/test/{middleware,auth,integration,lib}`; `bunx tsc --noEmit` | 0 | 645 pass, 0 fail; typecheck clean. Note: the key usage IP is `127.0.0.1` (was null) when the server gives no peer; production always has a peer |
| T9 | T9 | claude:sonnet | `5cf42894` → T9 commit | RED: 2 fail on assertions (route fixed at 30); GREEN: `bun run --cwd apps/api test src/test/auth/sso` | 0 | 119 pass, 0 fail; typecheck clean. Existing C8 tests counted a redirect as pass, so the default test now checks the `location` |
| T10 gate | T10 | claude:sonnet | `e3ff1413` | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | 0 error, 22 arch tests pass, typecheck clean |
| T10 full test | T10 | claude:sonnet | `e3ff1413` | `bun run --cwd apps/api test` on the dirty test DB | 1 | 3113 pass, 56 fail: notification, workload, late-list, and assignment-queue tests see leaked persons ("Test", "Dwi <id>") and one extra IT Admin. None imports a file of this change. The leak source is `apps/api/src/test/ticket/ticket-assignees.route.test.ts` (it creates "Dwi"), already on `dev` and fixed by the parallel branch `bugfix/ci-red-assignee-tests` (PR #201) |
| T10 full test (clean) | T10 | claude:sonnet | `e3ff1413` | `prisma migrate reset --force` on `ticketing_proxyip_test`, then `bun test --serial` without `ticket-assignees.route.test.ts` | 0 | 3166 pass, 0 fail, 174 files. Re-run on the final commit after PR #201 merges, or in CI |
| merge origin/dev | – | claude:sonnet | `84f88f32` → `5f3b45f3` | `git merge origin/dev` (brings PR #201, the leak fix) | 0 | clean merge |
| review CODE r1 (slice A) | – | codex:gpt-6-luna (medium) | `5f3b45f3` | `codex exec -s read-only` | 0 | APPROVED, no findings |
| review CODE r2 (slice B) | – | codex:gpt-6-luna (medium) | `5f3b45f3` | `codex exec -s read-only` | 0 | REVISE F1 rejected with evidence: `docs/reviews/2026-12-21-rate-limit-proxy-ip-code.md` |
| self-review QA | – | claude:sonnet | – | `docs/qa/README.md` checklist | 0 | every AC has a BB row, every BR a WB row, findings Q1, Q2 closed |
| verify (final tree) | – | claude:sonnet | `5f3b45f3` | `bun run --cwd apps/api gate`; `bun test --serial` (all files except migration) | 0 | gate: 0 error, 22 arch, typecheck clean; tests: 3172 pass, 0 fail, 175 files (incl. `ticket-assignees.route.test.ts` after PR #201) |
