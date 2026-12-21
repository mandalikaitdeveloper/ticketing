# L219 — Probe vite dev and the production server after a server entry change

Date: 2026-12-20 · Area: frontend · Source: browser · Status: active
Keywords: server entry, vite dev, nitro, csp, request wrapper, start

## Symptom

ADR 0027 said `vite dev` does not load `src/server.ts`. A `curl` on the dev server then answered 500 with `Cannot read properties of undefined (reading 'window')` from `new Request(request, ...)` in the wrapper.

## Cause

The claim came from reading the build plan, not from a request. Nitro dev loads the same server entry. It passes a request object that `new Request(request, ...)` cannot copy. An enforced CSP would also block the React refresh preamble.

## Rule

Probe both vite dev and the production server before you document that a server entry change skips one mode.

## Guard

`apps/web/src/server.ts` runs the plain handler in dev (`import.meta.env.PROD` check). The wrapper sets the nonce header in place. The CSP row of `docs/testing/browser-ui.md` lists the check. No automated dev probe yet.

## Evidence

`docs/plans/2026-12-21-web-security-headers.md` ledger row T10 fix; `apps/web/src/lib/security-headers.ts`; dev probe on port 4093 returned 200 without CSP after the fix.
