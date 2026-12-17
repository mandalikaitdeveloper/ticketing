import { Hono } from "hono";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { entriesHandler, itStaffHandler } from "./it-calendar.controller.js";
import { QueryCalendarEntriesSchema } from "./it-calendar.schema.js";

const itCalendarRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The calendar gate (api.md → Guard per route, S01): `calendar:read`. A session without it gets 403 before the query is read (AC2).
// The service narrows the filters and the extended fields by the ticket keys (README BR14). Each registration names requirePerm itself (BSEC001).
itCalendarRoute.get(
    "/entries",
    requirePerm(PERMISSIONS.ticketing.calendarRead),
    validate("query", QueryCalendarEntriesSchema),
    entriesHandler,
);
itCalendarRoute.get(
    "/it-staff",
    requirePerm(PERMISSIONS.ticketing.calendarRead),
    itStaffHandler,
);

export default itCalendarRoute;
