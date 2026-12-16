import { Hono } from "hono";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requireAnyPerm, requireRole } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { entriesHandler, itStaffHandler } from "./it-calendar.controller.js";
import { QueryCalendarEntriesSchema } from "./it-calendar.schema.js";

const itCalendarRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The calendar gate (api.md → Gate, S01): any of the three role keys, then the derived role. S11 adds no permission key (S1 BR11).
// `requireAnyPerm` lets an is_system account pass, and `requireRole` gives it the role IT Admin (S1 BR14). A session with no role key gets 403
// before the query is read (AC2). Each registration names its guards itself, so the BSEC001 scan reads them.
itCalendarRoute.get(
    "/entries",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    validate("query", QueryCalendarEntriesSchema),
    entriesHandler,
);
itCalendarRoute.get(
    "/it-staff",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    itStaffHandler,
);

export default itCalendarRoute;
