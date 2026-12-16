import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { activateHandler, addHandler, deactivateHandler, listHandler, updateHandler } from "./category.controller.js";
import { ParamCategorySchema, RequestCategoryCreateSchema, RequestCategoryUpdateSchema } from "./category.schema.js";

const categoryRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The IT Admin gate (api.md → Gate): the key, then the derived role. `is_system` passes the key check and is an IT Admin
// when it holds no role key (BR1). The role check runs before any lookup (AB1). Each registration names requirePerm itself (BSEC001).
// The S2 options read `GET /api/app/tickets/categories` keeps its own gate and does not change.

// S06: a body holds a name and a number, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

categoryRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleItAdmin), requireRole("it_admin"), listHandler);
categoryRoute.post(
    "/",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("json", RequestCategoryCreateSchema),
    addHandler,
);
categoryRoute.patch(
    "/:id",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamCategorySchema),
    validate("json", RequestCategoryUpdateSchema),
    updateHandler,
);
categoryRoute.post(
    "/:id/deactivate",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("param", ParamCategorySchema),
    deactivateHandler,
);
categoryRoute.post(
    "/:id/activate",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("param", ParamCategorySchema),
    activateHandler,
);

export default categoryRoute;
