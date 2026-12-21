# Auth (SSO session) — Flows

## Session lifecycle

```mermaid
stateDiagram-v2
    [*] --> active: SSO callback succeeds
    active --> active: refresh (rotation)
    active --> ended: Keluar (LOGOUT)
    active --> ended: ERP logout token (BACKCHANNEL)
    active --> ended: refresh token reuse (REUSE)
    active --> expired: 12 h after login
    ended --> [*]: cleanup after 30 days
    expired --> [*]: cleanup after 30 days
```

| Transition | Who | Guard | Side effects | Status |
|---|---|---|---|---|
| → active | callback | `state` known and unused; ID token valid (plan BR11) | session row, refresh token row, refresh cookie, activity log `LOGIN` | implemented |
| active → active | web (refresh) | session not ended, `expires_at` in the future, token not reused | new refresh token row, old one revoked | implemented |
| active → ended (LOGOUT) | user | valid refresh cookie | `ended_at`, cookie cleared, activity log `LOGOUT`, browser to ERP end-session | implemented |
| active → ended (BACKCHANNEL) | ERP | valid logout token (plan BR14) | every session of the `sid` (or `sub`) ended, activity log `LOGOUT` | implemented |
| active → ended (REUSE) | system | a revoked refresh token is presented | the session ends | implemented |
| active → expired | time | `expires_at` passed | none; the next refresh returns 401 | implemented |

## Login

```mermaid
sequenceDiagram
    actor U as User
    participant W as Ticketing web :4001
    participant A as Ticketing API :4000
    participant R as Redis
    participant E as ERP (web + API)
    U->>W: open a Ticketing route
    W->>A: POST /api/auth/refresh (no cookie)
    A-->>W: 401
    W->>A: browser to GET /api/auth/sso/login?return_to=/path
    A->>R: SET sso:login:<login id> {state, verifier, nonce, return_to} EX 600
    A-->>U: 302 ERP authorize (code_challenge S256, state, nonce), Set-Cookie TICKETING-SSO-LOGIN=<login id> (Lax)
    U->>E: login or reuse the ERP session; ERP checks sso:ticketing:access
    E-->>U: 302 /api/auth/sso/callback?code&state (the API origin, :4000 in development)
    U->>A: GET /api/auth/sso/callback (Cookie TICKETING-SSO-LOGIN)
    A->>R: GETDEL sso:login:<login id>; compare state (every response clears TICKETING-SSO-LOGIN)
    A->>E: POST token endpoint (client_secret_basic, code, verifier)
    E-->>A: id_token
    A->>A: verify signature (JWKS), iss, aud, exp, nonce; read claims
    A->>A: create SsoSession + RefreshToken; logActivity LOGIN
    A-->>U: 302 return_to, Set-Cookie TICKETING-REFRESH-TOKEN (httpOnly)
    W->>A: POST /api/auth/refresh
    A-->>W: access token (claims from the session)
```

## Logout (Ticketing and ERP)

```mermaid
sequenceDiagram
    actor U as User
    participant W as Ticketing web
    participant A as Ticketing API
    participant E as ERP
    U->>W: Keluar
    W->>A: POST /api/auth/logout (cookie)
    A->>A: end session (LOGOUT), clear cookie, logActivity LOGOUT
    A-->>W: { end_session_url }
    W->>E: hidden form POST to the end-session endpoint (id_token_hint, post_logout_redirect_uri, state in the body)
    E->>E: end the ERP session of the sid; queue back-channel logout tokens (ERP BR13)
    E-->>U: 302 /auth/signed-out
    E-)A: POST /api/auth/sso/backchannel-logout (session already ended: 200, no change)
    U->>W: /auth/signed-out shows a spinner
    W->>A: location.replace GET /api/auth/sso/login (counts as one SSO attempt)
    A-->>U: 302 ERP authorize: the ERP login form, because the ERP session has ended
```

If ERP discovery fails, the API returns `ERP_POST_LOGOUT_REDIRECT_URI` as `end_session_url`. The web app
matches it by the path `/auth/signed-out`, posts nothing, and replaces the page with
`/auth/sso-error?reason=logout_incomplete` ([ui.md](ui.md) → SSO error). The ERP session can still be
active, so the web app does not start a login.

