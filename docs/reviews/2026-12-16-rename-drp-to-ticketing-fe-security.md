# Frontend security evidence — rename-drp-to-ticketing, track fe (T10)

Skill: frontend-security-review
Scope: apps/web/src (removed features and routes fg-grouping, finished-goods, outlet, warehouse; components/layout/sidebar.config.ts; lib/brand.ts, lib/list-page.ts, lib/detail-page.ts, lib/ssr.ts; features/auth/auth.sso.ts and the SSO result pages; app/(application)/route.tsx; Ticketing wording in comments and UI text), apps/web/public (manifest.json, print-host.html), apps/web/.env.example
Branch range: `e0478a1..c02f76d`
Reviewer: claude:claude-opus-5-5 (builder self-review; the CODE review by agy follows)

Entry points reviewed: 6. Kept screens and their keys: `/activity-log` →
`ticketing:activity-log:read` (backend `requirePerm(PERMISSIONS.ticketing.activityLogRead)`),
`/integration-client` → `ticketing:integration:read`, `/me` (authenticated-only), the shell
`(application)/route.tsx` (session bootstrap, sidebar state), `/auth/sso-error` and
`/auth/signed-out` (public result pages). Removed: the four catalog screens, their sidebar entries,
and their services (no route left in `routeTree.gen.ts`).

Findings:
1. 🟡 Tracked by T14: `apps/web/public/print-host.html:34` now opens `ticketing-print:<job id>`, while
   `.agents/skills/print-report/references/frontend.md` still documents `drp-print:<job id>`. No
   sender exists in `apps/web/src` yet, so nothing breaks today; a future sender written from the
   stale skill would never reach the host. T14 updates the skill; `public-assets.test.ts` pins the
   host side.

Remediation: Finding 1 is fixed by T14 (docs track) before the branch CODE review. No other change needed.

Re-review: checked by hand after T9 (`dea5649`) and after the CODE review r1 fix `106d61c`: no new
`dangerouslySetInnerHTML`, `eval`, `new Function`, `window.location` target, or `import.meta.env`
value; `localStorage` holds only the sidebar flag and `sessionStorage` only the SSO attempt time
stamps (renamed keys, same content); `isSafeReturnTo` and the loop breaker are unchanged
(`auth.sso.test.ts`, `auth.bootstrap.test.ts` green). The print host timeout text now names
Ticketing (`public-assets.test.ts`). At `106d61c`:
`bun run check:security -- --base e0478a16318214e74caf3589ab1c8c7d7d339bdb --head HEAD` printed
`security-quality: PASS (145 changed files, 2 security scope(s))`.
After T13–T15 (`a2ad942`: Postman push guard, API wording and fixture renames, no route or auth change), the same scan printed `security-quality: PASS (330 changed files, 2 security scope(s))`.
Status: PASS

### Coverage (owasp.md)
- Idempotency: n/a: no mutation or form changed; double submit paths unchanged.
- Race conditions: n/a: no new client state that the server trusts.
- N+1: not found: no new service call; the removed services are gone (HTTP N+1 impossible there).
- A01 Access control / API1 / API5 / API7: not found: the kept screens keep guard, `<Can>`, and sidebar `perm:` with the renamed keys; the backend keys match (`legacy-permission.test.ts`).
- A02 Misconfiguration / API8: not found: `.env.example` lists only public `VITE_*` values.
- A03 Supply chain: not found in this track: no package change; the pre-existing `bun audit` advisories are recorded in the be evidence.
- A04 Cryptography: n/a: no token or crypto code changed; the refresh cookie stays httpOnly (name only changed).
- A05 Injection: not found: no new HTML rendering; print host code unchanged apart from the channel prefix.
- A06 Insecure design / API6: not found.
- A07 Authentication / API2: not found: token in memory, refresh in the httpOnly cookie, loop breaker and `isSafeReturnTo` unchanged.
- A08 Data integrity: not found: no authority field sent by the client.
- A09 Logging and alerting: not found: no new `console.*`.
- A10 Exceptional conditions: not found: SSO error and signed-out pages keep their generic Indonesian texts (renamed product).
- API3 Object properties: n/a: no DTO use changed in the kept features.
- API4 Resource consumption: n/a.
- API9 Inventory: not found: removed screens are absent from the route tree and the sidebar (AC6 tests).
- API10 Third-party APIs: n/a: the web app calls only the Ticketing API.
