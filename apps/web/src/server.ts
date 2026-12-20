import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { resolveApiOrigin, withSecurityHeaders } from '@/lib/security-headers'

// Server entry of the Nitro server (ADR 0027): in production every response gets the security headers
// and a CSP nonce that is different on every request. `vite dev` runs the plain handler: the React refresh
// preamble is an inline script without a nonce, and HMR uses a websocket, so an enforced CSP would break it.
export default createServerEntry({
  fetch: import.meta.env.PROD
    ? withSecurityHeaders(handler.fetch, resolveApiOrigin(import.meta.env.VITE_API_URL))
    : handler.fetch,
})
