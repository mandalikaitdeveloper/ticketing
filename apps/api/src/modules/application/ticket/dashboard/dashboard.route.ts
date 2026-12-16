import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { firstResponseHandler, lateHandler, notFoundHandler, workloadHandler } from "./dashboard.controller.js";
import { QueryTicketDashboardSchema } from "./dashboard.schema.js";

/**
 * The dashboard reads of the IT Admin (api.md → Endpoints), mounted by `app.routes.ts` at `/tickets/dashboard` before the ticket
 * route, so `dashboard` never reads as a ticket number `/:number`. Each registration names the IT Admin gate itself (S01, BSEC001):
 * the key, then the derived role, then the strict empty query (AB2). A GET has no body, so there is no `bodyLimit`.
 * `is_system` passes the key check and is an IT Admin when it holds no role key (BR1).
 */
const dashboardRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The bare path is not a read. It answers 404 here, behind the same gate, so it never reaches the ticket route `/:number`.
dashboardRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleItAdmin), requireRole("it_admin"), notFoundHandler);
dashboardRoute.get(
    "/late",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    lateHandler,
);
dashboardRoute.get(
    "/workload",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    workloadHandler,
);
dashboardRoute.get(
    "/first-response",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    firstResponseHandler,
);

export default dashboardRoute;
