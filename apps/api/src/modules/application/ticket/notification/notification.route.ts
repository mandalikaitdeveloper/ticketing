import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../../lib/errors.js";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm } from "../../../../middleware/permission.js";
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

// The notification gate (api.md → Guard per route): `notification:read`. The service scopes each read and write
// by the person of the session (own rows only). Each registration names requirePerm itself (BSEC001).
notificationRoute.get(
    "/",
    requirePerm(PERMISSIONS.ticketing.notificationRead),
    validate("query", QueryNotificationListSchema),
    listHandler,
);
notificationRoute.post(
    "/seen",
    requirePerm(PERMISSIONS.ticketing.notificationRead),
    limitSeenBody,
    validate("json", RequestNotificationSeenSchema),
    seenHandler,
);
// No body schema: the read route reads no body, so a body is ignored.
notificationRoute.post(
    "/:id/read",
    requirePerm(PERMISSIONS.ticketing.notificationRead),
    validate("param", ParamNotificationSchema),
    readHandler,
);

export default notificationRoute;
