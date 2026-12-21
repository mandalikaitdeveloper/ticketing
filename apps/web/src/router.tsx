import { createRouter as createTanStackRouter, Link } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { MakeQueryClient } from './lib/query'
import { routeTree } from './routeTree.gen'
import { jotaiStore } from './lib/store'
import { registerAuthBridge } from './features/auth/auth.bridge'
import { RouteError } from './components/route-error'
import { RoutePending } from './components/route-pending'
import { NONCE_HEADER } from './lib/security-headers'

function NotFound() {
  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-3 text-center">
      <span className="font-mono text-5xl font-bold text-primary">404</span>
      <h1 className="text-xl font-bold tracking-tight text-foreground">Halaman tidak ditemukan</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Halaman yang Anda cari tidak tersedia atau telah dipindahkan.
      </p>
      <Link
        to="/"
        className="mt-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Kembali ke Dashboard
      </Link>
    </div>
  )
}

// The server entry (src/server.ts) puts a per-request CSP nonce in a request header. The router stamps it on every
// inline script. The browser reads it back from the `csp-nonce` meta tag, so the client branch returns nothing.
const getCspNonce = createIsomorphicFn()
  .server(() => getRequestHeader(NONCE_HEADER))
  .client(() => undefined)

export function getRouter() {
  const queryClient = MakeQueryClient()
  registerAuthBridge()

  const router = createTanStackRouter({
    routeTree,
    context: { queryClient, store: jotaiStore },
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
    // #141: show a pending view after 300 ms and keep it at least 300 ms, so a slow loader never looks ignored.
    defaultPendingComponent: RoutePending,
    defaultPendingMs: 300,
    defaultPendingMinMs: 300,
    ssr: { nonce: getCspNonce() },
  })

  setupRouterSsrQueryIntegration({ router, queryClient })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
