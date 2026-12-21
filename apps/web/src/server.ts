import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { resolveApiOrigin, withSecurityHeaders } from '@/lib/security-headers'

// Server entry of the Nitro server (ADR 0027): in production every response gets the security headers
// and a CSP nonce that is different on every request. `vite dev` runs the plain handler: the React refresh
// preamble is an inline script without a nonce, and HMR uses a websocket, so an enforced CSP would break it.
function productionFetch() {
  // Runtime env of the web server (apps/web/.env), not a VITE_ build value: the ERP origin goes into
  // CSP form-action, so the logout form can post to the ERP end-session endpoint.
  const erpOrigin = resolveApiOrigin(globalThis.process?.env?.ERP_ORIGIN)
  if (!erpOrigin) {
    console.error('ERP_ORIGIN is empty or not an http(s) URL: CSP form-action blocks the ERP logout (docs/deploy.md)')
  }
  return withSecurityHeaders(handler.fetch, { apiOrigin: resolveApiOrigin(import.meta.env.VITE_API_URL), erpOrigin })
}

export default createServerEntry({
  fetch: import.meta.env.PROD ? productionFetch() : handler.fetch,
})
