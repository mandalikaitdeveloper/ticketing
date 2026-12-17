import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { firstResponseHandler, lateHandler, notFoundHandler, workloadHandler } from "./dashboard.controller.js";
import { QueryTicketDashboardSchema } from "./dashboard.schema.js";

/**
 * The dashboard reads (api.md → Guard per route), mounted by `app.routes.ts` at `/tickets/dashboard` before the ticket
 * route, so `dashboard` never reads as a ticket number `/:number`. Each registration names its key itself (S01, BSEC001):
 * `dashboard:read`, then the strict empty query (AB2). A GET has no body, so there is no `bodyLimit`.
 * `dashboard:read` is not an actor key, so an `is_system` account passes it (rbac BR8).
 */
const dashboardRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The bare path is not a read. It answers 404 here, behind the same gate, so it never reaches the ticket route `/:number`.
dashboardRoute.get("/", requirePerm(PERMISSIONS.ticketing.dashboardRead), notFoundHandler);
dashboardRoute.get(
    "/late",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    lateHandler,
);
dashboardRoute.get(
    "/workload",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    workloadHandler,
);
dashboardRoute.get(
    "/first-response",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    firstResponseHandler,
);

export default dashboardRoute;
