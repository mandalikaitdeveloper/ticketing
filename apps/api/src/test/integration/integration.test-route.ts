import { Hono } from "hono";
import { requireScope } from "../../middleware/integration-scope.js";
import { errorHandler } from "../../middleware/error.handler.js";
import integrationRoutes from "../../modules/integration/integration.routes.js";

export const INTEGRATION_TEST_ROUTE = "/api/integration/v1/__test/ping";
export const INTEGRATION_TEST_SCOPED_ROUTE = "/api/integration/v1/__test/scoped";

// The integration API has no production resource route. Tests mount one on the router once,
// so the auth, scope, and rate-limit middleware run in front of it as in production.
let mounted = false;
export function integrationTestApp(): Hono {
    if (!mounted) {
        integrationRoutes.get("/__test/ping", (c) => c.json({ code: c.get("integrationClient").code }));
        integrationRoutes.get("/__test/scoped", requireScope("integration:catalog:read" as never), (c) => c.json({ code: c.get("integrationClient").code }));
        mounted = true;
    }
    const app = new Hono();
    app.onError(errorHandler);
    app.route("/api/integration/v1", integrationRoutes);
    return app;
}
