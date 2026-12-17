import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import {
    categoryCountsHandler, countersHandler, priorityCountsHandler, resolutionTimeHandler, statusCountsHandler,
} from "./summary.controller.js";
import { QueryTicketCountersSchema, QueryTicketDashboardSchema } from "./summary.schema.js";

/**
 * The summary reads (S7, api.md → Guard per route), mounted by the ticket route before `/:number`, so `counters` never reads as a ticket number.
 * Each registration names its key itself (S01, BSEC001).
 *  - Counters: `requireAnyPerm(the three read keys)`. The service derives which counters apply from the keys of the session (null for the others,
 *    ADR 0022 decision 2), and takes no scope from a request value (BR7, BR8).
 *  - Dashboard cards: `requirePerm(dashboard:read)`. The key check runs before any read (AB1).
 * A GET has no body, so no `bodyLimit`. The global limiter covers all five routes (S15).
 */
const summaryRoute = new Hono<{ Variables: { user: RequestUser } }>();

summaryRoute.get(
    "/counters",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll),
    validate("query", QueryTicketCountersSchema),
    countersHandler,
);
summaryRoute.get(
    "/dashboard/status-counts",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    statusCountsHandler,
);
summaryRoute.get(
    "/dashboard/priority-counts",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    priorityCountsHandler,
);
summaryRoute.get(
    "/dashboard/category-counts",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    categoryCountsHandler,
);
summaryRoute.get(
    "/dashboard/resolution-time",
    requirePerm(PERMISSIONS.ticketing.dashboardRead),
    validate("query", QueryTicketDashboardSchema),
    resolutionTimeHandler,
);

export default summaryRoute;
