# Frontend security review: web security headers and nonce CSP

Date: 2026-12-21 · Commit reviewed: `c9068685` (T10), browser check `4b866a21` (T11)
Skill: frontend-security-review
Scope: apps/web (`src/server.ts`, `src/lib/security-headers.ts`, `src/router.tsx`, `src/test/lib/security-headers.test.ts`, `src/test/lib/server-entry.test.ts`)
Findings: two low (F1, F2, accepted); no high or medium
Remediation: none needed; F1 and F2 recorded as open risks and as a staging check
Re-review: `bun run --cwd apps/web gate` 0 error, 10 arch tests, 855 logic tests pass; production build probed with `curl` and the Orca browser (`docs/reviews/2026-12-21-web-security-headers-browser-check.md`)
Status: PASS

## Findings

- **F1 (low): signed-in screens are not browser-checked.** The ERP is not running locally, so the app shell, popovers, tables, and dialogs were not opened under the enforced CSP. Inline `style` attributes are allowed, scripts carry the nonce. Disposition: accepted; check with the console open on staging after deploy. If a violation shows, extend the policy in `security-headers.ts` by directive. Never add `'unsafe-inline'` to `script-src`.
- **F2 (low): static files under `/assets` and `/public` get no security headers.** Nitro serves them before the Start handler. They are not documents, so framing and sniffing risk is nil for hashed JS and CSS. Disposition: accepted. A Caddy `header` rule can add `X-Content-Type-Options: nosniff` for them if QA wants it.

## Checklist

- **Nonce quality.** 16 random bytes from `crypto.getRandomValues`, base64, new on every request (test: two calls differ, length at least 128 bits). The same value is in the CSP header, the `<meta property="csp-nonce">` tag, and every inline `<script>` (5 of 5 in the build).
- **Header spoofing.** A client that sends `x-csp-nonce` is overwritten before the handler runs (test). The nonce never appears in a response header, so a reader of the response sees only its own page nonce.
- **Server state.** The nonce is read from the request per call of `getRouter()`; no module-level variable holds it (FA07).
- **Client bundle.** `getRequestHeader` is reached only through `createIsomorphicFn().server(...)`. Build evidence at `dfdf8001`: `grep -rl x-csp-nonce apps/web/.output/public` finds 0 of 106 client assets and `apps/web/.output/server` finds 1 file; `grep -rlE 'getRequestHeader|AsyncLocalStorage' apps/web/.output/public` finds 0. The client path returns `undefined` and the browser reads the meta tag (the page hydrated in the browser check).
- **Response rebuild.** The wrapper copies the headers with `new Headers(response.headers)` and passes `response.body` through. A test streams a `ReadableStream` body and checks that two `Set-Cookie` headers survive.
- **Policy.** `script-src 'self' 'nonce-…'` (no `unsafe-inline`, no `unsafe-eval`); `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`; `connect-src` gets the API origin only when `VITE_API_URL` is an absolute http(s) URL. `img-src` keeps `https:` as the API CSP does (low, accepted: images only). `style-src 'unsafe-inline'` is the one relaxation, for inline style attributes.
- **Control test.** An inline script injected by hand was blocked (`script-src-elem`), so the CSP is enforced in the browser.
- **Failure paths.** 404, redirect (immutable headers), and a thrown handler error all carry the headers (tests). The 500 body is generic; the error goes to `console.error` on the server only.
- **Caching.** HTML without a cache policy gets `Cache-Control: no-store`, so a shared cache never serves one request's nonce to another. A policy set by the app is kept.
- **SSO redirect.** `Cross-Origin-Opener-Policy: same-origin` and `Referrer-Policy: strict-origin-when-cross-origin` do not block the top-level redirect to the ERP; `form-action 'self'` and `connect-src` do not apply to a top-level navigation. The root route redirected to the SSO login endpoint in the browser check.
- **HSTS.** Same value as the API (`includeSubDomains; preload`). Risk: the preload flag commits the parent domain once submitted to the preload list. The API already sends it. Accepted by the user (Q3).
- **Secrets, storage, dependencies.** No secret, token, or user data in the new code. No new dependency, so `bun audit` not needed.
- **Authorization (`<Can>`, guards).** Not touched; the backend `requirePerm` stays the authority.
