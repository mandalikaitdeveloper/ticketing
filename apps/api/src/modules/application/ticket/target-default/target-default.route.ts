import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../../lib/errors.js";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { getHandler, saveHandler } from "./target-default.controller.js";
import { RequestTargetDefaultSchema } from "./target-default.schema.js";

const targetDefaultRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The IT Admin gate (api.md → Gates): the key, then the derived role. `is_system` passes the key check and is an IT Admin
// when it holds no role key, so Z reaches these routes (BR1). Each registration names requirePerm itself (BSEC001).

// S06: a body holds three whole numbers, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

targetDefaultRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleItAdmin), requireRole("it_admin"), getHandler);
targetDefaultRoute.put(
    "/",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("json", RequestTargetDefaultSchema),
    saveHandler,
);

export default targetDefaultRoute;
