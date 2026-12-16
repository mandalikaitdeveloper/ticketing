import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../../lib/errors.js";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { listHandler, readHandler, seenHandler } from "./notification.controller.js";
import { ParamNotificationSchema, QueryNotificationListSchema, RequestNotificationSeenSchema } from "./notification.schema.js";

const notificationRoute = new Hono<{ Variables: { user: RequestUser } }>();

// S06: the seen body holds one whole number, so 1 KiB is far above any valid request (api.md → Body limit).
const MAX_SEEN_BODY_BYTES = 1024;
const limitSeenBody = bodyLimit({
    maxSize: MAX_SEEN_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 1 KiB");
    },
});

// The notification gate (api.md → Gate): every role uses the bell, so no requireRole. The service scopes each read and write
// by the person of the session. Each registration names requireAnyPerm itself (BSEC001).
notificationRoute.get(
    "/",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    validate("query", QueryNotificationListSchema),
    listHandler,
);
notificationRoute.post(
    "/seen",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    limitSeenBody,
    validate("json", RequestNotificationSeenSchema),
    seenHandler,
);
// No body schema: the read route reads no body, so a body is ignored.
notificationRoute.post(
    "/:id/read",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    validate("param", ParamNotificationSchema),
    readHandler,
);

export default notificationRoute;
