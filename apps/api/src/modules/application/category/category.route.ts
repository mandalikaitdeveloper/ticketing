import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { activateHandler, addHandler, deactivateHandler, listHandler, updateHandler } from "./category.controller.js";
import { ParamCategorySchema, RequestCategoryCreateSchema, RequestCategoryUpdateSchema } from "./category.schema.js";

const categoryRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The settings gate (api.md → Guard per route): `category:manage`, checked before any lookup (AB1).
// Each registration names requirePerm itself (BSEC001).
// The S2 options read `GET /api/app/tickets/categories` keeps its own gate and does not change.

// S06: a body holds a name and a number, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

categoryRoute.get("/", requirePerm(PERMISSIONS.ticketing.categoryManage), listHandler);
categoryRoute.post(
    "/",
    requirePerm(PERMISSIONS.ticketing.categoryManage),
    limitBody,
    validate("json", RequestCategoryCreateSchema),
    addHandler,
);
categoryRoute.patch(
    "/:id",
    requirePerm(PERMISSIONS.ticketing.categoryManage),
    limitBody,
    validate("param", ParamCategorySchema),
    validate("json", RequestCategoryUpdateSchema),
    updateHandler,
);
categoryRoute.post(
    "/:id/deactivate",
    requirePerm(PERMISSIONS.ticketing.categoryManage),
    validate("param", ParamCategorySchema),
    deactivateHandler,
);
categoryRoute.post(
    "/:id/activate",
    requirePerm(PERMISSIONS.ticketing.categoryManage),
    validate("param", ParamCategorySchema),
    activateHandler,
);

export default categoryRoute;