The same page shows when the end-session POST cannot leave the page: a CSP `form-action` violation, or no
navigation within 10 s. The web server must list the ERP origin in CSP `form-action` (`ERP_ORIGIN`, ADR 0027
amendment). Without it the browser blocks the POST and the ERP session stays active.

## Back-channel logout (ERP → Ticketing)

ERP posts `logout_token` (form field). Ticketing verifies the signature with the ERP JWKS, `iss`,
`aud` (= `ERP_OIDC_CLIENT_ID`), `iat`, `exp`, the `events` claim
`http://schemas.openid.net/event/backchannel-logout`, no `nonce`, and a `jti` that is new
(`SET NX`). It ends every active session with that `sid`, or with that `sub` when the token has
no `sid`. A token that matches no active session still answers 200.

## Configuration

| Env (`apps/api/src/config/env.ts`) | Default (development) | Use |
|---|---|---|
| `ERP_OIDC_ISSUER` | `http://localhost:3000/api/oidc` | discovery, `iss` check |
| `ERP_OIDC_CLIENT_ID` | `ticketing` | `aud` check, token request |
| `ERP_OIDC_CLIENT_SECRET` | – (required) | token request |
| `ERP_OIDC_REDIRECT_URI` | `http://localhost:4000/api/auth/sso/callback` (the API origin) | authorize and token request |
| `ERP_POST_LOGOUT_REDIRECT_URI` | `http://localhost:4001/auth/signed-out` | end-session URL |
| `ERP_WEB_URL` | `http://localhost:3001` | `erp_profile_url` |
| `SSO_SESSION_MAX_AGE_SEC` | 43,200 | session `expires_at` (plan BR19) |
| `WEB_APP_URL` | `http://localhost:4001` | redirect target base after callback and on error |

| Env (`apps/web/.env`, web server runtime) | Default | Use |
|---|---|---|
| `ERP_ORIGIN` | – (empty: logout blocked in production, error logged) | CSP `form-action` for the end-session POST; the origin of `ERP_OIDC_ISSUER` |

Production requires `https` for every URL above, as the ERP provider does.

### ERP client values (for the ERP admin)

ERP needs one `IntegrationClient` for Ticketing (ADR 0011, ERP ADR 0006). The ERP admin creates it
and gives the client secret to the Ticketing operator (`ERP_OIDC_CLIENT_SECRET`). Local values:

| ERP field | Value |
|---|---|
| Client code | `ticketing` (access key `sso:ticketing:access`, set by ERP) |
| Redirect URI | `ERP_OIDC_REDIRECT_URI`: `http://localhost:4000/api/auth/sso/callback` |
| Post-logout redirect URI | `ERP_POST_LOGOUT_REDIRECT_URI`: `http://localhost:4001/auth/signed-out`. ERP has no field for it: ERP accepts it when its origin equals the launch URL origin |
| Launch URL (`sso_launch_url`) | `WEB_APP_URL`: `http://localhost:4001` |
| Back-channel logout URI | `http://localhost:4000/api/auth/sso/backchannel-logout`. ERP accepts `http` only on the host `localhost` outside production, and it tries the IPv4 address first, so the API on `HOSTNAME=127.0.0.1` answers |
| Permission manifest | Upload `docs/integration/ticketing-permissions.json` (generated by `bun run --cwd packages/shared manifest`) |

The cookies of Ticketing are `TICKETING-REFRESH-TOKEN` and `TICKETING-SSO-LOGIN`, so a session of
another satellite app on the same host never collides with a Ticketing session.

## Jobs and cross-module calls

| Name | Queue (`src/config/queue.ts`) | Trigger | Lock / idempotency key | Retry | Status |
|---|---|---|---|---|---|
| session cleanup | `SESSION_CLEANUP` (renamed from `REFRESH_TOKEN_CLEANUP`) | Job Scheduler, fixed scheduler id `session-cleanup`, prefix `ticketing` (ADR 0009, ADR 0011), `tz` `Asia/Jakarta`, daily 02:00 (J09) | idempotent delete by date (J03); Redis `SET NX` lock, released in `finally` | BullMQ default | implemented |
| activity log write | existing `logActivity` | LOGIN, LOGOUT | – | – | kept |
