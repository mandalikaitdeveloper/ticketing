import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { resolveApiOrigin, withSecurityHeaders } from '@/lib/security-headers'

// Server entry of the production Nitro server (ADR 0026): every response gets the security headers
// and a CSP nonce that is different on every request.
export default createServerEntry({
  fetch: withSecurityHeaders(handler.fetch, resolveApiOrigin(import.meta.env.VITE_API_URL)),
})
