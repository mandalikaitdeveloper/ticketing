import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../../lib/errors.js";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { getHandler, saveHandler } from "./target-default.controller.js";
import { RequestTargetDefaultSchema } from "./target-default.schema.js";

const targetDefaultRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The settings gate (api.md → Guard per route): `target-default:read` and `target-default:manage`.
// Each registration names requirePerm itself (BSEC001).

// S06: a body holds three whole numbers, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

targetDefaultRoute.get("/", requirePerm(PERMISSIONS.ticketing.targetDefaultRead), getHandler);
targetDefaultRoute.put(
    "/",
    requirePerm(PERMISSIONS.ticketing.targetDefaultManage),
    limitBody,
    validate("json", RequestTargetDefaultSchema),
    saveHandler,
);

export default targetDefaultRoute;
