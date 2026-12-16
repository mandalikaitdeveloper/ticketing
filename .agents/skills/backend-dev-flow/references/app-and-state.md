# `app.ts`, `app.routes.ts`, `rpc.ts` — Global Middleware, Mounts, RPC Types

Ticketing has no `AppState` object. Shared state lives in the `src/config/` singletons (A06), and
request-scoped values live in the Hono context (`c.get("user")`, `c.get("requestId")`).

## `src/app.ts` — global middleware and top-level mounts

Order of `app.use("*", …)` (first registered runs first):

| # | Middleware | Purpose |
|---|---|---|
| — | `app.onError(errorHandler)` | Renders every thrown error as the error envelope (`errors.md`) |
| 1 | `requestId` (`src/middleware/request.ts`) | Sets `c.get("requestId")`; the error envelope returns it |
| 2 | `secureHeaders({...})` | HSTS, CSP (`connectSrc` includes `corsConfig.origins`), `X-Frame-Options: DENY`, `nosniff`, referrer policy |
| 3 | `cors({...})` | Development reflects any origin; otherwise only `CORS_ORIGINS`; `credentials: true` (S07) |
| 4 | `compress()` | Response compression |
| 5 | `requestLogger`, `honoLogger` → `logger.http` | Request line, validated query, and JSON body; `logger` redacts sensitive keys (S03) |
| 6 | `timeout(60000)` | Ends a request after 60 s |
| 7 | `sanitizer` | Rejects null bytes in query parameters (400 `INVALID_INPUT`) |
| 8 | `rateLimiter({ namespace: "global", … })` | Per account or IP; skips `/health` and verified integration requests; off in tests (S15) |

Then:

```ts
app.get("/health", …);   // public: checks Postgres (SELECT 1) and Redis (PING); 503 when one is down

const routes = app
    .route("/api/auth", authRoute)                       // public auth: login, refresh, logout, me
    .route("/api/app", appRoutes)                        // user token: every application module
    .route("/api/integration/v1", integrationRoutes);    // API-key clients

export type AppType = typeof routes;

app.notFound((c) => c.json({ success: false, error: "Not Found", code: "NOT_FOUND", … }, 404));
export default app;
```

- Never mount an application module in `app.ts`. Add it to `app.routes.ts`.
- `app.ts` sets no global body limit. Routes set `bodyLimit` themselves (S06).
- Importing `app.ts` must not open a BullMQ connection: queues are created lazily (J01).
  Route tests import `app` and call `app.request(...)`.

## `src/modules/application/app.routes.ts` — the application mount

```ts
const appRoutes = new Hono().use(authenticate);

appRoutes.route("/me", meRoute);
appRoutes.route("/activity-logs", activityLogRoute);
// one line per top-level feature
export default appRoutes;
```

- `authenticate` → 401 without a valid Bearer token or with an ended session (`isSessionActive`,
  Redis cache of 30 s); sets `c.get("user")` (`RequestUser`). There is no `requireActive`.
- A new top-level feature adds one `appRoutes.route("/<module>", <module>Route)` line. A
  sub-feature mounts in its parent route file, before the parent's dynamic `/:slug` routes.

## `src/rpc.ts` — RPC types for the frontend

```ts
export type { AppType } from "./app.js";
```

`apps/api/package.json` exports it as `@ticketing/api/client` (types from `dist/rpc.d.ts`, built by
`bun run build`). `apps/web/src/lib/api-client.ts` uses `hc<AppType>("/")`. The file is
type-only: importing it pulls no runtime code (no `Bun.serve`, no Prisma) into the frontend.
Because the web package resolves the built declaration, the web typecheck needs the API build
first: `bunx turbo run typecheck --filter=@ticketing/web` runs `^build` (H06).

## Route-level layers

Module-specific middleware goes in the route registration, in this order:

```ts
// Example only: Ticketing has no distribution-center module yet.
distributionCenterRoute.post("/report/csv",
    requirePerm(PERMISSIONS.distributionCenterRead.key),                                    // S01 first
    bodyLimit({ maxSize: REPORT_MAX_BODY_BYTES, onError: () => { throw new PayloadTooLargeError("Report body exceeds 16 MiB."); } }),
    validate("json", RequestDistributionCenterReportSchema),                   // H02
    reportCsvHandler,
);
```

Auth routes add `originGuard` (`src/middleware/origin.ts`) for cookie-based refresh and logout.
Integration routes use `authenticateIntegration` and `requireScope(scope)` instead of
`authenticate` and `requirePerm`.
