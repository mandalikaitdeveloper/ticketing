# Auth — SSO session with ERP-FLAMBOYAN

Status: implemented (`2026-11-17-drp-foundation` (plan in `drp-mwsh`), branch `refactor/drp-foundation`; QA PASS in [`ticket-fe-takeover`](../../qa/2026-12-17-ticket-fe-takeover.md), signed 2026-12-18; FE merged in PR #162, `52b6c74`)
Owner modules: backend `apps/api/src/modules/auth/` (SSO login, callback, refresh, logout,
back-channel logout, session cleanup), `apps/api/src/modules/application/me/` (`GET /`);
contract `packages/shared/src/auth/`, `packages/shared/src/me/`; frontend
`apps/web/src/features/auth/`, `apps/web/src/features/me/`
Base path: `/api/auth`, `/api/app/me`
Decision records: [`0007-drp-foundation`](../../architecture/0007-drp-foundation.md), renamed by [`0011-ticketing-foundation`](../../architecture/0011-ticketing-foundation.md)
Design: [ui.md](ui.md), [api.md](api.md), [data.md](data.md), [flow.md](flow.md)
Plans: `2026-11-17-drp-foundation` (plan in `drp-mwsh`)
Provider side: the SSO module docs of ERP-FLAMBOYAN (BR1–BR20), in the ERP repo

## Purpose

Ticketing has no login of its own. A user starts a Ticketing session through the SSO of ERP-FLAMBOYAN
(OpenID Connect, authorization code + PKCE). ERP is the source of truth for the person, the
division, the Jabatan, and the Ticketing permissions. Ticketing keeps a short session with a snapshot of the
ID token claims.

## Problem and impact

The full discovery is in the plan → `## Discovery`. In short: Ticketing must not keep passwords or a
second account list, and an account that ERP suspends must lose Ticketing access at once.

## Actors and permissions

| Actor | Can | Permission key | Scope (S05) | Status |
|---|---|---|---|---|
| ERP account with `sso:ticketing:access` | Start a Ticketing session; open Profil; Keluar. `/` goes to the home page by keys, or shows the Akses Ditolak page without a Ticketing key (S1 BR3, rbac BR12) | session (ERP checks the key) | own session | implemented |
| ERP account with an `is_system` Jabatan | Passes each key check except an actor key (`is_system` from the ID token, plan Q11; rbac BR8). It never acts as a Requester (S1 BR14) | none (bypass of non-actor keys) | own session | implemented |
| ERP (provider) | End Ticketing sessions | signed logout token | sessions of the token's `sid` or `sub` | implemented |

Ticketing defines its keys (one key per action, such as `ticketing:ticket:*` and `ticketing:category:*`; plus `ticketing:activity-log:*` and `ticketing:integration:*`; the `ticketing:role:*` keys are replaced by rbac, 2026-12-17) in
`packages/shared/src/rbac/permissions.ts`. `bun run --cwd packages/shared manifest` writes them to
`docs/integration/ticketing-permissions.json`; the ERP admin uploads that file (ADR 0011 item 2).

## Scope

- In: SSO login, callback, refresh, logout to Ticketing and ERP, back-channel logout, 12 h session
  limit, session cleanup, `GET /api/app/me`, the dashboard greeting, the read-only profile.
- Out: password login, local accounts, keys that Ticketing assigns (see [department](../department/README.md) BR1, BR2), profile edit, a session list screen.

## Business rules

The plan IDs are the source; this table keeps the rules of this module.

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | A session starts only through ERP SSO with PKCE `S256`, `state`, and `nonce`; a short-lived login cookie binds the `state` to the browser; the client secret stays on the server (plan BR10) | RFC 9700 §2.1, §4.7 | service | implemented |
| BR2 | Ticketing accepts an ID token only when the ERP JWKS verifies it and `iss`, `aud`, `exp`, `nonce` match (plan BR11) | OIDC Core §3.1.3.7 | service | implemented |
| BR3 | The session takes identity, `is_system`, and permissions from the ID token only (plan BR12) | plan Q11, Q13 | service | implemented |
| BR4 | A valid ERP logout token ends every session of its `sid`, or of its `sub` without `sid` (plan BR14) | Back-Channel Logout 1.0 | service | implemented |
| BR5 | "Keluar" ends the Ticketing session and the ERP session (plan BR18) | RP-Initiated Logout 1.0 | service + web | implemented |
| BR6 | A session lasts at most 12 hours from login (plan BR19) | plan D3 | service | implemented |
| BR7 | `return_to` is kept only when it is a same-origin path: it starts with `/`, its second character is not `/` or `\`, it has no `\`, no control character, and no scheme after percent-decoding, and `new URL(return_to, WEB_APP_URL).origin` equals the `WEB_APP_URL` origin; anything else becomes `/` | S26; OWASP Unvalidated Redirects | service | implemented |
| BR8 | Every SSO login writes `LOGIN`; every logout by the user (Keluar) or by ERP (back-channel) writes `LOGOUT`. A session that ends by refresh-token reuse or by its 12 h limit writes no row (no actor action) | plan BR6; QA Q2 | service | implemented |
| BR9 | Session rows are deleted 30 days after the session ends or expires | UU 27/2022; ADR 0007 | job | implemented |
| BR10 | The request log never holds the SSO protocol values of a callback (`code`, `state`, `session_state`). The log line keeps the path and the status, and shows each such value as `[REDACTED]` | FRM-IT-03 §XV "Log tidak memuat cookie, data SSO"; audit C3 (2026-12-17) | request logger | implemented |
| BR12 | The IP rate limit on `GET /api/auth/sso/login` and `GET /api/auth/sso/callback` answers a browser navigation, not an API call: a 429 becomes a 302 to `${WEB_APP_URL}/auth/sso-error` with no `reason` (the page shows its generic text) and keeps the `Retry-After` header. `POST /api/auth/sso/backchannel-logout` is server-to-server and keeps the JSON 429 | `docs/prd/frm-it-03-rev01.md` section 3.4 gap C8 (user choice, 2026-12-17: no new `reason`, no contract change); S15 | route | implemented |
| BR11 | The API and the worker refuse to start when `NODE_ENV` is not set. No default exists, so a server never runs as `development` by mistake. `development` turns off the origin guard and accepts any CORS origin with credentials | OWASP CSRF Prevention Cheat Sheet (Origin check); ASVS 5.0 V3.5; `docs/prd/frm-it-03-rev01.md` section 2 item 7 (user, 2026-12-17) | config | implemented |
| BR13 | A control character in the ID token claims `sub`, `sid`, or `email` fails the login with `invalid_request`. A control character in `name`, `erp_division`, or `erp_position` is removed. The set is C0 (U+0000 to U+001F), DEL, C1 (U+0080 to U+009F), and the bidi controls U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069. A `name` of such characters only fails the login; a division or position of such characters only becomes null. Postgres refuses NUL in text, so the callback must never answer 500 | `docs/plans/2026-12-17-text-nul-422.md`; `docs/plans/2026-12-17-single-line-control-chars.md`; L201; L202; user decision 2026-12-17 (no debt) | schema (`sso.schema.ts`) | implemented |
| BR14 | The client address of a request is the peer address, unless the peer is in `TRUSTED_PROXIES`. For a trusted peer, it is the first untrusted entry of the joined `X-Forwarded-For` list, walked from the right. A missing or empty header gives the peer address. A bad entry stops the walk: the address is the last trusted entry examined, or the peer when the bad entry is the right-most. A list of trusted entries only gives the left-most entry (Express `proxy-addr` semantics). A header from an untrusted peer is ignored. The rate limiters, the session device IP, and the integration key usage IP use this one address. `TRUSTED_PROXIES` is empty by default and holds presets (`loopback`, `linklocal`, `uniquelocal`) and CIDR ranges; a bad entry or a `/0` prefix stops the API and the worker at start | plan `2026-12-21-rate-limit-proxy-ip` BR1–BR7; [ADR 0026](../../architecture/0026-trusted-proxies-client-address.md) | unit, route | implemented |
| BR15 | The IP limit of `GET /api/auth/sso/login` and `GET /api/auth/sso/callback` is `SSO_RATE_LIMIT_MAX` requests in `SSO_RATE_LIMIT_WINDOW_SEC` seconds, with a block of `SSO_RATE_LIMIT_BLOCK_SEC` seconds (production only). Defaults: 120, 60, 60. Each is a whole number of at least 1, else the API and the worker stop at start. The back-channel logout limit stays 30 per 60 s, block 300 s. Amends BR12 (the 429 answer stays the redirect) | plan `2026-12-21-rate-limit-proxy-ip` BR8; user decision Q3 | route | implemented |

Deploy note (BR11): a production host must set `NODE_ENV=production`. The repo has no deploy document, so this line is the
only place that states it. `apps/api/.env.example` sets `NODE_ENV=development` for local work. A host that copies the template
unchanged starts without error, with the origin guard off and CORS open to any origin with credentials. The start also needs
`DEPLOYMENT_STAGE=production` and `https` URLs (`flow.md` → Configuration).

## Acceptance criteria

The plan ACs are the source. Screen per AC:

| ID | Rule | Given / when / then | Screen | Covered by |
|---|---|---|---|---|
| plan AC11 | BR1 | no session → browser to ERP authorize with S256, `state`, `nonce` | any route | route test + QA black box |
| plan AC12, AC27 | BR1 | unknown `state`, or a `state` without its browser's login cookie → no session, SSO error page | `/auth/sso-error` | route test |
| plan AC13–AC15, AC28, AC29 | BR2 | bad signature, wrong `aud`, wrong `nonce`, wrong `iss`, past `exp` → no session | `/auth/sso-error` | service test |
| plan AC16, AC17 | BR3 | `is_system` opens all; one key gives only that key | `/me`, kept screens | route test |
| plan AC18 | BR1 | ERP `access_denied` → no session, access message | `/auth/sso-error` | route test |
| plan AC19, AC20, AC30–AC32 | BR4 | logout token ends its `sid` only, or every session of its `sub` without `sid`; a bad signature, a `nonce`, a missing `events`, a wrong `iss` or `aud`, or a replayed `jti` ends nothing | – | route test |
| plan AC24, AC25 | BR5 | Keluar → spinner while Ticketing and ERP end the session → automatic redirect to ERP login | user menu, `/auth/signed-out` | route test + QA black box |
| plan AC26 | BR6 | refresh after 12 h 1 min → 401, new SSO login | – | service test |
| AC1 | BR7 | Given `return_to` is `//evil.example`, `/\evil.example`, `/%5Cevil.example`, `/%2F%2Fevil.example`, or `https://evil.example`, when the callback succeeds, then the browser goes to `/` | – | route test |
| AC5 | BR1 | Given a callback that ends with `access_denied`, a `state` mismatch, a missing login record, or a provider error, when Ticketing answers, then the response clears `TICKETING-SSO-LOGIN` (`Max-Age=0`, `Path=/api/auth/sso`) and its Redis record is gone | – | route test |
| AC4 | BR7 | Given `return_to=/integration-client?status=ACTIVE`, when the callback succeeds, then the browser goes to that path | – | route test |
| AC2 | BR8 | Given a successful callback for `dev@erp`, when the session starts, then one `LoggingActivity` row `LOGIN` for `dev@erp` exists | – | route test |
| AC3 | BR9 | Given a session ended 31 days ago and one ended 29 days ago, when the cleanup job runs, then only the first is deleted | – | job test |
| AC6 | BR10 | Given a callback `GET /api/auth/sso/callback?code=abc&state=xyz&session_state=s1&iss=https://erp`, when the request log line is written, then it holds no `abc`, `xyz`, or `s1`, and it holds the path and the status | – | middleware test |
| AC8 | BR12 | Given one IP has used the limit of `GET /api/auth/sso/login` (or of `/callback`), when the next navigation arrives, in the window that sets the block and after the block is set, then the answer is a 302 to `${WEB_APP_URL}/auth/sso-error` with no `reason`, `Retry-After` is set (the window, then the rest of the block TTL), and the body is not JSON | `/auth/sso-error` | route test |
| AC9 | BR12 | Given one IP has used the limit of `POST /api/auth/sso/backchannel-logout`, when the next request arrives, then the answer is the JSON 429. A 429 that a handler throws also stays JSON | – | route test |
| AC7 | BR11 | Given `NODE_ENV` is not set, when the env module loads, then it throws an error that names `NODE_ENV`. Given `NODE_ENV=production`, then the origin guard refuses a refresh from an origin outside `CORS_ORIGINS` with 403 | – | config test + route test |

## Abuse cases

| ID | Case | Attack | Expected result | Rule | Test | Status |
|---|---|---|---|---|---|---|
| AB1 | Code theft | A stolen code is sent without the verifier | ERP refuses; no session | BR1 | ERP AC2 (provider) | implemented |
| AB2 | Login CSRF | The attacker starts a login, then sends the victim the callback URL with the attacker's code and valid `state` | the victim's browser has no matching login cookie → no session | BR1 | route test (plan AC27) | implemented |
| AB8 | Refresh flood | Many refresh calls from one IP or for one session | 429 after the limit | S15 | route test | implemented |
| AB3 | ID token replay | A captured ID token in a new callback | `nonce` mismatch → no session | BR2 | service test (AC15) | implemented |
| AB4 | Forged logout | A fake logout token to log users out | signature check fails → 400 | BR4 | route test (AC20) | implemented |
| AB5 | Logout replay | The same logout token sent twice | second `jti` → 400, no change | BR4 | route test | implemented |
| AB6 | Open redirect | `return_to` to another site | `/` | BR7 | route test (AC1) | implemented |
| AB9 | Forged client address | A client sends `X-Forwarded-For: <victim>` to the API port, or through the proxy, to fill another bucket or hide its own | An untrusted peer: the header is ignored. A trusted peer: the right-most untrusted entry is used, which the proxy added | BR14 | unit (plan AC2, AC4) | implemented |
| AB10 | Bad proxy list | `TRUSTED_PROXIES=0.0.0.0/0` or a typo | The API and the worker do not start and name the entry | BR14 | unit (plan AC11) | implemented |
| AB7 | Refresh token theft | A rotated refresh token is used again | the session ends (`REUSE`) | BR3 | service test | implemented |

## SOP decisions

| Rule | Decision | Reason |
|---|---|---|
| D11 | Hard delete of sessions after 30 days by a job | personal data; no screen reads them |
| S01 | Back-channel, login, and callback routes have no `requirePerm`; the signed token or the `state` is the authority | protocol endpoints; no actor yet |
| S05 | `GET /api/app/me` reads only the token's session | self-service |
| J03, J09 | Session cleanup: BullMQ Job Scheduler with the fixed scheduler id `session-cleanup` (ADR 0009), `tz` `Asia/Jakarta`, daily at 02:00; the processor is idempotent (a delete by date); `SET NX` lock released in `finally` | reuse of the existing refresh token cleanup |
| S25, M1 | `authenticate` checks the session of every access token through its `fid` claim: the session must exist, belong to `sub`, not have ended, and not have passed `expires_at`. Redis caches a positive answer for 30 s (`session:active:<fid>`). Each path that ends a session commits first, then writes the ended-session marker `session:ended:<fid>` and deletes the cache key. The marker lives `ACCESS_TOKEN_TTL_SEC` + 30 s + 60 s (default 990 s), so a cache fill that read the database before the end cannot restore the entry. This check supersedes the token-only check of plan N11 (be security M1) | An ended or suspended session gets 401 on the next request, not after the token expires |
| S15 | Rate limit per IP on `/api/auth/sso/login`, `/api/auth/sso/callback`, and `/api/auth/sso/backchannel-logout`; per IP and per session on `/api/auth/refresh` (no account exists; the session is the account-level key) | abuse-prone endpoints |
| S26 | Redirects go only to `WEB_APP_URL` paths (BR7) or the ERP URLs from config and discovery | open redirect |
| FS02, FS07 | Refresh cookie keeps `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` in production (`apps/api/src/modules/auth/auth.controller.ts:14-21`); the login cookie is `SameSite=Lax` because it must reach the cross-site callback | token storage |
| H06 | Breaking contract change accepted | Ticketing is a new product with no client |

## Coverage

See the plan → `## Discovery` → `Coverage` (all Clear). BR14 and BR15: see `docs/plans/2026-12-21-rate-limit-proxy-ip.md` → `## Discovery` (AC1–AC14 there are the examples; they are not the numbered ACs above).

## Clarifications

See the plan → `Clarifications` (Session and Design session 2026-11-17).

## Ready

Ready: 2026-11-17, user (plan discovery). Design: 2026-11-17, this session.

## Open questions

None.
