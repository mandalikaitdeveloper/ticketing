# 0026 Trusted proxies and the client address

Status: Accepted (2026-12-21, start bundle of `docs/plans/2026-12-21-rate-limit-proxy-ip.md`). Module docs: `docs/modules/auth/README.md` → BR14, BR15. Amends the comment of `rate.limit.ts` "Trusted peer address".

## Context

Staging and production run Caddy in front of the API (`docs/deploy.md`). The API reads the peer address of the connection (`getConnInfo`). Behind a proxy that is the proxy address, so every caller shares one rate-limit bucket (QA finding #1: `GET /health` answers `172.18.0.3` to everyone, and UAT users get a 429 lock together). The session device IP and the integration key usage IP show the proxy too.

Caddy ignores a client `X-Forwarded-For` and sets the client address itself, unless `trusted_proxies` is set (Caddy `reverse_proxy` docs → Headers → Defaults). The header is safe only when the peer is a proxy that the operator controls (MDN `X-Forwarded-For` → Security and privacy concerns).

## Decision

1. **One function, `clientIp(c)`, in `apps/api/src/lib/client-ip.ts`. The pure parser and walk live in `apps/api/src/lib/trusted-proxies.ts`, so `config/env.ts` can validate the list without an import cycle.** The rate limiters, `getDevice`, and the integration key usage stamp call it. `rate.limit.ts` re-exports it, so `sso.route.ts` and `auth.route.ts` keep their import.
2. **Opt-in list `TRUSTED_PROXIES`, empty by default.** The format follows Express `trust proxy`: a comma list of presets and CIDR ranges. A single address is /32 or /128. Presets: `loopback` (127.0.0.0/8, ::1/128), `linklocal` (169.254.0.0/16, fe80::/10), `uniquelocal` (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7). Servers set `TRUSTED_PROXIES=loopback,uniquelocal`, so a new Caddy container address needs no edit.
3. **Selection (reference: Express `proxy-addr`, written natively).** Peer not trusted, or list empty: the peer address; the header is ignored. Peer trusted: join all `X-Forwarded-For` lines, split on commas, trim, walk from the right. Skip trusted entries; the first untrusted valid entry is the client. A missing or empty header gives the peer. An entry that is not a valid IP stops the walk: the client is the last entry already examined and found trusted (the one right of the bad entry), or the peer when the bad entry is the right-most. When every entry is trusted, the client is the left-most entry. Reason (user decision, 2026-12-21): Caddy discards a client-supplied `X-Forwarded-For` unless `trusted_proxies` is set and writes the address it saw itself (Caddy docs; `reverseproxy.go` `addForwardedHeaders`), so every entry came from a trusted hop.
4. **One text form.** An IPv4-mapped IPv6 address becomes dotted IPv4. Other IPv6 addresses become lower-case compressed text. Matching uses the binary value. The code uses the address helpers that ship in `hono/utils/ipaddr`, plus a CIDR match of about 40 lines in `trusted-proxies.ts`. No new dependency: no `express`, no `proxy-addr` (its parser throws on a bad entry; the walk here must not), and no `node:net` `BlockList` (its IPv4-mapped IPv6 handling is not pinned for Bun, and the text form needs our own code anyway).
5. **Strict parsing at start.** `config/env.ts` calls the parser. An unknown name, a bad address, a prefix out of range, or a `/0` prefix throws, and the API and the worker stop. The message names the entry.
6. **Configurable SSO limit.** `SSO_RATE_LIMIT_MAX` (120), `SSO_RATE_LIMIT_WINDOW_SEC` (60), `SSO_RATE_LIMIT_BLOCK_SEC` (60) replace the fixed 30, 60, 300 for login and callback. The back-channel route keeps 30, 60, 300. Reason: users behind one office NAT share one address, and no per-user key exists before login.
7. **`/health`** in `app.ts` still prints the peer address. It should call `clientIp`. This branch does not touch `app.ts` (the file belongs to `bugfix/web-security-headers`); a follow-up one-line change does it.

```mermaid
flowchart LR
    B[Browser] -->|client IP| C[Caddy]
    C -->|X-Forwarded-For: client IP| A[API]
    A --> P{peer in TRUSTED_PROXIES?}
    P -- no --> U[peer address, header ignored]
    P -- yes --> W[walk header from the right, skip trusted]
    W --> K[client address]
    U --> K
    K --> L[rate limiters]
    K --> D[session device IP]
    K --> I[integration key usage IP]
```

## Alternatives

| Option | Why not |
|---|---|
| Boolean `TRUST_PROXY=true` | Trusts any peer. A host that reaches the API port directly forges the header |
| Hop count (`trust proxy = 1`) | Breaks silently when the topology changes (Express guide, adam-p) |
| Trust private ranges without an opt-in | Staging heals at once, but a fresh install trusts every private host |
| Left-most `X-Forwarded-For` entry | The client writes it; it is the spoofing path |
| Per-user key for login | No identity exists before login, and a cookie is chosen by the caller |

## Consequences

- Staging and production need one `.env` line (`TRUSTED_PROXIES=loopback,uniquelocal`) and a restart of API and worker. Caddy needs no change while it is the only edge and `trusted_proxies` stays unset (Caddy then writes the client address itself).
- `uniquelocal` trusts every private host. The API port must be reachable only from Caddy: bind `HOSTNAME=127.0.0.1` or firewall the port. If it is not, any private host can forge the header (MDN: a server reachable from the internet makes the header untrustworthy).
- Device IP rows written before the change keep the proxy address. The usage stamp of an integration key changes at its next call.
- The left-most rule of an all-trusted list is safe only while every proxy in the chain discards or overwrites a client `X-Forwarded-For`. Caddy does by default (Caddy `reverse_proxy` → Headers → Defaults). A CDN or another proxy in front must do the same, or its range must stay out of `TRUSTED_PROXIES` until it does.
- A client that owns an IPv6 /64 can still rotate addresses to dodge a per-address bucket. This already holds today.
- With the new SSO defaults, a login flood is bounded at 120 requests per minute per address instead of 30.

## Amendment 2026-12-21 (staging audit after QA finding W1)

Servers set `TRUSTED_PROXIES` to the subnet of the Docker network of Caddy, not `loopback,uniquelocal`.
`uniquelocal` trusts every private host, so a host of the cloud network or another Docker network could forge the header.
The subnet keeps the property of item 2: a recreated Caddy container gets an address inside the same subnet.
The test server uses `172.18.0.0/16` (network `proxy`); ufw allows ports 4000 and 4001 only from that subnet.
Check: a request with a forged `X-Forwarded-For` through Caddy opens a rate-limit bucket for the real client address.

## Amendment 2026-12-24 (plan `docs/plans/2026-12-24-nginx-reverse-proxy.md`)

The user decided: every Ticketing server uses nginx on the host as the reverse proxy, not Caddy.
The Caddy setup above came from a proxy that another app installed on the test server; the repo never chose it.
Servers set `HOSTNAME=127.0.0.1` and `TRUSTED_PROXIES=loopback`.
nginx sets `X-Forwarded-For` to `$remote_addr`, so it overwrites the client value, as item 3 requires.
`docs/deploy.md` → Reverse proxy (nginx) holds the setup. The earlier text of this record stays as history.

## Revisit when

- A CDN or a second proxy layer sits in front of Caddy: add its range to `TRUSTED_PROXIES` and set Caddy `trusted_proxies`.
- The /64 rotation shows up in the logs.
