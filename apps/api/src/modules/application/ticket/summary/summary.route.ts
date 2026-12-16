import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import {
    categoryCountsHandler, countersHandler, priorityCountsHandler, resolutionTimeHandler, statusCountsHandler,
} from "./summary.controller.js";
import { QueryTicketCountersSchema, QueryTicketDashboardSchema } from "./summary.schema.js";

/**
 * The summary reads (S7, api.md → Gates), mounted by the ticket route before `/:number`, so `counters` never reads as a ticket number.
 * Each registration names its gate itself (S01, BSEC001).
 *  - Counter gate: `requireAnyPerm(the three role keys)`. Every role reads its own counters; the service derives which counters apply
 *    from the session (null for the others), and takes no scope from a request value (BR7, BR8). No `requireRole`: a person with no role key gets 403 here.
 *  - IT Admin gate (S5, S12): `requirePerm(IT Admin key)`, then `requireRole("it_admin")`. The role check runs before any read (AB1).
 * A GET has no body, so no `bodyLimit`. The global limiter covers all five routes (S15).
 */
const summaryRoute = new Hono<{ Variables: { user: RequestUser } }>();

summaryRoute.get(
    "/counters",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    validate("query", QueryTicketCountersSchema),
    countersHandler,
);
summaryRoute.get(
    "/dashboard/status-counts",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    statusCountsHandler,
);
summaryRoute.get(
    "/dashboard/priority-counts",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    priorityCountsHandler,
);
summaryRoute.get(
    "/dashboard/category-counts",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    categoryCountsHandler,
);
summaryRoute.get(
    "/dashboard/resolution-time",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryTicketDashboardSchema),
    resolutionTimeHandler,
);

export default summaryRoute;
