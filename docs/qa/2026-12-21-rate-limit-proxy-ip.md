# QA: rate-limit-proxy-ip

Date: 2026-12-21 · Branch: `bugfix/rate-limit-proxy-ip` · Plan: [2026-12-21-rate-limit-proxy-ip](../plans/2026-12-21-rate-limit-proxy-ip.md)
Modules: [auth](../modules/auth/README.md) (BR14, BR15, AB9, AB10; ADR [0026](../architecture/0026-trusted-proxies-client-address.md))
Head commit: `5f3b45f3` (merge of `origin/dev`; the records commit after it changes docs only) · Team mode: team · QA holder: mikaeladityan
Result: PASS · Sign-off: mikaeladityan, 2026-12-21

## Environment

- API: in-process `app.request(...)` with a fake peer (`src/test/helpers/peer.ts`), no listening port · Web: n/a (no web change) · Database: `ticketing_proxyip_test` with Redis index 7 (never a shared or production database)
- Accounts per role: n/a. No route or permission changed; the SSO routes carry no actor
- Tools: `bun test --serial`, Bun 1.4.5. No browser, no Postman change (no endpoint changed). A live check on staging needs the server step in `docs/deploy.md` and is the user's step after merge

## Black box

Each case calls the real app or the real limiter with a set peer address and header, as a client behind Caddy would. Cases come from AC1–AC14 of the plan `## Discovery`.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | `TRUSTED_PROXIES` empty, peer `203.0.113.7`, header `198.51.100.9` | client `203.0.113.7` | same | PASS | `client-ip.test.ts` → "AC1: with an empty list the header is ignored" |
| BB2 | AC2 | negative | list `loopback,uniquelocal`, untrusted peer, forged header | peer address; second forged client does not open a bucket | same | PASS | `client-ip.test.ts` → "AC2"; `rate.limit.test.ts` → "AC2: a forged header from an untrusted peer does not open a second bucket" |
| BB3 | AC3 | main | peer `172.18.0.3`, header `198.51.100.9` | client `198.51.100.9` | same | PASS | `trusted-proxies.test.ts` → "AC3"; `client-ip.test.ts` → "AC3" |
| BB4 | AC4 | negative | header `6.6.6.6, 198.51.100.9, 172.18.0.5` | `198.51.100.9` (forged left entry ignored) | same | PASS | `trusted-proxies.test.ts` → "AC4" |
| BB5 | AC5 | boundary | two header values with spaces | `198.51.100.9` | same | PASS | `trusted-proxies.test.ts` → "AC5" |
| BB6 | AC6 | negative | `6.6.6.6, not-an-ip`; `6.6.6.6, not-an-ip, 172.18.0.5`; port, bracket, zone, CIDR, leading zero | peer; `172.18.0.5`; peer | same | PASS | `trusted-proxies.test.ts` → "AC6" (3 tests) |
| BB7 | AC7 | boundary | header missing, empty, or only commas | peer address | same | PASS | `trusted-proxies.test.ts` → "AC7" |
| BB8 | AC8 | boundary | all entries trusted: `192.168.1.5`; `10.0.0.99, 192.168.1.5`; `loopback` only with `10.0.0.99` | `192.168.1.5`; `10.0.0.99`; `10.0.0.99` | same | PASS | `trusted-proxies.test.ts` → "AC8" (2 tests) |
| BB9 | AC9 | main | IPv6 header `2001:4860:AAAA::0001` from a trusted IPv6 peer | `2001:4860:aaaa::1` | same | PASS | `trusted-proxies.test.ts` → "AC9" (2 tests) |
| BB10 | AC10 | boundary | mapped peer `::ffff:172.18.0.3`, mapped header; peer `fd00::1` in `fc00::/7` | `198.51.100.9`; `2001:4860::8888` | same | PASS | `trusted-proxies.test.ts` → "AC10" (2 tests); `client-ip.test.ts` → "AC3" |
| BB11 | AC11 | negative | `10.0.0.0/33`, `10.0.0.1/abc`, `0.0.0.0/0`, `::/0`, `::ffff:0.0.0.0/96`, `banana`, `Loopback`, and others; the same through a child process start | throws and names the entry; the child exits non-zero | same | PASS | `trusted-proxies.test.ts` → "AC11: a bad entry throws"; `trusted-proxies.env.test.ts` → "AC11" |
| BB12 | AC12 | main | trusted peer, two clients, limit 1 | client A gets 429 on the 2nd request, client B gets 200; with an empty list both share one bucket (the finding) | same | PASS | `rate.limit.test.ts` → "AC12", "with an empty list every caller behind the proxy shares the proxy bucket" |
| BB13 | AC13 | main | trusted peer, header `198.51.100.9` | device IP and key `last_used_ip` hold `198.51.100.9`; an untrusted peer keeps its own address | same | PASS | `auth.shared.device.test.ts` (3 tests); `integration-auth.test.ts` → "AC13" |
| BB14 | AC14 | boundary | defaults; `SSO_RATE_LIMIT_*` set to 5, 30, 7; values `0`, `abc`, `-1`, `1.5`; back-channel route | 121st login redirects to the error page and the 120th does not; block TTL at most 7 and `Retry-After: 30`; bad value stops the start; back-channel blocks at the 31st | same | PASS | `sso.rate-limit.route.test.ts` → "GET /login allows the default 120 requests", "limit from env" (2 tests); `trusted-proxies.env.test.ts` → "AC14" |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/api/src/lib/trusted-proxies.ts:103` | empty list, untrusted peer, unknown peer (both sides of the trust check) | `trusted-proxies.test.ts` → "resolveClientIp: untrusted peer (BR1)" | PASS | |
| WB2 | BR2 | `apps/api/src/lib/trusted-proxies.ts:103` | walk from the right; skip trusted; first untrusted wins; headers joined and trimmed | `trusted-proxies.test.ts` → AC3, AC4, AC5 | PASS | Several header lines reach the code joined by `Headers.get` |
| WB3 | BR3 | `apps/api/src/lib/trusted-proxies.ts:103` | bad entry right-most (peer); bad entry after a trusted entry (that entry) | `trusted-proxies.test.ts` → AC6 | PASS | |
| WB4 | BR4 | `apps/api/src/lib/trusted-proxies.ts:103` | missing or empty header; all entries trusted → left-most | `trusted-proxies.test.ts` → AC7, AC8 | PASS | User decision; condition in ADR 0026 |
| WB5 | BR5 | `apps/api/src/lib/trusted-proxies.ts:27` (`toBits`), `:45` (`normalizeIp`) | IPv4, IPv6, mapped, zone id, port, brackets, CIDR text | `trusted-proxies.test.ts` → "addresses" group | PASS | A zone id is dropped on the peer only (`:103`) |
| WB6 | BR6 | `apps/api/src/lib/trusted-proxies.ts:55` (`parseCidr`), `:76`; `apps/api/src/config/env.ts:125,134` | presets, single address as /32 or /128, `/0`, prefix out of range, leading zero, unknown name | `trusted-proxies.test.ts` → "parseTrustedProxies"; `trusted-proxies.env.test.ts` | PASS | The API and the worker import `env.ts`, so both stop |
| WB7 | BR7 | `apps/api/src/lib/client-ip.ts:29`; `rate.limit.ts:119`; `auth.shared.ts:20`; `integration-auth.ts:56` | one function, three callers; the cache follows `env.TRUSTED_PROXIES` | `client-ip.test.ts`; `rate.limit.test.ts`; `auth.shared.device.test.ts`; `integration-auth.test.ts` | PASS | `/health` in `app.ts` still prints the peer (out of scope) |
| WB8 | BR8 | `apps/api/src/modules/auth/sso/sso.route.ts:16,18,23`; `env.ts:128-130` | login and callback read env; back-channel keeps 30/60/300 | `sso.rate-limit.route.test.ts`; `trusted-proxies.env.test.ts` | PASS | |
| WB9 | AB1–AB5 | same files | forged header from untrusted peer; forged left entry; garbage entry; `/0`; LAN entry | the tests of BB2, BB4, BB6, BB11, BB8 | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-21-rate-limit-proxy-ip-security.md` | 0 | PASS |

`bun run check:security` PASS (26 changed files). CODE review (another model family): `codex:gpt-6-luna` (medium), 2 rounds (slice A source, slice B callers and tests), verdict APPROVED (one finding rejected with evidence), record `docs/reviews/2026-12-21-rate-limit-proxy-ip-code.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | WB5 | A link-local peer with a zone id (`fe80::1%en0`) would fail validation and fall back to `127.0.0.1` | BE | fixed in `e3ff1413` |
| Q2 | low | full test run | 56 tests fail on a DB that holds rows leaked by `ticket-assignees.route.test.ts` (on `dev`, fixed by PR #201). With a clean DB and that file excluded: 3166 pass, 0 fail | BE (other branch) | closed: PR #201 is merged into this branch; the full run on `5f3b45f3` passes (3172 pass, 0 fail) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: mikaeladityan, 2026-12-21.
