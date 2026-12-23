# 0027 Web security headers and public health answer

Status: Accepted (2026-12-21, branch `bugfix/web-security-headers`, plan `docs/plans/2026-12-21-web-security-headers.md`, approved in the start bundle by the user through the coordinator). Closes QA finding #2.

## Context

- The Nitro server of `apps/web` sends no security header on HTML. The Hono API sends a full set
  (`apps/api/src/app.ts:36`), but its CSP (`script-src 'self'`) does not fit SSR HTML.
- TanStack Start writes inline `<script>` blocks into every SSR page (stream bootstrap, router state).
  The installed packages accept a CSP nonce: `router.options.ssr.nonce` feeds those scripts and a
  `<meta property="csp-nonce">` tag that the client reads back.
- `GET /health` shows `ip`, `uptime`, `database`, `redis`, `requestId`, and `timestamp` to anyone.
- Nitro `routeRules` can add fixed headers only. A nonce changes on every response, so it needs code.

## Decision

1. **Server entry.** Add `apps/web/src/server.ts` (Start resolves `src/server.ts` by convention).
   It wraps the default Start handler. For each request it:
   - creates a nonce: 16 random bytes from `crypto.getRandomValues`, base64;
   - sets the header `x-csp-nonce` on the incoming request itself. This overwrites any client value. A `new Request(request, ...)` copy fails on the Nitro dev server (L217);
   - awaits `handler.fetch(...)`, then sets the security headers on the response, also on 404 and error responses.
2. **Router.** `getRouter()` sets `ssr: { nonce }` on the server only. The nonce comes from
   `getRequest().headers.get('x-csp-nonce')`, wrapped in `createIsomorphicFn().server(...)`, so no server code reaches the client bundle. The client path returns `undefined`; Start reads the meta tag.
3. **Policy builder.** A pure function `buildSecurityHeaders({ nonce, apiOrigin })` in
   `apps/web/src/lib/security-headers.ts` returns the header map. The server entry only calls it. Tests call it directly.
4. **Headers (enforced, no Report-Only; user answer Q1).**

   | Header | Value |
   |---|---|
   | `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'nonce-<n>'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' <apiOrigin>; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` |
   | `X-Frame-Options` | `DENY` |
   | `X-Content-Type-Options` | `nosniff` |
   | `Referrer-Policy` | `strict-origin-when-cross-origin` |
   | `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` (same as the API; user answer Q3) |
   | `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
   | `Cross-Origin-Opener-Policy` | `same-origin` |

   `script-src` never has `'unsafe-inline'` or `'unsafe-eval'`. `style-src 'unsafe-inline'` stays
   because Radix and floating elements write inline `style` attributes, which a nonce cannot cover.
   `<apiOrigin>` is the origin of `VITE_API_URL` when it is absolute and differs from the page, else omitted.
5. **Scope.** Production server only. `vite dev` loads `src/server.ts` too, so the entry applies the wrapper only when `import.meta.env.PROD` is true. In dev the React refresh preamble is an inline script without a nonce, and HMR uses a websocket (L217). Static files under `/assets` are served by Nitro before the handler and get no headers: they are not documents.
6. **Caching.** An HTML response without a `Cache-Control` header gets `no-store`, so a shared cache never serves one request's nonce to another request. A policy set by the app stays.
7. **`/health`.** Keep the route and its dependency checks. A healthy answer is `{"status":"healthy"}` only. An
   unhealthy answer is the existing 503 error envelope, without dependency names. The log keeps the cause. `skipPaths: ["/health"]` stays.

## Alternatives rejected

| Option | Why not |
|---|---|
| `routeRules` headers in `vite.config.ts` | Fixed values; no per-request nonce; CSP would need `'unsafe-inline'` for scripts |
| `script-src 'self' 'unsafe-inline'` | Removes the XSS protection that CSP exists for |
| Report-Only first | User chose enforce now. A browser check of the production build replaces the staging observation |
| Caddy sets the headers | Moves the rule out of the repo, and Caddy cannot know the nonce |
| Remove `/health` or put it behind auth | An unknown reader (Caddy, uptime monitor) may need it; status and 503 stay compatible |

## Consequences

- A new inline script or an external origin in the app breaks under the CSP. The console shows the violation. The rule is: add a nonce through the router, never `'unsafe-inline'` for scripts.
- Third-party embeds (maps, analytics) need an explicit CSP change in `security-headers.ts`.
- Caddy must not strip or override these headers. Check on staging with `curl -sI`.
- `/health` readers that parse removed keys break. None found in the repo.

## Amendment 2026-12-21 (plan `docs/plans/2026-12-21-logout-csp-form-action.md`)

`form-action 'self'` blocked the logout: `goToEndSession` posts a hidden form to the ERP end-session endpoint (Ragel #4).
The CSP is now `form-action 'self' <erpOrigin>`. The web server reads `ERP_ORIGIN` from `apps/web/.env` at runtime.
When it is empty in production, the server logs an error and keeps serving; the logout then shows the incomplete-logout page.

## Amendment 2026-12-24 (plan `docs/plans/2026-12-24-nginx-reverse-proxy.md`)

The reverse proxy is nginx on the host, not Caddy (ADR 0026 → Amendment 2026-12-24).
The consequence about Caddy now applies to nginx: it must not add, strip, or override these headers.
