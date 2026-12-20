# Auth (SSO session) — API

After the contract lock, the source of truth is `@ticketing/shared` (`packages/shared/src/auth/`,
`packages/shared/src/me/`) and the route files in `apps/api/src/modules/auth/` and
`apps/api/src/modules/application/me/`. Error envelope: `sendSuccess` / `errorHandler`
(`apps/api/src/lib/api.response.ts`, `apps/api/src/middleware/error.handler.ts`).

## Endpoints

| Method | Path | Purpose | Permission | Success | Errors | Status |
|---|---|---|---|---|---|---|
| GET | `/api/auth/sso/login?return_to` | Start the SSO login: create a login id, store `state`, `nonce`, PKCE verifier, `return_to` under it, set the login cookie; redirect to the ERP authorize URL | none (rate limit per IP) | 302 | 302 to `/auth/sso-error?reason=`; 302 to `/auth/sso-error` (rate limit) | implemented |
| GET | `/api/auth/sso/callback?code&state` or `?error&state` | Read the login cookie, load and delete its login record, compare `state`, exchange the code, verify the ID token, start the session, set the refresh cookie, log `LOGIN`; redirect to `return_to` | none (rate limit per IP) | 302 to `return_to` | 302 to `/auth/sso-error?reason=`; 302 to `/auth/sso-error` (rate limit) | implemented |
| POST | `/api/auth/refresh` | Rotate the refresh token; new access token from the stored session claims | refresh cookie; `originGuard`; rate limit per IP and per session | 200 | 401 (no cookie, reuse, revoked, session ended or past its 12 h), 403 (origin), 429 | implemented (reworked) |
| POST | `/api/auth/logout` | End the session, clear the cookie, log `LOGOUT`; return `end_session_url` (a form POST, plan Q22: the web posts its query fields as a hidden form to the ERP end-session endpoint, so `id_token_hint` never sits in a browser URL) | refresh cookie; `originGuard` | 200 | 401, 403 (origin) | implemented (reworked) |
| POST | `/api/auth/sso/backchannel-logout` | Verify the ERP logout token, end the sessions of its `sid` (or `sub`), log `LOGOUT` | none (signed token); rate limit per IP | 200 | 400, 429 | implemented |
| GET | `/api/app/me` | Session identity: `sub`, `email`, `name`, `is_system`, `division` (the department display name, or the ERP slug until it is named: department BR23), `position`, `permissions`, `erp_profile_url` (`ERP_WEB_URL` + `/me`), `erp_web_url` | session | 200 | 401 | implemented (reworked) |
| POST | `/api/auth/login` | Removed | – | 404 | – | implemented (removed) |

The callback and the login start are browser navigations, not `apiFetch` calls. They answer
with redirects, never with the JSON envelope. The back-channel endpoint answers with an empty
body and `Cache-Control: no-store` (Back-Channel Logout 1.0 §2.8).

## Cookies

| Cookie | Set by | Attributes | Life |
|---|---|---|---|
| `TICKETING-REFRESH-TOKEN` (default of `REFRESH_COOKIE_NAME`; the env var can change it) | callback, refresh (the token is only in this cookie: no response body carries it and no request body is read for it) | `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` in production, `Domain` = `COOKIE_DOMAIN` in production when set (unchanged, `auth.controller.ts:14-21`) | refresh TTL, never past the session `expires_at` |
| `TICKETING-SSO-LOGIN` | login start | `HttpOnly`, `SameSite=Lax` (sent on the top-level GET callback from ERP), `Path=/api/auth/sso`, `Secure` in production; value: random login id (32 bytes) | 600 s; every callback response clears it (`Max-Age=0`, same `Path`, `SameSite`, `Secure`), on success and on every error path, also when the cookie was missing |

In production the browser reaches the API through the web origin (`WEB_APP_URL`, the reverse
proxy), so both cookies belong to the web origin, and the `Set-Cookie` header passes the proxy
unchanged. In development the Vite `/api` proxy does not forward browser navigations (Nitro
answers 404, live E2E finding E1). There the login start and the redirect URI use the API origin
(`http://localhost:4000/api/auth/sso/callback`). Cookies on `localhost` do not depend on the port,
so the web on 4001 still sends them to the API on 4000. The refresh cookie is named
`TICKETING-REFRESH-TOKEN` by default, because ERP-FLAMBOYAN uses `REFRESH-TOKEN` on the same host (E3). The web shell runs with `ssr: false`, so no SSR
request forwards cookies. `Strict` on the refresh cookie still works after the cross-site
callback: the web sends the first refresh with `fetch` from a Ticketing page, a same-site request.

