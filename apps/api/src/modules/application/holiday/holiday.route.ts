import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { addHandler, deleteHandler, listHandler, renameHandler } from "./holiday.controller.js";
import {
    ParamHolidaySchema,
    QueryHolidayListSchema,
    RequestHolidayCreateSchema,
    RequestHolidayRenameSchema,
} from "./holiday.schema.js";

const holidayRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The IT Admin gate (api.md → Gate): the key, then the derived role. `is_system` passes the key check and is an IT Admin
// when it holds no role key (BR1). The role check runs before any holiday lookup (AB1). Each registration names requirePerm itself (BSEC001).

// S06: a body holds a name and two dates, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

holidayRoute.get(
    "/",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("query", QueryHolidayListSchema),
    listHandler,
);
holidayRoute.post(
    "/",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("json", RequestHolidayCreateSchema),
    addHandler,
);
holidayRoute.patch(
    "/:date",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamHolidaySchema),
    validate("json", RequestHolidayRenameSchema),
    renameHandler,
);
holidayRoute.delete(
    "/:date",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("param", ParamHolidaySchema),
    deleteHandler,
);

export default holidayRoute;