## ERP endpoints that Ticketing calls

From the ERP discovery document (`ERP_OIDC_ISSUER` + `/.well-known/openid-configuration`):
`authorization_endpoint` (ERP web page), `token_endpoint` (`client_secret_basic`), `jwks_uri`
(ES256), and `end_session_endpoint` (added by the companion ERP job, ERP BR20).

## Access token claims (Ticketing)

`sub` (ERP account id), `email`, `perms` (the session `permissions`), `is_system`, `role`
(a display label of `<division>/<position>` slugs; no guard reads it, rbac BR1), `fid` (Ticketing session id). The format stays
PASETO v3.local (`apps/api/src/lib/paseto.ts`).

## Error cases

| Where | Result | When | Status |
|---|---|---|---|
| callback | `reason=access_denied` | ERP returns `error=access_denied` (no `sso:ticketing:access`, account not active) | implemented |
| callback | `reason=invalid_request` | no login cookie, or its record is unknown, used, or expired; `state` differs from the stored one; `error` other than `access_denied`; ID token fails `iss`, `aud`, `exp`, `nonce`, or signature | implemented |
| callback | `reason=provider_error` | ERP discovery, token, or JWKS request fails or times out | implemented |
| login, callback | redirect to `/auth/sso-error` with no `reason` | the IP rate limit answers 429. The redirect keeps the `Retry-After` header. The page shows its generic text. A new reason value needs a contract change (FRM Rev.01 C8) | implemented |
| backchannel-logout | 400 `invalid_request` | bad signature, wrong `iss` or `aud`, no `events` claim, a `nonce` claim, neither `sid` nor `sub`, replayed `jti` | implemented |
| refresh | 401 `UNAUTHORIZED` | session ended, past `expires_at`, or token reuse (the whole session ends) | implemented |
| any `/api/app/*` route | 401 `UNAUTHORIZED` ("Session ended") | the access token is valid, but its session ended, expired, or does not belong to `sub` (`authenticate`, cached 30 s, README → SOP decisions S25) | implemented |

## Client address and rate limit

Status: implemented. Plan: `docs/plans/2026-12-21-rate-limit-proxy-ip.md`. ADR: [0026](../../architecture/0026-trusted-proxies-client-address.md). No endpoint, request, or response changes.

| Env var | Default | Effect |
|---|---|---|
| `TRUSTED_PROXIES` | empty | Comma list of presets (`loopback`, `linklocal`, `uniquelocal`) and CIDR ranges. A peer in the list may set the client address through `X-Forwarded-For` (README BR14) |
| `SSO_RATE_LIMIT_MAX` | 120 | Requests per window per client address on `GET /api/auth/sso/login` and `GET /api/auth/sso/callback` (README BR15) |
| `SSO_RATE_LIMIT_WINDOW_SEC` | 60 | The window, in seconds. It is also the `Retry-After` value |
| `SSO_RATE_LIMIT_BLOCK_SEC` | 60 | The block after the limit, in seconds (production only) |

`POST /api/auth/sso/backchannel-logout` keeps 30 per 60 s and a 300 s block.

## Contract changes

| Date | Change | Breaking (H06) | Plan |
|---|---|---|---|
| 2026-12-21 | Client address from `X-Forwarded-For` for a trusted peer; the SSO login and callback limit moves to env vars (defaults 120 per 60 s, block 60 s; was 30 per 60 s, block 300 s). No endpoint change | no | [plan](../../plans/2026-12-21-rate-limit-proxy-ip.md) |
| 2026-11-17 | Remove `POST /api/auth/login` and the password schemas; add the SSO endpoints; `logout` returns `end_session_url`; `GET /api/app/me` returns the session identity | yes (Ticketing is a new product; no client exists) | plan (`2026-11-17-drp-foundation`, plan in `drp-mwsh`) |
